import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { registerHooks } from "node:module";
import { cleanGenericAction, genericActionLines, genericActionTooltip, genericActions, genericFromChronicle } from "../generic-actions.js";
import { writeGenericActions } from "../generic-action-profile.js";
import { setupGenericActionGrid } from "../generic-action-tile.js";
import { importToken, tokenSnapshot } from "../assignment-backup.js";
import { conditionCatalog, conditionGrants, CONDITION_KEY, TOKEN_CONDITIONS } from "../conditions.js";
import { actionForChord, assignBinding, keyboardProfile, writeKeyboard } from "../key-bindings.js";
import { ACTION_PANEL_PLACEMENT, GENERIC_EDITOR, GENERIC_PANEL, observeGenericActionPanel, openGenericActionEditor, openGenericActionPanel, sendActionPanelCommand, setupActionPanelPlacement, toggleGenericActionPanel, toggleGenericActions, watchGenericActionWindow } from "../generic-window.js";
import { handleRoomKey } from "../keyboard-shortcuts.js";
import { gmQuickbarActions, quickbarActionKey } from "../quickbar-actions.js";
import { genericTargetAt, genericTargets, nextTarget } from "../target-cycle.js";
import { planImportMigration, splitTokenCombat, writeMigratedImports } from "../token-import-migration.js";
import { TOKEN_PROFILE, tokenProfile, withTokenGrants } from "../token-profile.js";

const action = "generic-00000000-0000-4000-8000-000000000001";
const weapon = "custom-00000000-0000-4000-8000-000000000002";
const effect = "condition-example";
const item = (id, x = 0, extra = {}) => ({
  id, name: id, type: "IMAGE", layer: "CHARACTER", visible: true, position: { x, y: 0 }, metadata: {}, ...extra,
});
const source = id => ({ id, name: id });
const weaponDef = id => ({
  name: "Imported Bite", kind: "weapon", animation: "bite", toHit: "+STR+PROF",
  damageRows: [{ expression: "1d6+STR", type: "piercing" }], chronicleToken: source(id),
});
const effectDef = id => ({ name: "Imported Rage", kind: "buff", duration: 4, marker: "", chronicleToken: source(id) });

test("the shared Actions grid casts and edits the selected avatar's actions", context => {
  const originalDocument = globalThis.document;
  const originalWindow = globalThis.window;
  globalThis.window = { innerWidth: 380, innerHeight: 440 };
  globalThis.document = { createElement: () => ({
    children: [], listeners: {},
    append(...items) { this.children.push(...items); },
    addEventListener(name, callback) { this.listeners[name] = callback; },
    setAttribute() {},
    getBoundingClientRect: () => ({ left: 10, bottom: 80 }),
  }) };
  context.after(() => { globalThis.document = originalDocument; globalThis.window = originalWindow; });
  const calls = [], edit = { focus() {} }, status = {};
  const menu = {
    style: {}, offsetWidth: 80, offsetHeight: 40,
    querySelector: () => edit,
    matches() { return Boolean(this.open); },
    showPopover() { this.open = true; },
    hidePopover() { this.open = false; },
  };
  const list = { replaceChildren(...children) { this.children = children; } };
  const show = setupGenericActionGrid({ list, status, menu,
    onCast: (...args) => calls.push(["cast", ...args]),
    onEdit: (...args) => calls.push(["edit", ...args]),
  });
  const definitions = { [action]: cleanGenericAction({ name: "History", output: "check", formula: "1d20+7", text: "Recall lore" }) };
  show("rin", definitions);
  const [button] = list.children;
  assert.equal(button.className, "generic-tile");
  assert.deepEqual(button.children.map(part => part.textContent), ["History", "1d20+7"]);
  assert.equal(button.title, "Recall lore");
  button.listeners.click();
  button.listeners.contextmenu({ preventDefault() {}, stopPropagation() {}, clientX: 20, clientY: 50 });
  assert.equal(menu.open, true);
  edit.onclick();
  assert.deepEqual(calls, [["cast", "rin", action], ["edit", "rin", action]]);
  show("rin", definitions);
  assert.equal(list.children[0], button);
  show(undefined, {});
  assert.deepEqual(list.children, []);
  assert.match(status.textContent, /avatar/);
});

test("Generic Actions preserve explicit target modes and keep the legacy token-targeting default", () => {
  const action = { name: "Pulse", output: "combat", toHit: "+4", damageRows: [] };
  assert.equal(cleanGenericAction(action).targetMode, undefined);
  assert.equal(cleanGenericAction({ ...action, targetMode: "target" }).targetMode, undefined);
  assert.equal(cleanGenericAction({ ...action, targetMode: "any" }).targetMode, "any");
  assert.equal(cleanGenericAction({ ...action, targetMode: "self" }).targetMode, "self");
  assert.throws(() => cleanGenericAction({ ...action, targetMode: "party" }), /target mode/);
});

test("a Chronicle row can import a condition-only Generic Action and keep it on the token", () => {
  const definition = genericFromChronicle({ name: "Grab" }, undefined, { id: "restrained", target: "hit" });
  assert.deepEqual(definition.appliedEffect, { id: "restrained", target: "hit", logOnly: true });
  assert.deepEqual(cleanGenericAction(definition), definition);
  assert.throws(() => cleanGenericAction({ ...definition, appliedEffect: { id: "invalid id", target: "hit" } }), /valid condition/);
  const avatar = item("Rin", 0, { metadata: { [TOKEN_PROFILE]: { genericActions: { [action]: definition } } } });
  assert.deepEqual(importToken({}, avatar.id, tokenSnapshot({}, avatar)).setup.genericActions[action], definition);
});

test("generic definitions survive a token backup and continue to resolve from a quickbar or keyboard binding", t => {
  const memory = new Map();
  const original = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  Object.defineProperty(globalThis, "localStorage", { configurable: true, value: {
    getItem: key => memory.get(key) ?? null, setItem: (key, value) => memory.set(key, value),
  } });
  t.after(() => original ? Object.defineProperty(globalThis, "localStorage", original) : delete globalThis.localStorage);
  const definition = genericFromChronicle({ name: "Bite", combat: {
    toHit: "+STR+PROF", damageRows: [{ type: "piercing", expression: "1d6+STR" }],
  } });
  const quickbar = [{ kind: "generic", action }];
  const avatar = item("Rin", 0, { metadata: {
    [TOKEN_PROFILE]: { genericActions: { [action]: definition }, quickbar, conditionDefinitions: { [effect]: effectDef("Rin") } },
    [TOKEN_CONDITIONS]: { grants: { [effect]: { duration: 3 } } },
  } });
  const backup = tokenSnapshot({}, avatar);
  const { setup, conditionGrants: grants } = importToken({}, "restored", backup);
  const restored = item("restored", 0, { metadata: { [TOKEN_PROFILE]: setup, [TOKEN_CONDITIONS]: { grants } } });
  assert.deepEqual(setup.genericActions[action], definition);
  assert.deepEqual(conditionGrants(restored, conditionCatalog()).map(grant => grant.definition.duration), [3]);
  assert.equal(setup.conditionDefinitions[effect].chronicleToken.id, "restored");
  const bar = gmQuickbarActions({}, restored, conditionCatalog());
  assert.equal(bar.find(entry => entry.key === quickbarActionKey(quickbar[0])).name, "Bite");

  const obr = { room: { id: "room" }, player: { id: "player" } };
  const chord = { code: "KeyY", modifiers: 0 };
  keyboardProfile(obr, restored);
  writeKeyboard(obr, { overrides: assignBinding({}, action, chord) });
  assert.equal(actionForChord(keyboardProfile(obr, restored).bindings, chord).generic, action);
  assert.equal(actionForChord(keyboardProfile(obr, item("different")).bindings, chord), undefined);
});

test("moving imported definitions preserves grants and leaves missing owners and room links alone", async () => {
  const otherWeapon = "custom-00000000-0000-4000-8000-000000000003";
  const rin = item("Rin");
  const other = item("Other", 20, { metadata: { [TOKEN_PROFILE]: { grants: { weapons: [weapon] } } } });
  const room = { catalog: { [weapon]: weaponDef("Rin"), [otherWeapon]: weaponDef("Absent") } };
  const sharedEffect = "condition-shared";
  const metadata = {
    [CONDITION_KEY + effect]: effectDef("Rin"), [CONDITION_KEY + sharedEffect]: effectDef("Rin"),
    "chat.overhead.spell-condition.v1/bless": { id: sharedEffect },
  };
  const tokens = [rin, other];
  const plan = planImportMigration(room, metadata, tokens);
  assert.equal(plan.count, 2);
  assert.equal(plan.pending.length, 2);
  assert.ok(plan.catalog[otherWeapon]);
  assert.equal(plan.catalog[weapon], undefined);
  assert.deepEqual(Object.keys(plan.roomEffects), [CONDITION_KEY + effect]);
  const sdk = { player: { async getRole() { return "GM"; } }, scene: {
    async isReady() { return true; },
    items: {
      async getItems(ids) { return tokens.filter(({ id }) => ids.includes(id)); },
      async updateItems(ids, update) { update(tokens.filter(({ id }) => ids.includes(id))); },
    },
  } };
  await writeMigratedImports(sdk, tokens, plan, () => true);
  assert.deepEqual(tokenProfile(other).grants, { weapons: [weapon] });
  assert.equal(withTokenGrants({ catalog: plan.catalog }, [other]).catalog[weapon].chronicleToken.id, "Other");
  assert.equal(conditionCatalog({}, [rin])[effect].name, "Imported Rage");
  const retry = planImportMigration({ catalog: plan.catalog }, { [CONDITION_KEY + sharedEffect]: metadata[CONDITION_KEY + sharedEffect],
    "chat.overhead.spell-condition.v1/bless": { id: sharedEffect } }, tokens);
  assert.equal(retry.count, 0);
  const split = splitTokenCombat({ catalog: {} }, {}, { [weapon]: weaponDef("Rin") }, rin);
  assert.deepEqual(split.catalog, {});
  assert.equal(split.combatDefinitions[weapon].name, "Imported Bite");
});

test("generic targeting is distance-based and omits hidden tokens and unconfirmed native-fog targets", async () => {
  const items = [item("Rin"), item("near", 10), item("far", 900), item("hidden", 6, { visible: false })];
  let fog = false;
  const sdk = {
    player: { async getRole() { return "PLAYER"; }, async getSelection() { return ["far"]; } },
    scene: {
      fog: { async getFilled() { return fog; } }, grid: { async getDpi() { return 10; } },
      items: { async getItemBounds() { return { center: { x: 0, y: 0 } }; }, async getItems(filter) { return items.filter(filter); } },
      local: { async getItems() { return []; } },
    },
  };
  const first = await genericTargets(sdk, "Rin");
  const others = first.targets.filter(target => target.id !== "Rin");
  assert.deepEqual(others.map(target => target.id), ["near", "far"]);
  assert.equal(nextTarget(others, first.source, undefined, 1).id, "near");
  assert.equal(nextTarget(others, first.source, "near", 1).id, "far");
  fog = true;
  assert.deepEqual((await genericTargets(sdk, "Rin")).targets.map(target => target.id), ["far"]);
});

test("generic action buttons fit the name, attack bonus and typed damage into two lines", () => {
  const definition = genericFromChronicle({ name: "Frost Bite", combat: {
    toHit: "+STR+PROF",
    damageRows: [{ expression: "1d6+STR", type: "piercing" }, { expression: "1d4", type: "cold" }],
  } });
  assert.deepEqual(genericActionLines(definition), ["Frost Bite (+STR+PROF)", "1d6+STR (piercing) · 1d4 (cold)"]);
  assert.deepEqual(genericActionLines({ name: "Bite", output: "combat", toHit: "5" }), ["Bite (+5)", "No damage"]);
  assert.deepEqual(genericActionLines({ name: "Bite", output: "combat", toHit: "-1" }), ["Bite (-1)", "No damage"]);
  assert.deepEqual(genericActionLines({ name: "Jump", output: "check", formula: "1d20+5" }), ["Jump", "1d20+5"]);
  assert.deepEqual(genericActionLines({ name: "Call", output: "announce" }), ["Call", "No roll"]);
});

test("the Generic Actions panel shortcut can be assigned without an avatar", t => {
  const memory = new Map();
  const original = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  Object.defineProperty(globalThis, "localStorage", { configurable: true, value: {
    getItem: key => memory.get(key) ?? null, setItem: (key, value) => memory.set(key, value),
  } });
  t.after(() => original ? Object.defineProperty(globalThis, "localStorage", original) : delete globalThis.localStorage);
  const obr = { room: { id: "room" }, player: { id: "player" } };
  assert.equal(keyboardProfile(obr).bindings["generic-panel"], null);
  writeKeyboard(obr, { overrides: assignBinding({}, "generic-panel", { code: "KeyY", modifiers: 0 }) });
  let opened = 0;
  const event = { code: "KeyY", preventDefault() {}, stopPropagation() {} };
  const handlers = { "generic-panel": () => { opened++; } };
  assert.equal(handleRoomKey(obr, event, handlers), true);
  assert.equal(handleRoomKey(obr, { ...event, repeat: true }, handlers), true);
  assert.equal(opened, 1);
});

test("target cycling wraps in both directions and places the caster after other generic targets", () => {
  const origin = { x: 0, y: 0 };
  const targets = [
    { id: "caster", center: origin },
    { id: "nearest", center: { x: 0, y: 10 } },
    { id: "furthest", center: { x: 20, y: 0 } },
  ];
  assert.equal(nextTarget(targets, origin, undefined, 1, "caster").id, "nearest");
  assert.equal(nextTarget(targets, origin, "furthest", 1, "caster").id, "caster");
  assert.equal(nextTarget(targets, origin, "caster", 1, "caster").id, "nearest");
  assert.equal(nextTarget(targets, origin, "nearest", -1, "caster").id, "caster");
  assert.equal(nextTarget(targets.slice(1), origin, "furthest", 1).id, "nearest");
  assert.equal(nextTarget([], origin, "nearest", 1), undefined);
});

test("free aim only hits tokens under the marker and keeps a snapped choice when tokens overlap", async () => {
  const center = { x: 5, y: 0 };
  const targets = [
    { id: "a", center, token: item("a", 5) },
    { id: "b", center, token: item("b", 5) },
  ];
  const geometry = { targets, dpi: 10 };
  assert.equal(genericTargetAt(geometry, center).id, "a");
  assert.equal(genericTargetAt(geometry, center, "b").id, "b");
  assert.equal(genericTargetAt(geometry, { x: 12, y: 0 }), undefined);
  assert.equal(genericTargetAt({ ...geometry, targets: [targets[0]] }, center, "b"), undefined);
});

test("a generic action can aim through empty tiles and retry after an invalid cast", async t => {
  const mock = registerHooks({
    resolve(specifier, context, next) {
      if (specifier !== "./obr.js" || !context.parentURL.endsWith("/targeting.js")) return next(specifier, context);
      const sdk = `export const Command = { MOVE: "M", LINE: "L" };
        export function buildPath() {
          let position;
          const builder = new Proxy({}, { get(_, key) {
            if (key === "build") return () => ({ id: "marker", position });
            return value => { if (key === "position") position = value; return builder; };
          } });
          return builder;
        }`;
      return { url: "data:text/javascript," + encodeURIComponent(sdk), shortCircuit: true };
    },
  });
  t.after(() => mock.deregister());
  const original = Object.getOwnPropertyDescriptor(globalThis, "window");
  Object.defineProperty(globalThis, "window", { configurable: true, value: new EventTarget() });
  t.after(() => original ? Object.defineProperty(globalThis, "window", original) : delete globalThis.window);
  const { setupTargeting } = await import("../targeting.js");
  const items = [item("Rin"), item("near", 10), item("hidden", 20, { visible: false }), item("far", 30)];
  let marker;
  let targetReads = 0;
  const sdk = {
    player: { getRole: () => "PLAYER" },
    scene: {
      onReadyChange() {},
      grid: { getDpi: () => 10, getType: () => "SQUARE", snapPosition: point => point },
      items: {
        getItemBounds: () => ({ center: { x: 0, y: 0 } }),
        getItems: filter => { targetReads++; return items.filter(filter); },
      },
      local: {
        getItems: () => [],
        addItems: ([next]) => { marker = next; },
        updateItems: (_, update) => update([marker]),
        deleteItems: () => { marker = undefined; },
      },
    },
  };
  const flush = () => new Promise(resolve => setImmediate(resolve));
  const aiming = setupTargeting(sdk, () => {});
  aiming.start("Rin", undefined, { generic: action });
  await flush();
  assert.deepEqual(marker.position, { x: 10, y: 0 });
  const readsBeforeMove = targetReads;
  aiming.move([1, 0]);
  await flush();
  assert.deepEqual(marker.position, { x: 20, y: 0 });
  assert.equal(targetReads, readsBeforeMove);
  assert.equal(await aiming.consumeGenericTarget(), undefined);
  assert.match(aiming.feedback(), /Invalid target/);
  assert.equal(aiming.editing(), true);
  assert.deepEqual(marker.position, { x: 20, y: 0 });

  aiming.move([1, 0]);
  assert.equal((await aiming.consumeGenericTarget()).token.id, "far");
  assert.equal(aiming.editing(), false);
  await flush();
  assert.equal(marker, undefined);

  aiming.start("Rin", 90, { generic: action, targetMode: "any" });
  await flush();
  assert.deepEqual(marker.position, { x: 0, y: 10 });
  assert.deepEqual(await aiming.consumeGenericTarget(), { point: { x: 0, y: 10 } });
  assert.equal(aiming.editing(), false);

  aiming.start("Rin", 0, { generic: action, targetMode: "any" });
  await flush();
  assert.equal((await aiming.consumeGenericTarget()).token.id, "near");
});

test("the Generic Actions panel opens at the vertical center of the left edge", async () => {
  const obr = { viewport: { getWidth: () => 900, getHeight: () => 720 }, popover: { open: options => options } };
  const options = await openGenericActionPanel(obr);
  assert.deepEqual(options.anchorPosition, { left: 12, top: 165 });
  assert.deepEqual(options.transformOrigin, { horizontal: "LEFT", vertical: "TOP" });
});


test("the token menu toggles either Actions window and reopens after outside dismissal", async t => {
  const entries = new Map();
  const storage = Object.getOwnPropertyDescriptor(globalThis, "sessionStorage");
  const previousWindow = globalThis.window;
  Object.defineProperty(globalThis, "sessionStorage", { configurable: true, value: {
    getItem: key => entries.get(key) ?? null, setItem: (key, value) => entries.set(key, value),
    removeItem: key => entries.delete(key),
  } });
  globalThis.window = new EventTarget();
  t.after(() => {
    if (storage) Object.defineProperty(globalThis, "sessionStorage", storage);
    else delete globalThis.sessionStorage;
    if (previousWindow) globalThis.window = previousWindow;
    else delete globalThis.window;
  });
  const events = [];
  const api = {
    async open({ id, url }) { events.push(["open", id]); return url; },
    async close(id) { events.push(["close", id]); },
  };
  const obr = {
    room: { id: "room" }, player: { id: "player" }, popover: api, modal: api,
    viewport: { getWidth: () => 900, getHeight: () => 720 },
  };
  await toggleGenericActions(obr, "avatar", true);
  await toggleGenericActions(obr, "avatar", true);
  const editor = new URL(await toggleGenericActions(obr, "other", false));
  assert.equal(editor.searchParams.get("token"), "other");
  await toggleGenericActions(obr, "other", false);
  const next = new URL(await toggleGenericActions(obr, "avatar", true));
  watchGenericActionWindow(obr, GENERIC_PANEL, next.searchParams.get("window"));
  window.dispatchEvent(new Event("pagehide"));
  await toggleGenericActions(obr, "avatar", true);
  assert.deepEqual(events, [
    ["open", GENERIC_PANEL], ["close", GENERIC_PANEL], ["open", GENERIC_EDITOR], ["close", GENERIC_EDITOR],
    ["open", GENERIC_PANEL], ["open", GENERIC_PANEL],
  ]);
});


test("the Actions button observes external dismissal and toggles only the detached panel", async t => {
  const entries = new Map();
  const storage = {
    getItem: key => entries.get(key) ?? null, setItem: (key, value) => entries.set(key, value),
    removeItem: key => entries.delete(key),
  };
  for (const [key, value] of Object.entries({ sessionStorage: storage, window: new EventTarget() })) {
    const previous = Object.getOwnPropertyDescriptor(globalThis, key);
    Object.defineProperty(globalThis, key, { configurable: true, value });
    t.after(() => previous ? Object.defineProperty(globalThis, key, previous) : delete globalThis[key]);
  }
  const closed = [];
  const seen = [];
  const obr = {
    room: { id: "room" }, player: { id: "player" },
    modal: { open: ({ url }) => url, close: id => closed.push(id) },
    popover: { open: ({ url }) => url, close: id => closed.push(id) },
    viewport: { getWidth: () => 900, getHeight: () => 720 },
  };

  observeGenericActionPanel(obr, open => seen.push(open));
  await openGenericActionEditor(obr, "avatar");
  const popup = new URL(await toggleGenericActionPanel(obr));
  assert.deepEqual(seen, [false, true]);
  await toggleGenericActionPanel(obr);
  assert.deepEqual(closed, [GENERIC_PANEL]);
  const reopened = new URL(await openGenericActionPanel(obr));
  watchGenericActionWindow(obr, GENERIC_PANEL, popup.searchParams.get("window"));
  window.dispatchEvent(new Event("pagehide"));
  assert.equal(seen.at(-1), true);
  watchGenericActionWindow(obr, GENERIC_PANEL, reopened.searchParams.get("window"));
  window.dispatchEvent(new Event("pagehide"));
  assert.deepEqual(seen, [false, true, false, true, false]);

  const panelKey = JSON.stringify([GENERIC_PANEL, "room", "player", "open"]);
  storage.setItem(panelKey, "opened-from-another-window");
  window.dispatchEvent(Object.assign(new Event("storage"), { key: panelKey, storageArea: storage }));
  assert.equal(seen.at(-1), true);
});

test("the detached Action Panel rotates, drags without snapping, and remembers each layout", async t => {
  function memory() {
    const entries = new Map();
    return { getItem: key => entries.get(key) ?? null, setItem: (key, value) => entries.set(key, value),
      removeItem: key => entries.delete(key) };
  }
  for (const [key, value] of Object.entries({ localStorage: memory(), sessionStorage: memory(), window: new EventTarget() })) {
    const previous = Object.getOwnPropertyDescriptor(globalThis, key);
    Object.defineProperty(globalThis, key, { configurable: true, value });
    t.after(() => previous ? Object.defineProperty(globalThis, key, previous) : delete globalThis[key]);
  }
  const listeners = new Map();
  const frames = [];
  const opened = [];
  const closed = [];
  const obr = {
    room: { id: "room" }, player: { id: "player", getConnectionId: async () => "connection" },
    viewport: { getWidth: () => 1200, getHeight: () => 800 },
    popover: { async open(options) { opened.push(options); }, async close(id) { closed.push(id); } },
    broadcast: {
      onMessage(channel, receive) { listeners.set(channel, receive); },
      async sendMessage(channel, data, { destination }) {
        assert.equal(destination, "LOCAL");
        if (channel === ACTION_PANEL_PLACEMENT.placementChannel) frames.push(data);
        else await listeners.get(channel)?.({ data, connectionId: "connection" });
      },
    },
  };
  const instance = () => new URL(opened.at(-1).url).searchParams.get("window");
  setupActionPanelPlacement(obr);
  await openGenericActionPanel(obr);
  assert.equal(opened[0].width, 322);
  await sendActionPanelCommand(obr, instance(), "rotate");
  const wide = opened.at(-1);
  assert.equal(new URL(wide.url).searchParams.get("wide"), "1");
  assert.deepEqual([wide.width, wide.height], [966, 124]);
  assert.deepEqual(closed, [GENERIC_PANEL]);
  assert.notEqual(wide.id, GENERIC_PANEL);

  await sendActionPanelCommand(obr, instance(), "place");
  const frame = frames.at(-1);
  assert.deepEqual([frame.left, frame.top, frame.travelX, frame.travelY], [12, 338, 234, 676]);
  await sendActionPanelCommand(obr, instance(), "move", { id: frame.id, x: 0.27, y: 0.64 });
  const moved = opened.at(-1);
  assert.deepEqual(moved.anchorPosition, { left: 0.27 * 234, top: 0.64 * 676 });
  assert.equal(closed.at(-1), wide.id);

  await sendActionPanelCommand(obr, instance(), "rotate");
  assert.equal(opened.at(-1).width, 322);
  await sendActionPanelCommand(obr, instance(), "rotate");
  assert.deepEqual(opened.at(-1).anchorPosition, moved.anchorPosition);
  const replacement = opened.at(-1);
  await toggleGenericActionPanel(obr);
  assert.equal(closed.at(-1), replacement.id);
  await openGenericActionPanel(obr);
  assert.deepEqual(opened.at(-1).anchorPosition, moved.anchorPosition);
});

test("Generic Action tooltips show only the action's note", () => {
  const definition = cleanGenericAction({ name: "Grab", output: "combat", toHit: "+4",
    damageRows: [], text: "The target can try to get free.\nUse an action." });
  assert.equal(genericActionTooltip(definition), definition.text);
  assert.equal(genericActionTooltip({ ...definition, text: "" }), "");
});

test("reordering generic actions preserves their definitions and quickbar and survives token export", async () => {
  const other = "generic-00000000-0000-4000-8000-000000000002";
  const added = "generic-00000000-0000-4000-8000-000000000003";
  const first = cleanGenericAction({ name: "First", output: "announce" });
  const second = cleanGenericAction({ name: "Second", output: "announce" });
  const quickbar = [{ kind: "generic", action }, { kind: "generic", action: other }];
  const token = item("Rin", 0, { metadata: { [TOKEN_PROFILE]: {
    genericActions: { [action]: first, [other]: second }, quickbar,
  } } });
  const sdk = { player: { async getRole() { return "GM"; } }, scene: {
    async isReady() { return true; },
    items: {
      async getItems() { return [token]; },
      async updateItems(ids, update) { update([token]); },
    },
  } };
  const order = [other, action];
  await writeGenericActions(sdk, token.id, [], { gm: true, allowDelete: false, order });
  const profile = tokenProfile(token);
  assert.deepEqual(profile.genericActions, { [action]: first, [other]: second });
  assert.deepEqual(profile.quickbar, quickbar);
  assert.deepEqual(Object.keys(genericActions(profile.genericActions, profile.genericActionOrder)), order);
  const snapshot = tokenSnapshot({}, token);
  const restore = importToken({}, token.id, JSON.parse(JSON.stringify(snapshot))).setup;
  assert.deepEqual(restore.genericActionOrder, order);

  await writeGenericActions(sdk, token.id, [[added, first]], { gm: true });
  await assert.rejects(writeGenericActions(sdk, token.id, [], { gm: true, order }), /list changed/);
  await assert.rejects(writeGenericActions(sdk, token.id, [], { gm: true, order: [other, other, added] }), /Invalid/);
  assert.deepEqual(tokenProfile(token).genericActionOrder, [other, action, added]);
});

test("the chat actions refresh is safe before the Actions tab opens", () => {
  const source = readFileSync(new URL("../chat.js", import.meta.url), "utf8");
  const refreshBody = source.match(/showPlayerActions = \(item\) => \{([\s\S]*?)\n  \};/)[1];
  const panel = { hidden: true };
  const tokenPanel = { hidden: false };
  const editorButton = {};
  const calls = [];
  const displayActions = (id, actions) => calls.push([id, Object.keys(actions)]);
  const refresh = new Function("actions", "tokenPanel", "editorButton", "updateActionPanelButton",
    "displayActions", "tokenProfile", "genericActions", `
      let canOpenActionPanel;
      return (item) => {${refreshBody}};
    `)(panel, tokenPanel, editorButton, () => {}, displayActions, tokenProfile, genericActions);

  refresh();
  assert.deepEqual(calls, []);
  panel.hidden = false;
  const definition = cleanGenericAction({ name: "Action", output: "announce" });
  refresh(item("Rin", 0, { metadata: { [TOKEN_PROFILE]: { genericActions: { [action]: definition } } } }));
  assert.deepEqual(calls, [["Rin", [action]]]);
  assert.equal(editorButton.disabled, false);
});
