import assert from "node:assert/strict";
import test from "node:test";
import { recentHudInteraction, setHudMoveActive } from "../chat-shortcut.js";
import { BATTLE } from "../encounter.js";
import { sendInitiativeCommand, setupInitiativeWindow, talkListOpen } from "../initiative-window.js";

test("initiative opens on the left and remembers a placement made with the shared drag protocol", async t => {
  for (const key of ["localStorage", "sessionStorage"]) {
    const previous = Object.getOwnPropertyDescriptor(globalThis, key);
    const entries = new Map();
    Object.defineProperty(globalThis, key, { configurable: true, value: {
      getItem: name => entries.get(name) ?? null,
      setItem: (name, value) => entries.set(name, value),
    } });
    t.after(() => previous ? Object.defineProperty(globalThis, key, previous) : delete globalThis[key]);
  }
  const listeners = new Map(), opened = [], sizes = [], closed = [];
  let refocused = 0;
  const obr = {
    room: { id: "room" }, player: { id: "gm", getConnectionId: async () => "socket" },
    action: { async open() { refocused++; } },
    viewport: { getWidth: async () => 1000, getHeight: async () => 700 },
    scene: { isReady: async () => true, getMetadata: async () => ({ [BATTLE]: { active: true } }),
      onReadyChange() {}, onMetadataChange() {} },
    broadcast: {
      onMessage: (channel, receive) => listeners.set(channel, receive),
      async sendMessage(channel, data, options) {
        assert.equal(options.destination, "LOCAL");
        await listeners.get(channel)?.({ data, connectionId: "socket" });
      },
    },
    popover: {
      async open(options) { opened.push(options); },
      async close(id) { closed.push(id); },
      async setWidth(id, width) { sizes.push([id, "width", width]); },
      async setHeight(id, height) { sizes.push([id, "height", height]); },
    },
  };
  setupInitiativeWindow(obr);
  await sendInitiativeCommand(obr, "open");
  assert.deepEqual(opened[0].anchorPosition, { left: 8, top: 72 });
  assert.deepEqual([opened[0].width, opened[0].height], [230, 146]);
  assert.ok(opened[0].hidePaper);
  assert.ok(recentHudInteraction(obr));
  const instance = () => new URL(opened.at(-1).url).searchParams.get("window");
  await sendInitiativeCommand(obr, "edit", instance(), true);
  await sendInitiativeCommand(obr, "resize", instance(), 75);
  await sendInitiativeCommand(obr, "edit", instance(), false);
  assert.deepEqual(sizes, [
    [opened[0].id, "width", 340], [opened[0].id, "height", 390],
    [opened[0].id, "width", 230], [opened[0].id, "height", 146],
  ]);
  setHudMoveActive(obr, true);
  await sendInitiativeCommand(obr, "place", instance());
  const frame = JSON.parse(new URL(opened.at(-1).url).searchParams.get("placement"));
  assert.deepEqual(opened[1].anchorPosition, opened[0].anchorPosition);
  assert.deepEqual([frame.travelX, frame.travelY], [770, 554]);
  await sendInitiativeCommand(obr, "move", instance(), { id: frame.id, x: 0.25, y: 0.5 });
  const moved = opened.at(-1);
  assert.deepEqual(moved.anchorPosition, { left: 192.5, top: 277 });
  assert.deepEqual(closed, opened.slice(0, 2).map(window => window.id));
  assert.equal(refocused, 1);
  await sendInitiativeCommand(obr, "toggle");
  await sendInitiativeCommand(obr, "open");
  assert.deepEqual(opened.at(-1).anchorPosition, moved.anchorPosition);
});

test("the GM can open a private talk list outside combat and it closes on loss of the GM role", async t => {
  const previous = Object.getOwnPropertyDescriptor(globalThis, "sessionStorage");
  const storage = new Map();
  Object.defineProperty(globalThis, "sessionStorage", { configurable: true, value: {
    setItem: (key, value) => storage.set(key, value), getItem: key => storage.get(key), removeItem: key => storage.delete(key),
  } });
  t.after(() => previous ? Object.defineProperty(globalThis, "sessionStorage", previous) : delete globalThis.sessionStorage);
  let handle, roleChanged, sceneChanged, role = "PLAYER", chatOpened = 0;
  const opened = [], closed = [];
  const obr = {
    room: { id: "room" }, player: { id: "user", getConnectionId: async () => "socket", getRole: async () => role,
      onChange: listener => { roleChanged = listener; } },
    viewport: { getWidth: async () => 1000, getHeight: async () => 700 },
    scene: { isReady: async () => true, getMetadata: async () => ({ [BATTLE]: { active: false } }),
      onReadyChange() {}, onMetadataChange: listener => { sceneChanged = listener; } },
    broadcast: { onMessage: (_, listener) => { handle = listener; },
      sendMessage: (_, data, { destination }) => {
        assert.equal(destination, "LOCAL");
        return handle({ data, connectionId: "socket" });
      } },
    popover: { open: async options => { opened.push(options); }, close: async id => { closed.push(id); } },
    action: { async open() { chatOpened++; } },
  };
  setupInitiativeWindow(obr);
  await sendInitiativeCommand(obr, "talklist");
  assert.equal(opened.length, 0);
  role = "GM";
  await sendInitiativeCommand(obr, "open");
  assert.equal(opened.length, 0);
  await sendInitiativeCommand(obr, "talklist");
  assert.equal(new URL(opened[0].url).searchParams.get("talklist"), "1");
  assert.equal(chatOpened, 1);
  assert.equal(talkListOpen(obr), true);
  const instance = new URL(opened[0].url).searchParams.get("window");
  await sendInitiativeCommand(obr, "move-token", "stale-window");
  assert.equal(chatOpened, 1);
  await sendInitiativeCommand(obr, "move-token", instance);
  assert.equal(chatOpened, 2);
  assert.equal(JSON.parse(storage.get(JSON.stringify(["chat.overhead.open-shortcut.v1", "room", "user"]))).mode, "move");
  await sendInitiativeCommand(obr, "talk-prev", instance);
  assert.equal(chatOpened, 3);
  assert.equal(JSON.parse(storage.get(JSON.stringify(["chat.overhead.open-shortcut.v1", "room", "user"]))).mode, "talk-prev");
  assert.equal(talkListOpen(obr), true);
  sceneChanged({ [BATTLE]: { active: false } });
  await sendInitiativeCommand(obr, "talklist");
  assert.equal(opened.length, 1);
  assert.deepEqual(closed, []);
  role = "PLAYER";
  roleChanged({ role });
  await sendInitiativeCommand(obr, "talklist");
  assert.deepEqual(closed, [opened[0].id]);
  assert.equal(talkListOpen(obr), false);
});
