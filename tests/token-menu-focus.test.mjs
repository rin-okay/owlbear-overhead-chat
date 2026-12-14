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

function fixture(avatarId = "avatar") {
  const token = { id: "chosen", visible: true, type: "IMAGE", layer: "CHARACTER", createdUserId: "owner" };
  let selection = [token.id];
  const events = [];
  const obr = {
    player: {
      id: "owner", getSelection: async () => selection, getRole: async () => "PLAYER",
      getMetadata: async () => ({ "chat.overhead.avatar.v1": { tokenId: avatarId } }),
      async setMetadata(metadata) { events.push(["avatar", metadata["chat.overhead.avatar.v1"].tokenId]); },
      async deselect(ids) { events.push(["deselect", ...ids]); selection = []; },
    },
    broadcast: { async sendMessage(_channel, { command }) { events.push(["bar", command]); } },
    room: { id: "room", getPermissions: async () => ["CHARACTER_UPDATE", "CHARACTER_OWNER_ONLY"] },
    scene: { isReady: async () => true, items: { getItems: async ids => ids.includes(token.id) ? [token] : [] } },
    viewport: { getWidth: async () => 1000, getHeight: async () => 700 },
    popover: { async open({ url }) { events.push(["saves", new URL(url).searchParams.get("token")]); } },
    modal: { async open({ url }) { events.push(["conditions", new URL(url).searchParams.get("token")]); } },
  };
  const focus = async mode => { events.push(["focus", mode]); };
  return { obr, events, focus };
}

test("token menu releases the selection, keeps the chosen token and requests the move shortcut", async () => {
  const { obr, events, focus } = fixture();
  await assert.rejects(runTokenAction(obr, { action: "saves", tokenId: "stale" }, focus), /selected character changed/);
  assert.deepEqual(events, []);
  await runTokenAction(obr, { action: "saves", tokenId: "chosen" }, focus);
  assert.deepEqual(events, [["deselect", "chosen"], ["saves", "chosen"], ["focus", "move"]]);
});

test("a modal can take focus after the token menu briefly returns to move mode", async () => {
  const { obr, events, focus } = fixture();
  await runTokenAction(obr, { action: "conditions", tokenId: "chosen" }, focus);
  assert.deepEqual(events, [["deselect", "chosen"], ["focus", "move"], ["conditions", "chosen"]]);
});

test("assigning an avatar opens its Quickbar after saving and removing an avatar leaves the bar alone", async () => {
  const assigning = fixture();
  const removing = fixture("chosen");
  const action = { action: "avatar", tokenId: "chosen" };
  await runTokenAction(assigning.obr, action, assigning.focus);
  assert.deepEqual(assigning.events, [
    ["deselect", "chosen"], ["avatar", "chosen"], ["bar", "open-quickbar"], ["focus", "move"],
  ]);
  await runTokenAction(removing.obr, action, removing.focus);
  assert.deepEqual(removing.events, [["deselect", "chosen"], ["avatar", ""], ["focus", "move"]]);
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

test("the native Set as avatar button assigns directly and leaves an existing avatar selected", async () => {
  for (const existing of [undefined, "chosen"]) {
    const { obr, events, focus } = fixture(existing);
    const menus = [];
    obr.broadcast.onMessage = () => {};
    obr.contextMenu = { async create(menu) { menus.push(menu); } };
    await setupTokenMenu(obr, focus);
    const avatar = menus.find(menu => menu.icons[0].label === "Set as avatar");
    const trays = menus.filter(menu => menu.icons[0].label === "Overhead Chat");
    assert.deepEqual(trays.map(menu => [menu.icons[0].filter.roles[0], menu.embed.height]),
      [["GM", 170], ["PLAYER", 104]]);
    assert.equal(avatar.embed, undefined);
    assert.equal(avatar.shortcut, "G");
    assert.ok(avatar.icons[0].filter.every.some(({ key, value }) => key === "locked" && value === false));
    await avatar.onClick({ items: [{ id: "chosen" }] });
    assert.deepEqual(events, existing ?
      [["deselect", "chosen"], ["focus", "move"]] :
      [["avatar", "chosen"], ["deselect", "chosen"], ["bar", "open-quickbar"], ["focus", "move"]]);
  }
});


test("only GMs can set or remove the room's speaking avatar without changing their controlled token", async () => {
  const key = "chat.overhead.gm-avatar.v1";
  const action = { action: "gm-avatar", tokenId: "chosen" };
  const player = fixture();
  await assert.rejects(runTokenAction(player.obr, action, player.focus), /GM access/);
  assert.deepEqual(player.events, []);

  for (const existing of [null, "chosen"]) {
    const { obr, events, focus } = fixture();
    obr.player.getRole = async () => "GM";
    obr.room.getMetadata = async () => ({ [key]: existing });
    obr.room.setMetadata = async value => { events.push(["gm-avatar", value[key]]); };
    await runTokenAction(obr, action, focus);
    assert.deepEqual(events, [["deselect", "chosen"], ["gm-avatar", existing ? null : "chosen"], ["focus", "move"]]);
  }
});


test("a failed avatar assignment keeps the selected token and does not enter move mode", async () => {
  const { obr, events, focus } = fixture();
  obr.player.setMetadata = async () => { throw Error("Connection interrupted."); };
  await assert.rejects(runTokenAction(obr, { action: "set-avatar", tokenId: "chosen" }, focus), /Connection interrupted/);
  assert.deepEqual(events, []);
  assert.deepEqual(await obr.player.getSelection(), ["chosen"]);
});
