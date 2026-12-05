import assert from "node:assert/strict";
import test from "node:test";
import { HIDE_MONSTER_ROLLS, PLAYER_CHARACTER_MARKER } from "../rules.js";
import { blankDiceLayout, hiddenRollPacket, MONSTER_ROLL, publicCombatRoll } from "../monster-rolls.js";
import { beginRoll, publishRollResult } from "../roll-presentation.js";
import { formatCombatDamage, setupCombatLog } from "../combat-log.js";
import { animateTray } from "../dice-render.js";

test("monster speech and saving throws send only totals and routing fields to other clients", async () => {
  const sends = [];
  const obr = {
    room: { getMetadata: async () => ({ [HIDE_MONSTER_ROLLS]: true }) },
    broadcast: { sendMessage: async (topic, data, options) => sends.push({ topic, data, ...options }) },
  };
  const speech = {
    tokenId: "goblin", text: "/r 1d20+7", roomId: "general", rollId: crypto.randomUUID(),
    saveAbility: "dex", saveMode: "advantage", combatRoll: { kind: "save", id: crypto.randomUUID() },
  };
  const roll = { rollPhase: "resolved", rolls: [{ total: 19, detail: "rolled 12", breakdown: [12, 7] }],
    tray: { dice: [{ value: 12 }], replay: "private replay" } };
  const skipTray = async () => undefined;
  const gm = await beginRoll(obr, "speech", speech, { metadata: {} }, "GM");
  await publishRollResult(obr, "speech", gm, roll, skipTray);
  assert.deepEqual(sends.map(x => [x.topic, x.destination]), [["speech", "LOCAL"], [MONSTER_ROLL, "REMOTE"], ["speech", "LOCAL"]]);
  const packet = JSON.parse(JSON.stringify(sends[1].data));
  assert.deepEqual(packet, {
    tokenId: "goblin", roomId: "general", rollId: speech.rollId, totals: [19], diceSizes: [[20, 1]],
    saveAbility: "dex", saveCastId: speech.combatRoll.id,
  });
  assert.equal(sends[2].data.tray.replay, "private replay");
  const concentration = hiddenRollPacket({
    ...speech, saveAbility: "con", combatRoll: { kind: "concentration", id: speech.combatRoll.id, concentrationIndex: 0 },
  }, roll);
  assert.equal(concentration.concentration, true);
  assert.equal(concentration.concentrationIndex, 0);
  const group = hiddenRollPacket({
    ...speech, saveAbility: "con", combatRoll: { kind: "concentration", id: speech.combatRoll.id, concentrationCount: 3 },
  }, { ...roll, rolls: [{ total: 9 }, { total: 19 }, { total: 12 }] });
  assert.equal(group.concentrationCount, 3);
  assert.deepEqual(group.totals, [9, 19, 12]);
  assert.deepEqual(group.diceSizes, [[20, 3]]);
  sends.length = 0;
  const player = await beginRoll(obr, "speech", speech, { metadata: {} }, "PLAYER");
  await publishRollResult(obr, "speech", player, roll, skipTray);
  assert.deepEqual(sends.map(x => [x.topic, x.destination]), [[MONSTER_ROLL, "ALL"]]);
  sends.length = 0;
  const registered = await beginRoll(obr, "speech", speech,
    { metadata: { [PLAYER_CHARACTER_MARKER]: { id: "registered" } } }, "GM");
  await publishRollResult(obr, "speech", registered, roll, skipTray);
  assert.deepEqual(sends.map(x => [x.topic, x.destination]), [["speech", "ALL"], ["speech", "ALL"]]);
});

test("hidden dice sizes preserve mixed and percentile dice without exposing values, modifiers, or keep rules", () => {
  const message = { text: "/r 2d20kh1+2d6-1d4+d%+7" };
  const result = { rollPhase: "resolved", rolls: [{ total: 60, detail: "private", breakdown: [20, 5, 4, 3] }],
    tray: { dice: [{ value: 20 }], replay: "private poses" } };
  const packet = hiddenRollPacket(message, result);
  assert.deepEqual(packet.diceSizes, [[20, 2], [6, 2], [4, 1], [100, 1]]);
  assert.deepEqual(packet.totals, [60]);
  assert.equal(packet.text, undefined);
  assert.equal(packet.tray, undefined);
  const { dice, extras } = blankDiceLayout([...packet.diceSizes, [8, 3], [3, 2]]);
  assert.deepEqual(dice.map(({ sides }) => sides), [20, 20, 6, 6, 4, 10, 10, 8]);
  assert.ok(dice.every(die => die.kept && !Object.hasOwn(die, "value")));
  assert.deepEqual(extras, [[8, 2], [3, 2]]);
});

test("automatic mixed damage publishes die sizes separately from the result", () => {
  const damage = { amount: 20, type: "slashing", components: [
    { amount: 15, type: "slashing", sides: 12, dice: [10], modifier: 5 },
    { amount: 5, type: "lightning", groups: [{ sides: 6, count: 1, factor: 1 }], dice: [5] },
  ] };
  const entry = publicCombatRoll({ damage, hitBonus: 4 });
  assert.deepEqual(entry.diceSizes, [[12, 1], [6, 1]]);
  assert.deepEqual(entry.damage.components, [{ amount: 15, type: "slashing" }, { amount: 5, type: "lightning" }]);
  assert.equal(entry.hitBonus, undefined);
});

test("the tray draws the same dice geometry with and without face numerals", async context => {
  for (const [key, value] of Object.entries({
    window: { devicePixelRatio: 1 }, matchMedia: () => ({ matches: true }),
    requestAnimationFrame: callback => setImmediate(() => callback(1)),
  })) {
    const previous = Object.getOwnPropertyDescriptor(globalThis, key);
    Object.defineProperty(globalThis, key, { value, configurable: true });
    context.after(() => previous ? Object.defineProperty(globalThis, key, previous) : delete globalThis[key]);
  }
  let facesDrawn = 0;
  let numerals = 0;
  const ctx = new Proxy({
    stroke() { facesDrawn++; }, fillText() { numerals++; },
  }, { get: (target, property) => target[property] ?? (() => {}) });
  const canvas = { clientWidth: 440, clientHeight: 240, getContext: () => ctx };
  const dice = [{ sides: 6, kept: true }, { sides: 20, kept: true }];
  const pose = [[-1, 1, 0, 0, 0, 0, 1], [1, 1, 0, 0, 0, 0, 1]];
  await animateTray(canvas, dice, [pose, pose], 100);
  const numberedFaces = facesDrawn;
  assert.ok(numberedFaces > 0 && numerals > 0);
  facesDrawn = numerals = 0;
  await animateTray(canvas, dice, [pose, pose], 100, undefined, { blank: true });
  assert.equal(facesDrawn, numberedFaces);
  assert.equal(numerals, 0);
});

test("combat log keeps raw monster formulas and results on the host and shares result-only updates", async context => {
  const original = globalThis.BroadcastChannel;
  const local = [];
  const sent = [];
  globalThis.BroadcastChannel = class {
    postMessage(event) { local.push(event); }
  };
  context.after(() => { globalThis.BroadcastChannel = original; });
  const obr = {
    room: { id: "room", getMetadata: async () => ({}) },
    player: { id: "gm", getRole: async () => "GM", getConnectionId: async () => "gm" },
    party: { getPlayers: async () => [] },
    scene: { onReadyChange() {} },
    broadcast: { onMessage() {}, sendMessage: async (_channel, packet) => sent.push(packet) },
  };
  const log = setupCombatLog(obr);
  const caster = { id: "goblin", name: "Goblin", metadata: {} };
  const requestId = crypto.randomUUID();
  const damageFormula = { count: 1, sides: 6, type: "piercing", modifier: 2 };
  await log.record({ requestId, caster, skill: "spear", hitBonus: 5, hiddenRoll: true, damageFormula });
  assert.equal(local.at(-1).entries[0].hitBonus, 5);
  assert.deepEqual(local.at(-1).entries[0].damageFormula, damageFormula);
  assert.equal(sent[0].hitBonus, undefined);
  assert.equal(sent[0].damageFormula, undefined);
  assert.equal(sent[0].damagePending, true);
  const check = { id: requestId, kind: "attack", tokenId: caster.id, token: caster,
    notation: "1d20+5", chatId: "gm:attack", sender: "gm", privateRoll: true };
  await log.acceptRoll({ ...check, phase: "pending" });
  await log.acceptRoll({ ...check, phase: "resolved", roll: { notation: check.notation, total: 18, detail: "13+5" } });
  assert.equal(local.at(-1).entries[0].attackRoll.detail, "13+5");
  assert.deepEqual(sent.at(-1).attackRoll, { total: 18 });
  const hit = { ...check, kind: "damage", notation: "1d6+2", chatId: "gm:damage" };
  await log.acceptRoll({ ...hit, phase: "pending" });
  await log.acceptRoll({ ...hit, phase: "resolved", roll: { notation: hit.notation, total: 8, breakdown: [6, 2] } });
  assert.deepEqual(local.at(-1).entries[0].damage.dice, [6]);
  assert.deepEqual(sent.at(-1).damage, { amount: 8, type: "piercing" });
  assert.equal(formatCombatDamage(sent.at(-1).damage), "8 piercing");
});

test("automatic monster damage appears in the player log after the blank tray settles", async context => {
  const original = globalThis.BroadcastChannel;
  const local = [];
  globalThis.BroadcastChannel = class {
    postMessage(event) { local.push(event); }
  };
  context.after(() => { globalThis.BroadcastChannel = original; });
  const gm = { id: "gm", connectionId: "gm", role: "GM" };
  let receive;
  const obr = {
    room: { id: "room", getMetadata: async () => ({}) },
    player: { id: "player", getRole: async () => "PLAYER", getConnectionId: async () => "player" },
    party: { getPlayers: async () => [gm] },
    scene: { onReadyChange() {}, isReady: async () => true },
    broadcast: { onMessage(_channel, callback) { receive = callback; } },
  };
  let settle;
  const tray = new Promise(resolve => { settle = resolve; });
  const damage = { amount: 7, type: "piercing" };
  setupCombatLog(obr, undefined, entry => {
    assert.deepEqual(entry.damage, damage);
    return tray;
  });
  const id = crypto.randomUUID();
  await receive({ connectionId: gm.connectionId, data: { id, skill: "spear", hits: [], hiddenRoll: true, damage } });
  assert.equal(local.at(-1).entries[0].damage, undefined);
  settle();
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(local.at(-1).entries[0].damage, damage);
  const automaticId = crypto.randomUUID();
  await receive({ connectionId: gm.connectionId, data: { id: automaticId, skill: "spear", hits: [],
    hiddenRoll: true, resolution: "automatic", damage } });
  assert.deepEqual(local.at(-1).entries.find(({ id }) => id === automaticId).damage, damage);
});
