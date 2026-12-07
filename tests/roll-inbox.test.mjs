import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { hasCriticalDamage } from "../combat-log.js";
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

test("compact display shows six roll tabs and counts the rest in a seventh tab", () => {
  const items = Array.from({ length: 10 }, (_, i) => ({ key: String(i) }));
  assert.deepEqual(visibleTabs(items), [...items.slice(0, 6), { overflow: 4 }]);
  assert.deepEqual(visibleTabs(items.slice(0, 7)), [...items.slice(0, 6), { overflow: 1 }]);
  assert.deepEqual(visibleTabs(items.slice(0, 6)), items.slice(0, 6));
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

test("preview preserves the combat roll and a failed claim can be retried", async context => {
  const token = { id: "caster", type: "IMAGE", layer: "CHARACTER", visible: true, createdUserId: "player" };
  const messages = [];
  const obr = {
    player: { id: "player", getRole: async () => "PLAYER", getMetadata: async () => ({}) },
    room: { getPermissions: async () => ["CHARACTER_UPDATE", "CHARACTER_OWNER_ONLY"] },
    scene: { isReady: async () => true, items: { getItems: async () => [token] } },
  };
  const inbox = setupRollInbox(obr, { outcomesReady: () => true, needsConfirmation: () => true, concentrationCount: () => 0, hasCriticalDamage });
  context.after(() => inbox.reset());
  inbox.attach({ postMessage: packet => messages.push(packet) });
  await new Promise(setImmediate);
  const state = () => messages.findLast(({ type }) => type === "roll-inbox-state").items;
  const take = (fields = {}) => {
    inbox.handle({ type: "roll-inbox-take", client: "view", ...fields });
    return messages.findLast(({ type }) => type === "roll-inbox-start");
  };
  const finish = (claimId, completed) => inbox.handle({ type: "roll-inbox-finish", client: "view", key, claimId, completed });
  inbox.update([{ id: "strike", casterId: token.id, hitBonus: 5, hits: [{ id: "target" }] }]);
  const [{ key }] = state();
  inbox.handle({ type: "roll-inbox-preview", key, request: "preview" });
  const preview = messages.findLast(({ type }) => type === "roll-inbox-preview-result");
  assert.equal(preview.request, "preview");
  assert.equal(preview.job.kind, "attack");
  assert.equal(state()[0].key, key);
  const first = take({ mode: "advantage", request: "batch-1" });
  assert.deepEqual(first.job, preview.job);
  assert.equal(first.mode, "advantage");
  assert.equal(first.request, "batch-1");
  assert.equal(state().length, 0);
  finish(first.claimId, false);
  assert.equal(state()[0].key, key);
  const second = take({ mode: "disadvantage" });
  assert.equal(second.mode, "disadvantage");
  finish(first.claimId, false);
  assert.equal(state().length, 0);
  finish(second.claimId, true);
  inbox.handle({ type: "roll-inbox-history" });
  assert.equal(state().length, 0);

  const pending = { id: "another-strike", casterId: token.id, hitBonus: 5, hits: [{ id: "target" }] };
  inbox.update([pending]);
  const dismissedKey = state()[0].key;
  inbox.handle({ type: "roll-inbox-dismiss-all" });
  inbox.update([pending]);
  assert.equal(state().length, 0);
  take({ key: dismissedKey, request: "batch-2" });
  assert.deepEqual(messages.at(-1), { type: "roll-inbox-skipped", client: "view", request: "batch-2" });

  // Dismissing a tab keeps the combat action intact, so a fresh action can still enqueue.
  inbox.update([pending, { ...pending, id: "new-strike" }]);
  assert.equal(state().length, 1);
  assert.notEqual(state()[0].key, dismissedKey);

  inbox.update([19, 20].map(face => ({
    ...pending, id: "rolled-" + face, damageFormula: "2d6",
    attackRoll: { notation: "1d20+5", breakdown: [face, 5] },
  })));
  assert.deepEqual(state().map(({ kind, critical }) => [kind, critical]), [
    ["damage", undefined], ["damage", true],
  ]);
});

test("F3 publishes checks and saves immediately, with the chosen roll mode", async () => {
  const source = readFileSync(new URL("../saving-throw-panel.js", import.meta.url), "utf8");
  const roll = source.slice(source.indexOf("async function roll("), source.indexOf('document.querySelector("#roll-search-form")'));
  const token = { id: "caster" };
  const calls = [];
  const runRoll = () => runInNewContext(roll + "\nroll;", {
    busy: false,
    token,
    buttons: () => [],
    status: {},
    currentToken: async () => ({ token, role: "PLAYER" }),
    OBR: {},
    SPEECH: "speech",
    GENERAL_CHAT_ROOM: "general",
    crypto: { randomUUID: () => "roll" },
    normalizeAppearance: () => ({}),
    savedAppearance: () => ({}),
    savingThrowNotation: (_token, key, mode) => {
      assert.equal(key, "con");
      assert.equal(mode, "advantage");
      return "2d20kh1+2";
    },
    checkNotation: (_token, key, mode) => {
      assert.equal(key, "perception");
      assert.equal(mode, "disadvantage");
      return "2d20kl1+3";
    },
    beginRoll: async (_obr, _channel, fields) => {
      calls.push(fields);
      return fields;
    },
    resolveRoll: async (message, [{ notation }]) => {
      assert.equal(message.text, "/r " + notation);
      return { rollPhase: "resolved" };
    },
    publishRollResult: async () => { calls.push("published"); },
    close: async () => { calls.push("closed"); },
  });

  await runRoll()({ kind: "save", key: "con" }, "advantage");
  assert.equal(calls[0].roomId, "general");
  assert.equal(calls[0].saveMode, "advantage");
  assert.equal(calls[0].standaloneSave, true);
  assert.deepEqual(calls.slice(1), ["published", "closed"]);

  calls.length = 0;
  await runRoll()({ kind: "check", key: "perception" }, "disadvantage");
  assert.equal(calls[0].roomId, "general");
  assert.equal(calls[0].abilityCheck, "perception");
  assert.equal(calls[0].text, "/r 2d20kl1+3");
  assert.deepEqual(calls.slice(1), ["published", "closed"]);
});


test("offers queue only for eligible player characters and a dismissed tab can still be rolled from chat", async context => {
  const marker = "chat.overhead.player-character.v1";
  let updateItems;
  const token = { id: "pc", name: "Kim", type: "IMAGE", layer: "CHARACTER", visible: true, createdUserId: "player",
    metadata: { [marker]: { id: "registration" } } };
  const npc = { ...token, id: "npc", metadata: { [marker]: { id: "npc-registration", kind: "npc" } } };
  const other = { ...token, id: "other", createdUserId: "someone" };
  const messages = [];
  const obr = {
    player: { id: "player", getRole: async () => "PLAYER", getMetadata: async () => ({}) },
    room: { getPermissions: async () => ["CHARACTER_UPDATE", "CHARACTER_OWNER_ONLY"] },
    scene: { isReady: async () => true, items: { getItems: async () => [token, npc, other], onChange: fn => { updateItems = fn; } } },
  };
  const inbox = setupRollInbox(obr, {});
  context.after(() => inbox.reset());
  inbox.attach({ postMessage: packet => messages.push(packet) });
  await new Promise(setImmediate);
  const state = () => messages.findLast(({ type }) => type === "roll-inbox-state");
  const offers = [
    { id: "offer:1", kind: "check", key: "perception", tokenId: "pc" },
    { id: "offer:2", kind: "save", key: "dex", tokenId: "other" },
    { id: "offer:3", kind: "save", key: "dex", tokenId: "npc" },
  ];
  inbox.updateOffers(offers);
  assert.deepEqual(state().items.map(item => item.kind), ["offer-check"]);
  assert.deepEqual(state().availableOffers, ["offer:1"]);
  updateItems([{ ...token, metadata: {} }, npc, other]);
  assert.deepEqual(state().availableOffers, []);
  updateItems([token, npc, other]);
  inbox.handle({ type: "roll-inbox-dismiss-all" });
  assert.deepEqual(state().items, []);
  assert.deepEqual(state().availableOffers, ["offer:1"]);
  inbox.handle({ type: "roll-inbox-take", key: "offer:1", client: "chat", mode: "disadvantage", fromChat: true });
  const accepted = messages.findLast(packet => packet.type === "roll-inbox-start");
  assert.equal(accepted.job.ability, "perception");
  assert.equal(accepted.mode, "disadvantage");
  inbox.updateOffers(offers.slice(1));
  assert.deepEqual(state().availableOffers, []);
});
