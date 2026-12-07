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
  const armorClass = { base: 10, armor: 4, other: -1 };
  const scores = { ...before.scores, dex: 14 };
  const options = { gm: true, current: () => true, expected: JSON.stringify(before) };
  await assert.rejects(writeTokenStats(obr, token.id, scores, { ...options, armorClass: { ...armorClass, effects: 2 } }), /AC/);
  await writeTokenStats(obr, token.id, scores, { ...options, armorClass });
  assert.equal(readTokenStats(token).details.ac, 15);
  const snapshot = tokenSnapshot({}, token);
  assert.deepEqual(snapshot.stats.armorClass, { ...armorClass, dex: 2 });
  assert.deepEqual(importToken({}, "restored", snapshot).stats.armorClass, armorClass);
  assert.deepEqual(token.metadata[TOKEN_STATS].armorClass, armorClass);
  token.metadata[TOKEN_STATS].scores.dex = 16;
  assert.equal(readTokenStats(token).details.ac, 16);
  const effective = { ...armorClass, dex: 2, effects: 2 };
  assert.equal(armorClassTotal(effective), 17);
  assert.equal(armorClassText(effective), "Base: 10\nArmor: +4\nOther: -1\nDex: +2\nEffects: +2");
});

test("previously editable Dex AC is moved into Other while preserving the token's total", () => {
  const token = { metadata: { [TOKEN_STATS]: {
    scores: { dex: 14 }, details: { ac: 17 }, armorClass: { base: 10, armor: 4, dex: 0, other: 3 },
  } } };
  const stats = readTokenStats(token);
  assert.deepEqual(stats.armorClass, { base: 10, armor: 4, other: 1, dex: 2 });
  assert.equal(stats.details.ac, 17);
});
