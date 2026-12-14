import assert from "node:assert/strict";
import test from "node:test";
import { BATTLE } from "../encounter.js";
import { INITIATIVE_PLACEMENT, sendInitiativeCommand, setupInitiativeWindow } from "../initiative-window.js";

test("initiative opens on the left and remembers a placement made with the shared drag protocol", async t => {
  const entries = new Map();
  const prior = globalThis.localStorage;
  globalThis.localStorage = { getItem: key => entries.get(key) ?? null, setItem: (key, value) => entries.set(key, value) };
  t.after(() => { globalThis.localStorage = prior; });
  const listeners = new Map(), opened = [], frames = [], closed = [];
  const obr = {
    room: { id: "room" }, player: { id: "gm", getConnectionId: async () => "socket" },
    viewport: { getWidth: async () => 1000, getHeight: async () => 700 },
    scene: { isReady: async () => true, getMetadata: async () => ({ [BATTLE]: { active: true } }),
      onReadyChange() {}, onMetadataChange() {} },
    broadcast: {
      onMessage: (channel, receive) => listeners.set(channel, receive),
      async sendMessage(channel, data, options) {
        assert.equal(options.destination, "LOCAL");
        if (channel === INITIATIVE_PLACEMENT.placementChannel) frames.push(data);
        else await listeners.get(channel)?.({ data, connectionId: "socket" });
      },
    },
    popover: {
      async open(options) { opened.push(options); },
      async close(id) { closed.push(id); },
    },
  };
  setupInitiativeWindow(obr);
  await sendInitiativeCommand(obr, "open");
  assert.deepEqual(opened[0].anchorPosition, { left: 8, top: 72 });
  assert.ok(opened[0].hidePaper);
  const instance = () => new URL(opened.at(-1).url).searchParams.get("window");
  await sendInitiativeCommand(obr, "place", instance());
  await sendInitiativeCommand(obr, "move", instance(), { id: frames[0].id, x: 0.25, y: 0.5 });
  const moved = opened.at(-1);
  assert.deepEqual(moved.anchorPosition, { left: 211, top: 295 });
  assert.equal(closed[0], opened[0].id);
  await sendInitiativeCommand(obr, "toggle");
  await sendInitiativeCommand(obr, "open");
  assert.deepEqual(opened.at(-1).anchorPosition, moved.anchorPosition);
});
