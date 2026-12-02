import assert from "node:assert/strict";
import test from "node:test";
import { appliedCombatDamage, applyForgeDamage, forgeHpKey, undoForgeDamage } from "../forge-hp.js";

const receiptsKey = "chat.overhead.combat-applied.v1";
const current = () => true;

function fixture() {
  const hpKey = forgeHpKey({});
  let token = { type: "IMAGE", layer: "CHARACTER", visible: true, metadata: { [hpKey]: { current: "30", max: "30" } } };
  const obr = {
    player: { getRole: async () => "GM" },
    room: { getMetadata: async () => ({}) },
    scene: {
      isReady: async () => true,
      items: {
        async updateItems(_ids, change) {
          const staged = structuredClone(token);
          change([staged]);
          await new Promise(resolve => setImmediate(resolve));
          token = staged;
        },
      },
    },
  };
  return { obr, get token() { return token; }, get hp() { return token.metadata[hpKey].current; } };
}

test("mixed damage applies once per type and undo reverses only that type", async () => {
  const scene = fixture();
  const apply = (amount, type) => applyForgeDamage(scene.obr, "target", "attack", amount, current, type);
  await Promise.all([apply(9, "slashing"), apply(2, "psychic"), apply(3, "fire")]);
  assert.equal(scene.hp, "16");
  assert.equal(appliedCombatDamage(scene.token, "attack", "slashing"), 9);
  assert.equal(appliedCombatDamage(scene.token, "attack", "psychic"), 2);
  assert.equal(appliedCombatDamage(scene.token, "attack", "fire"), 3);
  assert.equal(await apply(6, "psychic"), 2);
  assert.equal(scene.hp, "16");
  await undoForgeDamage(scene.obr, "target", "attack", current, "psychic");
  assert.equal(scene.hp, "18");
  assert.equal(appliedCombatDamage(scene.token, "attack", "psychic"), undefined);
  assert.equal(appliedCombatDamage(scene.token, "attack", "slashing"), 9);
  assert.equal(await apply(0, "psychic"), 0);
  assert.equal(appliedCombatDamage(scene.token, "attack", "psychic"), 0);
  assert.equal(scene.hp, "18");
});

test("existing combined damage can be undone before using per-type rows", async () => {
  const scene = fixture();
  scene.token.metadata[receiptsKey] = { legacy: 5 };
  const hpKey = forgeHpKey({});
  scene.token.metadata[hpKey].current = "25";
  assert.equal(appliedCombatDamage(scene.token, "legacy"), 5);
  const apply = (amount, type) => applyForgeDamage(scene.obr, "target", "legacy", amount, current, type);
  await assert.rejects(apply(4, "psychic"), /undo the existing/i);
  assert.equal(scene.hp, "25");
  await undoForgeDamage(scene.obr, "target", "legacy", current);
  assert.equal(scene.hp, "30");
  await apply(4, "psychic");
  assert.equal(scene.hp, "26");
  await assert.rejects(apply(5), /undo the existing/i);
  assert.equal(scene.hp, "26");
});
