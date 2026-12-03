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
    [idAt(index), { name: "Trip " + index, kind: "skill", uses: "weapon", damageType: "slashing", saveAbility: "dex" }]));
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
