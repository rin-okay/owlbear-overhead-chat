import { activeHotbarEffects } from "../hotbar-effects.js";
import { combatDamage, damageFromRoll, damageNotation, formatCombatDamage } from "../combat-log.js";
import assert from "node:assert/strict";
import test from "node:test";
import {
  abilityCheckAdjustment, activeConditions, activateCondition, attackBlockingCondition, applyConditionDamage, applyManualConditions, applySpellCondition, conditionAdjustment, conditionCatalog, conditionChatChanges, CONDITION_ANIMATION,
  conditionGrants, d20Notation, decrementCondition, grantCondition, linkedSpellCondition, resolveHitDamageConditions,
  manualConditionChoices, normalizeCondition, parseConditionDice, removeActiveCondition, saveCondition, saveSpellCondition, toggleGrantedCondition, TOKEN_CONDITIONS,
  combatConditionActive, conditionTiming, clearEndedConcentration, endConcentration, setCombatCondition, setEntangleRestraint, startConcentration,
  changeConditionStacks, formatConditionModifier, parseConditionModifier,
} from "../conditions.js";
import { rollAttackDamage } from "../combat-catalog.js";
import { parseDice, scoreDice } from "../dice.js";
import { rollAdjustedMagicMissile, validMagicMissileDamage } from "../spell-damage.js";
import { abilitySaveModifier, readTokenStats, TOKEN_STATS } from "../stats.js";
import { tokenProfile } from "../token-profile.js";
import { applyChronicle, readChronicle } from "../chronicle-import.js";
import { importToken, tokenSnapshot } from "../assignment-backup.js";
import { conditionOfferDetails } from "../roll-offers.js";
import { defaults, step, updateTimers } from "../encounter.js";

function fixture() {
  const token = { id: "token", name: "fighter", visible: true, type: "IMAGE", layer: "CHARACTER", createdUserId: "owner", metadata: {} };
  const metadata = {};
  let role = "GM";
  const obr = {
    player: { id: "gm", getRole: async () => role },
    room: { getMetadata: async () => metadata, setMetadata: async (patch) => Object.assign(metadata, patch),
      getPermissions: async () => ["CHARACTER_UPDATE", "CHARACTER_OWNER_ONLY"] },
    scene: { isReady: async () => true, items: { getItems: async (ids) => ids.includes(token.id) ? [token] : [],
      updateItems: async (ids, update) => update(ids.includes(token.id) ? [token] : []) } },
  };
  return { obr, token, metadata, player(id = "owner") { role = "PLAYER"; obr.player.id = id; } };
}

test("token owners can apply regular conditions and granted effects as one duration batch", async () => {
  const { obr, token, player } = fixture();
  await grantCondition(obr, token.id, "rage", { damage: { flat: 5 } });
  const choices = () => manualConditionChoices(token, conditionCatalog()).map(({ id }) => id);
  assert.deepEqual(choices(), ["blinded", "concentrating", "flanking", "incapacitated", "paralyzed", "prone", "rage", "restrained", "unconscious"]);
  player();
  await assert.rejects(applyManualConditions(obr, token.id, ["prone", "reckless"], 3), /does not have access/);
  assert.deepEqual(activeConditions(token), []);
  const active = await applyManualConditions(obr, token.id, ["prone", "rage"], 3);
  assert.deepEqual(active.map(({ id, remaining }) => [id, remaining]), [["prone", 3], ["rage", 3]]);
  assert.deepEqual(active.map(conditionTiming), ["end", "end"]);
  assert.equal(active[1].definition.damage.flat, 5);
  assert.deepEqual(activeConditions(token), active);
  const stacked = await applyManualConditions(obr, token.id, ["prone"], 99);
  assert.equal(stacked.at(-1).remaining, 99);
  assert.equal(activeConditions(token)[0].remaining, 3);
  player("someone-else");
  await assert.rejects(removeActiveCondition(obr, token.id, active[0].instance), /token you own/);
  player();
  assert.deepEqual(await removeActiveCondition(obr, token.id, active[0].instance), [active[1], stacked.at(-1)]);
  assert.deepEqual(activeConditions(token), [active[1], stacked.at(-1)]);
});

test("effects enabled for all tokens can be applied without a grant by the owner", async () => {
  const { obr, token, metadata, player } = fixture();
  const id = "condition-exposed";
  const definition = { name: "Exposed", kind: "debuff", duration: 0, marker: "", availableToAll: true };
  const choices = () => manualConditionChoices(token, conditionCatalog(metadata));
  await saveCondition(obr, id, definition);
  assert.ok(choices().some(choice => choice.id === id));
  assert.deepEqual(conditionGrants(token, conditionCatalog(metadata)), []);
  player("someone-else");
  await assert.rejects(applyManualConditions(obr, token.id, [id]), /token you own/);
  player();
  const [active] = await applyManualConditions(obr, token.id, [id]);
  assert.equal(conditionTiming(active), "manual");
  assert.deepEqual(conditionGrants(token, conditionCatalog(metadata)), []);

  obr.player.getRole = async () => "GM";
  await saveCondition(obr, id, { ...definition, availableToAll: false });
  assert.ok(!choices().some(choice => choice.id === id));
  assert.deepEqual(activeConditions(token), [active]);
  player();
  await assert.rejects(applyManualConditions(obr, token.id, [id]), /does not have access/);
  await removeActiveCondition(obr, token.id, active.instance);
  assert.deepEqual(activeConditions(token), []);
});

test("zero-duration custom buffs and debuffs survive turns until removed", async () => {
  const { obr, token, metadata, player } = fixture();
  const buff = "condition-steadfast";
  const debuff = "condition-hampered";
  await saveCondition(obr, buff, { name: "Steadfast", kind: "buff", duration: 0, marker: "", attack: { flat: 2 } });
  await saveCondition(obr, debuff, { name: "Hampered", kind: "debuff", duration: 0, marker: "", attack: { flat: -1 } });
  await grantCondition(obr, token.id, buff);
  await grantCondition(obr, token.id, debuff);
  assert.equal(conditionCatalog(metadata)[buff].duration, 0);
  player();
  await activateCondition(obr, token.id, buff);
  await applyManualConditions(obr, token.id, [debuff]);
  await applyManualConditions(obr, token.id, ["prone"], 1);
  const state = { active: true, ids: [token.id], rolls: { [token.id]: 10 }, turn: token.id, round: 1, history: [] };
  for (let turn = 0; turn < 3; turn++) {
    const { changes, notices } = step(state, [token], 1, defaults);
    assert.deepEqual(changes.map(({ expired }) => expired.id), turn === 0 ? ["prone"] : []);
    assert.deepEqual(notices, []);
    updateTimers(token, changes, false);
  }
  const [activeBuff, activeDebuff] = activeConditions(token);
  assert.deepEqual(activeConditions(token).map(entry => [entry.id, conditionTiming(entry)]), [[buff, "manual"], [debuff, "manual"]]);
  assert.equal(conditionAdjustment(token, "attack").flat, 1);
  await removeActiveCondition(obr, token.id, activeBuff.instance);
  assert.equal(conditionAdjustment(token, "attack").flat, -1);
  await removeActiveCondition(obr, token.id, activeDebuff.instance);
  assert.deepEqual(activeConditions(token), []);
});

test("INC scales only the marked modifier across independently timed stacks", async () => {
  const { obr, token, player } = fixture();
  const id = "condition-rusted-weapon";
  const damage = { ...parseConditionModifier("−INC"), scope: "weapon" };
  const attack = { ...parseConditionModifier("2 + INC"), dice: parseConditionDice("1d4") };
  const dex = parseConditionModifier("-INC");
  assert.equal(formatConditionModifier(damage), "-INC");
  assert.equal(formatConditionModifier(attack), "2+INC");
  assert.throws(() => parseConditionModifier("2 INC"), /whole modifier/);
  await saveCondition(obr, id, { name: "Rusted Weapon", kind: "debuff", duration: 3, marker: "", damage, attack, saves: { dex } });
  await grantCondition(obr, token.id, id);
  player();
  const weapon = { weapon: "weapon" };
  const penalty = () => conditionAdjustment(token, "damage", weapon).flat;
  await activateCondition(obr, token.id, id);
  const [first] = activeConditions(token);
  assert.equal(penalty(), -1);
  await changeConditionStacks(obr, token.id, first.instance, 1);
  assert.equal(penalty(), -2);
  await applyManualConditions(obr, token.id, [id], 1);
  const second = activeConditions(token).at(-1);
  assert.equal(penalty(), -3);
  assert.equal(conditionAdjustment(token, "damage").flat, 0);
  assert.equal(conditionAdjustment(token, "attack").flat, 5);
  assert.equal(conditionAdjustment(token, "attack").dice[0].count, 1);
  assert.equal(conditionAdjustment(token, "save", "dex").flat, -3);
  await decrementCondition(obr, token.id, second.instance);
  assert.equal(penalty(), -2);
  assert.equal(activeConditions(token)[0].remaining, 3);
  await changeConditionStacks(obr, token.id, first.instance, -1);
  assert.equal(penalty(), -1);
  await changeConditionStacks(obr, token.id, first.instance, -1);
  assert.equal(penalty(), 0);
  assert.deepEqual(activeConditions(token), []);
});

test("Flanking can be applied by the token owner and grants attack advantage until it ends", async () => {
  const { obr, token, player } = fixture();
  const [choice] = manualConditionChoices(token, conditionCatalog()).filter(({ id }) => id === "flanking");
  assert.equal(choice.definition.duration, 1);
  player();
  const [effect] = await applyManualConditions(obr, token.id, ["flanking"], 1);
  assert.equal(d20Notation(4, conditionAdjustment(token, "attack")), "2d20kh1+4");
  await decrementCondition(obr, token.id, effect.instance);
  assert.equal(d20Notation(4, conditionAdjustment(token, "attack")), "1d20+4");
});

test("condition notices follow real application and expiry, including removal and reapplication from combat", async () => {
  const { obr, token } = fixture();
  const before = () => [structuredClone(token)];
  const begun = before();
  await applyManualConditions(obr, token.id, ["restrained"], 2);
  const [start] = conditionChatChanges(begun, [token]);
  assert.equal(start.text, "fighter is restrained!");
  assert.deepEqual(conditionChatChanges(undefined, [token]), []);
  const tracked = before();
  const [active] = activeConditions(token);
  await decrementCondition(obr, token.id, active.instance);
  assert.deepEqual(conditionChatChanges(tracked, [token]), []);
  const expiring = before();
  await decrementCondition(obr, token.id, active.instance);
  assert.equal(conditionChatChanges(expiring, [token])[0].text, "fighter is no longer restrained!");
  assert.deepEqual(conditionChatChanges(expiring, [{ ...token, visible: false }]), []);

  const request = { tokenId: token.id, casterId: "caster", entryId: "entry", id: "restrained" };
  const idle = before();
  await setCombatCondition(obr, { ...request, apply: true });
  const [first] = conditionChatChanges(idle, [token]);
  const hit = before();
  await setCombatCondition(obr, { ...request, apply: false });
  assert.equal(conditionChatChanges(hit, [token])[0].text, "fighter is no longer restrained!");
  await setCombatCondition(obr, { ...request, apply: true });
  const [second] = conditionChatChanges(idle, [token]);
  assert.notEqual(first.id, second.id);
});

test("combat log effects apply and unapply only the instance owned by that entry", async () => {
  const { obr, token, player } = fixture();
  const request = { tokenId: token.id, casterId: "caster", entryId: "entry", id: "bless" };
  await setCombatCondition(obr, { ...request, apply: true });
  await setCombatCondition(obr, { ...request, apply: true });
  assert.equal(activeConditions(token).length, 1);
  assert.equal(combatConditionActive(token, "entry", "bless"), true);
  assert.equal(activeConditions(token)[0].remaining, 10);
  await setCombatCondition(obr, { ...request, entryId: "different", apply: false });
  assert.equal(combatConditionActive(token, "entry", "bless"), true);
  await setCombatCondition(obr, { ...request, entryId: "different", apply: true });
  assert.equal(activeConditions(token).length, 2);
  assert.equal(conditionAdjustment(token, "save", "dex").dice[0].count, 1);
  player("guest");
  await assert.rejects(() => setCombatCondition(obr, { ...request, apply: false }), /only manage/);
  player();
  await setCombatCondition(obr, { ...request, apply: false });
  assert.equal(combatConditionActive(token, "entry", "bless"), false);
  assert.equal(combatConditionActive(token, "different", "bless"), true);
});

test("token owners activate grants and expire the effect at zero; other players cannot decrement", async () => {
  const { obr, token, player, metadata } = fixture();
  const base = conditionCatalog(metadata)["sneak-attack"];
  assert.equal(base.marker, "generic.marker.simple.green.loop");
  await grantCondition(obr, token.id, "sneak-attack", { duration: 2, damage: { dice: parseConditionDice("4d6") } });
  assert.equal(conditionGrants(token, conditionCatalog(metadata))[0].definition.damage.dice[0].count, 4);
  assert.equal(base.damage.dice[0].count, 2);
  const activeSlot = () => activeHotbarEffects(token).get("sneak-attack");
  assert.equal(activeSlot(), undefined);
  player();
  await activateCondition(obr, token.id, "sneak-attack");
  assert.equal(activeSlot(), "buff");
  const [effect] = activeConditions(token);
  assert.equal(effect.remaining, 2);
  player("guest");
  await assert.rejects(() => decrementCondition(obr, token.id, effect.instance), /only manage/);
  player();
  await decrementCondition(obr, token.id, effect.instance);
  assert.equal(activeConditions(token)[0].remaining, 1);
  assert.equal(activeSlot(), "buff");
  await decrementCondition(obr, token.id, effect.instance);
  assert.deepEqual(activeConditions(token), []);
  assert.equal(activeSlot(), undefined);
  assert.equal(activeHotbarEffects().size, 0);
});

test("Bless is a linked effect, and later edits leave active rolls and durations intact", async () => {
  const { obr, token, metadata } = fixture();
  await applySpellCondition(obr, "bless", "caster", [token.id], 0, () => true);
  assert.equal(d20Notation(5, conditionAdjustment(token, "save", "dex")), "1d20+1d4+5");
  const def = { ...conditionCatalog(metadata).bless, name: "Greater Bless", duration: 4,
    attack: { flat: 2, dice: parseConditionDice("1d6") } };
  await saveCondition(obr, "condition-greater-bless", def);
  await saveSpellCondition(obr, "bless", "condition-greater-bless", "bless");
  assert.equal(linkedSpellCondition(metadata, "bless").definition.name, "Greater Bless");
  assert.equal(activeConditions(token)[0].remaining, 10);
  assert.equal(d20Notation(4, conditionAdjustment(token, "attack")), "1d20+1d4+4");
  await saveSpellCondition(obr, "shield", "condition-greater-bless", "caster");
  await applySpellCondition(obr, "shield", token.id, [], 0, () => true);
  assert.equal(activeConditions(token).find(entry => entry.spell === "shield").remaining, 4);
});

test("Concentrating has a timer only when a duration is set and can still be ended early", async () => {
  const { obr, token } = fixture();
  const cast = () => applySpellCondition(obr, "fire-bolt", token.id, [], 0, () => true);
  await saveSpellCondition(obr, "fire-bolt", "concentrating", "caster");
  await cast();
  assert.equal(conditionTiming(activeConditions(token)[0]), "manual");
  await saveSpellCondition(obr, "fire-bolt", "concentrating", "caster", () => true, 4);
  await cast();
  const [effect] = activeConditions(token);
  assert.equal(effect.remaining, 4);
  assert.equal(conditionTiming(effect), "end");
  await endConcentration(obr, token.id);
  assert.deepEqual(activeConditions(token), []);
});

test("Entangle restraint, Escape, and Bless are tied to their own concentration casts", async () => {
  const { obr, token } = fixture();
  const ally = { ...token, id: "ally", metadata: {} };
  const tokens = [token, ally];
  obr.scene.items.getItems = async query => tokens.filter(typeof query === "function" ? query : item => query.includes(item.id));
  obr.scene.items.updateItems = async (ids, change) => change(tokens.filter(item => ids.includes(item.id)));
  const current = () => true;
  await startConcentration(obr, token.id, "entangle", "first", current,
    { dc: 13, zone: { targets: [ally.id], escaped: [ally.id] } });
  await setEntangleRestraint(obr, ally.id, token.id, "first", true, current);
  const escape = { purpose: "entangle-escape", castId: "first" };
  const save = { purpose: "entangle-save", castId: "first" };
  assert.equal(conditionOfferDetails(escape, ally, token, "check", "str").dc, 13);
  assert.equal(conditionOfferDetails(save, ally, token, "save", "str").applied, true);
  assert.equal(conditionAdjustment(ally, "save", "dex").mode, "disadvantage");
  await setEntangleRestraint(obr, ally.id, token.id, "first", false, current);
  assert.equal(conditionOfferDetails(escape, ally, token, "check", "str"), undefined);
  assert.equal(conditionOfferDetails(save, ally, token, "save", "str").applied, false);
  await setEntangleRestraint(obr, ally.id, token.id, "first", true, current);
  await setEntangleRestraint(obr, ally.id, token.id, "first", true, current);
  assert.equal(conditionOfferDetails(escape, ally, token, "check", "str").dc, 13);
  assert.equal(conditionOfferDetails(save, ally, token, "save", "str").applied, true);
  await startConcentration(obr, token.id, "bless", "second", current);
  await assert.rejects(setEntangleRestraint(obr, ally.id, token.id, "first", true, current), /no longer affects/);
  await applySpellCondition(obr, "bless", token.id, [ally.id], 0, current, undefined, undefined, undefined, undefined, "second");
  await clearEndedConcentration(obr, ["first", "second"], current);
  assert.equal(activeConditions(ally)[0].id, "bless");
  await endConcentration(obr, token.id, current);
  await clearEndedConcentration(obr, ["second"], current);
  assert.deepEqual(activeConditions(ally), []);
});

test("advantage cancels disadvantage and penalties work in rolled and formula damage", () => {
  const { token } = fixture();
  const debuff = normalizeCondition({ name: "Hexed", kind: "debuff", duration: 2, marker: "",
    saves: { str: { mode: "disadvantage", dice: parseConditionDice("−1d4") } },
    damage: { flat: -1, dice: parseConditionDice("-1d6") } });
  token.metadata[TOKEN_CONDITIONS] = { active: [
    { id: "rage", instance: "a", source: "caster", remaining: 2, definition: conditionCatalog().rage },
    { id: "hexed", instance: "b", source: "caster", remaining: 2, definition: debuff },
  ] };
  const save = d20Notation(3, conditionAdjustment(token, "save", "str"));
  assert.equal(save, "1d20-1d4+3");
  assert.equal(scoreDice(parseDice(save), () => 2).total, 3);
  const formula = applyConditionDamage({ count: 1, sides: 8, type: "slashing", modifier: 1 },
    conditionAdjustment(token, "damage", { weapon: "weapon", ability: "str" }));
  assert.equal(damageNotation(formula), "1d8-1d6+2");
  assert.deepEqual(rollAttackDamage(formula, () => 0.5).dice, [5, -4]);
  assert.equal(rollAttackDamage(formula, () => 0.5).amount, 3);
  const dart = rollAdjustedMagicMissile(conditionAdjustment(token, "damage"), () => 0.5);
  assert.equal(validMagicMissileDamage(dart), true);
  assert.equal(dart.amount, 0);
});

test("Sneak Attack applies to all weapon hits and can be consumed or toggled off", async () => {
  const { obr, token } = fixture();
  await grantCondition(obr, token.id, "sneak-attack", {});
  await activateCondition(obr, token.id, "sneak-attack");
  assert.equal(conditionAdjustment(token, "damage", { weapon: "weapon" }).dice[0].count, 2);
  assert.deepEqual(conditionAdjustment(token, "damage", {}).dice, []);
  const bonus = conditionAdjustment(token, "damage", { weapon: "ranged-weapon" });
  assert.equal(bonus.dice[0].count, 2);
  const first = await resolveHitDamageConditions(obr, token.id, { weapon: "weapon" }, () => true);
  assert.equal(damageNotation(applyConditionDamage({ count: 1, sides: 8 }, first)), "1d8+2d6");
  assert.deepEqual((await resolveHitDamageConditions(obr, token.id, { weapon: "weapon" }, () => true)).dice, []);
  assert.deepEqual(activeConditions(token), []);
  assert.deepEqual(await toggleGrantedCondition(obr, token.id, "sneak-attack"), { active: true, name: "Sneak Attack" });
  assert.deepEqual(await toggleGrantedCondition(obr, token.id, "sneak-attack"), { active: false, name: "Sneak Attack" });
  assert.deepEqual(activeConditions(token), []);
  await assert.rejects(() => toggleGrantedCondition(obr, token.id, "rage"), /hasn’t granted/);
});

test("an explicitly configured finesse requirement survives reading the effect", async () => {
  const { obr, token } = fixture();
  await grantCondition(obr, token.id, "sneak-attack", {});
  await activateCondition(obr, token.id, "sneak-attack");
  token.metadata[TOKEN_CONDITIONS].active[0].definition.damage.scope = "finesse-ranged";
  const first = await resolveHitDamageConditions(obr, token.id, { weapon: "weapon" }, () => true);
  assert.equal(first.dice.length, 0);
  assert.equal(activeConditions(token).length, 1);
});

test("Chronicle save bonuses persist through token export and old tokens use ability modifiers", () => {
  const { token } = fixture();
  token.metadata[TOKEN_STATS] = { scores: { str: 14 } };
  assert.equal(abilitySaveModifier(readTokenStats(token), "str"), 2);
  const sheet = readChronicle(JSON.stringify({ System: "DND5E", 15: "5", 16: "-2", Action: [] }));
  const { stats } = applyChronicle({}, token, sheet, [], true);
  token.metadata[TOKEN_STATS] = stats;
  assert.equal(abilitySaveModifier(readTokenStats(token), "str"), 5);
  const saved = tokenSnapshot({}, token);
  assert.deepEqual(importToken({}, token.id, saved).stats.saves, { str: 5, dex: -2 });
});

test("the local marker is created once and removed when the effect reaches zero", async () => {
  const { obr, token } = fixture();
  const { setupConditionVisuals } = await import("../condition-visuals.js");
  let onChange;
  const markers = [];
  obr.scene.onReadyChange = () => {};
  obr.scene.items.onChange = handler => { onChange = handler; };
  obr.scene.items.getItems = async filter => [token].filter(filter);
  obr.scene.items.getItemBounds = async () => ({ center: { x: 20, y: 30 }, min: { x: -130, y: -120 }, max: { x: 170, y: 180 } });
  obr.scene.local = {
    getItems: async filter => markers.filter(filter),
    addItems: async items => markers.push(...items),
    deleteItems: async ids => { markers.splice(0, markers.length, ...markers.filter(item => !ids.includes(item.id))); },
  };
  function chainImage(image, grid) {
    const item = { id: crypto.randomUUID(), image, grid };
    const chain = { build: () => item };
    for (const key of ["position", "scale", "layer", "attachedTo", "locked", "disableHit", "visible", "metadata"]) {
      chain[key] = value => { item[key] = value; return chain; };
    }
    return chain;
  }
  const settled = () => new Promise(resolve => setImmediate(resolve));
  setupConditionVisuals(obr, chainImage);
  await grantCondition(obr, token.id, "rage", { duration: 1 });
  assert.deepEqual(tokenProfile(token).quickbar[0], { kind: "effect", effect: "rage" });
  await activateCondition(obr, token.id, "rage");
  const [rage] = activeConditions(token);
  markers.push({ id: "old", attachedTo: token.id, visible: true, grid: { dpi: 200 }, scale: { x: 2, y: 2 },
    metadata: { [CONDITION_ANIMATION]: rage.instance } });
  onChange([token]);
  await settled();
  assert.equal(markers.length, 1);
  assert.match(markers[0].image.url, /Red_600x600\.webm$/);
  assert.equal(markers[0].attachedTo, token.id);
  assert.notEqual(markers[0].id, "old");
  assert.equal(markers[0].grid.dpi, markers[0].image.width / 2);
  assert.deepEqual(markers[0].scale, { x: 1, y: 1 });
  assert.ok(markers[0].disableAttachmentBehavior.includes("SCALE"));
  await decrementCondition(obr, token.id, activeConditions(token)[0].instance);
  onChange([token]);
  await settled();
  assert.equal(markers.length, 0);
});

test("typed buff damage stays separate in automatic damage and combat-log rolls", () => {
  const def = conditionCatalog().rage;
  const damage = def.damage;
  const effects = [
    { ...def, name: "Infusion", damage: { ...damage, scope: "weapon", type: "fire", flat: 3,
      dice: [{ count: 1, sides: 6, factor: 1 }] } },
    { ...def, name: "Cold edge", damage: { ...damage, scope: "weapon", type: "cold", flat: 2 } },
    { ...def, name: "Focused strike", damage: { ...damage, scope: "weapon", type: "slashing", flat: 1 } },
    def,
  ];
  const token = { metadata: { [TOKEN_CONDITIONS]: { active: effects.map((definition, i) => ({
    definition, id: String(i), instance: String(i), source: "token", remaining: 2,
  })) } } };
  const attack = { count: 1, sides: 8, modifier: 1, type: "slashing" };
  const adjustment = conditionAdjustment(token, "damage", { weapon: "weapon", ability: "str" });
  const formula = applyConditionDamage(attack, adjustment);
  assert.equal(damageNotation(formula), "1d8+1d6+9");
  const roll = rollAttackDamage(formula, () => 0);
  assert.deepEqual(roll.components.map(({ type, amount }) => [type, amount]),
    [["slashing", 5], ["fire", 4], ["cold", 2]]);
  const manual = damageFromRoll(formula, { notation: "1d8+1d6+9", breakdown: [1, 1, 9], total: 11 });
  assert.deepEqual(manual.components, roll.components);
  assert.match(formatCombatDamage(combatDamage([roll, roll])), /10 slashing\n[^\n]*8 fire\n4 cold$/);
  const spell = applyConditionDamage(attack, conditionAdjustment(token, "damage", {}));
  assert.equal(spell, attack);
});

test("active buffs and debuffs stack as outlined foreground orbs on the left cell edge", async () => {
  const { obr, token } = fixture();
  const { conditionOrbColor, setupConditionVisuals } = await import("../condition-visuals.js");
  let onChange;
  let gridChange;
  let gridReads = 0;
  let boundReads = 0;
  token.image = { width: 100, height: 100 };
  token.grid = { dpi: 100 };
  const markers = [];
  obr.scene.onReadyChange = () => {};
  obr.scene.grid = {
    getType: async () => "SQUARE",
    getDpi: async () => { gridReads++; return 100; },
    onChange: handler => { gridChange = handler; },
  };
  obr.scene.items.onChange = handler => { onChange = handler; };
  obr.scene.items.getItems = async filter => [token].filter(filter);
  obr.scene.items.getItemBounds = async () => {
    boundReads++;
    return { center: { x: 65, y: 80 }, min: { x: token.rotation ? 5 : 15, y: 30 },
      max: { x: token.rotation ? 125 : 115, y: 130 } };
  };
  obr.scene.local = {
    getItems: async filter => markers.filter(filter),
    addItems: async items => markers.push(...items),
    deleteItems: async ids => { markers.splice(0, markers.length, ...markers.filter(item => !ids.includes(item.id))); },
  };
  function builder(...args) {
    const item = { id: crypto.randomUUID(), grid: args[1] };
    const chain = new Proxy({}, { get(_, key) {
      if (key === "build") return () => item;
      return value => { item[key] = value; return chain; };
    } });
    return chain;
  }
  const flush = () => new Promise(resolve => setImmediate(resolve));
  const orbs = () => markers.filter(marker => marker.shapeType === "CIRCLE");
  await saveCondition(obr, "condition-shaken", { name: "Shaken", kind: "debuff", duration: 1, marker: "" });
  const keys = ["prone", "rage", "condition-shaken"];
  for (const id of keys) {
    await grantCondition(obr, token.id, id);
    await activateCondition(obr, token.id, id);
  }
  // An old text label may still be present immediately after a release reload.
  const [prone] = activeConditions(token);
  markers.push({ id: "legacy-label", metadata: { [CONDITION_ANIMATION]: prone.instance } });
  setupConditionVisuals(obr, builder, builder);
  onChange([token]);
  await flush();
  assert.equal(boundReads, 1);
  assert.equal(gridReads, 1);
  assert.ok(markers.every(marker => marker.id !== "legacy-label"));
  assert.equal(markers.length, 4);
  assert.deepEqual(orbs().map(({ fillColor }) => fillColor), keys.map(conditionOrbColor));
  assert.equal(new Set(orbs().map(({ fillColor }) => fillColor)).size, 3);
  assert.deepEqual(orbs().map(({ position }) => position), [{ x: 22.5, y: 59 }, { x: 22.5, y: 80 }, { x: 22.5, y: 101 }]);
  assert.ok(orbs().every(marker => marker.attachedTo === token.id && marker.disableHit &&
    marker.disableAttachmentBehavior.includes("ROTATION") && marker.layer === "TEXT" &&
    marker.width === 15 && marker.height === 15 && marker.strokeColor === "#000000" && marker.strokeWidth === 2.5));
  assert.equal(markers.find(marker => !marker.shapeType).layer, "ATTACHMENT");

  token.position = { x: 300, y: 400 };
  onChange([token]);
  await flush();
  assert.equal(boundReads, 1);

  token.rotation = 45;
  onChange([token]);
  await flush();
  assert.deepEqual(orbs().map(marker => marker.position.x), [22.5, 22.5, 22.5]);
  assert.equal(gridReads, 1);
  gridChange({ type: "SQUARE", dpi: 120 });
  await flush();
  assert.deepEqual(orbs().map(marker => marker.position.x), [12.5, 12.5, 12.5]);
  await decrementCondition(obr, token.id, prone.instance);
  onChange([token]);
  await flush();
  assert.deepEqual(orbs().map(({ fillColor, position }) => [fillColor, position.y]),
    [[conditionOrbColor("rage"), 69.5], [conditionOrbColor("condition-shaken"), 90.5]]);
});

test("preset conditions cover sight checks, attack restrictions, and editable Prone rules", async () => {
  const { obr, token } = fixture();
  const catalog = conditionCatalog();
  for (const key of ["blinded", "restrained", "paralyzed", "unconscious", "incapacitated", "reckless"]) {
    assert.equal(catalog[key].marker, "text");
    await grantCondition(obr, token.id, key);
  }
  await activateCondition(obr, token.id, "blinded");
  assert.equal(abilityCheckAdjustment(token, true).failed, true);
  assert.equal(abilityCheckAdjustment(token, false).failed, false);
  assert.equal(conditionAdjustment(token, "attack").mode, "disadvantage");
  for (const key of ["paralyzed", "unconscious", "incapacitated"]) {
    await activateCondition(obr, token.id, key);
    assert.equal(attackBlockingCondition(token), catalog[key].name);
    const active = activeConditions(token).find(effect => effect.id === key);
    await decrementCondition(obr, token.id, active.instance);
  }
  const { incomingAttack, ...legacy } = catalog.prone;
  token.metadata[TOKEN_CONDITIONS].active.push({ id: "prone", instance: "old-prone", source: token.id, remaining: 1, definition: legacy });
  assert.equal(activeConditions(token).find(effect => effect.id === "prone").definition.incomingAttack, undefined);
});
