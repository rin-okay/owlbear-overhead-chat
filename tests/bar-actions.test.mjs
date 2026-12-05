import assert from "node:assert/strict";
import test from "node:test";
import { barAlternateCasts, listenForBarActions, requestBarAction } from "../bar-actions.js";
import { listenForChatShortcut, recentHudInteraction, restoreHudMoveFocus, setHudMoveActive } from "../chat-shortcut.js";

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
    action: { async open() { assert.ok(recentHudInteraction(obr)); opens.push("chat"); } },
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
  const [key, newValue] = [...saved].find(([key]) => key.includes("bar-actions.v1"));
  const event = { key, newValue, storageArea: storage };
  storageEvent(event);
  storageEvent(event);
  assert.equal(received.length, 3);
  assert.deepEqual(received.at(-1), { tokenId: "avatar", actionId: "slot-2", variant: "aim" });
  assert.deepEqual(opens, ["chat", "chat", "chat"]);
});

test("HUD controls return focus only to an active Move Mode in the same room", async t => {
  const saved = new Map();
  const storage = {
    getItem: key => saved.get(key) ?? null,
    setItem: (key, value) => saved.set(key, value),
    removeItem: key => saved.delete(key),
  };
  const globals = { sessionStorage: storage, window: { addEventListener() {} } };
  for (const [name, value] of Object.entries(globals)) {
    const original = Object.getOwnPropertyDescriptor(globalThis, name);
    Object.defineProperty(globalThis, name, { configurable: true, value });
    t.after(() => original ? Object.defineProperty(globalThis, name, original) : delete globalThis[name]);
  }
  const actions = [];
  const obr = {
    room: { id: "room" }, player: { id: "player" },
    action: { async open() { actions.push("opened"); } },
  };
  await restoreHudMoveFocus(obr);
  assert.deepEqual(actions, []);
  setHudMoveActive(obr, true);
  await restoreHudMoveFocus({ ...obr, room: { id: "other-room" } });
  assert.deepEqual(actions, []);
  await restoreHudMoveFocus(obr);
  listenForChatShortcut(obr, mode => actions.push(mode));
  assert.deepEqual(actions, ["opened", "resume-move"]);
  setHudMoveActive(obr, false);
  await restoreHudMoveFocus(obr);
  assert.deepEqual(actions, ["opened", "resume-move"]);
});
