import assert from "node:assert/strict";
import test from "node:test";
import { adjustmentFormula, adjustmentHeading, isGMCombatCommand, parseGMCombatCommand } from "../gm-combat-commands.js";
import { setupCombatLog } from "../combat-log.js";
import { appliedCombatDamage, applyCombatDamage, undoCombatDamage } from "../combat-health.js";

const hp = "chat.overhead.token-stats.v1";
const token = { id: "guard", name: "City Guard", type: "IMAGE", layer: "CHARACTER", visible: true };
const command = (text, items = [token]) => parseGMCombatCommand(text, items);

test("command parsing accepts a multiword token, typed damage, flat math and optional saves", () => {
  assert.equal(isGMCombatCommand("/dmg City Guard 8 fire"), true);
  assert.equal(isGMCombatCommand("/healer"), false);
  assert.deepEqual(command("/dmg City Guard 4d6 + 2 bludgeoning dex save"), {
    tokenId: token.id, expression: "4d6 + 2", type: "bludgeoning", saveAbility: "dex",
  });
  assert.deepEqual(command('/dmg "City Guard" 8 - 3 fire constitution saving throw'), {
    tokenId: token.id, expression: "8 - 3", type: "fire", saveAbility: "con",
  });
  assert.deepEqual(adjustmentFormula("8 - 3 + 1", "fire"), { type: "fire", groups: [], modifier: 6 });
  assert.deepEqual(command("/heal City Guard 3d6"), {
    tokenId: token.id, expression: "3d6", type: "healing", saveAbility: undefined,
  });
  assert.throws(() => command("/heal City Guard 9 dex"), /use dice/i);
  assert.throws(() => command("/dmg City Guard 5 fire luck"), /ability save/);
  assert.throws(() => command("/dmg City Guard 5 unknown"), /damage type/);
  assert.throws(() => command("/heal City Guard 5", [token, { ...token, id: "other" }]), /more than one/i);
  assert.throws(() => command("/heal City Guard 5", [{ ...token, visible: false }]), /visible token/);
});

test("a GM adjustment rolls when created and waits for Apply to change Forge HP", async t => {
  const original = globalThis.BroadcastChannel;
  globalThis.BroadcastChannel = class { postMessage() {} };
  t.after(() => { globalThis.BroadcastChannel = original; });
  const target = { ...token, metadata: { [hp]: { details: { currentHP: 10 } } } };
  const packets = [];
  const obr = {
    room: { id: "room", getMetadata: async () => ({}) },
    player: { id: "gm", getRole: async () => "GM", getConnectionId: async () => "gm" },
    scene: { onReadyChange() {}, isReady: async () => true, items: {
      getItems: async () => [target], updateItems: async (_ids, update) => update([target]),
    } },
    broadcast: { onMessage() {}, async sendMessage(_topic, data) { packets.push(data); } },
  };
  const log = setupCombatLog(obr);
  const requestId = crypto.randomUUID();
  const current = () => true;
  const request = { ...command("/heal City Guard 3 - 1"), requestId };
  await log.recordAdjustment(request, current);
  await log.recordAdjustment(request, current);
  assert.equal(packets.length, 1);
  const [entry] = packets;
  assert.equal(entry.adjustment, "healing");
  assert.equal(entry.damage.amount, 2);
  assert.equal(target.metadata[hp].details.currentHP, 10);
  assert.equal(adjustmentHeading(entry), "City Guard is offered healing!");
  await applyCombatDamage(obr, token.id, requestId, -entry.damage.amount, current);
  assert.equal(target.metadata[hp].details.currentHP, 12);
  assert.equal(adjustmentHeading(entry, appliedCombatDamage(target, requestId)), "City Guard regains 2 HP");
  await undoCombatDamage(obr, token.id, requestId, current);
  assert.equal(target.metadata[hp].details.currentHP, 10);

  await log.recordAdjustment({ ...command("/dmg City Guard 4 force dex"), requestId: crypto.randomUUID() }, current);
  assert.equal(packets[1].saveAbility, "dex");
  assert.equal(packets[1].damage.amount, 4);
  assert.equal(adjustmentHeading(packets[1], 2), "City Guard takes 2 force damage");
  assert.equal(target.metadata[hp].details.currentHP, 10);
});
