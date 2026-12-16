import { avatarActionGrants, canBindAvatarAction } from "../keyboard-availability.js";
import { importToken, tokenSnapshot } from "../assignment-backup.js";
import { rememberCustomSkills } from "../skills.js";
import { catalogEntries, updateGrant } from "../gm-combat.js";
import { TOKEN_PROFILE, tokenGrants } from "../token-profile.js";
import assert from "node:assert/strict";
import test from "node:test";
import {
  actionForEvent, assignBinding, bindingLabel, bindingStorageKey, browserLayout, keyboardProfile,
  eventChord, keyLabel, resolveBindings, setKeyboardLayout, syncConditionActions, syncKeyboardLayout, syncWeaponActions, weaponActionId, writeKeyboard,
} from "../key-bindings.js";
import { handleRoomKey, KEYBOARD_MODAL, registerKeyboardTool } from "../keyboard-shortcuts.js";
import { registerRoomTools } from "../room-tools.js";
import { hudHotbarSlots } from "../hud-hotbar-slots.js";
import { conditionCatalog, TOKEN_CONDITIONS } from "../conditions.js";
import { resizeHotbarSlotLayout, setHotbarSlotKey } from "../hotbar-slot-layout.js";

import { hotbarMode, hotbarOrientation, setHotbarOrientation, setupHotbar } from "../hotbar.js";

const event = (code, key, props = {}) => ({ code, key, ...props });
const command = (code, key, props, overrides) => actionForEvent(resolveBindings(overrides), event(code, key, props))?.id;

test("Danish, AZERTY and US layouts resolve the same physical defaults", () => {
  assert.equal(command("Equal", "="), "hotbar-toggle");
  assert.equal(command("Equal", "Dead"), "hotbar-toggle");
  assert.equal(command("Minus", "+"), "hotbar-mode");
  assert.equal(command("Slash", "-"), undefined);
  assert.equal(command("KeyW", "z"), "move-up");
  assert.equal(command("Digit2", "é"), "slot-2");
  assert.equal(command("", "="), "hotbar-toggle");
});

test("targeting, half steps, rotation, quickbar and spell chords use the same resolver", () => {
  assert.equal(command("KeyZ", "w"), "target");
  assert.equal(command("KeyX", "x"), "interact");
  assert.equal(command("KeyX", "x", {}, { "skill-missile": { code: "KeyX", modifiers: 0 } }), "skill-missile");
  assert.equal(command("Space", " "), "confirm");
  assert.equal(command("KeyD", "D", { shiftKey: true }), "half-right");
  assert.equal(command("ArrowUp", "ArrowUp"), "camera-up");
  assert.equal(command("KeyE", "E", { shiftKey: true }), "quarter-right");
  assert.equal(command("KeyG", "g", { ctrlKey: true, shiftKey: true }), "aim-upcast-missile");
  assert.equal(command("Digit0", "à", { ctrlKey: true }), "aim-slot-0");
  assert.equal(command("ArrowDown", "ArrowDown", { altKey: true }), "save-options");
  assert.equal(command("Enter", "Enter", { shiftKey: true }), undefined);
});

test("built-in and custom buffs can share the keyboard resolver without adding aiming shortcuts", () => {
  const obr = { room: { id: "conditions" }, player: { id: "p1" } };
  const customId = "condition-extra";
  syncConditionActions(obr, { [customId]: { name: "Extra Damage" } });
  keyboardProfile(obr);
  let overrides = assignBinding({}, "effect-rage", { code: "KeyY", modifiers: 0 });
  overrides = assignBinding(overrides, "effect-" + customId, { code: "KeyT", modifiers: 0 });
  const actions = resolveBindings(overrides);
  assert.equal(actionForEvent(actions, event("KeyY", "y")).condition, "rage");
  assert.equal(actionForEvent(actions, event("KeyT", "t")).condition, customId);
  assert.equal(actionForEvent(actions, event("KeyT", "t", { ctrlKey: true })), undefined);
  keyboardProfile({ room: { id: "other" }, player: { id: "p1" } });
  assert.equal(command("KeyT", "t", {}, overrides), undefined);
});

test("camera shortcuts are independently assignable and Alt follows movement", () => {
  assert.equal(command("KeyW", "∑", { altKey: true }), "alt-camera-up");
  assert.equal(command("ArrowLeft", "ArrowLeft"), "camera-left");
  assert.equal(resolveBindings()["look-mode"], null);
  let overrides = assignBinding({}, "move-up", { code: "KeyP", modifiers: 0 });
  overrides = assignBinding(overrides, "camera-left", { code: "Numpad4", modifiers: 0 });
  overrides = assignBinding(overrides, "look-mode", { code: "Tab", modifiers: 0 });
  assert.equal(command("KeyP", "π", { altKey: true }, overrides), "alt-camera-up");
  assert.equal(command("Numpad4", "4", {}, overrides), "camera-left");
  assert.equal(command("ArrowLeft", "ArrowLeft", {}, overrides), undefined);
  assert.equal(command("Tab", "Tab", {}, overrides), "look-mode");
});

test("overwrite and explicit unassign leave a single owner for each chord", () => {
  let overrides = { "skill-missile": { code: "KeyK", modifiers: 0 }, "skill-bless": null };
  assert.equal(command("KeyK", "k", {}, overrides), "skill-missile");
  assert.equal(resolveBindings(overrides)["skill-fireball"], null);
  assert.equal(resolveBindings(overrides)["skill-bless"], null);
  overrides = assignBinding(overrides, "hotbar-toggle", { code: "KeyZ", modifiers: 0 });
  assert.equal(resolveBindings(overrides).target, null);
  assert.equal(command("KeyZ", "z", {}, overrides), "hotbar-toggle");
  assert.equal(command("Equal", "=", {}, overrides), undefined);
  overrides = assignBinding(overrides, "hotbar-toggle", null);
  assert.equal(resolveBindings(overrides).target, null);
  assert.equal(command("KeyZ", "z", {}, overrides), undefined);
  assert.deepEqual(assignBinding(overrides, "hotbar-toggle", { code: "F2", modifiers: 0 }), overrides);
});

test("Shift, Ctrl and Alt variants always follow their base keys", () => {
  let overrides = assignBinding({}, "skill-missile", { code: "IntlBackslash", modifiers: 0 });
  overrides = assignBinding(overrides, "arrow-down", { code: "KeyV", modifiers: 0 });
  assert.equal(command("IntlBackslash", "<", { shiftKey: true }, overrides), "upcast-missile");
  assert.equal(command("IntlBackslash", "<", { ctrlKey: true }, overrides), "aim-missile");
  assert.equal(command("IntlBackslash", ">", { ctrlKey: true, shiftKey: true }, overrides), "aim-upcast-missile");
  assert.equal(command("KeyV", "v", { altKey: true }, overrides), "save-options");
  assert.equal(command("ArrowDown", "ArrowDown", { altKey: true }, overrides), undefined);
  assert.equal(assignBinding(overrides, "aim-missile", { code: "Numpad5", modifiers: 0 }), overrides);
  assert.equal(assignBinding(overrides, "aim-missile", null), overrides);
  assert.equal(assignBinding(overrides, "skill-missile", { code: "KeyV", modifiers: 2 }), overrides);
  assert.equal(command("IntlBackslash", "<", { ctrlKey: true }, assignBinding(overrides, "skill-missile", null)), undefined);
});

test("an older profile keeps plain assignments and ignores modified overrides", (t) => {
  const { obr } = client(t, "old-profile");
  localStorage.setItem(bindingStorageKey(obr), JSON.stringify({ overrides: {
    "skill-missile": { code: "KeyT", modifiers: 0 },
    "aim-missile": null,
    "upcast-missile": { code: "KeyY", modifiers: 0 },
    "hotbar-toggle": { code: "KeyY", modifiers: 2 },
    "skill-fireball": null,
  }, layout: {} }));
  const { bindings, overrides } = keyboardProfile(obr);
  assert.deepEqual(Object.keys(overrides), ["skill-missile", "skill-fireball"]);
  assert.equal(bindings["aim-missile"].code, "KeyT");
  assert.equal(bindings["upcast-missile"].code, "KeyT");
  assert.equal(bindings["hotbar-toggle"].code, "Equal");
  assert.equal(bindings["skill-fireball"], null);
});

test("IME, AltGr and modifier-only presses never dispatch gameplay", () => {
  assert.equal(eventChord(event("KeyA", "a", { isComposing: true })), undefined);
  assert.equal(eventChord(event("KeyA", "a", { getModifierState: (name) => name === "AltGraph" })), undefined);
  assert.equal(eventChord(event("F10", "F10")), undefined);
  assert.equal(eventChord(event("ControlLeft", "Control")), undefined);
});

test("binding labels use the reported layout where supported", async () => {
  const layout = await browserLayout({ getLayoutMap: async () => new Map([["KeyA", "q"], ["Equal", "´"]]) });
  assert.equal(bindingLabel({ code: "KeyA", modifiers: 3 }, layout), "Shift+Ctrl+Q");
  assert.deepEqual(await browserLayout({ getLayoutMap: async () => { throw Error("Denied"); } }), {});
});

function client(t, id = "player") {
  const storage = new Map();
  Object.defineProperty(globalThis, "localStorage", { value: {
    getItem: (key) => storage.get(key) ?? null, setItem: (key, value) => storage.set(key, value),
    removeItem: (key) => storage.delete(key),
  }, configurable: true });
  t.after(() => {
    delete globalThis.localStorage;
  });
  return { obr: { room: { id: "room" }, player: { id } } };
}

function frenchBrowserMap() {
  const keys = new Map([
    ...[..."ABCDEFGHIJKLMNOPQRSTUVWXYZ"].map((letter) => ["Key" + letter, letter.toLowerCase()]),
    ...[..."0123456789"].map((digit) => ["Digit" + digit, digit]),
  ]);
  for (const [code, label] of Object.entries({
    KeyQ: "a", KeyW: "z", KeyA: "q", KeyZ: "w", KeyM: ",", Semicolon: "m", Digit1: "&", Digit2: "é",
  })) keys.set(code, label);
  return keys;
}

test("Auto replaces mixed legacy labels and preserves physical overrides", async (t) => {
  const { obr } = client(t, "legacy-layout");
  const overrides = { "move-up": { code: "KeyP", modifiers: 0 } };
  localStorage.setItem(bindingStorageKey(obr), JSON.stringify({ overrides, layout: { KeyQ: "a", KeyA: "a", KeyM: "m" } }));
  assert.equal(keyboardProfile(obr).layoutMode, "auto");
  assert.equal(keyLabel("KeyQ", keyboardProfile(obr).layout), "Q");
  assert.equal(await syncKeyboardLayout(obr, { getLayoutMap: async () => frenchBrowserMap() }), true);
  const profile = keyboardProfile(obr);
  assert.deepEqual(profile.overrides, overrides);
  assert.deepEqual(["KeyQ", "KeyA", "Semicolon", "KeyM", "Digit2"]
    .map((code) => keyLabel(code, profile.layout)), ["A", "Q", "M", ",", "É"]);
  writeKeyboard(obr, { overrides: assignBinding(overrides, "target", { code: "KeyI", modifiers: 0 }), layout: { KeyA: "a" } });
  assert.deepEqual(keyboardProfile(obr).layout, profile.layout);
  assert.equal(keyboardProfile(obr).bindings.target.code, "KeyI");
});

test("a partial browser map cannot replace a complete one or a manual choice", async (t) => {
  const { obr } = client(t, "manual-layout");
  const partial = { getLayoutMap: async () => new Map([["KeyQ", "a"]]) };
  assert.equal(await syncKeyboardLayout(obr, partial), false);
  assert.equal(keyLabel("KeyQ", keyboardProfile(obr).layout), "Q");
  assert.equal(await syncKeyboardLayout(obr, { getLayoutMap: async () => frenchBrowserMap() }), true);
  assert.equal(await syncKeyboardLayout(obr, partial), false);
  assert.equal(keyLabel("KeyA", keyboardProfile(obr).layout), "Q");

  let finishDetection;
  const detection = syncKeyboardLayout(obr, { getLayoutMap: () => new Promise((resolve) => { finishDetection = resolve; }) });
  setKeyboardLayout(obr, "be");
  finishDetection(frenchBrowserMap());
  assert.equal(await detection, false);
  writeKeyboard(obr, { overrides: {} });
  const profile = keyboardProfile(obr);
  assert.equal(profile.layoutMode, "be");
  assert.equal(keyLabel("Equal", profile.layout), "-");
  assert.equal(actionForEvent(profile.bindings, event("KeyW", "z")).id, "move-up");
  setKeyboardLayout(obr, "auto");
  assert.equal(keyLabel("Digit2", keyboardProfile(obr).layout), "É");
});

test("room dispatch protects typing, retains F10 and reads a change without reloading", (t) => {
  const { obr } = client(t);
  const calls = [];
  const handlers = { keyboard: () => calls.push("keyboard"), "hotbar-toggle": () => calls.push("toggle") };
  const key = (code, glyph, typing) => event(code, glyph, {
    target: { closest: (selector) => typing && selector.startsWith("input") },
    preventDefault() {}, stopPropagation() {},
  });
  assert.equal(handleRoomKey(obr, key("Slash", "/", true), handlers), false);
  assert.equal(handleRoomKey(obr, key("F10", "F10", true), handlers), true);
  assert.equal(handleRoomKey(obr, key("Equal", "Dead"), handlers), true);
  const { overrides } = keyboardProfile(obr);
  assert.deepEqual(overrides, {});
  writeKeyboard(obr, { overrides: assignBinding(overrides, "hotbar-toggle", { code: "KeyT", modifiers: 0 }) });
  assert.equal(handleRoomKey(obr, key("Equal", "Dead"), handlers), false);
  assert.equal(handleRoomKey(obr, key("KeyT", "t"), handlers), true);
  assert.deepEqual(calls, ["keyboard", "toggle", "toggle"]);
});

test("slash opens a command from movement and is excluded from reassignable bindings", t => {
  const { obr } = client(t);
  const calls = [];
  const handlers = { "chat-command": () => calls.push("command") };
  const key = (code, glyph, props = {}) => event(code, glyph, { preventDefault() {}, stopPropagation() {}, ...props });
  const typing = { closest: selector => selector.startsWith("input") };
  assert.equal(handleRoomKey(obr, key("Slash", "/"), handlers), true);
  assert.equal(handleRoomKey(obr, key("Digit7", "/", { shiftKey: true }), handlers), true);
  assert.equal(handleRoomKey(obr, key("Slash", "/", { target: typing }), handlers), false);
  assert.equal(handleRoomKey(obr, key("Slash", "/", { target: { ...typing, readOnly: true } }), handlers), true);
  assert.equal(handleRoomKey(obr, key("Slash", "/", { repeat: true }), handlers), true);
  assert.equal(handleRoomKey(obr, key("Slash", "/", { ctrlKey: true }), handlers), false);
  assert.deepEqual(calls, ["command", "command", "command"]);
  assert.equal(eventChord(event("Slash", "/")), undefined);
  assert.equal(eventChord(event("Digit7", "/", { shiftKey: true })), undefined);
  assert.deepEqual(assignBinding({}, "target", { code: "Slash", modifiers: 0 }), {});
  assert.equal(resolveBindings({ target: { code: "Slash", modifiers: 0 } }).target.code, "KeyZ");
});

test("global tools are registered in function-key order with plain labels", async (t) => {
  const { obr } = client(t);
  const storage = new Map();
  const previous = globalThis.sessionStorage;
  globalThis.sessionStorage = {
    getItem: key => storage.get(key), setItem: (key, value) => storage.set(key, value), removeItem: key => storage.delete(key),
  };
  t.after(() => {
    if (previous === undefined) delete globalThis.sessionStorage;
    else globalThis.sessionStorage = previous;
  });
  const tools = [];
  const calls = [];
  const sdk = {
    ...obr, player: { ...obr.player, getRole: async () => "GM", onChange() {} },
    tool: { async create(tool) { tools.push(tool); } },
    viewport: { getWidth: async () => 1024, getHeight: async () => 768 },
    popover: {
      async open({ url }) { calls.push(new URL(url).pathname.split("/").at(-1)); },
      async close() { calls.push("close"); },
    },
  };
  await registerRoomTools(sdk, async mode => { calls.push(mode); }, async () => { calls.push("follow"); }, assert.fail);
  assert.deepEqual(tools.map(tool => [tool.shortcut, tool.icons[0].label]), [
    ["F1", "Overhead Chat"], ["F2", "Move Token"], ["F3", "Saves and Checks"], ["F4", "Generic Actions"],
    ["F5", "Token Library"], ["F6", "Camera Follow"], ["F7", "Speak as GM"], ["F8", "GM Assign"], ["F10", "Keyboard Controls"],
  ]);
  assert.deepEqual(tools.find(tool => tool.shortcut === "F7").icons[0].filter.roles, ["GM"]);
  for (const key of ["F1", "F2", "F3", "F4", "F4", "F6", "F7"]) {
    assert.equal(tools.find(tool => tool.shortcut === key).onClick(), false);
    await new Promise(resolve => setImmediate(resolve));
  }
  assert.deepEqual(calls, ["chat", "move", "saving-throw.html", "generic-buttons.html", "close", "follow", "gm-speech"]);
});

test("the new room shortcuts also dispatch inside an extension panel", t => {
  const { obr } = client(t);
  const calls = [];
  const handlers = Object.fromEntries(["saving-throw", "generic-panel", "camera-follow"].map(id => [id, () => calls.push(id)]));
  const press = (code, props) => handleRoomKey(obr, event(code, code, {
    preventDefault() {}, stopPropagation() {}, ...props,
  }), handlers);
  assert.ok(press("F3"));
  assert.ok(press("F4"));
  assert.ok(press("F6"));
  assert.ok(press("F6", { repeat: true }));
  assert.equal(press("F4", { shiftKey: true }), false);
  assert.deepEqual(calls, ["saving-throw", "generic-panel", "camera-follow"]);
});

test("the native toolbar registers F10 and opens Keyboard Controls without the chat panel", async (t) => {
  const originalWindow = globalThis.window;
  const pageEvents = new Map();
  globalThis.window = {
    addEventListener(name, callback) { pageEvents.set(name, callback); },
    removeEventListener(name) { pageEvents.delete(name); },
  };
  t.after(() => {
    pageEvents.get("pagehide")?.();
    if (originalWindow === undefined) delete globalThis.window;
    else globalThis.window = originalWindow;
  });
  let tool;
  const opened = Promise.withResolvers();
  const obr = {
    tool: { async create(entry) { tool = entry; } },
    viewport: { getWidth: async () => 1024, getHeight: async () => 768 },
    modal: { async open(options) { opened.resolve(options); } },
  };

  await registerKeyboardTool(obr);
  assert.equal(tool.shortcut, "F10");
  assert.equal(tool.icons[0].label, "Keyboard Controls");
  assert.equal(tool.onClick(), false);
  const modal = await opened.promise;
  assert.equal(modal.id, KEYBOARD_MODAL);
  const url = new URL(modal.url);
  assert.ok(url.pathname.endsWith("/keyboard.html"));
  assert.ok(url.searchParams.has("keyboard-session"));
});

test("minus opens, switches to, and closes the quickbar while equals controls the skill hotbar", async (t) => {
  client(t, "bar-controls");
  const previous = globalThis.sessionStorage;
  const data = new Map();
  globalThis.sessionStorage = { getItem: (key) => data.get(key), setItem: (key, value) => data.set(key, value) };
  t.after(() => {
    if (previous === undefined) delete globalThis.sessionStorage;
    else globalThis.sessionStorage = previous;
  });
  const calls = [];
  const obr = {
    room: { id: "room" }, player: { id: "player", getConnectionId: async () => "connection" },
    broadcast: { onMessage() {} }, viewport: { getWidth: async () => 1000, getHeight: async () => 700 },
    popover: {
      async open() { calls.push("open " + hotbarMode(obr)); },
      async close() { calls.push("close " + hotbarMode(obr)); },
    },
  };
  setHotbarOrientation(obr, "left");
  const dispatch = setupHotbar(obr);
  await dispatch("mode");
  await dispatch("mode");
  await dispatch("toggle");
  await dispatch("mode");
  assert.equal(hotbarMode(obr), "quickbar");
  await dispatch("mode");
  await dispatch("toggle");
  await dispatch("mode");
  await dispatch("toggle");
  assert.equal(hotbarMode(obr), "skills");
  await dispatch("toggle");
  assert.deepEqual(calls, [
    "open quickbar", "close quickbar",
    "open skills", "close skills", "open quickbar", "close quickbar",
    "open skills", "close skills", "open quickbar", "close quickbar", "open skills", "close skills",
  ]);
  const beforeOpen = calls.length;
  await dispatch("open-quickbar");
  await dispatch("open-quickbar");
  assert.equal(hotbarMode(obr), "quickbar");
  assert.deepEqual(calls.slice(beforeOpen), ["open quickbar"]);
  const beforeSwitch = calls.length;
  await dispatch("switch");
  assert.equal(hotbarMode(obr), "skills");
  await dispatch("switch");
  assert.equal(hotbarMode(obr), "quickbar");
  assert.deepEqual(calls.slice(beforeSwitch), ["close quickbar", "open skills", "close skills", "open quickbar"]);
  assert.equal(hotbarOrientation(obr), "left");
  await dispatch("rotate");
  assert.equal(hotbarOrientation(obr), "bottom");
  await dispatch("rotate");
  assert.equal(hotbarOrientation(obr), "left");
});

test("a new HUD opens at the top and keeps its placement when resized", async t => {
  const { obr } = client(t, "top-layout");
  const session = new Map();
  const previous = Object.getOwnPropertyDescriptor(globalThis, "sessionStorage");
  Object.defineProperty(globalThis, "sessionStorage", { configurable: true, value: {
    getItem: key => session.get(key), setItem: (key, value) => session.set(key, value),
  } });
  t.after(() => previous ? Object.defineProperty(globalThis, "sessionStorage", previous) : delete globalThis.sessionStorage);
  const opened = [];
  Object.assign(obr.player, { getConnectionId: async () => "connection" });
  Object.assign(obr, {
    broadcast: { onMessage() {} },
    viewport: { getWidth: async () => 1000, getHeight: async () => 700 },
    popover: { async open(options) { opened.push(options); }, async close() {}, async setWidth() {} },
  });
  assert.equal(hotbarOrientation(obr), "top");
  const dispatch = setupHotbar(obr);
  await dispatch("open-quickbar");
  assert.equal(new URL(opened[0].url).searchParams.get("position"), "top");
  assert.deepEqual(opened[0].transformOrigin, { horizontal: "LEFT", vertical: "TOP" });
  assert.deepEqual(opened[0].anchorPosition, { left: 0.468 * (1000 - opened[0].width), top: 0 });
  assert.equal(opened[0].marginThreshold, 0);
  await dispatch("resize", { position: "bottom", compact: false, slots: 12 });
  assert.equal(opened.length, 1);
  await dispatch("resize", { mode: "quickbar", position: "top", compact: false, slots: 12 });
  assert.equal(opened.length, 1);
  await dispatch("switch");
  await dispatch("resize", { mode: "skills", position: "top", compact: false, slots: 12 });
  assert.equal(opened.length, 2);
  assert.deepEqual(opened[1].anchorPosition, { left: 0.468 * (1000 - opened[1].width), top: 0 });
});

test("Free placement previews the current bar, commits one move without snapping and remembers each orientation", async t => {
  const { obr } = client(t, "free-placement");
  const session = new Map();
  const previous = Object.getOwnPropertyDescriptor(globalThis, "sessionStorage");
  Object.defineProperty(globalThis, "sessionStorage", { configurable: true, value: {
    getItem: key => session.get(key), setItem: (key, value) => session.set(key, value),
  } });
  t.after(() => previous ? Object.defineProperty(globalThis, "sessionStorage", previous) : delete globalThis.sessionStorage);
  const opened = [];
  const placementEvents = [];
  const closed = [];
  Object.assign(obr.player, { getConnectionId: async () => "connection" });
  Object.assign(obr, {
    broadcast: { onMessage() {}, async sendMessage(_, data) { placementEvents.push(data); } },
    viewport: { getWidth: async () => 1000, getHeight: async () => 700 },
    popover: {
      async open(options) { opened.push(options); },
      async close(id) { closed.push(id); },
    },
  });
  const dispatch = setupHotbar(obr);
  setHotbarOrientation(obr, "bottom");
  await dispatch("open-quickbar");
  await dispatch("place");
  const preview = placementEvents[0];
  assert.equal(preview.left, 120);
  assert.equal(preview.top, 631);
  assert.equal(opened.length, 1);
  assert.deepEqual(closed, []);

  await dispatch("cancel-placement", { id: preview.id });
  assert.deepEqual(placementEvents[1], { id: preview.id, cancel: true });
  await dispatch("place");
  const { id } = placementEvents[2];
  await dispatch("move", { id: preview.id, x: 0, y: 0 });
  assert.equal(opened.length, 1);
  const point = { id, x: 137.25 / 240, y: 264.375 / 643 };
  const originalOpen = obr.popover.open;
  const beforeDrop = [...closed];
  obr.popover.open = async () => { throw new Error("Popover unavailable"); };
  await assert.rejects(dispatch("move", point), /Popover unavailable/);
  assert.equal(opened.length, 1);
  assert.deepEqual(closed, beforeDrop);
  obr.popover.open = async (options) => {
    assert.deepEqual(closed, beforeDrop);
    await originalOpen(options);
  };
  await dispatch("move", point);
  obr.popover.open = originalOpen;
  await dispatch("move", point);
  assert.equal(opened.length, 2);
  assert.notEqual(opened[1].id, opened[0].id);
  assert.equal(hotbarMode(obr), "quickbar");
  assert.deepEqual(opened[1].anchorPosition, { left: 137.25, top: 264.375 });
  assert.deepEqual(opened[1].transformOrigin, { horizontal: "LEFT", vertical: "TOP" });
  assert.equal(opened[1].marginThreshold, 0);
  assert.deepEqual(closed, [opened[0].id]);

  await dispatch("resize", { position: "bottom", compact: false, slots: 11 });
  assert.equal(opened.at(-1).anchorPosition.left, point.x * (1000 - opened.at(-1).width));
  setHotbarOrientation(obr, "top");
  await dispatch("layout");
  assert.equal(opened.at(-1).anchorPosition.top, 0);
  setHotbarOrientation(obr, "bottom");
  await dispatch("layout");
  assert.equal(opened.at(-1).anchorPosition.top, 264.375);

});

test("the HUD displays the action already on a selected key without rebinding it", (t) => {
  const { obr } = client(t, "hud-slots");
  assert.equal(hudHotbarSlots(obr, null, [])[0].name, "target");
  assert.ok(hudHotbarSlots(obr, null, []).some(slot => slot.actionId === "interact" && slot.key === "X"));
  const w = event("KeyW", "w");
  setHotbarSlotKey(obr, 0, eventChord(w));
  assert.deepEqual(hudHotbarSlots(obr, null, []).slice(0, 1).map(({ key, name }) => [key, name]), [
    ["W", "Move / aim up"],
  ]);
  assert.equal(actionForEvent(keyboardProfile(obr).bindings, w).id, "move-up");
  assert.equal(actionForEvent(keyboardProfile(obr).bindings, event("KeyZ", "z")).id, "target");
  writeKeyboard(obr, { overrides: assignBinding({}, "look-mode", eventChord(w)) });
  assert.equal(hudHotbarSlots(obr, null, [])[0].name, "Toggle look mode");
});

test("Hotbar rows can grow to fifteen and shrink to eight while preserving the surviving keys", (t) => {
  const { obr } = client(t, "hud-row-count");
  setHotbarSlotKey(obr, 8, eventChord(event("KeyW", "w")));
  setHotbarSlotKey(obr, 9, eventChord(event("KeyA", "a")));
  const slots = () => hudHotbarSlots(obr, null, []);
  assert.equal(slots().length, 10);
  resizeHotbarSlotLayout(obr, slots().length, 8);
  assert.equal(slots().length, 9);
  assert.equal(slots()[8].name, "Move / aim left");
  resizeHotbarSlotLayout(obr, slots().length);
  assert.deepEqual(slots().at(-1), {});
  while (slots().length < 15) resizeHotbarSlotLayout(obr, slots().length);
  resizeHotbarSlotLayout(obr, slots().length);
  assert.equal(slots().length, 15);
  while (slots().length > 8) resizeHotbarSlotLayout(obr, slots().length, 8);
  resizeHotbarSlotLayout(obr, slots().length, 7);
  assert.equal(slots().length, 8);
  assert.equal(slots()[0].name, "target");
});

test("the vertical Hotbar resizes to the edited row count and the Quickbar stays at ten", async (t) => {
  const { obr } = client(t, "hud-window-size");
  const session = new Map();
  const previous = Object.getOwnPropertyDescriptor(globalThis, "sessionStorage");
  Object.defineProperty(globalThis, "sessionStorage", { configurable: true, value: {
    getItem: key => session.get(key), setItem: (key, value) => session.set(key, value),
  } });
  t.after(() => previous ? Object.defineProperty(globalThis, "sessionStorage", previous) : delete globalThis.sessionStorage);
  const opened = [];
  let viewportHeight = 950;
  Object.assign(obr.player, { getConnectionId: async () => "connection" });
  Object.assign(obr, {
    broadcast: { onMessage() {} },
    viewport: { getWidth: async () => 1000, getHeight: async () => viewportHeight },
    popover: { async open(options) { opened.push(options); }, async close() {} },
  });
  setHotbarOrientation(obr, "left");
  const dispatch = setupHotbar(obr);
  await dispatch("toggle");
  assert.equal(opened.at(-1).height, 450);
  resizeHotbarSlotLayout(obr, 10, 9);
  resizeHotbarSlotLayout(obr, 9, 8);
  await dispatch("resize", { mode: "skills", position: "left", compact: false, slots: 8 });
  assert.equal(opened.at(-1).height, 360);
  await dispatch("switch");
  assert.equal(opened.at(-1).height, 539);
  await dispatch("resize", { mode: "skills", position: "left", compact: false, slots: 8 });
  assert.equal(opened.at(-1).height, 539);
  viewportHeight = 400;
  await dispatch("layout");
  assert.equal(opened.at(-1).height, 368);
});

test("Sleep, ranged attack and queued chat rolls have defaults without an avatar loadout", t => {
  const { obr } = client(t, "default-roll-keys");
  const { bindings } = keyboardProfile(obr, { id: "avatar", metadata: {} });
  assert.equal(actionForEvent(bindings, event("Backslash", String.fromCharCode(92))).id, "skill-sleep");
  assert.equal(actionForEvent(bindings, event("KeyC", "c")).id, "skill-ranged");
  assert.equal(actionForEvent(bindings, event("KeyV", "v")).id, "roll-next");
});

test("assigned melee and ranged weapons start unbound and resolve to an explicit weapon", (t) => {
  const { obr } = client(t, "weapon-player");
  const bow = "custom-34651b6a-4ac5-4ded-86f3-550875798b8b";
  const melee = weaponActionId("weapon", "bite");
  const ranged = weaponActionId("ranged-weapon", bow);
  const player = { role: "PLAYER", id: obr.player.id };
  const token = { id: "avatar", type: "IMAGE", layer: "CHARACTER", visible: true, createdUserId: player.id,
    metadata: { [TOKEN_PROFILE]: { grants: { weapons: ["bite", "sword"], rangedWeapons: [bow] }, equipment: { weapon: "sword" } } } };
  const permissions = ["CHARACTER_UPDATE", "CHARACTER_OWNER_ONLY"];

  syncWeaponActions(obr, ["bite", "sword"], [bow], { [bow]: "Longbow of Lightning" });
  let settings = keyboardProfile(obr, token);
  assert.equal(settings.bindings[melee], null);
  assert.equal(settings.bindings[ranged], null);
  const overrides = assignBinding(assignBinding(settings.overrides, melee, { code: "KeyB", modifiers: 0 }),
    ranged, { code: "KeyV", modifiers: 0 });
  writeKeyboard(obr, { overrides });
  settings = keyboardProfile(obr, token);

  const bite = actionForEvent(settings.bindings, event("KeyB", "b"));
  assert.deepEqual([bite.skill, bite.weapon, bite.group], ["spear", "bite", "Attacks"]);
  const shot = actionForEvent(settings.bindings, event("KeyV", "v"));
  assert.deepEqual([shot.skill, shot.weapon, shot.label], ["ranged", bow, "Longbow of Lightning (ranged)"]);
  assert.equal(actionForEvent(settings.bindings, event("KeyF", "f")).weapon, undefined);
  assert.equal(actionForEvent(settings.bindings, event("KeyC", "c")).weapon, undefined);
  assert.equal(canBindAvatarAction(shot, avatarActionGrants(player, token, permissions, {})), true);
  token.metadata[TOKEN_PROFILE].grants.rangedWeapons = [];
  assert.equal(canBindAvatarAction(shot, avatarActionGrants(player, token, permissions, {})), false);
  assert.equal(token.metadata[TOKEN_PROFILE].equipment.weapon, "sword");
});

test("new spell grants take their free stock hotkey and keep explicit rebindings or unassignments", t => {
  const { obr } = client(t, "spell-player");
  const config = { spellsByToken: { avatar: ["fire-bolt"] } };
  const token = { id: "avatar", metadata: {} };
  const publish = () => { token.metadata[TOKEN_PROFILE] = { grants: tokenGrants(config, token.id) }; };
  const missile = catalogEntries(config).find(({ id }) => id === "missile");
  updateGrant(config, token.id, missile, true);
  publish();

  let settings = keyboardProfile(obr, token);
  assert.equal(settings.bindings["skill-missile"].code, "KeyG");
  assert.equal(settings.bindings["upcast-missile"].code, "KeyG");
  assert.equal(settings.bindings["skill-fire-bolt"].code, "KeyJ");
  assert.equal(actionForEvent(settings.bindings, event("KeyG", "g")).skill, "missile");
  const slots = hudHotbarSlots(obr, token, [{ slot: { kind: "spell", skill: "missile" } }]);
  assert.ok(slots.some(slot => slot.actionId === "skill-missile" && slot.key === "G"));

  const overrides = assignBinding(settings.overrides, "skill-missile", { code: "KeyX", modifiers: 0 }, settings.unassignedSpells);
  writeKeyboard(obr, { overrides });
  updateGrant(config, token.id, missile, false);
  updateGrant(config, token.id, missile, true);
  publish();
  settings = keyboardProfile(obr, token);
  assert.equal(actionForEvent(settings.bindings, event("KeyX", "X", { shiftKey: true })).upcast, true);
  writeKeyboard(obr, { overrides: assignBinding(settings.overrides, "skill-missile", null, settings.unassignedSpells) });
  assert.equal(keyboardProfile(obr, token).bindings["skill-missile"], null);
});

test("the hotbar highlights the caster's tracked spell and clears it when concentration ends", t => {
  const { obr } = client(t, "concentration-player");
  const token = { id: "avatar", metadata: {
    [TOKEN_PROFILE]: { grants: { spells: ["bless", "fire-bolt"] } },
    [TOKEN_CONDITIONS]: { active: [{ id: "concentrating", spell: "bless", castId: "cast", instance: "instance",
      source: "avatar", remaining: 5, definition: conditionCatalog().concentrating }] },
  } };
  const highlighted = () => hudHotbarSlots(obr, token, ["bless", "fire-bolt"].map(skill => ({ slot: { kind: "spell", skill } })))
    .filter(slot => slot.concentration).map(slot => [slot.actionId, slot.concentration]);
  assert.deepEqual(highlighted(), [["skill-bless", "instance"]]);
  token.metadata[TOKEN_CONDITIONS].active = [];
  assert.deepEqual(highlighted(), []);
});

test("automatic shortcuts use spare keys and skip old grants and individual weapons", t => {
  const { obr } = client(t, "spare-keys");
  const id = "custom-34651b6a-4ac5-4ded-86f3-550875798b8b";
  const old = "custom-34651b6a-4ac5-4ded-86f3-550875798b8c";
  const config = {
    catalog: {
      [id]: { name: "Mind Blast", kind: "skill", uses: "none", range: 8, toHit: "", damageRows: [{ expression: "1d8", type: "psychic" }] },
      [old]: { name: "Old Skill", kind: "skill", uses: "none", range: 8, toHit: "", damageRows: [{ expression: "1d8", type: "psychic" }] },
    },
    customSkillsByToken: { avatar: [old] },
  };
  writeKeyboard(obr, { overrides: { target: { code: "KeyG", modifiers: 0 } } });
  for (const variant of ["missile", id, "bite", "arrow.green"]) {
    const entry = catalogEntries(config).find(entry => entry.id === variant);
    assert.ok(entry, variant);
    updateGrant(config, "avatar", entry, true);
  }
  const grants = tokenGrants(config, "avatar");
  assert.deepEqual(grants.autoHotkeySkills, ["missile", id]);
  const avatar = { id: "avatar", metadata: { [TOKEN_PROFILE]: { grants } } };
  const restored = {};
  importToken(restored, "restored", tokenSnapshot(config, avatar));
  assert.deepEqual(tokenGrants(restored, "restored").autoHotkeySkills, ["missile", id]);

  const initial = keyboardProfile(obr, avatar);
  assert.equal(initial.bindings.target.code, "KeyG");
  assert.equal(initial.bindings["skill-missile"].code, "KeyM");
  assert.equal(initial.bindings["skill-" + id], undefined);

  rememberCustomSkills(obr, config.catalog);
  syncWeaponActions(obr, ["bite"], ["arrow.green"]);
  const settings = keyboardProfile(obr, avatar);
  assert.equal(settings.bindings["skill-" + id].code, "KeyT");
  assert.equal(settings.bindings["skill-" + old], null);
  assert.equal(settings.bindings["weapon:bite"], null);
  assert.equal(settings.bindings["ranged-weapon:arrow.green"], null);
  assert.equal(keyboardProfile(obr).overrides["skill-" + id].code, "KeyT");
});
