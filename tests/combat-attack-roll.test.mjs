import assert from "node:assert/strict";
import test from "node:test";
import { registerHooks } from "node:module";
import { attackCheck, damageFormulaForRoll, damageNotation, isCriticalAttack, setupCombatLog } from "../combat-log.js";
import { combatRollAction, rollNotationLabel } from "../roll-presentation.js";
import { chatParts, parseDice, scoreDice } from "../dice.js";
import { conditionCatalog, TOKEN_CONDITIONS } from "../conditions.js";
import { RUMBLE_DICE } from "../rules.js";

const disadvantage = {
  id: "hampered", instance: "h", source: "foe", remaining: 1,
  definition: { name: "Hampered", kind: "debuff", duration: 1, marker: "",
    attack: { mode: "disadvantage", flat: -2, dice: [{ sides: 6, count: 1, factor: -1 }] } },
};
const bless = { id: "bless", instance: "b", source: "cleric", remaining: 2, definition: conditionCatalog().bless };

test("attack roll modes override active advantage or disadvantage without removing other modifiers", () => {
  const advantage = { ...disadvantage, instance: "a", definition: { ...disadvantage.definition,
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
  const obr = {
    room: { id: "room", getMetadata: async () => ({}) },
    player: { id: "gm", getRole: async () => "GM", getConnectionId: async () => "gm" },
    party: { getPlayers: async () => [] },
    scene: { onReadyChange() {} },
    broadcast: { onMessage() {}, sendMessage: async (_topic, data) => broadcasts.push(data) },
  };
  const log = setupCombatLog(obr);
  const token = { name: "Scout", id: "scout", metadata: {} };
  const damageFormula = { count: 2, sides: 6, type: "slashing", modifier: 2,
    bonus: [{ count: 1, sides: 4, type: "psychic", modifier: 0 }] };
  const palette = { fill: "#aabbcc", border: "#112233", color: "#000000" };
  const entryFor = id => updates.at(-1).entries.find(entry => entry.id === id);
  const rolled = (notation, faces) => ({ notation, ...scoreDice(parseDice(notation), () => faces.shift()) });

  async function attack(mode, faces, { privateRoll = false, totalOnly = false } = {}) {
    const id = crypto.randomUUID();
    await log.record({ requestId: id, caster: token, skill: "spear", hitBonus: 5, damageFormula });
    const notation = attackCheck(5, token, mode).notation;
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
  assert.equal(damageNotation(damageFormulaForRoll(entryFor(totalOnly), "critical")), "4d6+2d4+2");
  const totalOf20 = await attack("disadvantage", [15, 20], { totalOnly: true });
  assert.equal(entryFor(totalOf20).attackRoll.critical, undefined);

  const hidden = await attack("normal", [20], { privateRoll: true });
  assert.equal(entryFor(hidden).attackRoll.critical, true);
  assert.deepEqual(broadcasts.at(-1).attackRoll, { total: 25 });
  assert.equal(damageFormulaForRoll(entryFor(dropped), "critical"), undefined);
});

test("a doubled combat roll can exceed the usual chat dice limit and retain its breakdown", () => {
  const notation = "160d6+2";
  assert.throws(() => parseDice(notation), /up to 100 dice/);
  const result = scoreDice(parseDice(notation, true), () => 1);
  assert.equal(result.total, 162);
  assert.deepEqual(chatParts("/r " + notation, [result], true)[0].breakdown, result.breakdown);
  assert.equal(chatParts("/r " + notation, [result])[0].breakdown, undefined);
});

test("to-hit and damage chat labels include the action and preserve the notation", () => {
  const action = "  maul  ";
  assert.equal(rollNotationLabel("1d20+0", combatRollAction({ kind: "attack", action })), "maul (1d20+0)");
  assert.equal(rollNotationLabel("2d6+1", combatRollAction({ kind: "damage", action })), "maul (2d6+1)");
  assert.equal(rollNotationLabel("1d20+2", combatRollAction({ kind: "save", action })), "1d20+2");
  assert.equal(rollNotationLabel("1d20", combatRollAction()), "1d20");
});

test("a totals-only roll is critical only when the kept d20 can be determined exactly", () => {
  assert.equal(isCriticalAttack({ notation: "1d20+5", total: 25 }), true);
  assert.equal(isCriticalAttack({ notation: "2d20kh1-2", total: 18 }), true);
  assert.equal(isCriticalAttack({ notation: "1d20+5", total: 20 }), false);
  assert.equal(isCriticalAttack({ notation: "1d20+1d4+5", total: 26 }), false);
  assert.equal(isCriticalAttack({ total: 20 }), false);
});

test("attacks with bonus dice use the native breakdown even when Rumble is enabled", async context => {
  const hook = registerHooks({
    resolve(specifier, { parentURL, ...options }, next) {
      if (parentURL?.endsWith("/roll-resolution.js")) {
        if (specifier.startsWith("./native-dice.js")) {
          return { url: "data:text/javascript,export async function rollWithNativeDice() { return { engine: 'native' }; }",
            shortCircuit: true };
        }
        if (specifier.startsWith("./rumble.js")) {
          return { url: "data:text/javascript,export async function rollWithRumble() { return { engine: 'rumble' }; }",
            shortCircuit: true };
        }
      }
      return next(specifier, { parentURL, ...options });
    },
  });
  context.after(() => hook.deregister());
  const { resolveRoll } = await import("../roll-resolution.js");
  const obr = { room: { getMetadata: async () => ({ [RUMBLE_DICE]: true }) } };
  const attack = { combatRoll: { kind: "attack" } };
  assert.equal((await resolveRoll(obr, attack, [{ notation: "2d20kh1+1d4+5" }])).engine, "native");
  const flatOnly = await resolveRoll(obr, attack, [{ notation: "2d20kh1+5" }]);
  assert.equal(flatOnly.rolls[0].engine, "rumble");
});
