import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import test from "node:test";
import { listenForMoveAfterClose, resumeMoveWhenClosed } from "../chat-shortcut.js";

const oldDocument = globalThis.document;
const oldWindow = globalThis.window;
globalThis.document = { querySelector: () => null };
globalThis.window = new EventTarget();
const hook = registerHooks({
  resolve(specifier, context, next) {
    if (specifier === "./obr.js") {
      return { url: "data:text/javascript,export default {}", shortCircuit: true };
    }
    return next(specifier, context);
  },
});
const { runTokenAction, setupTokenMenu } = await import("../token-menu.js");
hook.deregister();
globalThis.document = oldDocument;
globalThis.window = oldWindow;

function fixture() {
  const token = {
    id: "chosen", visible: true, type: "IMAGE", layer: "CHARACTER", createdUserId: "owner", position: { x: 210, y: 220 },
  };
  const events = [];
  const obr = {
    player: {
      id: "owner", getConnectionId: async () => "local", getRole: async () => "PLAYER",
      getMetadata: async () => ({ "chat.overhead.avatar.v1": { tokenId: "avatar" } }),
    },
    room: { id: "room", getPermissions: async () => ["CHARACTER_UPDATE", "CHARACTER_OWNER_ONLY"] },
    scene: { isReady: async () => true, onReadyChange() {}, items: { getItems: async ids => ids.includes(token.id) ? [token] : [] } },
    viewport: { getWidth: async () => 1000, getHeight: async () => 700, transformPoint: async point => point },
    popover: {
      async open(options) { events.push([options.id.endsWith("/popover") ? "menu" : "saves", options]); },
      async close(id) { events.push(["close", id]); },
    },
    modal: { async open({ url }) { events.push(["conditions", new URL(url).searchParams.get("token")]); } },
  };
  const focus = async mode => { events.push(["focus", mode]); };
  return { obr, token, events, focus };
}

test("token actions open beside the pinned token and dismiss before running", async () => {
  const { obr, token, events, focus } = fixture();
  let receive;
  obr.broadcast = { onMessage(_topic, handler) { receive = handler; } };
  obr.contextMenu = { create: async configuration => configuration };
  const entry = await setupTokenMenu(obr, focus);
  assert.equal(entry.embed, undefined);
  entry.onClick({ items: [token], selectionBounds: { min: { x: 190 }, max: { x: 230 }, center: { y: 220 } } });
  await new Promise(resolve => setImmediate(resolve));
  const [[kind, menu]] = events;
  assert.equal(kind, "menu");
  assert.deepEqual(menu.anchorPosition, { left: 238, top: 115 });
  const params = new URL(menu.url).searchParams;
  assert.equal(params.get("token"), "chosen");
  receive({ connectionId: "other", data: { action: "saves", menu: params.get("menu") } });
  receive({ connectionId: "local", data: { action: "saves", menu: "stale" } });
  receive({ connectionId: "local", data: { action: "saves", menu: params.get("menu") } });
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(events.map(([action]) => action), ["menu", "close", "saves", "focus"]);
  assert.equal(events[1][1], menu.id);
  assert.equal(new URL(events[2][1].url).searchParams.get("token"), "chosen");
  assert.deepEqual(events[3], ["focus", "move"]);
});

test("the condition picker opens after the actions menu closes and move mode is requested", async () => {
  const { obr, events, focus } = fixture();
  await runTokenAction(obr, { action: "conditions", tokenId: "chosen" }, focus);
  assert.deepEqual(events, [["close", "chat.overhead.token-menu/popover"], ["focus", "move"], ["conditions", "chosen"]]);
});

test("when a picker closes the background requests move mode", async t => {
  const { window: savedWindow } = globalThis;
  const savedStorage = Object.getOwnPropertyDescriptor(globalThis, "sessionStorage");
  const events = [];
  const obr = { room: { id: "room" }, player: { id: "owner" } };
  const window = new EventTarget();
  const sessionStorage = {
    setItem(key, newValue) {
      window.dispatchEvent(Object.assign(new Event("storage"), { key, newValue, storageArea: this }));
    },
  };
  globalThis.window = window;
  Object.defineProperty(globalThis, "sessionStorage", { configurable: true, value: sessionStorage });
  t.after(() => {
    globalThis.window = savedWindow;
    if (savedStorage) Object.defineProperty(globalThis, "sessionStorage", savedStorage);
    else delete globalThis.sessionStorage;
  });
  listenForMoveAfterClose(obr, async mode => { events.push(mode); });
  resumeMoveWhenClosed(obr);
  assert.deepEqual(events, []);
  window.dispatchEvent(new Event("pagehide"));
  window.dispatchEvent(new Event("pagehide"));
  assert.deepEqual(events, ["move"]);
});
