import assert from "node:assert/strict";
import { AsyncLocalStorage } from "node:async_hooks";
import { registerHooks } from "node:module";
import test from "node:test";
import { setTimeout as wait } from "node:timers/promises";

const mocked = registerHooks({
  resolve(specifier, context, next) {
    if (specifier === "../obr.js") return { url: "data:text/javascript,export default {};", shortCircuit: true };
    return next(specifier, context);
  },
});
globalThis.window = { location: new URL("https://example.test") };
const { default: motif } = await import("../motif/manifest.json", { with: { type: "json" } });
await import("../motif/configuration-backup.js?v=" + motif.version);
mocked.deregister();
delete globalThis.window;
const { claimHosting, reclaimHosting, restoreHandoffCopy, setupHosting, syncHostingData } = await import("../hosting.js");
const { HOSTING } = await import("../hosting-state.js");
const { callHost } = await import("../hosting-rpc.js?v=3.5.0");
const { hostData, hostingRecovery, savedCombatOffer, savedCombatSync, savedHostSync } = await import("../hosting-data.js?v=4.0.3");
const { setupGMActions } = await import("../gm-actions.js");
const { skillConnections, writeSkills } = await import("../skills.js?v=3.5.0");

function room(t) {
  const local = new AsyncLocalStorage();
  for (const prop of ["window", "localStorage"]) {
    Object.defineProperty(globalThis, prop, { configurable: true, get: () => local.getStore()?.[prop] });
    t.after(() => { delete globalThis[prop]; });
  }
  let metadata = {}, scene = {};
  const clients = [], frames = [], items = [];
  function emit(type, data) {
    for (const client of clients.filter(client => client.online)) client.run(() => {
      const value = type === "party" ? clients.filter(c => c.online && c !== client)
        .map(({ id, role, connectionId }) => ({ id, role, connectionId })) : data;
      for (const listener of client.events[type] ?? []) listener(structuredClone(value));
    });
  }
  function client(id, role = "GM") {
    const storage = new Map();
    const connectionId = id + "-connection";
    const entry = {
      id, role, connectionId, online: true, events: {}, frames: new Set(),
      window: { location: new URL("https://example.test"), addEventListener(type, cb) { on(type, cb); } },
      localStorage: { getItem: (k) => storage.get(k) ?? null, setItem: (k, v) => storage.set(k, v), removeItem: (k) => storage.delete(k) },
      run: (fn) => local.run(entry, fn),
    };
    function on(type, fn) { (entry.events[type] ??= new Set()).add(fn); return () => entry.events[type].delete(fn); }
    const party = () => clients.filter(c => c.online && c.id !== id).map(({ id, role, connectionId }) => ({ id, role, connectionId }));
    const obr = entry.obr = {
      player: { id, getRole: async () => entry.role, getConnectionId: async () => connectionId, getMetadata: async () => ({}),
        onChange: fn => on("player", fn),
        async setMetadata() {} },
      room: { id: "room", getPermissions: async () => ["CHARACTER_UPDATE"], getMetadata: async () => structuredClone(metadata),
        onMetadataChange: fn => on("metadata", fn), async setMetadata(patch) {
        metadata = { ...metadata, ...structuredClone(patch) }; emit("metadata", metadata);
      } },
      party: { getPlayers: async () => party(), onChange: fn => on("party", fn) },
      scene: { isReady: async () => true, getMetadata: async () => structuredClone(scene), onReadyChange: fn => on("scene", fn),
        async setMetadata(patch) { Object.assign(scene, patch); }, items: {
          async getItems(ids) { return structuredClone(Array.isArray(ids) ? items.filter(i => ids.includes(i.id)) : items); },
          async updateItems(ids, apply) {
            const found = await this.getItems(ids);
            apply(found);
            for (const item of found) Object.assign(items.find(i => i.id === item.id), item);
          },
        } },
      broadcast: {
        onMessage(channel, fn) { const listener = { channel, fn }; entry.frames.add(listener); return () => entry.frames.delete(listener); },
        async sendMessage(channel, data, { destination }) {
          frames.push({ channel, data });
          for (const to of clients.filter(c => c.online && (destination === "ALL" || (destination === "LOCAL") === (c === entry)))) {
            queueMicrotask(() => to.run(() => {
              for (const listener of to.frames) if (listener.channel === channel) listener.fn({ connectionId, data: structuredClone(data) });
            }));
          }
        },
      },
    };
    entry.start = (onReturn) => entry.run(() => setupHosting(obr, setupGMActions(obr), onReturn));
    entry.offline = () => { entry.online = false; emit("party", []); };
    entry.onlineAgain = () => { entry.online = true; emit("party", []); };
    clients.push(entry);
    t.after(() => entry.run(() => { for (const stop of entry.events.pagehide ?? []) stop(); }));
    return entry;
  }
  return { client, read: () => metadata[HOSTING], scene, items, frames, expire() { metadata[HOSTING].expires = Date.now() - 1; },
    async until(fn) { for (let i = 0; i < 30; i++) { if (await fn()) return; await wait(25); } throw Error("State did not settle."); } };
}

test("a co-GM can change combat through the host but cannot invoke destructive operations", async t => {
  const h = room(t), gm = h.client("a"), co = h.client("b"), player = h.client("player", "PLAYER");
  gm.run(() => writeSkills(gm.obr, "gm", { enabled: false }));
  co.run(() => writeSkills(co.obr, "gm", { enabled: false }));
  gm.start();
  await h.until(() => h.read()?.ready);
  assert.equal(gm.run(() => hostData(gm.obr)).catalog.enabled, false);
  await co.run(() => callHost(co.obr, "combat", { enabled: true }));
  assert.equal(gm.run(() => hostData(gm.obr)).catalog.enabled, true);
  assert.equal(co.run(() => hostData(co.obr)).catalog.enabled, false);
  assert.ok(h.frames.some(frame => frame.data.kind === "request" && frame.data.payload && frame.data.action === undefined));
  await assert.rejects(co.run(() => callHost(co.obr, "delete", { id: "somebody" })), /unavailable/);
  await assert.rejects(co.run(() => callHost(co.obr, "disable-entry", {})), /different scene|Only the host/);
  await assert.rejects(player.run(() => callHost(player.obr, "sync")), /active GM host/);
});

test("the synced successor claims while primary is offline and the primary can reclaim with the successor's data", async t => {
  const h = room(t), primary = h.client("a"), co = h.client("b");
  let prompted = 0;
  primary.start(() => { prompted++; });
  co.start();
  await h.until(() => h.read()?.ready);
  await primary.run(() => writeSkills(primary.obr, "gm", { enabled: true, friendlyFire: "aoe" }));
  assert.deepEqual(await co.run(() => callHost(co.obr, "combat-settings")), { enabled: true, friendlyFire: "aoe" });
  const snapshot = await co.run(() => syncHostingData(co.obr));
  assert.equal(snapshot.from, "a");
  assert.equal((await co.run(() => savedHostSync(co.obr))).data.catalog.enabled, true);
  await assert.rejects(co.run(() => claimHosting(co.obr, { currentData: true })), /GM is hosting/);
  primary.offline();
  await assert.rejects(co.run(() => claimHosting(co.obr)), /grace period/);
  h.expire();
  await assert.rejects(co.run(() => callHost(co.obr, "combat", { enabled: false })), /active GM host/);
  await co.run(() => claimHosting(co.obr, { currentData: true }));
  assert.equal(h.read().host, "b");
  assert.equal(co.run(() => hostData(co.obr)).catalog.enabled, true);
  await co.run(() => callHost(co.obr, "combat", { enabled: false }));
  primary.onlineAgain();
  await h.until(() => prompted === 1);
  const review = await primary.run(() => syncHostingData(primary.obr));
  await primary.run(() => reclaimHosting(primary.obr, true, review));
  assert.equal(h.read().host, "a");
  assert.equal(primary.run(() => hostData(primary.obr)).catalog.enabled, false);
  assert.equal((await co.run(() => skillConnections(co.obr))).gm.id, "a");
});

test("two colliding claims leave a single confirmed host", async t => {
  const h = room(t), primary = h.client("a"), first = h.client("b"), second = h.client("c");
  primary.start();
  await h.until(() => h.read()?.ready);
  primary.offline();
  h.expire();
  const result = await Promise.allSettled([
    first.run(() => claimHosting(first.obr)),
    second.run(() => claimHosting(second.obr)),
  ]);
  assert.equal(result.filter(item => item.status === "fulfilled").length, 1);
  assert.equal(h.read().ready, true);
  assert.ok(["b", "c"].includes(h.read().host));
});

test("co-GM edits use the host scene and persist grants, stats, quickbar, equipment and entry", async t => {
  const { TOKEN_PROFILE } = await import("../token-profile.js");
  const { readTokenStats, TOKEN_STATS } = await import("../stats.js");
  const { CHARACTER_ENTRY } = await import("../player-characters.js");
  const h = room(t), gm = h.client("a"), co = h.client("b");
  const token = { id: "token-a", name: "A", type: "IMAGE", visible: true, layer: "CHARACTER", createdUserId: "a",
    image: { url: "https://example.test/avatar.png", mime: "image/png", width: 100, height: 100 },
    grid: { dpi: 100, offset: { x: 0, y: 0 } }, position: { x: 22, y: 7 },
    metadata: { [TOKEN_PROFILE]: { quickbar: [{ kind: "emote", emote: { id: "heart" }, name: "" }] } } };
  h.items.push(token);
  gm.start();
  await h.until(() => h.read()?.ready);
  const edit = await co.run(() => callHost(co.obr, "edit-view"));
  const tokenId = token.id, scene = edit.scene;
  const send = (action, data) => co.run(() => callHost(co.obr, action, { tokenId, scene, ...data }));
  await assert.rejects(send("team", { scene: "different" }), /different scene/);
  await send("grant", { id: "missile", kind: "spell", granted: true });
  await send("grant", { id: "maul", kind: "weapon", granted: true });
  await send("grant", { id: "maul", kind: "weapon", granted: true });
  const slots = token.metadata[TOKEN_PROFILE].quickbar;
  assert.equal(slots[0].emote.id, "heart");
  assert.deepEqual(slots[1], { kind: "spell", skill: "missile" });
  assert.deepEqual(slots[2], { kind: "weapon", weapon: "maul" });
  assert.equal(slots[3], null);
  assert.deepEqual(slots[9], { kind: "spell", skill: "sleep" });
  await send("equipment", { field: "weapon", value: "maul" });
  await send("equipment", { field: "facing", value: 225 });
  await assert.rejects(send("equipment", { field: "facing", value: 15 }), /valid facing direction/);
  assert.equal(token.metadata[TOKEN_PROFILE].equipment.facing, 225);
  await send("equipment", { field: "facing", value: 0 });
  await send("quickbar", { index: 0, value: { kind: "spell", skill: "missile" } });
  await send("set-entry", {});
  await send("register-character", { owner: "b" });
  const stats = readTokenStats(token);
  await send("stats", { scores: stats.scores, details: { ...stats.details, ac: 17 }, editable: true, expected: JSON.stringify(stats) });
  assert.equal(token.metadata[TOKEN_PROFILE].equipment.weapon, "maul");
  assert.equal(token.metadata[TOKEN_PROFILE].equipment.facing, 0);
  assert.equal(token.metadata[TOKEN_PROFILE].quickbar[0].skill, "missile");
  assert.equal(token.metadata[TOKEN_STATS].details.ac, 17);
  assert.equal(token.createdUserId, "b");
  assert.deepEqual(h.scene[CHARACTER_ENTRY], { x: 22, y: 7 });
  const genericId = "generic-00000000-0000-4000-8000-000000000053";
  const action = { name: "Strike", text: "", output: "announce", animationFrom: { kind: "weapon", id: "maul" } };
  await send("generic-actions", { changes: [[genericId, action]] });
  assert.deepEqual(token.metadata[TOKEN_PROFILE].genericActions[genericId], action);
  assert.ok(token.metadata[TOKEN_PROFILE].quickbar.some(slot => slot?.action === genericId));
  await assert.rejects(send("generic-actions", { changes: [[genericId, null]] }), /Only the host can delete/);

});

test("reclaim with the primary copy preserves the acting host’s copy for recovery", async t => {
  const h = room(t), primary = h.client("a"), co = h.client("b");
  primary.start();
  co.run(() => writeSkills(co.obr, "gm", { enabled: false }));
  co.start();
  await h.until(() => h.read()?.ready);
  await primary.run(() => writeSkills(primary.obr, "gm", { enabled: true }));
  primary.offline();
  h.expire();
  await co.run(() => claimHosting(co.obr));
  assert.equal(h.read().host, "b");
  assert.equal(co.run(() => hostData(co.obr)).catalog.enabled, false);
  primary.onlineAgain();
  const reviewed = await primary.run(() => syncHostingData(primary.obr));
  await primary.run(() => reclaimHosting(primary.obr, false, reviewed));
  assert.equal(primary.run(() => hostData(primary.obr)).catalog.enabled, true);
  assert.equal((await primary.run(() => hostingRecovery(primary.obr))).catalog.enabled, false);
  await assert.rejects(co.run(() => restoreHandoffCopy(co.obr)), /Only the active host/);
  await primary.run(() => restoreHandoffCopy(primary.obr));
  assert.equal(primary.run(() => hostData(primary.obr)).catalog.enabled, false);
});


const missingSkill = "custom-00000000-0000-4000-8000-000000000001";
const existingSkill = "custom-00000000-0000-4000-8000-000000000002";
const combatDefinition = (name) => ({ name, kind: "skill", uses: "weapon", toHit: "", damageRows: [], saveAbility: "dex" });

test("a co-GM can claim with the automatic combat copy and the returning primary can edit the same catalog", async t => {
  const h = room(t), primary = h.client("a"), co = h.client("b");
  primary.start();
  await h.until(() => h.read()?.ready);
  primary.run(() => writeSkills(primary.obr, "gm", { enabled: true, catalog: { [missingSkill]: combatDefinition("Trip") } }));
  co.start();
  await h.until(async () => Boolean(await co.run(() => savedCombatSync(co.obr))));
  assert.equal(await co.run(() => savedHostSync(co.obr)), null);
  primary.offline();
  h.expire();
  await co.run(() => claimHosting(co.obr, { combatData: true }));
  primary.onlineAgain();
  const editor = await primary.run(() => callHost(primary.obr, "edit-view"));
  assert.equal(editor.config.enabled, true);
  assert.equal(editor.config.catalog[missingSkill].name, "Trip");
  await primary.run(() => callHost(primary.obr, "combat", { friendlyFire: "disabled" }));
  assert.equal(co.run(() => hostData(co.obr)).catalog.friendlyFire, "disabled");
  assert.equal(h.read().host, co.id);
});

test("the returning primary can offer missing combat data without replacing co-GM edits or reclaiming", async t => {
  const h = room(t), primary = h.client("a"), co = h.client("b");
  primary.start();
  await h.until(() => h.read()?.ready);
  primary.run(() => writeSkills(primary.obr, "gm", { enabled: true, friendlyFire: "aoe", catalog: {
    [missingSkill]: combatDefinition("Trip"), [existingSkill]: combatDefinition("Primary edit"),
  } }));
  primary.offline();
  h.expire();
  await co.run(() => claimHosting(co.obr));
  co.run(() => writeSkills(co.obr, "gm", { friendlyFire: "disabled", catalog: { [existingSkill]: combatDefinition("Co-GM edit") } }));
  co.start();
  primary.onlineAgain();
  await primary.run(() => callHost(primary.obr, "offer-combat", { catalog: hostData(primary.obr).catalog }));
  assert.ok(co.run(() => savedCombatOffer(co.obr)));
  await assert.rejects(primary.run(() => callHost(primary.obr, "apply-combat-offer")), /Only the current host/);
  assert.deepEqual(await co.run(() => callHost(co.obr, "apply-combat-offer")), { definitions: 1, spellSounds: 0, settings: 1 });
  const editor = await primary.run(() => callHost(primary.obr, "edit-view"));
  assert.equal(editor.config.catalog[missingSkill].name, "Trip");
  assert.equal(editor.config.catalog[existingSkill].name, "Co-GM edit");
  assert.equal(editor.config.friendlyFire, "disabled");
  assert.equal(editor.config.enabled, true);
  assert.equal(h.read().host, co.id);
});

test("editing a known grant preserves saved grants with unavailable definitions", async () => {
  const { updateGrant } = await import("../gm-combat.js");
  const config = { customSkillsByToken: { t: [missingSkill] }, catalog: { [existingSkill]: combatDefinition("Known") } };
  updateGrant(config, "t", { id: existingSkill, kind: "skill", name: "Known" }, true);
  assert.deepEqual(config.customSkillsByToken.t, [missingSkill, existingSkill]);
  updateGrant(config, "t", { id: existingSkill, kind: "skill", name: "Known" }, false);
  assert.deepEqual(config.customSkillsByToken.t, [missingSkill]);
});

test("only the active host can clear shared chat history", async t => {
  const { CHAT_CLEAR } = await import("../chat-recovery.js");
  const h = room(t), host = h.client("a"), co = h.client("b");
  host.start();
  await h.until(() => h.read()?.ready);
  await assert.rejects(co.run(() => callHost(co.obr, "clear-chat-history")), /Only the host/);
  assert.equal((await host.obr.room.getMetadata())[CHAT_CLEAR], undefined);
  await host.run(() => callHost(host.obr, "clear-chat-history"));
  const marker = (await host.obr.room.getMetadata())[CHAT_CLEAR];
  assert.match(marker, /^[a-f0-9-]{36}$/);
  await host.run(() => callHost(host.obr, "clear-chat-history"));
  assert.notEqual((await host.obr.room.getMetadata())[CHAT_CLEAR], marker);
});

test("combat history can be cleared only by the host for the confirmed scene", async t => {
  const { COMBAT_HISTORY_CLEAR, COMBAT_HISTORY_SCENE } = await import("../combat-log.js");
  const h = room(t), host = h.client("a"), co = h.client("b");
  const scene = crypto.randomUUID();
  host.start();
  await h.until(() => h.read()?.ready);
  await host.obr.scene.setMetadata({ [COMBAT_HISTORY_SCENE]: scene });
  await assert.rejects(co.run(() => callHost(co.obr, "clear-combat-history", { scene })), /Only the host/);
  await assert.rejects(host.run(() => callHost(host.obr, "clear-combat-history", { scene: crypto.randomUUID() })), /history changed/);
  await host.run(() => callHost(host.obr, "clear-combat-history", { scene }));
  const metadata = await host.obr.scene.getMetadata();
  assert.equal(metadata[COMBAT_HISTORY_CLEAR], scene);
  assert.notEqual(metadata[COMBAT_HISTORY_SCENE], scene);
});
