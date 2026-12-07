import assert from "node:assert/strict";
import test from "node:test";
import { importToken, tokenSnapshot } from "../assignment-backup.js";
import { armorClassText, armorClassTotal, readTokenStats, TOKEN_STATS, writeTokenStats } from "../stats.js";

test("legacy token armor preserves its total and Dexterity when displayed as components", () => {
  const token = { metadata: { [TOKEN_STATS]: { scores: { dex: 14 }, details: { ac: 16 } } } };
  const stats = readTokenStats(token);
  assert.deepEqual(stats.armorClass, { base: 10, armor: 0, dex: 2, other: 4 });
  assert.equal(stats.details.ac, 16);
  assert.equal(tokenSnapshot({}, token).stats.armorClass, undefined);
});

test("saved armor components survive token backup and live effects are only applied to the effective total", async () => {
  const token = { id: "token", type: "IMAGE", layer: "CHARACTER", metadata: {} };
  const obr = {
    player: { getRole: async () => "GM" },
    room: { getPermissions: async () => [] },
    scene: { isReady: async () => true, items: { updateItems: async (_, update) => update([token]) } },
  };
  const before = readTokenStats(token);
  const armorClass = { base: 10, armor: 4, dex: 2, other: -1 };
  const options = { gm: true, current: () => true, expected: JSON.stringify(before) };
  await assert.rejects(writeTokenStats(obr, token.id, before.scores, { ...options, armorClass: { ...armorClass, effects: 2 } }), /AC/);
  await writeTokenStats(obr, token.id, before.scores, { ...options, armorClass });
  assert.equal(readTokenStats(token).details.ac, 15);
  const snapshot = tokenSnapshot({}, token);
  assert.deepEqual(snapshot.stats.armorClass, armorClass);
  assert.deepEqual(importToken({}, "restored", snapshot).stats.armorClass, armorClass);
  const effective = { ...armorClass, effects: 2 };
  assert.equal(armorClassTotal(effective), 17);
  assert.equal(armorClassText(effective), "Base: 10\nArmor: +4\nDex: +2\nOther: -1\nEffects: +2");
});
