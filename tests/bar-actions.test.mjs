import assert from "node:assert/strict";
import test from "node:test";
import { barAlternateCasts, listenForBarActions, requestBarAction } from "../bar-actions.js";

test("bar alternates reflect aiming and upcasting supported by each spell", () => {
  const choices = skill => barAlternateCasts(skill).map(({ id }) => id);
  assert.deepEqual(choices("missile"), ["aim", "upcast", "aim-upcast"]);
  assert.deepEqual(choices("eldritch-blast"), ["aim"]);
  assert.deepEqual(choices("bless"), ["upcast"]);
  assert.deepEqual(choices("spear"), []);
});

test("clicks queued while chat opens are consumed once in the correct room", async (t) => {
  const saved = new Map();
  let storageEvent;
  const opens = [];
  const storage = {
    getItem: key => saved.get(key) ?? null,
    setItem: (key, data) => saved.set(key, data),
    removeItem: key => saved.delete(key),
  };
  for (const [name, value] of [
    ["sessionStorage", storage],
    ["window", { addEventListener: (_, callback) => { storageEvent = callback; } }],
  ]) {
    const original = Object.getOwnPropertyDescriptor(globalThis, name);
    Object.defineProperty(globalThis, name, { configurable: true, value });
    t.after(() => original ? Object.defineProperty(globalThis, name, original) : delete globalThis[name]);
  }
  const obr = {
    room: { id: "room" }, player: { id: "player" },
    action: { async open() { opens.push("chat"); } },
  };
  await requestBarAction(obr, "avatar", "slot-7");
  await requestBarAction(obr, "avatar", "skill-missile", "aim-upcast");
  const received = [];
  const consume = ({ time, ...action }) => received.push(action);
  listenForBarActions({ ...obr, room: { id: "other-room" } }, consume);
  assert.deepEqual(received, []);
  listenForBarActions(obr, consume);
  assert.deepEqual(received, [
    { tokenId: "avatar", actionId: "slot-7", variant: "default" },
    { tokenId: "avatar", actionId: "skill-missile", variant: "aim-upcast" },
  ]);
  await requestBarAction(obr, "avatar", "slot-2", "aim");
  const [[key, newValue]] = saved;
  const event = { key, newValue, storageArea: storage };
  storageEvent(event);
  storageEvent(event);
  assert.equal(received.length, 3);
  assert.deepEqual(received.at(-1), { tokenId: "avatar", actionId: "slot-2", variant: "aim" });
  assert.deepEqual(opens, ["chat", "chat", "chat"]);
});
