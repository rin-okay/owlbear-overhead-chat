import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { createInbox, pendingRolls, setupRollInbox, visibleTabs } from "../roll-inbox.js";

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
    [["attack","caster"],["save","target"]]);
  assert.deepEqual(pendingRolls([{ ...entry, attackRoll: { total: 20 }, saves: { target: 0 } }], options).map(j => j.kind), ["damage"]);
  assert.deepEqual(pendingRolls([{ ...entry, attackRoll: {total: 15}, saves: {target: 0}, damage: {total: 9} }], options), []);
  assert.deepEqual(pendingRolls([entry], { ...options, eligible: id => id === "target" }).map(j => j.kind), ["save"]);
});

test("failed standalone rolls return to the inbox, while stale replies cannot clear a new claim", async context => {
  const token = { id: "caster", type: "IMAGE", layer: "CHARACTER", visible: true, createdUserId: "player" };
  const messages = [];
  const obr = {
    player: { id: "player", getRole: async () => "PLAYER", getMetadata: async () => ({}) },
    room: { getPermissions: async () => ["CHARACTER_UPDATE", "CHARACTER_OWNER_ONLY"] },
    scene: { isReady: async () => true, items: { getItems: async () => [token] } },
  };
  const inbox = setupRollInbox(obr, { outcomesReady: () => true, needsConfirmation: () => false, concentrationCount: () => 0 });
  context.after(() => inbox.reset());
  inbox.attach({ postMessage: packet => messages.push(packet) });
  await new Promise(setImmediate);
  const state = () => messages.findLast(({ type }) => type === "roll-inbox-state").items;
  const take = () => {
    inbox.handle({ type: "roll-inbox-take", client: "view" });
    return messages.findLast(({ type }) => type === "roll-inbox-start");
  };
  const finish = (claimId, completed) => inbox.handle({ type: "roll-inbox-finish", client: "view", key, claimId, completed });
  inbox.handle({ type: "roll-inbox-add", tokenId: token.id, request: "save", kind: "save", ability: "str", mode: "advantage" });
  const [{ key }] = state();
  const first = take();
  assert.equal(first.job.mode, "advantage");
  assert.equal(state().length, 0);
  finish(first.claimId, false);
  assert.equal(state()[0].key, key);
  const second = take();
  finish(first.claimId, false);
  assert.equal(state().length, 0);
  finish(second.claimId, true);
  inbox.handle({ type: "roll-inbox-history" });
  assert.equal(state().length, 0);
});

test("the queued standalone save sends its mode and preserves the General chat destination", () => {
  const source = readFileSync(new URL("../chat.js", import.meta.url), "utf8");
  const executor = source.slice(source.indexOf("function executeInboxRoll("), source.indexOf("function setupRoomSetting("));
  const calls = [];
  const check = () => {};
  const fields = runInNewContext(executor + '\nexecuteInboxRoll({tokenId: "caster", standalone: true, kind: "save", ability: "con", mode: "advantage"}, check);', {
    check,
    GENERAL_CHAT_ROOM: "general",
    savingThrowNotation: (_token, ability, mode) => { assert.equal(ability, "con"); assert.equal(mode, "advantage"); return "2d20kh1+2"; },
    rollFromCombatLog(_id, _token, _kind, prepare, _hidden, validate, room) {
      calls.push({ validate, room });
      return prepare({}).fields;
    },
  });
  assert.equal(fields.saveMode, "advantage");
  assert.equal(fields.standaloneSave, true);
  assert.deepEqual(calls, [{ validate: check, room: "general" }]);
});
