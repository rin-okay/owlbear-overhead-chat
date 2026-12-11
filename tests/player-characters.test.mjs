import assert from "node:assert/strict";
import { AsyncLocalStorage } from "node:async_hooks";
import test from "node:test";
import { setImmediate, setTimeout } from "node:timers/promises";
import {
  CHARACTER_CHANNEL, CHARACTER_ENTRY, CHARACTER_ID, characterEntry, planCharacterLibrary, readCharacterLibrary, requestGMCharacterPlacement,
  setPlayerCharacter, setSavedCharacterOwner, setupCharacterPlacement, writeLibrary,
} from "../player-characters.js";
import { LIBRARY_LINK, addLibraryFolder, deleteLibraryFolder, libraryFolders, libraryView, moveLibraryEntry, placeLibraryToken, removeLibraryEntry, saveLibrarySelection, setupTokenLibrarySync } from "../token-library.js";
import { ARRIVAL, CONFIG, linkKey } from "../discord-arrivals/model.mjs";
import { TOKEN_PROFILE } from "../token-profile.js";
import { TOKEN_STATS } from "../stats.js";
import { HIDE_MONSTER_ROLLS, PLAYER_CHARACTER_MARKER } from "../rules.js";
import { hideMonsterRoll } from "../monster-rolls.js";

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
    const c = { id, role, connectionId, name: id, events: {}, selected: [], views: [], receivers: new Set(),
      roomReads: 0,
      window: { addEventListener() {} },
      localStorage: { getItem: (key) => data.get(key) ?? null, setItem: (key, value) => data.set(key, value) },
    };
    c.run = (task) => scope.run(c, task);
    const obr = c.obr = {
      player: { id, getRole: async () => role, getConnectionId: async () => connectionId, getMetadata: async () => ({}),
        onChange(fn) { c.events.player = fn; } },
      room: { id: "room", getMetadata: async () => { c.roomReads++; return room; }, onMetadataChange(fn) { c.events.room = fn; },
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
        onMessage(channel, fn) {
          assert.equal(channel, CHARACTER_CHANNEL);
          c.receivers.add(fn);
          return () => c.receivers.delete(fn);
        },
        async sendMessage(channel, data, { destination }) {
          if (channel !== CHARACTER_CHANNEL) return;
          if (data.kind === "view") c.views.push(data);
          for (const target of clients) {
            if (destination === "LOCAL" && target !== c) continue;
            queueMicrotask(() => target.run(() => { for (const fn of target.receivers) fn({ connectionId, data }); }));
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
    client, buildImage, spawnCount: () => spawnCount,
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

  await h.edited();
  const readsBeforeMovement = [gm.roomReads, owner.roomReads, visitor.roomReads];
  placed.position = { x: 150, y: 300 };
  placed.scale.x = -placed.scale.x;
  await h.edited();
  assert.deepEqual([gm.roomReads, owner.roomReads, visitor.roomReads], readsBeforeMovement);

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
  assert.equal(original.metadata[CHARACTER_ID], undefined);
});

test("entry resolution prefers the scene setting, then Discord Arrivals, then the origin", () => {
  const arrivals = { "chat.overhead.discord-arrivals/config": { spawn: { x: 3, y: -5 } } };
  assert.deepEqual(characterEntry({}), { x: 0, y: 0 });
  assert.deepEqual(characterEntry(arrivals), { x: 3, y: -5 });
  assert.deepEqual(characterEntry({ ...arrivals, [CHARACTER_ENTRY]: { x: 9, y: 8 } }), { x: 9, y: 8 });
  assert.equal(characterEntry({ ...arrivals, [CHARACTER_ENTRY]: null }), null);
  assert.deepEqual(characterEntry({ "chat.overhead.discord-arrivals/config": { spawn: { x: 3 } } }), { x: 0, y: 0 });
});


test("GM Place token shares the placement queue with the player and preserves ownership", async (t) => {
  const h = harness(t);
  const gm = h.client("gm", "GM");
  const owner = h.client("owner", "PLAYER");
  const old = item(crypto.randomUUID(), { createdUserId: gm.id });
  h.open({ items: [old], metadata: {} });
  await gm.run(() => setPlayerCharacter(gm.obr, old.id, { registered: true, owner: owner.id, current: () => true }));
  const [character] = gm.run(() => readCharacterLibrary(gm.obr)).characters;
  gm.start();
  owner.start();
  const next = { items: [], metadata: {} };
  h.open(next);
  await h.settle();
  assert.equal(owner.views.at(-1).place, true);
  await assert.rejects(owner.run(() => requestGMCharacterPlacement(owner.obr, character.id)), /Only the active GM/);
  const first = gm.run(() => requestGMCharacterPlacement(gm.obr, character.id));
  const repeated = gm.run(() => requestGMCharacterPlacement(gm.obr, character.id));
  await owner.send("place");
  assert.equal((await first).existing, false);
  assert.equal((await repeated).existing, true);
  await h.settle();
  assert.equal(h.spawnCount(), 1);
  assert.deepEqual(next.items[0].position, { x: 0, y: 0 });
  assert.equal(next.items[0].createdUserId, owner.id);
  assert.equal(owner.selected.at(-1), next.items[0].id);
});

test("an unassigned character can be placed as GM-owned without changing its saved owner", async (t) => {
  const h = harness(t);
  const gm = h.client("gm", "GM");
  const old = item(crypto.randomUUID(), { createdUserId: gm.id });
  h.open({ items: [old], metadata: {} });
  await gm.run(() => setPlayerCharacter(gm.obr, old.id, { registered: true, owner: "", current: () => true }));
  const [character] = gm.run(() => readCharacterLibrary(gm.obr)).characters;
  const blocked = { items: [], metadata: { [CHARACTER_ENTRY]: null } };
  h.open(blocked);
  gm.start();
  await assert.rejects(gm.run(() => requestGMCharacterPlacement(gm.obr, character.id)), /Set a map entry/);
  assert.equal(blocked.items.length, 0);
  const destination = { items: [], metadata: { [CHARACTER_ENTRY]: { x: 5, y: -5 } } };
  h.open(destination);
  await gm.run(() => requestGMCharacterPlacement(gm.obr, character.id));
  assert.equal(destination.items[0].createdUserId, gm.id);
  assert.deepEqual(destination.items[0].position, { x: 5, y: -5 });
  assert.equal(gm.run(() => readCharacterLibrary(gm.obr)).characters[0].owner, "");
});

test("recurring NPCs use the character library while keeping hidden rolls and GM placement", async (t) => {
  const h = harness(t);
  const gm = h.client("gm", "GM");
  const player = h.client("player", "PLAYER");
  const original = item(crypto.randomUUID(), { createdUserId: gm.id });
  h.open({ items: [original], metadata: {} });
  const register = (kind, id = original.id) => gm.run(() => setPlayerCharacter(gm.obr, id, {
    registered: true, owner: player.id, kind, current: () => true,
  }));
  const library = () => gm.run(() => readCharacterLibrary(gm.obr));
  const hideRolls = { [HIDE_MONSTER_ROLLS]: true };

  await register("pc");
  const key = library().characters[0].id;
  assert.equal(hideMonsterRoll(hideRolls, original), false);

  await register("npc");
  const saved = library();
  assert.equal(saved.characters.length, 1);
  assert.equal(saved.characters[0].id, key);
  assert.equal(saved.characters[0].kind, "npc");
  assert.equal(saved.characters[0].owner, "");
  assert.equal(hideMonsterRoll(hideRolls, original), true);
  assert.equal(hideMonsterRoll({}, original), false);
  const restored = planCharacterLibrary(saved, { characters: [], excludedArrivals: [] }, false).library;
  assert.equal(restored.characters[0].kind, "npc");

  const next = { items: [], metadata: {} };
  h.open(next);
  gm.start();
  player.start();
  await player.send("place");
  await h.settle();
  assert.equal(next.items.length, 0);
  await gm.run(() => requestGMCharacterPlacement(gm.obr, key));
  const [placed] = next.items;
  assert.equal(placed.createdUserId, gm.id);
  assert.equal(placed.metadata[PLAYER_CHARACTER_MARKER].kind, "npc");
  assert.equal(hideMonsterRoll(hideRolls, placed), true);

  await register("pc", placed.id);
  assert.equal(library().characters[0].id, key);
  assert.equal(library().characters[0].owner, player.id);
  assert.equal(hideMonsterRoll(hideRolls, placed), false);
});


test("the token library syncs linked setup across scenes and preserves each copy's current HP", async t => {
  const h = harness(t);
  const gm = h.client("gm", "GM");
  const source = item(crypto.randomUUID(), { metadata: { [TOKEN_STATS]: { details: { maxHP: 20, currentHP: 7 } } } });
  const first = { items: [source], metadata: {} };
  const second = { items: [], metadata: {} };
  h.open(first);
  gm.obr.player.getSelection = async () => [source.id];
  const current = () => true;
  const entry = await gm.run(() => saveLibrarySelection(gm.obr, ["monsters", "woods"], current));
  assert.deepEqual(gm.run(() => libraryView(readCharacterLibrary(gm.obr), [], "owl", "monsters").entries.map(x => x.id)), [entry.id]);
  assert.deepEqual(gm.run(() => libraryView(readCharacterLibrary(gm.obr), ["npcs"], "owl", "").entries), []);
  const linked = await gm.run(() => placeLibraryToken(gm.obr, h.buildImage, entry.id, { x: 32, y: 12 }, true, current));
  const independent = await gm.run(() => placeLibraryToken(gm.obr, h.buildImage, entry.id, { x: 100, y: 12 }, false, current));
  assert.equal(first.items.find(({ id }) => id === linked).metadata[TOKEN_STATS].details.currentHP, 20);
  assert.equal(first.items.find(({ id }) => id === independent).metadata[LIBRARY_LINK], undefined);
  gm.run(() => setupTokenLibrarySync(gm.obr, {
    read: () => ({ self: gm, gm }), subscribe(fn) { fn(); },
  }));
  h.open(second);
  const remote = await gm.run(() => placeLibraryToken(gm.obr, h.buildImage, entry.id, { x: 5, y: 6 }, true, current));
  await gm.run(() => gm.obr.scene.items.updateItems([remote], ([token]) => {
    token.metadata[TOKEN_STATS].details.maxHP = 30;
    token.metadata[TOKEN_STATS].details.currentHP = 3;
  }));
  await setTimeout(200);
  assert.equal(gm.run(() => readCharacterLibrary(gm.obr).tokens[0].art.token.stats.details.maxHP), 30);
  h.open(first);
  await setTimeout(200);
  const copied = first.items.find(({ id }) => id === linked);
  assert.deepEqual(copied.position, { x: 32, y: 12 });
  assert.equal(copied.metadata[TOKEN_STATS].details.maxHP, 30);
  assert.equal(copied.metadata[TOKEN_STATS].details.currentHP, 20);
  assert.equal(first.items.find(({ id }) => id === source.id).metadata[TOKEN_STATS].details.currentHP, 7);
  assert.equal(first.items.find(({ id }) => id === independent).metadata[TOKEN_STATS].details.maxHP, 20);
  const stored = gm.run(() => readCharacterLibrary(gm.obr));
  const restored = planCharacterLibrary(stored, { characters: [], excludedArrivals: [] }, false).library;
  assert.deepEqual(restored.tokens[0].path, ["monsters", "woods"]);
  assert.equal(restored.tokens[0].art.token.stats.details.currentHP, undefined);
});

test("moving and removing library entries preserves placed copies, and folder deletion moves its contents up", async t => {
  const h = harness(t);
  const gm = h.client("gm", "GM");
  const source = item(crypto.randomUUID());
  const scene = { items: [source], metadata: {} };
  h.open(scene);
  gm.obr.player.getSelection = async () => [source.id];
  const current = () => true;
  await gm.run(() => addLibraryFolder(gm.obr, ["npcs", "tavern", "staff"], current));
  const entry = await gm.run(() => saveLibrarySelection(gm.obr, ["monsters"], current));
  await assert.rejects(gm.run(() => moveLibraryEntry(gm.obr, entry.id, ["missing"], current)), /still exists/);
  await gm.run(() => moveLibraryEntry(gm.obr, entry.id, ["npcs", "tavern", "staff"], current));
  await gm.run(() => deleteLibraryFolder(gm.obr, ["npcs", "tavern"], current));
  let library = gm.run(() => readCharacterLibrary(gm.obr));
  assert.deepEqual(library.tokens[0].path, ["npcs", "staff"]);
  assert.equal(library.tokens[0].revision, entry.revision);
  assert.ok(libraryFolders(library).some(path => JSON.stringify(path) === '["npcs","staff"]'));
  await gm.run(() => deleteLibraryFolder(gm.obr, ["monsters"], current));
  library = gm.run(() => readCharacterLibrary(gm.obr));
  const restored = planCharacterLibrary(library, { characters: [], excludedArrivals: [] }, true).library;
  assert.ok(!libraryFolders(restored).some(path => path[0] === "monsters"));
  await gm.run(() => removeLibraryEntry(gm.obr, entry.id, current));
  assert.deepEqual(gm.run(() => readCharacterLibrary(gm.obr).tokens), []);
  assert.equal(scene.items[0].id, source.id);
  assert.equal(scene.items[0].metadata[LIBRARY_LINK].id, entry.id);
});

test("fresh linked and independent placements inherit legacy source audio and vision", async t => {
  const h = harness(t);
  const gm = h.client("gm", "GM");
  const audio = "io.github.rin-okay.motif-v2/audio-token";
  const vision = "com.battle-system.smoke/hasVision";
  const range = "com.battle-system.smoke/visionSourceRange";
  const transient = "com.battle-system.smoke/isVisionLight";
  const metadata = { [audio]: { userId: "listener" }, [vision]: true, [range]: "60", [transient]: true };
  const source = item(crypto.randomUUID(), { metadata });
  const scene = { items: [source], metadata: {} };
  h.open(scene);
  gm.obr.player.getSelection = async () => [source.id];
  const current = () => true;
  const entry = await gm.run(() => saveLibrarySelection(gm.obr, ["player characters"], current));
  const saved = gm.run(() => readCharacterLibrary(gm.obr));
  const restored = planCharacterLibrary(saved, { characters: [], excludedArrivals: [] }, true).library;
  assert.deepEqual(restored.tokens[0].art.placement, { [audio]: { userId: "listener" }, [vision]: true, [range]: "60" });

  delete saved.tokens[0].art.placement;
  gm.run(() => writeLibrary(gm.obr, saved));
  gm.run(() => setupTokenLibrarySync(gm.obr, {
    read: () => ({ self: gm, gm }), subscribe(fn) { fn(); },
  }));
  await setTimeout(200);
  const repaired = gm.run(() => readCharacterLibrary(gm.obr).tokens[0]);
  assert.equal(repaired.revision, entry.revision);
  assert.deepEqual(repaired.art.placement, restored.tokens[0].art.placement);

  for (const linked of [true, false]) {
    const id = await gm.run(() => placeLibraryToken(gm.obr, h.buildImage, entry.id, { x: 32, y: 12 }, linked, current));
    const placed = scene.items.find(token => token.id === id);
    assert.deepEqual(placed.metadata[audio], { userId: "listener" });
    assert.equal(placed.metadata[vision], true);
    assert.equal(placed.metadata[range], "60");
    assert.equal(placed.metadata[transient], undefined);
  }
});

test("F5 places the registered player character at the drop position and assigns the avatar", async t => {
  const h = harness(t);
  const gm = h.client("gm", "GM");
  const player = h.client("player", "PLAYER");
  const audio = "io.github.rin-okay.motif-v2/audio-token";
  const vision = "com.battle-system.smoke/hasVision";
  const original = item(crypto.randomUUID(), { createdUserId: gm.id, metadata: {
    [audio]: { userId: player.id }, [vision]: true,
  } });
  const current = () => true;
  h.open({ items: [original], metadata: {} });
  gm.obr.player.getSelection = async () => [original.id];
  // Saving to F5 before registration gives the old template its own ID.
  const template = await gm.run(() => saveLibrarySelection(gm.obr, ["player characters"], current));
  await gm.run(() => setPlayerCharacter(gm.obr, original.id, { registered: true, owner: player.id, current }));
  const saved = gm.run(() => readCharacterLibrary(gm.obr));
  const [character] = saved.characters;
  assert.notEqual(character.id, template.id);
  assert.equal(planCharacterLibrary(saved, { characters: [], excludedArrivals: [] }, true).library.characters[0].templateId, template.id);

  const destination = { items: [], metadata: { [CHARACTER_ENTRY]: { x: 4, y: 7 } } };
  h.open(destination);
  gm.start();
  player.start();
  await h.settle();
  const drop = { x: 350, y: 450 };
  const place = (position, linked = true) => gm.run(() => placeLibraryToken(
    gm.obr, h.buildImage, template.id, position, linked, current,
  ));
  assert.equal(await place(drop), character.id);
  await h.settle();
  const [placed] = destination.items;
  assert.equal(placed.createdUserId, player.id);
  assert.deepEqual(placed.position, drop);
  assert.equal(placed.metadata[CHARACTER_ID].id, character.id);
  assert.deepEqual(placed.metadata[audio], { userId: player.id });
  assert.equal(placed.metadata[vision], true);
  assert.equal(player.selected.at(-1), character.id);

  const fromGmAssign = await gm.run(() => requestGMCharacterPlacement(gm.obr, character.id));
  assert.equal(fromGmAssign.tokenId, placed.id);
  assert.equal(fromGmAssign.existing, true);
  assert.equal(await place({ x: 500, y: 600 }), placed.id);
  assert.equal(destination.items.length, 1);
  assert.deepEqual(placed.position, drop);

  const copyId = await place(drop, false);
  const copy = destination.items.find(item => item.id === copyId);
  assert.notEqual(copyId, character.id);
  assert.equal(copy.metadata[CHARACTER_ID], undefined);
  assert.equal(copy.metadata[LIBRARY_LINK], undefined);
});

test("saving the selected player character to F5 refreshes its art before preplacing it for a returning player", async t => {
  const h = harness(t);
  const gm = h.client("gm", "GM");
  const owner = h.client("owner", "PLAYER");
  const audio = "io.github.rin-okay.motif-v2/audio-token";
  const vision = "com.battle-system.smoke/hasVision";
  const range = "com.battle-system.smoke/visionRange";
  const original = item(crypto.randomUUID(), { createdUserId: owner.id });
  const home = { items: [original], metadata: {} };
  h.open(home);
  const current = () => true;
  await gm.run(() => setPlayerCharacter(gm.obr, original.id, { registered: true, owner: owner.id, current }));
  original.image.url = "https://example.test/updated-character.webp";
  original.image.mime = "image/webp";
  original.grid.offset = { x: 100, y: 80 };
  original.scale = { x: 1.25, y: 1.25 };
  original.metadata[vision] = true;
  original.metadata[range] = "45";
  gm.obr.player.getSelection = async () => [original.id];
  const entry = await gm.run(() => saveLibrarySelection(gm.obr, ["player characters"], current));
  const character = gm.run(() => readCharacterLibrary(gm.obr).characters[0]);
  assert.equal(character.art.image.url, entry.art.image.url);
  assert.equal(character.art.image.url, original.image.url);

  const destination = { items: [], metadata: {} };
  h.open(destination);
  const point = { x: 350, y: 450 };
  await gm.run(() => placeLibraryToken(gm.obr, h.buildImage, entry.id, point, true, current));
  const [placed] = destination.items;
  assert.equal(placed.createdUserId, owner.id);
  assert.deepEqual(placed.image, original.image);
  assert.deepEqual(placed.grid, original.grid);
  assert.deepEqual(placed.scale, original.scale);
  assert.deepEqual(placed.metadata[audio], { userId: owner.id });
  assert.equal(placed.metadata[vision], true);
  assert.equal(placed.metadata[range], "45");

  h.open(home);
  gm.start();
  owner.start();
  await h.settle();
  assert.equal(owner.selected.at(-1), original.id);
  h.open(destination);
  await h.settle();
  assert.equal(owner.selected.at(-1), placed.id);
  assert.equal(destination.items.length, 1);

  placed.image.url = "https://example.test/old-image.webp";
  placed.metadata[CHARACTER_ID].revision = crypto.randomUUID();
  await gm.run(() => requestGMCharacterPlacement(gm.obr, character.id));
  assert.equal(placed.image.url, original.image.url);
  assert.deepEqual(placed.position, point);
});

test("F5 recovers a saved-scene character without a local record and uses the configured vision template", async t => {
  const h = harness(t);
  const gm = h.client("gm", "GM");
  const vision = "com.battle-system.smoke/hasVision";
  const range = "com.battle-system.smoke/visionRange";
  const audio = "io.github.rin-okay.motif-v2/audio-token";
  const id = crypto.randomUUID();
  const original = item(id, { createdUserId: gm.id, metadata: { [CHARACTER_ID]: { id, revision: crypto.randomUUID() } } });
  const current = () => true;
  h.open({ items: [original], metadata: {} });
  gm.obr.player.getSelection = async () => [original.id];
  const entry = await gm.run(() => saveLibrarySelection(gm.obr, ["player characters"], current));
  assert.equal(gm.run(() => readCharacterLibrary(gm.obr).characters[0].owner), gm.id);

  const template = item(crypto.randomUUID(), { metadata: {
    [vision]: true, [range]: "35", [audio]: { userId: "another-user" },
  } });
  const destination = { items: [template], metadata: { [CONFIG]: { vision: "smoke-template", templateId: template.id } } };
  h.open(destination);
  gm.start();
  await h.settle();
  const placedId = await gm.run(() => placeLibraryToken(gm.obr, h.buildImage, entry.id, { x: 20, y: 30 }, true, current));
  await h.settle();
  const placed = destination.items.find(item => item.id === placedId);
  assert.equal(placed.id, id);
  assert.equal(placed.metadata[vision], true);
  assert.equal(placed.metadata[range], "35");
  assert.deepEqual(placed.metadata[audio], { userId: gm.id });
  assert.equal(gm.selected.at(-1), placed.id);
});
