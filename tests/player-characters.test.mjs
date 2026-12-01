import assert from "node:assert/strict";
import { AsyncLocalStorage } from "node:async_hooks";
import test from "node:test";
import { setImmediate, setTimeout } from "node:timers/promises";
import {
  CHARACTER_CHANNEL, CHARACTER_ENTRY, CHARACTER_ID, characterEntry, planCharacterLibrary, readCharacterLibrary,
  setPlayerCharacter, setSavedCharacterOwner, setupCharacterPlacement,
} from "../player-characters.js";
import { ARRIVAL, linkKey } from "../discord-arrivals/model.mjs";
import { TOKEN_PROFILE } from "../token-profile.js";
import { TOKEN_STATS } from "../stats.js";

function item(id, attributes) {
  return {
    id, name: "Hearth Owl", type: "IMAGE", layer: "CHARACTER", visible: true,
    image: { url: "https://example.test/owl.png", mime: "image/png", width: 256, height: 256 },
    grid: { dpi: 256, offset: { x: 128, y: 128 } }, scale: { x: 1, y: 1 },
    position: { x: 200, y: 300 }, metadata: {}, ...attributes,
  };
}

function harness(t) {
  const scope = new AsyncLocalStorage();
  t.after(() => { scene = undefined; emit("ready", false); });
  for (const key of ["localStorage", "window"]) {
    Object.defineProperty(globalThis, key, { configurable: true, get: () => scope.getStore()?.[key] });
    t.after(() => { delete globalThis[key]; });
  }
  const clients = [];
  let scene;
  let room = {};
  let spawnCount = 0;
  const emit = (kind, value) => {
    for (const client of clients) client.run(() => client.events[kind]?.(value));
  };
  const sdkItems = {
    async getItems(filter) {
      const items = scene?.items ?? [];
      return structuredClone(Array.isArray(filter) ? items.filter(({ id }) => filter.includes(id))
        : typeof filter === "function" ? items.filter(filter) : items);
    },
    async updateItems(ids, change) {
      const selected = await this.getItems(ids);
      change(selected);
      for (const updated of selected) Object.assign(scene.items.find(({ id }) => id === updated.id), updated);
      emit("items", structuredClone(scene.items));
    },
    async addItems(items) {
      assert.ok(items.every(({ id }) => !scene.items.some((existing) => existing.id === id)));
      scene.items.push(...structuredClone(items));
      spawnCount += items.length;
      emit("items", structuredClone(scene.items));
    },
  };
  function buildImage(image, grid) {
    const target = item("", { image, grid });
    const builder = { build: () => target };
    for (const key of ["id", "name", "layer", "position", "scale", "createdUserId", "metadata"]) {
      builder[key] = (value) => { target[key] = value; return builder; };
    }
    return builder;
  }
  function client(id, role) {
    const connectionId = id + "-connection";
    const data = new Map();
    const c = { id, role, connectionId, name: id, events: {}, selected: [], views: [],
      window: { addEventListener() {} },
      localStorage: { getItem: (key) => data.get(key) ?? null, setItem: (key, value) => data.set(key, value) },
    };
    c.run = (task) => scope.run(c, task);
    const obr = c.obr = {
      player: { id, getRole: async () => role, getConnectionId: async () => connectionId },
      room: { id: "room", getMetadata: async () => room, onMetadataChange(fn) { c.events.room = fn; },
        getPermissions: async () => ["CHARACTER_UPDATE", "CHARACTER_OWNER_ONLY"] },
      scene: {
        isReady: async () => Boolean(scene), items: {
          ...sdkItems, onChange(fn) { c.events.items = fn; },
        },
        getMetadata: async () => scene.metadata, onReadyChange(fn) { c.events.ready = fn; },
        onMetadataChange(fn) { c.events.scene = fn; },
      },
      party: { onChange(fn) { c.events.party = fn; }, async getPlayers() {
        return clients.filter((other) => other !== c).map(({ id, role, name, connectionId }) => ({ id, role, name, connectionId }));
      } },
      broadcast: {
        onMessage(channel, fn) { assert.equal(channel, CHARACTER_CHANNEL); c.receive = fn; },
        async sendMessage(channel, data, { destination }) {
          if (channel !== CHARACTER_CHANNEL) return;
          if (data.kind === "view") c.views.push(data);
          for (const target of clients) {
            if (destination === "LOCAL" && target !== c) continue;
            queueMicrotask(() => target.run(() => target.receive?.({ connectionId, data })));
          }
        },
      },
    };
    c.send = (kind) => c.run(() => obr.broadcast.sendMessage(CHARACTER_CHANNEL, { kind }, { destination: "LOCAL" }));
    c.start = () => c.run(() => setupCharacterPlacement(obr, buildImage, async id => c.selected.push(id)));
    clients.push(c);
    return c;
  }
  return {
    client, spawnCount: () => spawnCount,
    open(next) { scene = undefined; emit("ready", false); scene = next; emit("ready", true); },
    link(owner, link) { room = { ...room, [linkKey(owner)]: link }; emit("room", room); },
    async settle() { for (let i = 0; i < 8; i++) await setImmediate(); },
    async edited() { emit("items", structuredClone(scene.items)); await setTimeout(160); },
  };
}

test("a prepared character reconnects, spawns once, and returns with its updated setup", async (t) => {
  const h = harness(t);
  const gm = h.client("gm", "GM");
  const owner = h.client("owner", "PLAYER");
  const visitor = h.client("visitor", "PLAYER");
  const original = item(crypto.randomUUID(), {
    createdUserId: "gm", metadata: { [TOKEN_PROFILE]: { grants: { spells: ["missile"] } } },
  });
  const first = { items: [original], metadata: {} };
  h.open(first);
  await gm.run(() => setPlayerCharacter(gm.obr, original.id, { registered: true, owner: owner.id, current: () => true }));
  assert.equal(original.createdUserId, "owner");
  const initial = gm.run(() => readCharacterLibrary(gm.obr));
  assert.equal(initial.characters[0].owner, "owner");
  assert.equal(planCharacterLibrary(initial, { characters: [], excludedArrivals: [] }, false).library.characters[0].owner, "");

  gm.start();
  owner.start();
  visitor.start();
  await h.settle();
  assert.deepEqual(owner.selected, [original.id]);
  assert.deepEqual(visitor.selected, []);

  const newScene = { items: [], metadata: { [CHARACTER_ENTRY]: { x: 20, y: 10 } } };
  h.open(newScene);
  await h.settle();
  assert.equal(owner.views.at(-1).place, true);
  await visitor.send("place");
  await Promise.all([owner.send("place"), owner.send("place")]);
  await h.settle();
  assert.equal(h.spawnCount(), 1);
  const [placed] = newScene.items;
  assert.equal(placed.createdUserId, "owner");
  assert.deepEqual(placed.position, { x: 20, y: 10 });
  assert.deepEqual(placed.metadata[TOKEN_PROFILE].grants.spells, ["missile"]);
  assert.equal(owner.selected.at(-1), placed.id);

  placed.metadata[TOKEN_PROFILE].quickbar[0] = { kind: "emote", emote: { id: "heart" } };
  await h.edited();
  h.open(first);
  await h.settle();
  assert.deepEqual(original.position, { x: 200, y: 300 });
  assert.equal(original.metadata[TOKEN_PROFILE].quickbar[0].emote.id, "heart");
  assert.equal(owner.selected.at(-1), original.id);

  const defaultScene = { items: [], metadata: {} };
  h.open(defaultScene);
  await h.settle();
  assert.equal(owner.views.at(-1).place, true);
  await owner.send("place");
  await h.settle();
  assert.deepEqual(defaultScene.items[0].position, { x: 0, y: 0 });
  assert.deepEqual(defaultScene.metadata, {});

  h.open({ items: [], metadata: { [CHARACTER_ENTRY]: null } });
  await h.settle();
  assert.match(owner.views.at(-1).error, /placement is disabled/);
  const id = initial.characters[0].id;
  await gm.run(() => setSavedCharacterOwner(gm.obr, id, visitor.id, () => true));
  assert.equal(gm.run(() => readCharacterLibrary(gm.obr)).characters[0].owner, visitor.id);
});

test("a confirmed Discord arrival is registered when the owner link and item agree", async (t) => {
  const h = harness(t);
  const gm = h.client("gm", "GM");
  const owner = h.client("owner", "PLAYER");
  const id = crypto.randomUUID();
  const original = item(id, { createdUserId: "owner", metadata: {
    [ARRIVAL]: { profile: "discord-profile", needsVision: false },
    [TOKEN_STATS]: { scores: { str: 17 } },
  } });
  h.open({ items: [original], metadata: {} });
  gm.start();
  owner.start();
  await h.settle();
  assert.equal(gm.run(() => readCharacterLibrary(gm.obr)).characters.length, 0);
  h.link("owner", { tokenId: id, profile: "discord-profile" });
  await h.edited();
  const [saved] = gm.run(() => readCharacterLibrary(gm.obr)).characters;
  assert.equal(saved.id, id);
  assert.equal(saved.owner, owner.id);
  assert.equal(saved.art.token.stats.scores.str, 17);
  assert.equal(original.metadata[CHARACTER_ID].id, id);
  await gm.run(() => setPlayerCharacter(gm.obr, original.id, { registered: false, owner: "", current: () => true }));
  await h.edited();
  assert.equal(gm.run(() => readCharacterLibrary(gm.obr)).characters.length, 0);
});

test("entry resolution prefers the scene setting, then Discord Arrivals, then the origin", () => {
  const arrivals = { "chat.overhead.discord-arrivals/config": { spawn: { x: 3, y: -5 } } };
  assert.deepEqual(characterEntry({}), { x: 0, y: 0 });
  assert.deepEqual(characterEntry(arrivals), { x: 3, y: -5 });
  assert.deepEqual(characterEntry({ ...arrivals, [CHARACTER_ENTRY]: { x: 9, y: 8 } }), { x: 9, y: 8 });
  assert.equal(characterEntry({ ...arrivals, [CHARACTER_ENTRY]: null }), null);
  assert.deepEqual(characterEntry({ "chat.overhead.discord-arrivals/config": { spawn: { x: 3 } } }), { x: 0, y: 0 });
});
