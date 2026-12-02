import assert from "node:assert/strict";
import test from "node:test";
import { attackCheck, setupCombatLog } from "../combat-log.js";
import { conditionCatalog, TOKEN_CONDITIONS } from "../conditions.js";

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
    { id: "bless", instance: "b", source: "cleric", remaining: 2, definition: conditionCatalog().bless },
    { id: "rage", instance: "r", source: "scout", remaining: 2, definition: conditionCatalog().rage },
  ] } } };
  const id = crypto.randomUUID();
  await log.record({ requestId: id, caster: token, skill: "spear", level: 0, hitBonus: 5 });
  const { notation, effects } = attackCheck(5, token);
  assert.equal(notation, "1d20+1d4+5");
  assert.deepEqual(effects, ["Bless: +1d4"]);
  const packet = { id, kind: "attack", tokenId: token.id, token, notation, chatId: "gm:roll", sender: "gm" };
  const wrong = { ...packet, tokenId: "other", chatId: "gm:other" };
  await log.acceptRoll({ ...wrong, phase: "pending" });
  await log.acceptRoll({ ...packet, phase: "pending" });
  assert.equal(updates.at(-1).entries[0].attackRoll, undefined);
  delete token.metadata[TOKEN_CONDITIONS];
  const roll = { notation, total: 20, detail: "1d20 → [12]\n1d4 → [3]\n+5" };
  await log.acceptRoll({ ...packet, roll, phase: "resolved" });
  const result = { total: 20, notation, detail: roll.detail, effects };
  assert.deepEqual(updates.at(-1).entries[0].attackRoll, result);
  assert.deepEqual(broadcasts.at(-1).attackRoll, result);
  assert.equal(broadcasts.at(-1).chatId, packet.chatId);
  const before = broadcasts.length;
  await log.acceptRoll({ ...packet, roll, phase: "resolved" });
  assert.equal(broadcasts.length, before);
});
