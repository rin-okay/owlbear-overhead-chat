import assert from "node:assert/strict";
import test from "node:test";
import { registerHooks } from "node:module";
import { armorOutcome, attackOutcomeText, mayReadTargetAC, attackCheck, attackD20Face, attackPreviewText, prepareCombatAttack, attackTargetContext, combatOutcomesReady, damageChoiceForSave, damageFormulaForRoll, damageNotation, damageRollPreview, hasCriticalDamage, isCriticalAttack, requestAttackControl, resolveAutomaticCombat, setupCombatLog } from "../combat-log.js";
import { combatRollAction, rollBubbleText, rollNotationLabel } from "../roll-presentation.js";
import { chatParts, concentrationBatchSize, parseDice, rollSpans, scoreDice } from "../dice.js";
import { activeConditions, applyConditionDamage, conditionCatalog, endConcentration, resolveHitDamageConditions, TOKEN_CONDITIONS } from "../conditions.js";
import { publicCombatRoll } from "../monster-rolls.js";
import { HIDE_MONSTER_ROLLS, REQUIRE_HIT_CONFIRM } from "../rules.js";
import { readTokenStats, TOKEN_STATS } from "../stats.js";

const disadvantage = {
  id: "hampered", instance: "h", source: "foe", remaining: 1,
  definition: { name: "Hampered", kind: "debuff", duration: 1, marker: "",
    attack: { mode: "disadvantage", flat: -2, dice: [{ sides: 6, count: 1, factor: -1 }] } },
};
const bless = { id: "bless", instance: "b", source: "cleric", remaining: 2, definition: conditionCatalog().bless };

test("a save suggests half damage on success and full damage on failure only when it has a DC", () => {
  const entry = { saveAbility: "dex", saveDC: 14 };
  assert.equal(damageChoiceForSave(entry, 13), "full");
  assert.equal(damageChoiceForSave(entry, 14), "half");
  assert.equal(damageChoiceForSave(entry, 20), "half");
  assert.equal(damageChoiceForSave(entry, undefined), undefined);
  assert.equal(damageChoiceForSave({ ...entry, saveDC: undefined }, 20), undefined);
  assert.equal(damageChoiceForSave({ ...entry, adjustment: "healing" }, 20), undefined);
  assert.equal(damageChoiceForSave({ ...entry, resolution: "automatic" }, 20), undefined);
});

const shieldGraphic = (targetId, spell = "shield", phase = "Loop") => ({
  id: "shield-" + spell,
  type: "IMAGE",
  layer: "ATTACHMENT",
  attachedTo: targetId,
  metadata: { "chat.overhead.shield.v1": true, "chat.overhead.shield.v1/spell": spell },
  image: { url: "https://jb2a-free.s3.eu-west-3.amazonaws.com/1st_Level/Shield/Shield_01_Regular_Blue_" + phase + "_400x400.webm" },
});

test("automatic attacks use base AC plus two while Shield is attached and clones do not stack", async () => {
  const target = { id: "target", metadata: { [TOKEN_STATS]: { details: { ac: 17 } } } };
  const other = shieldGraphic("other");
  let graphics = [other];
  const obr = { scene: { items: { getItems: async filter => graphics.filter(filter) } } };
  const attack = face => resolveAutomaticCombat(obr, {
    caster: { id: "caster" }, target, hitBonus: 0, compareArmor: true,
  }, () => (face - 0.5) / 20);
  assert.equal((await attack(17)).defense, "hit");
  graphics.push(shieldGraphic("target", "shield", "Intro"));
  const blocked = await attack(18);
  assert.equal(blocked.defense, "blocked");
  assert.deepEqual(blocked.attackRoll.targetACBreakdown, { base: 10, armor: 0, dex: 0, other: 7, effects: 2 });
  graphics.push(shieldGraphic("target", "clone"));
  assert.equal((await attack(19)).defense, "hit");
  graphics = [other];
  assert.equal((await attack(17)).defense, "hit");
  assert.equal(readTokenStats(target).details.ac, 17);
});

test("hit and miss labels include AC only when the viewer is allowed to read it", () => {
  const defender = { createdUserId: "owner" };
  assert.equal(mayReadTargetAC("PLAYER", "other", defender, false), true);
  assert.equal(mayReadTargetAC("PLAYER", "other", defender, true), false);
  assert.equal(mayReadTargetAC("PLAYER", "owner", defender, true), true);
  assert.equal(mayReadTargetAC("GM", "other", defender, true), true);
  assert.equal(attackOutcomeText({ attackRoll: { total: 13 } }, 14), "Miss vs. AC 14");
  assert.equal(attackOutcomeText({ attackRoll: { total: 14 } }, 14), "Hit vs. AC 14");
  assert.equal(attackOutcomeText({ hitConfirmed: false }, 14), "Miss vs. AC 14");
  assert.equal(attackOutcomeText({ hitConfirmed: true, hitConfirm: "automatic" }, 14), "Hit vs. AC 14");
  assert.equal(attackOutcomeText({ hitConfirmed: false }), "Miss");
  assert.equal(attackOutcomeText({ attackRoll: { total: 14 } }), "");
});
test("silent attacks classify failed attack totals against armor and Dexterity", async () => {
  const target = { id: "target", metadata: { [TOKEN_STATS]: { scores: { dex: 16 }, details: { ac: 17 } } } };
  assert.deepEqual([9, 10, 14, 15, 16, 17].map(n => armorOutcome(n, readTokenStats(target))),
    ["miss", "blocked", "blocked", "dodged", "dodged", "hit"]);
  target.metadata[TOKEN_STATS].armorClass = { base: 10, armor: 6, other: -2 };
  assert.equal(armorOutcome(17, readTokenStats(target)), "hit");
  target.metadata[TOKEN_STATS].scores.dex = 18;
  assert.equal(armorOutcome(17, readTokenStats(target)), "dodged");
  delete target.metadata[TOKEN_STATS].armorClass;
  target.metadata[TOKEN_STATS].scores.dex = 16;
  let damageCalls = 0;
  const resolved = await resolveAutomaticCombat({}, {
    caster: {}, target, hitBonus: 0, compareArmor: true, damageFormula: () => { damageCalls++; },
  }, () => 0.75);
  assert.equal(resolved.attackRoll.total, 16);
  assert.equal(resolved.defense, "dodged");
  assert.equal(damageCalls, 0);
});

test("silent combat keeps critical damage and ignores saves and conditions", async () => {
  const target = { id: "target", metadata: {
    [TOKEN_CONDITIONS]: { active: [{ ...disadvantage, id: "concentrating" }] },
    [TOKEN_STATS]: { saves: { dex: 2 }, details: { ac: 25, spellDC: 25 } },
  } };
  const caster = { id: "caster", metadata: { [TOKEN_CONDITIONS]: { active: [disadvantage] } } };
  const damageFormula = () => ({ count: 1, sides: 6, modifier: 3, type: "fire" });
  const crit = await resolveAutomaticCombat({}, { caster, target, hitBonus: 0, damageFormula }, () => 0.99);
  assert.equal(crit.attackRoll.total, 20);
  assert.equal(crit.attackRoll.notation, "1d20+0");
  assert.equal(crit.damage.critical, true);
  assert.deepEqual(crit.damage.dice, [6, 6]);
  assert.equal(crit.damage.amount, 15);

  const result = await resolveAutomaticCombat({}, { caster, target, saveAbility: "dex", damageFormula, compareArmor: true }, () => 0.99);
  assert.equal(result.save, undefined);
  assert.equal(result.concentration, undefined);
  assert.equal(result.damage.amount, 9);
  assert.equal(result.damage.halved, undefined);
});

test("attack roll modes override active advantage or disadvantage without removing other modifiers", () => {
  const advantage = { ...disadvantage, id: "focused", instance: "a", definition: { ...disadvantage.definition,
    name: "Focused", kind: "buff", attack: { mode: "advantage" } } };
  const token = { metadata: { [TOKEN_CONDITIONS]: { active: [bless, disadvantage] } } };
  assert.equal(attackCheck(5, token).notation, "2d20kl1+1d4-1d6+3");
  assert.equal(attackCheck(5, token, "advantage").notation, "2d20kh1+1d4-1d6+3");
  token.metadata[TOKEN_CONDITIONS].active = [bless, advantage];
  assert.equal(attackCheck(5, token).notation, "2d20kh1+1d4+5");
  assert.equal(attackCheck(5, token, "disadvantage").notation, "2d20kl1+1d4+5");
  token.metadata[TOKEN_CONDITIONS].active.push(disadvantage);
  assert.equal(attackCheck(5, token).notation, "1d20+1d4-1d6+3");
  assert.equal(attackCheck(5, token, "advantage").notation, "2d20kh1+1d4-1d6+3");
});

test("the combat log shares the completed attack roll and the buffs used when it began", async context => {
  const original = globalThis.BroadcastChannel;
  const updates = [];
  const broadcasts = [];
  globalThis.BroadcastChannel = class {
    postMessage(update) { updates.push(update); }
  };
  context.after(() => { globalThis.BroadcastChannel = original; });
  const obr = {
    room: { id: "room", getMetadata: async () => ({}) },
    player: { id: "gm", getRole: async () => "GM", getConnectionId: async () => "gm" },
    party: { getPlayers: async () => [] },
    scene: { onReadyChange() {} },
    broadcast: { onMessage() {}, sendMessage: async (_topic, data) => broadcasts.push(data) },
  };
  const log = setupCombatLog(obr);
  const token = { name: "Scout", id: "scout", metadata: { [TOKEN_CONDITIONS]: { active: [
    bless,
    { id: "rage", instance: "r", source: "scout", remaining: 2, definition: conditionCatalog().rage },
  ] } } };
  const id = crypto.randomUUID();
  await log.record({ requestId: id, caster: token, skill: "spear", level: 0, hitBonus: 5 });
  const { notation, effects } = attackCheck(5, token, "disadvantage");
  assert.equal(notation, "2d20kl1+1d4+5");
  assert.deepEqual(effects, ["Roll override: disadvantage", "Bless: +1d4"]);
  const packet = { id, kind: "attack", mode: "disadvantage", tokenId: token.id, token, notation, chatId: "gm:roll", sender: "gm" };
  const wrong = { ...packet, tokenId: "other", chatId: "gm:other" };
  await log.acceptRoll({ ...wrong, phase: "pending" });
  await log.acceptRoll({ ...packet, phase: "pending" });
  assert.equal(updates.at(-1).entries[0].attackRoll, undefined);
  delete token.metadata[TOKEN_CONDITIONS];
  const roll = { notation, total: 20, detail: "2d20 → [17 dropped, 12]\n1d4 → [3]\n+5" };
  await log.acceptRoll({ ...packet, roll, phase: "resolved" });
  const result = { total: 20, notation, detail: roll.detail, effects,
    palette: { border: "#8b75b5", fill: "#fbf6ff", color: "#241d31" } };
  assert.deepEqual(updates.at(-1).entries[0].attackRoll, result);
  assert.deepEqual(broadcasts.at(-1).attackRoll, result);
  assert.equal(broadcasts.at(-1).chatId, packet.chatId);
  const before = broadcasts.length;
  await log.acceptRoll({ ...packet, roll, phase: "resolved" });
  assert.equal(broadcasts.length, before);
});

test("natural 20 uses the kept attack die and applies critical or normal damage on request", async context => {
  const original = globalThis.BroadcastChannel;
  const updates = [];
  const broadcasts = [];
  globalThis.BroadcastChannel = class {
    postMessage(update) { updates.push(update); }
  };
  context.after(() => { globalThis.BroadcastChannel = original; });
  const defender = { id: "defender", name: "Defender", metadata: { [TOKEN_CONDITIONS]: { active: [
    { id: "paralyzed", instance: "paralyzed", source: "source", remaining: 1, definition: conditionCatalog().paralyzed },
  ] } } };
  const obr = {
    room: { id: "room", getMetadata: async () => ({}) },
    player: { id: "gm", getRole: async () => "GM", getConnectionId: async () => "gm" },
    party: { getPlayers: async () => [] },
    scene: {
      onReadyChange() {},
      isReady: async () => true,
      items: {
        getItems: async () => [defender],
        getItemBounds: async ([id]) => ({ center: { x: id === defender.id ? 100 : 0, y: 0 } }),
      },
      grid: { getScale: async () => ({ parsed: { multiplier: 5, unit: "ft" } }), getDistance: async () => 1 },
    },
    broadcast: { onMessage() {}, sendMessage: async (_topic, data) => broadcasts.push(data) },
  };
  const log = setupCombatLog(obr);
  const token = { name: "Scout", id: "scout", metadata: {} };
  const damageFormula = { count: 2, sides: 6, type: "slashing", modifier: 2,
    bonus: [{ count: 1, sides: 4, type: "psychic", modifier: 0 }] };
  const palette = { fill: "#aabbcc", border: "#112233", color: "#000000" };
  const entryFor = id => updates.at(-1).entries.find(entry => entry.id === id);
  const rolled = (notation, faces) => ({ notation, ...scoreDice(parseDice(notation), () => faces.shift()) });

  async function attack(mode, faces, { privateRoll = false, totalOnly = false, targeted = false } = {}) {
    const id = crypto.randomUUID();
    await log.record({ requestId: id, caster: token, skill: "spear", hitBonus: 5, damageFormula, hits: targeted ? [defender] : [] });
    const notation = attackCheck(5, token, mode, targeted ? { target: defender, withinFiveFeet: true } : {}).notation;
    const packet = { id, kind: "attack", tokenId: token.id, token, mode, notation, sender: "gm",
      appearance: palette, chatId: "gm:" + id, privateRoll };
    await log.acceptRoll({ ...packet, phase: "pending" });
    const { breakdown, ...result } = rolled(notation, faces);
    const roll = totalOnly ? result : { ...result, breakdown };
    await log.acceptRoll({ ...packet, appearance: {}, phase: "resolved", roll });
    return id;
  }

  const dropped = await attack("disadvantage", [20, 15]);
  assert.equal(entryFor(dropped).attackRoll.total, 20);
  assert.equal(entryFor(dropped).attackRoll.critical, undefined);
  assert.deepEqual(entryFor(dropped).attackRoll.palette, palette);

  const critical = await attack("advantage", [10, 20]);
  assert.equal(entryFor(critical).attackRoll.critical, true);
  assert.deepEqual(entryFor(critical).attackRoll.palette, palette);
  assert.deepEqual(broadcasts.at(-1).attackRoll.palette, palette);
  const normalOverride = await attack("normal", [20]);

  for (const [id, mode, notation, faces] of [
    [critical, "critical", "4d6+2d4+2", [2, 2, 2, 2, 1, 1]],
    [normalOverride, "normal", "2d6+1d4+2", [2, 2, 1]],
  ]) {
    const formula = damageFormulaForRoll(entryFor(id), mode);
    assert.equal(damageNotation(formula), notation);
    const packet = { id, kind: "damage", tokenId: token.id, token, mode, notation, sender: "gm", chatId: "gm:damage-" + id };
    await log.acceptRoll({ ...packet, phase: "pending" });
    await log.acceptRoll({ ...packet, phase: "resolved", roll: rolled(notation, faces) });
  }
  assert.deepEqual(entryFor(critical).damage.components.map(({ amount, type }) => [amount, type]), [[10, "slashing"], [2, "psychic"]]);
  assert.deepEqual(entryFor(normalOverride).damage.components.map(({ amount, type }) => [amount, type]), [[6, "slashing"], [1, "psychic"]]);
  assert.deepEqual(entryFor(critical).damage.criticalPalette, palette);
  assert.equal(entryFor(normalOverride).damage.criticalPalette, undefined);
  assert.deepEqual(broadcasts.find(event => event.id === critical && event.damage).damage.criticalPalette, palette);

  const totalOnly = await attack("advantage", [9, 20], { totalOnly: true });
  assert.deepEqual(entryFor(totalOnly).attackRoll.palette, palette);
  assert.equal(damageFormulaForRoll(entryFor(totalOnly), "critical"), undefined);
  const totalOf20 = await attack("disadvantage", [15, 20], { totalOnly: true });
  assert.equal(entryFor(totalOf20).attackRoll.critical, undefined);

  const hidden = await attack("normal", [20], { privateRoll: true });
  assert.equal(entryFor(hidden).attackRoll.critical, true);
  assert.deepEqual(broadcasts.at(-1).attackRoll, { total: 25 });
  assert.equal(damageFormulaForRoll(entryFor(dropped), "critical"), undefined);
  const conditionCrit = await attack("normal", [10, 15], { targeted: true });
  assert.equal(entryFor(conditionCrit).attackRoll.total, 20);
  assert.equal(entryFor(conditionCrit).attackRoll.critical, undefined);
  assert.equal(entryFor(conditionCrit).attackRoll.criticalOnHit, true);
  assert.equal(damageNotation(damageFormulaForRoll(entryFor(conditionCrit), "critical")), "4d6+2d4+2");
});

test("a doubled combat roll can exceed the usual chat dice limit and retain its breakdown", () => {
  const notation = "160d6+2";
  assert.throws(() => parseDice(notation), /up to 100 dice/);
  const result = scoreDice(parseDice(notation, true), () => 1);
  assert.equal(result.total, 162);
  assert.deepEqual(chatParts("/r " + notation, [result], true)[0].breakdown, result.breakdown);
  assert.equal(chatParts("/r " + notation, [result])[0].breakdown, undefined);
});

test("the host confirms hits, authorizes resets, and reports concentration saves on the same attack", async context => {
  const original = globalThis.BroadcastChannel;
  let entries = [], receive, mode, hideArmor = false;
  const broadcasts = [];
  globalThis.BroadcastChannel = class {
    postMessage(update) { entries = update.entries; }
  };
  context.after(() => { globalThis.BroadcastChannel = original; });
  const attacker = { id: "attacker", name: "Scout", type: "IMAGE", layer: "CHARACTER",
    visible: true, createdUserId: "owner", metadata: {} };
  const defender = { id: "defender", name: "Guard", type: "IMAGE", layer: "CHARACTER", visible: true, metadata: {
    [TOKEN_STATS]: { details: { ac: 17 } },
    [TOKEN_CONDITIONS]: { active: [bless, {
      id: "concentrating", instance: "concentration", source: "defender", remaining: 2,
      castId: "bless-cast", spell: "bless",
      definition: conditionCatalog().concentrating,
    }] },
  } };
  const automaticResult = await resolveAutomaticCombat({}, {
    caster: attacker, target: defender, compareArmor: true,
  }, () => 0.5);
  assert.equal(automaticResult.concentration, undefined);
  const tokens = new Map([attacker, defender].map(token => [token.id, token]));
  const obr = {
    room: { id: "room", getMetadata: async () => ({ [REQUIRE_HIT_CONFIRM]: mode, [HIDE_MONSTER_ROLLS]: hideArmor }),
      getPermissions: async () => ["CHARACTER_UPDATE", "CHARACTER_OWNER_ONLY"] },
    player: { id: "gm", getRole: async () => "GM", getConnectionId: async () => "gm" },
    party: { getPlayers: async () => ["owner", "other"].map(id => ({ id, role: "PLAYER", connectionId: id })) },
    scene: { onReadyChange() {}, isReady: async () => true, items: {
      getItems: async ids => typeof ids === "function" ? [...tokens.values()].filter(ids)
        : ids ? ids.map(id => tokens.get(id)) : [...tokens.values()],
      updateItems: async (ids, update) => update(ids.map(id => tokens.get(id))),
    } },
    broadcast: { onMessage(_topic, fn) { receive = fn; }, sendMessage: async (_topic, data) => broadcasts.push(data) },
  };
  const log = setupCombatLog(obr);
  const find = id => entries.find(entry => entry.id === id);
  async function cast(setting) {
    mode = setting;
    const id = crypto.randomUUID();
    await log.record({ requestId: id, caster: attacker, skill: "spear", attack: true, hits: [defender],
      hitBonus: 5, damageFormula: { count: 1, sides: 6, type: "piercing", modifier: 0 },
      definition: { name: "Spear", saveAbility: "str" } });
    return id;
  }
  const result = (notation, ...faces) => ({ notation, ...scoreDice(parseDice(notation), () => faces.shift()) });
  async function attack(id, face) {
    const notation = "1d20+5";
    const packet = { id, kind: "attack", tokenId: attacker.id, token: attacker, notation, sender: "owner", chatId: crypto.randomUUID() };
    await log.acceptRoll({ ...packet, phase: "pending" });
    await log.acceptRoll({ ...packet, phase: "resolved", roll: result(notation, face) });
    return packet;
  }
  async function control(id, action, connectionId) {
    await requestAttackControl(obr, find(id), action);
    const data = broadcasts.at(-1);
    await receive({ connectionId, data });
    return data;
  }

  const never = await cast("never");
  assert.equal(combatOutcomesReady(find(never)), true);
  const always = await cast("always");
  assert.equal(combatOutcomesReady(find(always)), false);
  const initial = await attack(always, 18);
  assert.equal(combatOutcomesReady(find(always)), false);
  await control(always, "confirm", "owner");
  assert.equal(combatOutcomesReady(find(always)), false);
  await control(always, "confirm", "gm");
  assert.equal(combatOutcomesReady(find(always)), true);

  const notation = "2d20kh1+0";
  await log.acceptRoll({ id: always, kind: "concentration", token: defender, tokenId: defender.id, saveAbility: "con",
    expectedNotation: notation, notation, phase: "resolved", chatId: "gm:concentration", sender: "gm",
    roll: result(notation, 4, 17) });
  assert.equal(find(always).concentrationSaves[defender.id], 17);
  assert.equal(find(always).saves, undefined);

  await control(always, "reset", "other");
  assert.equal(find(always).attackRoll.total, 23);
  await control(always, "reset", "owner");
  assert.equal(find(always).attackRoll.total, 23);
  const undo = await control(always, "reset", "gm");
  assert.equal(find(always).attackRoll, undefined);
  assert.equal(find(always).concentrationSaves[defender.id], 17);
  assert.equal(combatOutcomesReady(find(always)), false);
  await log.acceptRoll({ ...initial, phase: "resolved", roll: result(initial.notation, 18) });
  assert.equal(find(always).attackRoll, undefined);
  await attack(always, 14);
  await receive({ connectionId: "gm", data: undo });
  assert.equal(find(always).attackRoll.total, 19);

  const missile = crypto.randomUUID();
  await log.record({ requestId: missile, caster: attacker, skill: "missile",
    attack: true, hits: [defender], dartCount: 3 });
  assert.equal(find(missile).hits[0].concentrationCount, 3);
  const packet = { id: missile, kind: "concentration", token: defender, tokenId: defender.id,
    saveAbility: "con", expectedNotation: notation, notation, phase: "resolved", chatId: "gm:dart-save", sender: "gm" };
  await log.acceptRoll({ ...packet, roll: result(notation, 4, 17) });
  await log.acceptRoll({ ...packet, concentrationIndex: 3, roll: result(notation, 4, 17) });
  assert.equal(find(missile).concentrationSaves, undefined);
  await log.acceptRoll({ ...packet, concentrationIndex: 1, roll: result(notation, 4, 17) });
  log.acceptPublicSave({ id: missile, tokenId: defender.id, ability: "con", total: 12,
    concentration: true, concentrationIndex: 0 });
  assert.deepEqual(find(missile).concentrationSaves[defender.id], [12, 17, null]);
  assert.deepEqual(broadcasts.at(-1).save, { tokenId: defender.id, total: 17, concentration: true, concentrationIndex: 1 });
  await log.acceptRoll({ ...packet, concentrationIndex: 2, roll: result(notation, 4, 7) });
  assert.deepEqual(find(missile).concentrationSaves[defender.id], [12, 17, 7]);
  const rolls = [result(notation, 10, 12), result(notation, 16, 1), result(notation, 3, 5)];
  await log.acceptRoll({ ...packet, concentrationCount: 3, rolls: rolls.slice(0, 2) });
  assert.deepEqual(find(missile).concentrationSaves[defender.id], [12, 17, 7]);
  await log.acceptRoll({ ...packet, concentrationCount: 3, rolls });
  assert.deepEqual(find(missile).concentrationSaves[defender.id], [12, 16, 5]);
  assert.deepEqual(broadcasts.at(-1).save, { tokenId: defender.id, concentration: true, totals: [12, 16, 5] });
  const publicBatch = { id: missile, tokenId: defender.id, ability: "con", concentration: true, concentrationCount: 3 };
  log.acceptPublicSave({ ...publicBatch, totals: [12, 2] });
  assert.deepEqual(find(missile).concentrationSaves[defender.id], [12, 16, 5]);
  log.acceptPublicSave({ ...publicBatch, totals: [20, 10, 15] });
  assert.deepEqual(find(missile).concentrationSaves[defender.id], [20, 10, 15]);

  const automatic = await cast("automatic");
  await attack(automatic, 11);
  assert.equal(find(automatic).hitConfirmed, false);
  assert.equal(combatOutcomesReady(find(automatic)), false);
  await control(automatic, "reset", "gm");
  await attack(automatic, 12);
  assert.equal(find(automatic).attackRoll.total, 17);
  assert.equal(combatOutcomesReady(find(automatic)), true);
  assert.equal(broadcasts.at(-1).attackRoll.targetAC, 17);
  assert.deepEqual(broadcasts.at(-1).attackRoll.targetACBreakdown, { base: 10, armor: 0, dex: 0, other: 7, effects: 0 });
  hideArmor = true;

  const activeShield = shieldGraphic(defender.id);
  tokens.set(activeShield.id, activeShield);
  await control(automatic, "reset", "gm");
  await attack(automatic, 13);
  assert.equal(find(automatic).attackRoll.total, 18);
  assert.equal(find(automatic).attackRoll.targetAC, 19);
  assert.equal(find(automatic).hitConfirmed, false);
  assert.equal(broadcasts.at(-1).attackRoll.targetAC, undefined);
  assert.equal(broadcasts.at(-1).attackRoll.targetACBreakdown, undefined);
  assert.equal(find(automatic).attackRoll.targetACBreakdown.effects, 2);
  await control(automatic, "reset", "gm");
  await attack(automatic, 14);
  assert.equal(find(automatic).hitConfirmed, true);
  tokens.delete(activeShield.id);
  await control(automatic, "reset", "gm");
  await attack(automatic, 12);
  assert.equal(find(automatic).hitConfirmed, true);
  await endConcentration(obr, defender.id);
  assert.deepEqual(activeConditions(defender).map(({ id }) => id), ["bless"]);
});

test("attack bubbles show the action, its bonus, and the roll total", () => {
  const combatRoll = { kind: "attack", action: "  maul  " };
  assert.equal(rollBubbleText({ notation: "1d20+7", total: 19 }, { combatRoll }), "maul (+7): 19");
  assert.equal(rollBubbleText({ notation: "2d20kh1+1d4+7", total: 22 }, { combatRoll }), "maul (+1d4+7): 22");
});

test("damage bubbles show the attack name and total for ordinary and critical damage", () => {
  const combatRoll = { kind: "damage", action: "dagger" };
  assert.equal(rollBubbleText({ notation: "1d4+4", total: 8 }, { combatRoll }), "dagger (dmg): 8");
  assert.equal(rollBubbleText({ notation: "1d4+4", total: 11 },
    { combatRoll: { ...combatRoll, mode: "critical" } }), "dagger (dmg): 11");
});

test("to-hit and damage chat labels include the action and preserve the notation", () => {
  const action = "  maul  ";
  assert.equal(rollNotationLabel("1d20+0", combatRollAction({ kind: "attack", action })), "maul (1d20+0)");
  assert.equal(rollNotationLabel("2d6+1", combatRollAction({ kind: "damage", action })), "maul (2d6+1)");
  assert.equal(rollNotationLabel("1d20+2", combatRollAction({ kind: "save", action })), "1d20+2");
  assert.equal(rollNotationLabel("1d20", combatRollAction()), "1d20");
});

test("only the recorded kept d20 determines the crit, even when bonus dice roll their maximum", () => {
  const critical = { notation: "2d20kh1+1d4+7", total: 28, breakdown: [20, "~8", 1, 7] };
  assert.equal(attackD20Face(critical), 20);
  assert.equal(isCriticalAttack(critical), true);
  const highBonus = { notation: "1d20+1d4+7", total: 30, breakdown: [19, 4, 7] };
  assert.equal(attackD20Face(highBonus), 19);
  assert.equal(isCriticalAttack(highBonus), false);
  assert.equal(isCriticalAttack({ notation: "2d20kl1+7", total: 22, breakdown: ["~20", 15, 7] }), false);
  assert.equal(isCriticalAttack({ notation: "1d20+7", total: 27, critical: true }), false);
  assert.equal(isCriticalAttack({ notation: "1d20+20", total: 20, breakdown: [20] }), false);
  assert.equal(isCriticalAttack({ notation: "1d20+7", total: 20, breakdown: [13, 7] }), false);
  assert.equal(isCriticalAttack({ total: 20 }), false);
});

test("ordinary and combat rolls use the native tray, with doubled dice for critical damage only", async context => {
  const hook = registerHooks({
    resolve(specifier, { parentURL, ...options }, next) {
      if (parentURL?.endsWith("/roll-resolution.js") && specifier.startsWith("./native-dice.js")) {
        return { url: "data:text/javascript,export async function rollWithNativeDice(spans, critical) { return { spans, critical }; }",
          shortCircuit: true };
      }
      return next(specifier, { parentURL, ...options });
    },
  });
  context.after(() => hook.deregister());
  const { resolveRoll } = await import("../roll-resolution.js");
  for (const [combatRoll, notation, critical] of [
    [undefined, "1d20+5", false],
    [{ kind: "attack" }, "2d20kh1+1d4+5", false],
    [{ kind: "damage", mode: "critical" }, "2d6+5", true],
  ]) {
    const spans = [{ notation }];
    assert.deepEqual(await resolveRoll({ combatRoll }, spans), { spans, critical, rollPhase: "resolved" });
  }
  const combatRoll = { kind: "concentration", concentrationCount: 3 };
  const count = concentrationBatchSize(combatRoll);
  const speech = "/r 2d20kh1+1d4+2";
  const spans = rollSpans(speech, count);
  const tray = await resolveRoll({ combatRoll }, spans);
  assert.equal(tray.spans.length, 3);
  assert.ok(tray.spans.every(({ notation }) => notation === "2d20kh1+1d4+2"));
  const faces = [4, 17, 2, 9, 2, 3, 1, 11, 4];
  const rolls = spans.map(({ notation }) => scoreDice(parseDice(notation), () => faces.shift()));
  assert.deepEqual(chatParts(speech, rolls, false, count).filter(part => typeof part === "object").map(part => part.total),
    [21, 14, 17]);
});

test("incoming condition modifiers and Reckless use the target, distance and attack ability", async () => {
  const state = (id, ...effects) => ({ id, metadata: { [TOKEN_CONDITIONS]: { active: effects.map(effect => ({
    id: effect, instance: effect, remaining: 1, source: id, definition: conditionCatalog()[effect],
  })) } } });
  const attacker = state("attacker", "reckless");
  const target = state("target", "prone");
  const entry = { hits: [{ id: "target" }], attackAbility: "str" };
  let gridCells = 1;
  const obr = { scene: {
    items: { getItems: async () => [target], getItemBounds: async id => ({ center: { x: id[0] === "target" ? 100 : 0, y: 0 } }) },
    grid: { getDistance: async () => gridCells, getScale: async () => ({ parsed: { multiplier: 5, unit: "ft" } }) },
  } };
  const near = await attackTargetContext(obr, entry, attacker);
  assert.equal(attackCheck(7, attacker, "normal", near).notation, "2d20kh1+7");
  gridCells = 2;
  const far = await attackTargetContext(obr, entry, attacker);
  assert.equal(attackCheck(7, attacker, "normal", far).notation, "1d20+7");
  assert.equal(attackCheck(7, attacker, "normal", { ...far, ability: "dex" }).notation, "2d20kl1+7");
  assert.equal(attackCheck(7, attacker, "normal", { ability: "dex" }).notation, "1d20+7");
  assert.equal(attackCheck(7, attacker, "normal", { target: attacker }).notation, "2d20kh1+7");

  for (const condition of ["paralyzed", "unconscious"]) {
    const target = state("target", condition);
    assert.equal(attackCheck(7, attacker, "normal", { target, withinFiveFeet: true }).criticalOnHit, true);
    assert.equal(attackCheck(7, attacker, "normal", { target, withinFiveFeet: false }).criticalOnHit, undefined);
  }
  const roll = { notation: "1d20+7", total: 18, breakdown: [11, 7], criticalOnHit: true };
  assert.equal(isCriticalAttack(roll), false);
  assert.equal(hasCriticalDamage(roll), true);
  assert.equal(damageNotation(damageFormulaForRoll({ attackRoll: roll,
    damageFormula: { count: 1, sides: 6, modifier: 2, type: "slashing" } }, "critical")), "2d6+2");
  const conflicted = state("one", "blinded", "reckless");
  assert.equal(attackCheck(7, conflicted, "normal", { ...near, ability: "str" }).notation, "1d20+7");
});

test("Roll to hit previews show the exact dice and both opposing condition sources", async () => {
  const actor = (...conditions) => ({ id: "attacker", metadata: { [TOKEN_CONDITIONS]: { active: conditions.map(id => ({
    id, instance: id, remaining: 1, source: "attacker", definition: conditionCatalog()[id],
  })) } } });
  const entry = { hitBonus: 4, attackAbility: "str", hits: [] };
  assert.equal(attackPreviewText(await prepareCombatAttack({}, entry, actor("blinded"))),
    "2d20kl1+4\nDisadvantage: Blinded");
  assert.equal(attackPreviewText(await prepareCombatAttack({}, entry, actor("prone", "reckless"))),
    "1d20+4\nDisadvantage: Prone\nAdvantage: Reckless");
  const preview = attackPreviewText(await prepareCombatAttack({}, entry, actor("bless")));
  assert.equal(preview, "1d20+1d4+4\nModifier: Bless (+1d4)");
  await assert.rejects(prepareCombatAttack({}, entry, actor("incapacitated")), /prevents this token from attacking/);
});

test("roll previews show resolved INC penalties and preserve consumed damage bonuses", async () => {
  const rust = { id: "rust", instance: "rust-1", remaining: 1, source: "foe", stacks: 2,
    definition: { name: "Rusted Weapon", kind: "debuff", duration: 0, marker: "",
      attack: { inc: -1 }, damage: { inc: -1, scope: "weapon" } } };
  const fire = { id: "fire", instance: "fire-1", remaining: 1, source: "caster",
    definition: { name: "Flame Weapon", kind: "buff", duration: 1, marker: "",
      damage: { type: "fire", scope: "weapon", consume: true, dice: [{ count: 1, sides: 4, factor: 1 }] } } };
  const token = { id: "attacker", metadata: { [TOKEN_CONDITIONS]: { active: [
    rust, { ...rust, instance: "rust-2", stacks: 1 }, fire,
  ] } } };
  assert.equal(attackPreviewText(attackCheck(5, token)), "1d20+2\nModifier: Rusted Weapon (-3)");
  const obr = { scene: { items: { getItems: async () => [token], updateItems: async (_, edit) => edit([token]) } } };
  const normal = { count: 1, sides: 8, type: "slashing", modifier: 4 };
  const damageFormula = applyConditionDamage(normal, await resolveHitDamageConditions(obr, token.id, { weapon: "weapon" }, () => true));
  assert.ok(!activeConditions(token).some(entry => entry.id === fire.id));
  assert.deepEqual(damageRollPreview({ damageFormula }, "normal"), {
    notation: "1d8 + 1 slashing + 1d4 fire",
    effects: ["Rusted Weapon: -3", "Flame Weapon: +1d4 fire"],
  });
  assert.deepEqual(damageRollPreview({ damageFormula, attackRoll: { notation: "1d20", breakdown: [20] } }, "critical"), {
    notation: "2d8 + 1 slashing + 2d4 fire",
    effects: ["Rusted Weapon: -3", "Flame Weapon: +2d4 fire"],
  });
  const paralyzed = { ...rust, definition: conditionCatalog().paralyzed };
  const target = { metadata: { [TOKEN_CONDITIONS]: { active: [paralyzed] } } };
  const attackRoll = attackCheck(5, token, "normal", { target, withinFiveFeet: true });
  assert.ok(damageRollPreview({ damageFormula, attackRoll }, "critical").effects.includes(
    "Paralyzed (target): critical damage if the attack hits"));
  assert.deepEqual(damageRollPreview(publicCombatRoll({ damageFormula }), "normal"), { notation: "", effects: [] });
});
