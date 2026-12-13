import assert from "node:assert/strict";
import test from "node:test";
import { setupPlayerRoster } from "../profile-roster.js";
import { fitChatWindowSize, normalizeChatWindowSize, setupChatWindowSize } from "../chat-window-size.js";
import { AsyncLocalStorage } from "node:async_hooks";
import { setImmediate, setTimeout as delay } from "node:timers/promises";
import { answerPlayerOffer, applyPlayerPreferences, assignPlayerProfile, mergePlayerRoster, parseProfileBackup,
  playerRosterBackup, playerRosterKey, preferenceKeys, readPlayerPreferences, readPlayerRoster, setupPlayerProfiles } from "../player-profiles.js";

function memory() {
  const data = new Map();
  return { getItem: (key) => data.get(key) ?? null, setItem: (key, value) => data.set(key, value), removeItem: (key) => data.delete(key) };
}

test("restore keeps device keyboard detection and applies the named profile's saved preferences", () => {
  const obr = { room: { id: "room" }, player: { id: "player" } };
  const keys = preferenceKeys(obr);
  const storage = memory();
  storage.setItem(keys.keyboard, JSON.stringify({ overrides: {}, layoutMode: "us", detectedLayout: { KeyA: "q" } }));
  storage.setItem(JSON.stringify(["chat.overhead.auto-mirror-token", obr.room.id, obr.player.id]), "on");
  applyPlayerPreferences(obr, {
    appearance: { name: "   Lantern   Fox " }, keyboard: { overrides: {}, layoutMode: "fr" },
    motif: { music: .4, effect: .6 }, "bottom-height": "20", mirrorY: "on", movement: "forward",
    hideCombat: "on", collapseCombat: "off", sessionCookie: "ignored",
    chatWindowSize: { width: 520, height: 560 },
    position: "top", "top-height": "10", "top-horizontal": "75",
    "top-placement": { x: .5234, y: .375 }, "left-placement": { x: -1, y: .5 },
  }, storage);
  const settings = readPlayerPreferences(obr, storage);
  assert.equal(settings.appearance.name, "Lantern Fox");
  assert.equal(settings.keyboard.layoutMode, "fr");
  assert.deepEqual(JSON.parse(storage.getItem(keys.keyboard)).detectedLayout, { KeyA: "q" });
  assert.equal(settings.mirror, undefined);
  assert.equal(settings.tokenStyle, "top-down");
  assert.equal(settings.movement, "forward");
  assert.equal(settings.hideCombat, "on");
  assert.equal(settings.collapseCombat, "off");
  assert.deepEqual(settings.chatWindowSize, { width: 520, height: 560 });
  assert.equal(settings.position, "top");
  assert.equal(settings["top-height"], undefined);
  assert.equal(settings["top-horizontal"], undefined);
  assert.deepEqual(settings["top-placement"], { x: .5234, y: .375 });
  assert.equal(settings["left-placement"], undefined);
  assert.equal(settings["bottom-height"], undefined);
  assert.deepEqual(settings.motif, { music: .4, effect: .6 });
  assert.equal(settings.sessionCookie, undefined);
});

test("chat window sliders preview while dragging and resize on commit within viewport limits", async context => {
  assert.deepEqual(normalizeChatWindowSize(), { width: 400, height: 500 });
  assert.deepEqual(normalizeChatWindowSize({ width: 380, height: 440 }), { width: 380, height: 440 });
  assert.deepEqual(normalizeChatWindowSize({ width: 260, height: 900 }), { width: 380, height: 800 });
  assert.deepEqual(fitChatWindowSize({ width: 560, height: 600 }, { width: 530, height: 540 }),
    { width: 506, height: 476 });

  const storage = memory();
  const previous = Object.fromEntries(["window", "localStorage"].map(key => [key, Object.getOwnPropertyDescriptor(globalThis, key)]));
  Object.defineProperty(globalThis, "window", { value: { addEventListener() {} }, configurable: true });
  Object.defineProperty(globalThis, "localStorage", { value: storage, configurable: true });
  context.after(() => {
    for (const [key, descriptor] of Object.entries(previous)) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor);
      else delete globalThis[key];
    }
  });
  const nodes = {};
  for (const axis of ["width", "height"]) {
    const id = "chat-window-" + axis;
    nodes["#" + id] = { id, events: {},
      get valueAsNumber() { return Number(this.value); },
      addEventListener(type, callback) { this.events[type] = callback; },
      setAttribute() {},
    };
    nodes['output[for="' + id + '"]'] = {};
  }
  const calls = [];
  let onReadyChange;
  let viewportReady = false;
  let viewportReads = 0;
  nodes["[role=status]"] = {};
  const obr = {
    scene: { isReady: async () => false, onReadyChange(callback) { onReadyChange = callback; } },
    viewport: { getWidth: async () => {
      viewportReads++;
      if (!viewportReady) throw { error: { name: "MissingDataError", message: "No scene found" } };
      return 530;
    }, getHeight: async () => 540 },
    action: { getWidth: async () => 400, getHeight: async () => 500,
      setWidth: async n => calls.push(["width", n]), setHeight: async n => calls.push(["height", n]),
    },
  };
  setupChatWindowSize(obr, { querySelector: selector => nodes[selector] }, "size");
  await setImmediate();
  const width = nodes["#chat-window-width"], height = nodes["#chat-window-height"];
  width.value = "560";
  height.value = "600";
  width.events.input();
  assert.equal(nodes['output[for="chat-window-width"]'].value, "560 px");
  assert.deepEqual(calls, []);
  width.events.change();
  await setImmediate();
  assert.equal(viewportReads, 0);
  assert.deepEqual(calls, []);
  assert.deepEqual(JSON.parse(storage.getItem("size")), { width: 560, height: 600 });

  onReadyChange(true);
  await setImmediate();
  assert.equal(viewportReads, 1);
  assert.match(nodes["[role=status]"].textContent, /waiting/i);
  viewportReady = true;
  for (let i = 0; i < 30 && calls.length < 2; i++) {
    await new Promise(resolve => setTimeout(resolve, 20));
  }
  assert.deepEqual(calls, [["width", 506], ["height", 476]]);
  assert.equal(viewportReads, 2);
  assert.match(nodes["[role=status]"].textContent, /506 × 476/);
});

test("combat collapse modes round-trip through player preferences", () => {
  const obr = { room: { id: "room" }, player: { id: "player" } };
  const storage = memory();
  for (const mode of ["on", "old", "off"]) {
    applyPlayerPreferences(obr, { collapseCombat: mode }, storage);
    assert.equal(readPlayerPreferences(obr, storage).collapseCombat, mode);
  }
});

test("appearance stays in one room and restoring it never changes another room", () => {
  const player = { id: "player" };
  const a = { room: { id: "room-a" }, player };
  const b = { room: { id: "room-b" }, player };
  const storage = memory();
  storage.setItem(JSON.stringify(["chat.overhead.appearance.v1", player.id]), JSON.stringify({ name: "Lantern Fox" }));
  assert.equal(readPlayerPreferences(a, storage).appearance, undefined);
  applyPlayerPreferences(a, { appearance: { name: "Lantern Fox" } }, storage);
  assert.equal(readPlayerPreferences(b, storage).appearance, undefined);
  applyPlayerPreferences(b, { appearance: { name: "Snow Owl" } }, storage);
  assert.equal(readPlayerPreferences(a, storage).appearance.name, "Lantern Fox");
  assert.equal(readPlayerPreferences(b, storage).appearance.name, "Snow Owl");
});

test("cross-room roster imports remove custom shortcuts and links and can be repeated", (t) => {
  Object.defineProperty(globalThis, "localStorage", { configurable: true, value: memory() });
  t.after(() => { delete globalThis.localStorage; });
  const gm = { player: { id: "gm" }, room: { id: "destination" } };
  const custom = "skill-custom-00000000-0000-4000-8000-000000000001";
  const raw = { type: "overhead-chat-player-profiles", version: 2, roomId: "source", profiles: [{
    id: "source-profile", name: "Lantern Fox", users: ["existing-player"], updatedAt: 1000,
    settings: { keyboard: { layoutMode: "us", overrides: { "move-up": { code: "KeyW", modifiers: 0 },
      [custom]: { code: "KeyK", modifiers: 0 } } } },
  }] };
  const original = { ...gm, room: { id: "source" } };
  assert.equal(mergePlayerRoster(original, parseProfileBackup(raw)), false);
  assert.equal(readPlayerRoster(original)[0].settings.keyboard.overrides[custom].code, "KeyK");
  assert.equal(mergePlayerRoster(gm, parseProfileBackup(raw)), true);
  const [converted] = readPlayerRoster(gm);
  assert.notEqual(converted.id, raw.profiles[0].id);
  assert.deepEqual(converted.users, []);
  assert.deepEqual(converted.settings.keyboard.overrides, { "move-up": { code: "KeyW", modifiers: 0 } });
  mergePlayerRoster(gm, parseProfileBackup(raw));
  assert.equal(readPlayerRoster(gm).length, 1);
  assert.equal(playerRosterBackup(gm).roomId, "destination");
});

test("the GM captures player profiles, restores with consent, and can assign a profile to themself", async (t) => {
  const scope = new AsyncLocalStorage();
  for (const key of ["localStorage", "window"]) {
    Object.defineProperty(globalThis, key, { configurable: true, get: () => scope.getStore()?.[key] });
    t.after(() => { delete globalThis[key]; });
  }
  const originalTimeout = globalThis.setTimeout;
  globalThis.setTimeout = (fn, time, ...args) => {
    const handle = originalTimeout(fn, time, ...args);
    return time >= 15000 ? handle.unref() : handle;
  };
  t.after(() => { globalThis.setTimeout = originalTimeout; });
  const clients = [];
  function client(id, connectionId, role) {
    const member = { id, connectionId, role, name: id };
    const localStorage = memory();
    const handlers = new Map();
    const storageHandlers = [];
    const offers = [];
    const view = { member, localStorage, active: true, handlers, offers,
      window: { addEventListener: (_, fn) => storageHandlers.push(fn) } };
    const run = (fn) => scope.run(view, fn);
    const obr = {
      room: { id: "fixture-room" },
      player: { id, getConnectionId: async () => connectionId, getRole: async () => role },
      party: { onChange() {}, getPlayers: async () => clients.filter((other) => other !== view && other.active).map(({ member }) => member) },
      broadcast: {
        onMessage: (channel, fn) => handlers.set(channel, fn),
        async sendMessage(channel, data, { destination }) {
          for (const other of clients) {
            if (!other.active || (destination === "LOCAL" && other !== view) || (destination === "REMOTE" && other === view)) continue;
            queueMicrotask(() => scope.run(other, () => other.handlers.get(channel)?.({ connectionId, data })));
          }
        },
      },
      modal: { open: async ({ url }) => offers.push(new URL(url).searchParams), close: async () => {} },
      notification: { show: async () => {} },
    };
    clients.push(view);
    return Object.assign(view, { obr, run,
      start: () => run(() => setupPlayerProfiles(obr, { subscribe(fn) { fn({ self: member, gm: clients.find(c => c.active && c.member.role === "GM")?.member }); } })),
      emitStorage: (key) => run(() => storageHandlers.forEach((fn) => fn({ key }))),
      set(field, value) {
        const key = preferenceKeys(obr)[field];
        localStorage.setItem(key, typeof value === "string" ? value : JSON.stringify(value));
        run(() => storageHandlers.forEach((fn) => fn({ key })));
      },
      settings: () => run(() => readPlayerPreferences(obr)),
    });
  }
  async function settle() { for (let i = 0; i < 4; i++) await setImmediate(); }
  const gm = client("gm", "gm-session", "GM");
  const original = client("player", "first-device", "PLAYER");
  original.set("appearance", { name: "Lantern Fox", color: "#000000" });
  original.set("quickcast", "off");
  gm.start();
  original.start();
  await settle();
  const read = () => gm.run(() => readPlayerRoster(gm.obr));
  const [profile] = read();
  assert.equal(profile.name, "Lantern Fox");
  assert.equal(profile.settings.quickcast, "off");
  original.set("tokenStyle", "top-down");
  await delay(700);
  await settle();
  assert.equal(read()[0].settings.tokenStyle, "top-down");
  original.active = false;

  const laptop = client("player", "second-device", "PLAYER");
  laptop.start();
  await settle();
  assert.equal(laptop.offers.length, 1);
  assert.equal(laptop.offers[0].get("missing"), "1");
  assert.deepEqual(laptop.settings(), {});
  await laptop.run(() => answerPlayerOffer(laptop.obr, laptop.offers[0].get("id"), true));
  await settle();
  assert.equal(laptop.settings().appearance.name, "Lantern Fox");
  assert.equal(laptop.settings().tokenStyle, "top-down");

  const guest = client("new-guest", "guest-connection", "PLAYER");
  guest.start();
  await settle();
  assert.equal(guest.offers.length, 0);
  await gm.run(() => assignPlayerProfile(gm.obr, profile.id, guest.member.connectionId));
  await settle();
  await guest.run(() => answerPlayerOffer(guest.obr, guest.offers[0].get("id"), false));
  await settle();
  assert.deepEqual(guest.settings(), {});
  assert.deepEqual(read()[0].users, ["player"]);
  await gm.run(() => assignPlayerProfile(gm.obr, profile.id, guest.member.connectionId));
  await settle();
  await guest.run(() => answerPlayerOffer(guest.obr, guest.offers[1].get("id"), true));
  await settle();
  assert.equal(guest.settings().quickcast, "off");
  assert.deepEqual(read()[0].users, ["player", "new-guest"]);
  gm.set("appearance", { name: "Room Keeper" });
  gm.set("quickcast", "on");
  await delay(700);
  await settle();
  const gmProfile = read().find(({ users }) => users.includes(gm.member.id));
  assert.equal(gmProfile?.name, "Room Keeper");
  assert.equal(gmProfile.settings.quickcast, "on");

  const controls = new Map();
  const panel = { querySelector(selector) {
    if (!controls.has(selector)) controls.set(selector, {
      value: "", style: {}, hidden: true, events: new Map(), focus() {}, setAttribute() {},
      addEventListener(type, listener) { this.events.set(type, listener); },
      replaceChildren(...options) { this.options = options; },
    });
    return controls.get(selector);
  } };
  globalThis.Option = class { constructor(label, value) { this.label = label; this.value = value; } };
  t.after(() => { delete globalThis.Option; });
  gm.run(() => setupPlayerRoster(gm.obr, panel));
  await settle();
  assert.ok(controls.get("#connected-player").options.some(({ value }) => value === gm.member.connectionId));
  assert.ok(controls.get("#saved-player-profile").options.some(({ value }) => value === gmProfile.id));

  await gm.run(() => assignPlayerProfile(gm.obr, profile.id, gm.member.connectionId));
  await settle();
  assert.equal(gm.offers.length, 1);
  assert.equal(gm.settings().appearance.name, "Room Keeper");
  await gm.run(() => answerPlayerOffer(gm.obr, gm.offers[0].get("id"), false));
  await settle();
  assert.equal(gm.settings().appearance.name, "Room Keeper");
  assert.deepEqual(read().find(({ id }) => id === gmProfile.id).users, ["gm"]);
  await gm.run(() => assignPlayerProfile(gm.obr, profile.id, gm.member.connectionId));
  await settle();
  await gm.run(() => answerPlayerOffer(gm.obr, gm.offers[1].get("id"), true));
  await settle();
  assert.equal(gm.settings().appearance.name, "Lantern Fox");
  assert.equal(gm.settings().quickcast, "off");
  assert.deepEqual(read().find(({ id }) => id === profile.id).users, ["player", "new-guest", "gm"]);
  assert.deepEqual(read().find(({ id }) => id === gmProfile.id).users, []);
  const backup = gm.run(() => playerRosterBackup(gm.obr));
  assert.deepEqual(parseProfileBackup(JSON.parse(JSON.stringify(backup))).profiles, backup.profiles);

  gm.emitStorage(playerRosterKey(gm.obr));
  await settle();
  const select = controls.get("#saved-player-profile");
  select.value = profile.id;
  select.events.get("change")();
  assert.equal(controls.get("#player-profile-id").textContent, profile.id);
  assert.equal(controls.get("#player-profile-accounts").textContent, "player, new-guest, gm");
  assert.equal(controls.get("#player-profile-color").style.backgroundColor, "#000000");
  const remove = controls.get("#delete-player-profile");
  const confirmation = controls.get("#player-profile-delete-confirmation");
  remove.events.get("click")();
  assert.equal(confirmation.hidden, false);
  controls.get("#cancel-player-profile-delete").events.get("click")();
  assert.ok(read().some(({ id }) => id === profile.id));
  remove.events.get("click")();
  gm.run(() => controls.get("#confirm-player-profile-delete").events.get("click")());
  await settle();
  assert.equal(confirmation.hidden, true);
  assert.equal(controls.get("#player-profile-status").textContent, "Saved profile deleted.");
  assert.equal(read().some(({ id }) => id === profile.id), false);
  assert.equal(gm.settings().appearance.name, "Lantern Fox");
  gm.set("quickcast", "on");
  await delay(700);
  await settle();
  assert.deepEqual(read().map(({ id }) => id), [gmProfile.id]);
  assert.equal(Object.hasOwn(gm.run(() => playerRosterBackup(gm.obr)), "ignoredUsers"), false);
  gm.run(() => mergePlayerRoster(gm.obr, parseProfileBackup(backup)));
  gm.set("tokenStyle", "face");
  await delay(700);
  await settle();
  const restored = read().find(({ id }) => id === profile.id);
  assert.deepEqual(restored.users, ["player", "new-guest", "gm"]);
  assert.equal(restored.settings.tokenStyle, "face");
});
