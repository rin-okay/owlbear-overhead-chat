import assert from "node:assert/strict";
import test from "node:test";
import { AsyncLocalStorage } from "node:async_hooks";
import { setImmediate, setTimeout as delay } from "node:timers/promises";
import { answerPlayerOffer, applyPlayerPreferences, assignPlayerProfile, parseProfileBackup,
  playerRosterBackup, preferenceKeys, readPlayerPreferences, readPlayerRoster, setupPlayerProfiles } from "../player-profiles.js";

function memory() {
  const data = new Map();
  return { getItem: (key) => data.get(key) ?? null, setItem: (key, value) => data.set(key, value), removeItem: (key) => data.delete(key) };
}

test("restore keeps device keyboard detection and applies the named profile's saved preferences", () => {
  const obr = { room: { id: "room" }, player: { id: "player" } };
  const keys = preferenceKeys(obr);
  const storage = memory();
  storage.setItem(keys.keyboard, JSON.stringify({ overrides: {}, layoutMode: "us", detectedLayout: { KeyA: "q" } }));
  storage.setItem(keys.mirror, "on");
  applyPlayerPreferences(obr, {
    appearance: { name: "   Lantern   Fox " }, keyboard: { overrides: {}, layoutMode: "fr" },
    motif: { music: .4, effect: .6 }, "bottom-height": "20", sessionCookie: "ignored",
  }, storage);
  const settings = readPlayerPreferences(obr, storage);
  assert.equal(settings.appearance.name, "Lantern Fox");
  assert.equal(settings.keyboard.layoutMode, "fr");
  assert.deepEqual(JSON.parse(storage.getItem(keys.keyboard)).detectedLayout, { KeyA: "q" });
  assert.equal(settings.mirror, undefined);
  assert.equal(settings["bottom-height"], "20");
  assert.deepEqual(settings.motif, { music: .4, effect: .6 });
  assert.equal(settings.sessionCookie, undefined);
});

test("the GM captures a named profile, restores a clean join with consent, and relinks a guest", async (t) => {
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
      start: () => run(() => setupPlayerProfiles(obr)),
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
  original.set("mirror", "on");
  await delay(700);
  await settle();
  assert.equal(read()[0].settings.mirror, "on");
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
  assert.equal(laptop.settings().mirror, "on");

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
  const backup = gm.run(() => playerRosterBackup(gm.obr));
  assert.deepEqual(parseProfileBackup(JSON.parse(JSON.stringify(backup))), backup.profiles);
});
