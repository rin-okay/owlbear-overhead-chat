import assert from "node:assert/strict";
import test from "node:test";
import { createInbox, pendingRolls, visibleTabs } from "../roll-inbox.js";

test("roll inbox caps at ten, discards oldest and does not reinsert discarded rolls", () => {
  const inbox = createInbox();
  const jobs = Array.from({ length: 12 }, (_, i) => ({ key: String(i) }));
  assert.deepEqual(inbox.reconcile(jobs), ["0", "1"]);
  assert.deepEqual(inbox.items().map(j => j.key), jobs.slice(2).map(j => j.key));
  assert.equal(inbox.take().key, "2");
  assert.equal(inbox.take("5").key, "5");
  inbox.reconcile(jobs);
  assert.equal(inbox.items().length, 8);
  inbox.release("5");
  inbox.reconcile(jobs);
  assert.equal(inbox.items().at(-1).key, "5");
  inbox.clear();
  assert.equal(inbox.items().length, 0);
});

test("compact display uses three roll tabs and an overflow tab for the rest", () => {
  const items = Array.from({ length: 7 }, (_, i) => ({ key: String(i) }));
  assert.deepEqual(visibleTabs(items), [...items.slice(0, 3), { overflow: 4 }]);
  assert.deepEqual(visibleTabs(items.slice(0, 4)), items.slice(0, 4));
});

test("pending combat jobs belong to the appropriate token and omit completed rolls", () => {
  const entry = { id: "attack", casterId: "caster", hitBonus: 5, hits: [{id: "target"}],
    saveAbility: "dex", damageFormula: "2d6" };
  const options = { eligible: () => true, rollFromLog: true, outcomesReady: () => true,
    needsConfirmation: () => false, concentrationCount: () => 0 };
  assert.deepEqual(pendingRolls([entry], options).map(j => [j.kind, j.tokenId]),
    [["attack","caster"],["save","target"],["damage","caster"]]);
  assert.deepEqual(pendingRolls([{ ...entry, attackRoll: {total: 15}, saves: {target: 0}, damage: {total: 9} }], options), []);
  assert.deepEqual(pendingRolls([entry], { ...options, eligible: id => id === "target" }).map(j => j.kind), ["save"]);
});
