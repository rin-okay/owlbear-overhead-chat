import assert from "node:assert/strict";
import test from "node:test";
import { setImmediate } from "node:timers/promises";
import { observeRoomActivity } from "../room-activity.js";
import { setupHosting } from "../hosting.js";
import { setupGameplayHosting } from "../gameplay.js";
import { createGameplayRelay, setupGameplayRelay } from "../gameplay-relay.js";
import { saveHostSync, savedHostSync } from "../hosting-data.js";
import { simulateTray } from "../native-dice.js";
import { rememberCustomSkills, skillCacheKey } from "../skills.js";

function mockStorage(context) {
  const data = new Map();
  const previous = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  Object.defineProperty(globalThis, "localStorage", { configurable: true, value: {
    getItem: key => data.get(key) ?? null, setItem: (key, value) => data.set(key, value),
    removeItem: key => data.delete(key),
  } });
  context.after(() => previous ? Object.defineProperty(globalThis, "localStorage", previous) : delete globalThis.localStorage);
  return data;
}

test("disabled handoff and relay are quiet after the initial room snapshot", async context => {
  mockStorage(context);
  context.mock.method(globalThis, "setInterval", () => assert.fail("idle player started a polling interval"));
  context.mock.method(globalThis, "fetch", () => assert.fail("disabled relay accessed the Worker"));
  globalThis.window = new EventTarget();
  context.after(() => delete globalThis.window);
  let reads = 0;
  const read = value => async () => { reads++; return value; };
  const subscribe = () => () => {};
  const obr = {
    player: { id: "p", getRole: read("PLAYER"), getConnectionId: read("p"), getMetadata: read({}), onChange: subscribe },
    party: { getPlayers: read([{ id: "g", connectionId: "g", role: "GM" }]), onChange: subscribe },
    room: { id: "room", getMetadata: read({}), onMetadataChange: subscribe },
    broadcast: { onMessage: subscribe },
  };
  const activity = observeRoomActivity(obr);
  setupHosting(obr, () => {}, undefined, activity);
  setupGameplayHosting(obr, activity);
  setupGameplayRelay(obr, activity);
  const relay = createGameplayRelay(obr, activity);
  await activity.ready;
  assert.equal(reads, 5);
  for (let i = 0; i < 10; i++) relay({ id: crypto.randomUUID(), roomId: "general" }, assert.fail);
  await setImmediate();
  assert.equal(reads, 5);
  window.dispatchEvent(new Event("pagehide"));
});

test("a large private hosting copy compresses and still restores exactly", async context => {
  const storage = mockStorage(context);
  const obr = { player: { id: "p" }, room: { id: "room" } };
  const copy = { data: { notes: Array.from({ length: 400 }, (_, index) => "Character " + index + " " + "notes ".repeat(30)) } };
  const old = JSON.stringify(copy);
  const key = JSON.stringify(["chat.overhead.hosting.v1", "room", "p", "sync"]);
  storage.set(key, old);
  assert.deepEqual(await savedHostSync(obr), copy);
  await saveHostSync(obr, copy);
  assert.ok(storage.get(key).length < old.length / 3);
  assert.deepEqual(await savedHostSync(obr), copy);
});

test("new custom skills displace old definitions in the persistent cache", async context => {
  mockStorage(context);
  const obr = { player: { id: "p" }, room: { id: "skill-cache" } };
  const idAt = n => "custom-00000000-0000-4000-8000-" + String(n).padStart(12, "0");
  const definitions = Object.fromEntries(Array.from({ length: 260 }, (_, index) =>
    [idAt(index), { name: "Trip " + index, kind: "skill", uses: "weapon", toHit: "", damageRows: [], saveAbility: "dex" }]));
  rememberCustomSkills(obr, definitions);
  const cache = JSON.parse(localStorage.getItem(skillCacheKey(obr)));
  assert.equal(Object.keys(cache).length, 250);
  assert.equal(cache[idAt(0)], undefined);
  assert.equal(cache[idAt(259)].name, "Trip 259");
});

test("the same physics worker handles overlapping tray requests by ID", async context => {
  const previous = globalThis.Worker;
  const instances = [];
  globalThis.Worker = class {
    constructor() { instances.push(this); }
    postMessage({ id, sides }) {
      queueMicrotask(() => this.onmessage({ data: { id, result: { values: sides } } }));
    }
  };
  context.after(() => { if (previous) globalThis.Worker = previous; else delete globalThis.Worker; });
  assert.deepEqual(await Promise.all([simulateTray([20]), simulateTray([6, 6])]),
    [{ values: [20] }, { values: [6, 6] }]);
  assert.equal(instances.length, 1);
});

test("a hung dice popover open or close cannot keep later results queued", async context => {
  const { registerHooks } = await import("node:module");
  const hook = registerHooks({
    resolve(specifier, options, next) {
      if (specifier === "./obr.js" && options.parentURL?.endsWith("/dice-popup.js")) {
        return { url: "data:text/javascript,export default globalThis.testDiceOBR", shortCircuit: true };
      }
      return next(specifier, options);
    },
  });
  context.after(() => hook.deregister());
  context.mock.timers.enable({ apis: ["setTimeout"] });
  const opens = [];
  const closes = [];
  let releaseFirst;
  globalThis.testDiceOBR = {
    viewport: { getWidth: async () => 900, getHeight: async () => 700 },
    popover: {
      open({ id }) {
        opens.push(id);
        if (opens.length === 1) return new Promise(resolve => { releaseFirst = resolve; });
      },
      close(id) {
        closes.push(id);
        return new Promise(() => {});
      },
    },
  };
  context.after(() => delete globalThis.testDiceOBR);
  const { queueDicePopup, resetDicePopups } = await import("../dice-popup.js");
  context.after(resetDicePopups);
  const first = queueDicePopup({ parts: [], name: "first" }, {});
  const second = queueDicePopup({ parts: [], name: "second" }, {});
  await setImmediate();
  assert.equal(opens.length, 1);
  context.mock.timers.tick(8500);
  await first;
  await setImmediate();
  assert.equal(opens.length, 2);
  assert.notEqual(opens[0], opens[1]);

  releaseFirst();
  await setImmediate();
  assert.deepEqual(closes, [opens[0]]);
  context.mock.timers.tick(8500);
  await second;
  const third = queueDicePopup({ parts: [], name: "third" }, {});
  await setImmediate();
  assert.equal(opens.length, 3);
  assert.deepEqual(closes, opens.slice(0, 2));
  resetDicePopups();
  await third;
});

test("a timed-out roll broadcast releases the following queued roll", async context => {
  const { createRollQueue, publishRollResult } = await import("../roll-presentation.js");
  context.mock.timers.enable({ apis: ["setTimeout"] });
  const enqueue = createRollQueue();
  let closed = false;
  const obr = { broadcast: { sendMessage: () => new Promise(() => {}) } };
  const stuck = enqueue(() => publishRollResult(obr, "speech", { rollId: "stuck" },
    { tray: {}, rollPhase: "resolved" }, () => ({ close: () => { closed = true; } })));
  const failed = assert.rejects(stuck, /didn’t respond/);
  const following = enqueue(() => "next roll");
  await setImmediate();
  context.mock.timers.tick(10_000);
  await failed;
  assert.equal(await following, "next roll");
  assert.equal(closed, true);
});

test("a hung transcript lookup falls back to broadcasting and closes any late channel", async context => {
  const { publishRollResult } = await import("../roll-presentation.js");
  context.mock.timers.enable({ apis: ["setTimeout"] });
  let connect;
  let closed = false;
  let sends = 0;
  const obr = { broadcast: { sendMessage: async () => { sends++; } } };
  const result = publishRollResult(obr, "speech", { rollId: "slow" },
    { tray: {}, rollPhase: "resolved" }, () => new Promise(resolve => { connect = resolve; }));
  await setImmediate();
  context.mock.timers.tick(4000);
  assert.equal(await result, false);
  assert.equal(sends, 1);
  connect({ close: () => { closed = true; } });
  await setImmediate();
  assert.equal(closed, true);
});

test("an oversized recent definition does not evict smaller usable skills", context => {
  const storage = mockStorage(context);
  const obr = { player: { id: "player" }, room: { id: "oversized-skill" } };
  const small = "custom-00000000-0000-4000-8000-000000000001";
  const large = "custom-00000000-0000-4000-8000-000000000002";
  const skill = { name: "Trip", kind: "skill", uses: "weapon", toHit: "", damageRows: [], saveAbility: "dex" };
  rememberCustomSkills(obr, { [small]: skill, [large]: { ...skill, notes: "x".repeat(262144) } });
  assert.deepEqual(Object.keys(JSON.parse(storage.get(skillCacheKey(obr)))), [small]);
});

test("party-only updates leave the enabled GM handoff idle and a catalog edit republishes once", async context => {
  const storage = mockStorage(context);
  const { GAMEPLAY } = await import("../gameplay-format.js");
  const { skillsStorageKey, SKILL_CHANGED } = await import("../skills.js");
  globalThis.window = new EventTarget();
  context.after(() => delete globalThis.window);
  const metadata = { [GAMEPLAY]: { version: 1, enabled: true } };
  const self = { id: "gm", role: "GM", connectionId: "gm" };
  const snapshot = { self, gm: self, metadata };
  let listener, reads = 0;
  const events = new Map(), writes = [];
  const obr = {
    player: { ...self, getConnectionId: async () => "gm", getRole: async () => "GM", getMetadata: async () => ({}) },
    room: { id: "party-hand-off", getMetadata: async () => { reads++; return metadata; },
      async setMetadata(patch) { Object.assign(metadata, patch); writes.push(patch); } },
    party: { async getPlayers() { return []; } },
    broadcast: { onMessage(topic, callback) { events.set(topic, callback); } },
  };
  setupGameplayHosting(obr, { read: () => snapshot, subscribe(fn) { listener = fn; fn(snapshot); } });
  async function waitForWrites(count) {
    const deadline = Date.now() + 2000;
    while (writes.length < count && Date.now() < deadline) await new Promise(resolve => setTimeout(resolve, 5));
    assert.equal(writes.length, count);
  }
  await waitForWrites(1);
  const initial = reads;
  for (let i = 0; i < 100; i++) listener({ ...snapshot, players: [self, { connectionId: "player" + i }] });
  await new Promise(resolve => setTimeout(resolve, 10));
  assert.equal(reads, initial);
  storage.set(skillsStorageKey(obr, "gm"), JSON.stringify({ enabled: false }));
  for (let i = 0; i < 10; i++) events.get(SKILL_CHANGED)();
  await waitForWrites(2);
  assert.equal(reads, initial + 2);
  window.dispatchEvent(new Event("pagehide"));
});
