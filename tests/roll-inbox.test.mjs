import assert from "node:assert/strict";
import test from "node:test";
import { canRollCombatAttack, combatOutcomesReady, concentrationSaveCount, hasCriticalDamage } from "../combat-log.js";
import { createInbox, pendingRolls, setupRollInbox, visibleTabs } from "../roll-inbox.js";
import { AVATAR, avatarStorageKey, PLAYER_CHARACTER_MARKER } from "../rules.js";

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

test("a preferred player avatar keeps its rolls ahead of NPC rolls at the queue limit", () => {
  const inbox = createInbox(3);
  const avatar = { key: "avatar-save", tokenId: "pc" };
  const npcJobs = Array.from({ length: 4 }, (_, index) => ({ tokenId: "npc", key: "npc-" + index }));
  assert.deepEqual(inbox.reconcile([avatar, ...npcJobs], "pc"), ["npc-0", "npc-1"]);
  assert.deepEqual(inbox.items(), [avatar, ...npcJobs.slice(2)]);
  assert.equal(inbox.take(), avatar);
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
    canRollAttack: canRollCombatAttack, concentrationCount: () => 0 };
  assert.deepEqual(pendingRolls([entry], options).map(j => [j.kind, j.tokenId]),
    [["attack","caster"],["save","target"]]);
  assert.deepEqual(pendingRolls([{ ...entry, attackRoll: { total: 20 }, saves: { target: 0 } }], options).map(j => j.kind), ["damage"]);
  assert.deepEqual(pendingRolls([{ ...entry, attackRoll: {total: 15}, saves: {target: 0}, damage: {total: 9} }], options), []);
  assert.deepEqual(pendingRolls([entry], { ...options, eligible: id => id === "target" }).map(j => j.kind), ["save"]);
});

test("missed attacks suppress chat's attack prompt and all roll queue follow-ups", () => {
  const entry = { id: "spear", attack: true, casterId: "caster", hitBonus: 5,
    hits: [{ id: "target", concentration: true }], damageFormula: "1d6", saveAbility: "str" };
  const options = { eligible: () => true, rollFromLog: true, outcomesReady: combatOutcomesReady,
    canRollAttack: canRollCombatAttack, concentrationCount: concentrationSaveCount };
  for (const changes of [{ hits: [] }, { hitConfirmed: false }, ...["miss", "blocked", "dodged"].map(defense => ({ defense }))]) {
    const miss = { ...entry, ...changes };
    assert.equal(canRollCombatAttack(miss, true), false);
    assert.equal(combatOutcomesReady(miss), false);
    assert.deepEqual(pendingRolls([miss], options), []);
  }
  assert.deepEqual(pendingRolls([{ ...entry, hitConfirm: "automatic" }], options).map(job => job.kind), ["attack"]);
  assert.deepEqual(pendingRolls([{
    ...entry, hitConfirm: "automatic", hitConfirmed: true, attackRoll: { total: 20 },
  }], options).map(job => job.kind), ["save", "concentration", "damage"]);
  assert.deepEqual(pendingRolls([{ ...entry, hits: [], untargeted: true }], options).map(job => job.kind), ["attack"]);
});

test("preview preserves the combat roll and a failed claim can be retried", async context => {
  const token = { id: "caster", type: "IMAGE", layer: "CHARACTER", visible: true, createdUserId: "player" };
  const messages = [];
  const obr = {
    player: { id: "player", getRole: async () => "PLAYER", getMetadata: async () => ({}) },
    room: { getPermissions: async () => ["CHARACTER_UPDATE", "CHARACTER_OWNER_ONLY"] },
    scene: { isReady: async () => true, items: { getItems: async () => [token] } },
  };
  const inbox = setupRollInbox(obr, { outcomesReady: combatOutcomesReady, canRollAttack: canRollCombatAttack,
    concentrationCount: concentrationSaveCount, hasCriticalDamage });
  context.after(() => inbox.reset());
  inbox.attach({ postMessage: packet => messages.push(packet) });
  await new Promise(setImmediate);
  const state = () => messages.findLast(({ type }) => type === "roll-inbox-state").items;
  const take = (fields = {}) => {
    inbox.handle({ type: "roll-inbox-take", client: "view", ...fields });
    return messages.findLast(({ type }) => type === "roll-inbox-start");
  };
  const finish = (claimId, completed) => inbox.handle({ type: "roll-inbox-finish", client: "view", key, claimId, completed });
  inbox.update([{ id: "strike", casterId: token.id, hitBonus: 5, hitConfirm: "always", hits: [{ id: "target" }] }]);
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

  const pending = { id: "another-strike", casterId: token.id, hitBonus: 5, hitConfirm: "always", hits: [{ id: "target" }] };
  const other = { ...pending, id: "other-strike" };
  inbox.update([pending, other]);
  const [dismissedKey, otherKey] = state().map(job => job.key);
  inbox.handle({ type: "roll-inbox-dismiss" });
  assert.equal(state().length, 2);
  inbox.handle({ type: "roll-inbox-dismiss", key: dismissedKey });
  inbox.update([pending, other]);
  assert.deepEqual(state().map(job => job.key), [otherKey]);
  take({ key: dismissedKey, request: "batch-2" });
  assert.deepEqual(messages.at(-1), { type: "roll-inbox-skipped", client: "view", request: "batch-2" });

  // Dismissing a tab keeps the combat action intact, so a fresh action can still enqueue.
  inbox.update([pending, { ...pending, id: "new-strike" }]);
  assert.equal(state().length, 1);
  assert.notEqual(state()[0].key, dismissedKey);

  inbox.update([19, 20].map(face => ({
    ...pending, id: "rolled-" + face, hitConfirmed: true, damageFormula: "2d6",
    attackRoll: { notation: "1d20+5", breakdown: [face, 5] },
  })));
  assert.deepEqual(state().map(({ kind, critical }) => [kind, critical]), [
    ["damage", undefined], ["damage", true],
  ]);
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

test("the GM queues NPC rolls and can use player save buttons without showing the player queue", async context => {
  const marked = { "chat.overhead.player-character.v1": { id: "registration" } };
  const character = { type: "IMAGE", layer: "CHARACTER", visible: true, createdUserId: "someone" };
  const pc = { ...character, id: "pc", metadata: marked };
  const npc = { ...character, id: "npc", metadata: {} };
  let changePlayer;
  const messages = [];
  const obr = {
    player: { id: "gm", getRole: async () => "GM", getMetadata: async () => ({}), onChange: fn => { changePlayer = fn; } },
    room: { getPermissions: async () => [] },
    scene: { isReady: async () => true, items: { getItems: async () => [pc, npc] } },
  };
  const inbox = setupRollInbox(obr, { outcomesReady: combatOutcomesReady, canRollAttack: canRollCombatAttack,
    concentrationCount: concentrationSaveCount });
  context.after(() => inbox.reset());
  inbox.attach({ postMessage: packet => messages.push(packet) });
  await new Promise(setImmediate);
  const state = () => messages.findLast(({ type }) => type === "roll-inbox-state");
  const escape = { id: "offer:npc", kind: "check", key: "str", tokenId: npc.id, effect: { purpose: "entangle-escape" } };
  const repeat = { id: "offer:pc", kind: "save", key: "dex", tokenId: pc.id, effect: { purpose: "repeat-save" } };
  inbox.updateOffers([escape, repeat]);
  inbox.update([{ id: "spell", casterId: "caster", saveAbility: "dex", hits: [{ id: npc.id }, { id: pc.id }] }]);
  assert.deepEqual(state().items.map(({ tokenId }) => tokenId), ["npc", "npc"]);
  assert.deepEqual(state().availableOffers, ["offer:npc", "offer:pc"]);
  changePlayer({ role: "GM", metadata: { "chat.overhead.avatar.v1": { tokenId: pc.id } } });
  assert.equal(state().items.filter(({ tokenId }) => tokenId === "pc").length, 2);
  assert.equal(state().items[0].tokenId, pc.id);

  inbox.updateOffers([escape, { ...repeat, status: "rolled", total: 17 }]);
  assert.ok(!state().items.some(({ key }) => key === repeat.id));
  assert.ok(state().availableOffers.includes(repeat.id));
  inbox.handle({ type: "roll-inbox-take", key: repeat.id, client: "chat", mode: "advantage", fromChat: true });
  const claim = messages.findLast(packet => packet.type === "roll-inbox-start");
  assert.equal(claim.job.entry.total, 17);
  assert.equal(claim.mode, "advantage");
});

test("the GM queues only the selected player avatar, including a restored local avatar", async context => {
  let refreshAvatar, playerChanged;
  const storage = new Map();
  const globals = {
    localStorage: { getItem: key => storage.get(key) ?? null },
    window: { addEventListener(type, listener) { if (type === "storage") refreshAvatar = listener; } },
  };
  for (const [key, value] of Object.entries(globals)) {
    const previous = Object.getOwnPropertyDescriptor(globalThis, key);
    Object.defineProperty(globalThis, key, { value, configurable: true });
    context.after(() => previous ? Object.defineProperty(globalThis, key, previous) : delete globalThis[key]);
  }
  const base = { type: "IMAGE", layer: "CHARACTER", visible: true, createdUserId: "player" };
  const pc = { ...base, id: "pc", metadata: { [PLAYER_CHARACTER_MARKER]: { id: "one" } } };
  const other = { ...base, id: "other", metadata: { [PLAYER_CHARACTER_MARKER]: { id: "two" } } };
  const npc = { ...base, id: "npc", metadata: {} };
  const obr = {
    player: { id: "gm", getRole: async () => "GM", getMetadata: async () => ({}),
      onChange: listener => { playerChanged = listener; } },
    room: { id: "room" },
    scene: { isReady: async () => true, items: { getItems: async () => [pc, other, npc] } },
  };
  const key = avatarStorageKey(obr);
  storage.set(key, pc.id);
  const messages = [];
  const inbox = setupRollInbox(obr, { outcomesReady: combatOutcomesReady, canRollAttack: canRollCombatAttack,
    concentrationCount: concentrationSaveCount });
  context.after(() => inbox.reset());
  inbox.attach({ postMessage: packet => messages.push(packet) });
  await new Promise(setImmediate);
  inbox.update([{ id: "spell", casterId: "caster", saveAbility: "dex", hits: [npc, pc, other] }]);
  const queued = () => messages.findLast(packet => packet.type === "roll-inbox-state").items.map(item => item.tokenId);
  assert.deepEqual(queued(), ["pc", "npc"]);
  storage.set(key, other.id);
  refreshAvatar({ key });
  assert.deepEqual(queued(), ["other", "npc"]);
  playerChanged({ role: "GM", metadata: { [AVATAR]: { tokenId: "" } } });
  assert.deepEqual(queued(), ["npc"]);
  refreshAvatar({ key });
  assert.deepEqual(queued(), ["npc"]);
  playerChanged({ role: "GM", metadata: { [AVATAR]: { tokenId: pc.id } } });
  inbox.handle({ type: "roll-inbox-take", client: "gm-view" });
  assert.equal(messages.findLast(packet => packet.type === "roll-inbox-start").job.tokenId, pc.id);
});
