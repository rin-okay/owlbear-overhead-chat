import assert from "node:assert/strict";
import test from "node:test";
import { HIDE_MONSTER_ROLLS, PLAYER_CHARACTER_MARKER } from "../rules.js";
import { MONSTER_ROLL } from "../monster-rolls.js";
import { beginRoll, publishRollResult } from "../roll-presentation.js";
import { formatCombatDamage, setupCombatLog } from "../combat-log.js";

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
    tokenId: "goblin", roomId: "general", rollId: speech.rollId, totals: [19], saveAbility: "dex", saveCastId: speech.combatRoll.id,
  });
  assert.equal(sends[2].data.tray.replay, "private replay");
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
});
