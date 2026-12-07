import { ABOVE_FOG, COMBINE_COMBAT_CHAT, HABBO_MODE, HIDE_MONSTER_ROLLS, REQUIRE_HIT_CONFIRM, ROLL_DAMAGE_FROM_COMBAT_LOG, hitConfirmMode, normalizeHabboScale, roomToggle } from "../rules.js";
import { availableSkills } from "../skills.js";
import { catalogSnapshot } from "../assignment-backup.js";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import { runInNewContext } from "node:vm";
import test from "node:test";
import { setImmediate } from "node:timers/promises";

const hook = registerHooks({
  resolve(specifier, context, next) {
    if (specifier === "./obr.js") {
      return {
        url: "data:text/javascript,export default { room: { id: 'room' }, player: { id: 'gm', getRole: async () => 'GM', onChange() {} } }",
        shortCircuit: true,
      };
    }
    return next(specifier, context);
  },
});
const { setupDiscordPanel, setupGMTab } = await import("../discord-panel.js");
hook.deregister();

test("the GM footer reports the running release and only flags newer published releases", async (context) => {
  const footer = { hidden: true };
  let openTab;
  let opens = 0;
  let version;
  const panel = { querySelector: (selector) => selector === "#extension-version" ? footer : null };
  const tab = { addEventListener(_event, listener) { openTab = listener; } };
  globalThis.document = { querySelector: (selector) => selector === "#gm-tab" ? tab : panel };
  context.after(() => { delete globalThis.document; });
  context.mock.method(globalThis, "fetch", async (url, options) => {
    assert.equal(url.href, new URL("../manifest.json", import.meta.url).href);
    assert.equal(options.cache, "no-store");
    if (!version) throw Error("Offline");
    return new Response(JSON.stringify({ version }));
  });

  setupGMTab(() => {}, () => { opens++; }, "4.4.9");
  assert.equal(footer.hidden, false);
  assert.equal(footer.textContent, "Running version 4.4.9");
  for (const published of [undefined, "4.4.8", "4.4.9", "unknown"]) {
    version = published;
    await openTab();
    assert.equal(footer.textContent, "Running version 4.4.9");
  }
  version = "4.4.10";
  await openTab();
  assert.equal(footer.textContent, "Running version 4.4.9 · Update available (4.4.10)");
  version = "4.3.100";
  await openTab();
  assert.equal(footer.textContent, "Running version 4.4.9");
  assert.equal(opens, 6);
});

test("the chat entry point embeds the version of the release manifest", () => {
  const manifest = JSON.parse(readFileSync(new URL("../manifest.json", import.meta.url), "utf8"));
  const chat = readFileSync(new URL("../chat.js", import.meta.url), "utf8");
  const version = chat.match(/^const RUNNING_VERSION = "([\d.]+)";$/m)?.[1];
  assert.equal(version, manifest.version);
});

test("the main chat ready callback reaches the transcript and history controls", () => {
  const source = readFileSync(new URL("../chat.js", import.meta.url), "utf8");
  const calls = [];
  const noop = () => {};
  const ready = source.slice(source.indexOf("\nOBR.onReady("));
  runInNewContext('"use strict";\n' + ready, {
    OBR: {
      onReady: callback => callback(),
      player: { getSelection: async () => [], getRole: async () => "GM", onChange: noop },
      scene: { isReady: async () => false, grid: { onChange: noop }, items: { onChange: noop }, onReadyChange: noop },
      room: { onPermissionsChange: noop },
    },
    combatWindow: null,
    combatOpenButton: { addEventListener: noop },
    window: { addEventListener: noop },
    setHudMoveActive: noop,
    updateControls: noop,
    setupTargeting: noop,
    previewInboxRoll: noop,
    updateOfferButtons: noop,
    setupRollInboxView() { calls.push("roll inbox"); },
    executeInboxRoll: noop,
    rollInboxView: undefined,
    document: { querySelector: noop },
    targeting: undefined,
    updateMoveModeLabel: noop,
    setupSettings() { calls.push("settings"); return noop; },
    observeCombatLogPopover: noop,
    setupRoomSetting: noop,
    setupHabboScale: noop,
    setupGMCombatSettings: noop,
    setupClearHistory: id => calls.push(id),
    setupCharacterButton: noop,
    connectTranscript: () => calls.push("transcript"),
    refreshAvatarPanel: noop,
    refresh: noop,
    ABOVE_FOG: "above-fog",
    ROLL_DAMAGE_FROM_COMBAT_LOG: "roll-damage",
    REQUIRE_HIT_CONFIRM: "hit-confirm",
    COMBINE_COMBAT_CHAT: "combine-combat",
    HIDE_MONSTER_ROLLS: "hide-monster-rolls",
    HABBO_MODE: "habbo-mode",
    hitConfirmMode: noop,
    configureCombinedCombat: noop,
  });
  assert.deepEqual(calls, ["roll inbox", "settings", "gm-clear-chat", "gm-clear-combat", "transcript"]);
});

test("the Host panel loads and updates the existing GM mirroring settings", async context => {
  const listener = registerHooks({
    resolve(specifier, options, next) {
      if (specifier.startsWith("./session.js?")) return {
        url: "data:text/javascript,export async function openSessionChannel() { return globalThis.testDiscordChannel; }",
        shortCircuit: true,
      };
      return next(specifier, options);
    },
  });
  const savedKey = JSON.stringify(["chat.overhead.discord.v1", "room", "gm"]);
  const url = "https://discord.com/api/webhooks/12345678901234567/" + "x".repeat(40);
  const storage = new Map([[savedKey, JSON.stringify({ url, enabled: true, otherTabs: true })]]);
  const descriptor = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  Object.defineProperty(globalThis, "localStorage", { configurable: true, value: {
    getItem: key => storage.get(key), setItem: (key, value) => storage.set(key, value),
    removeItem: key => storage.delete(key),
  } });
  globalThis.window = new EventTarget();
  globalThis.testDiscordChannel = { close() {} };
  context.after(() => {
    window.dispatchEvent(new Event("pagehide"));
    delete globalThis.window;
    delete globalThis.testDiscordChannel;
    if (descriptor) Object.defineProperty(globalThis, "localStorage", descriptor);
    else delete globalThis.localStorage;
    listener.deregister();
  });
  const node = () => ({
    handlers: {},
    addEventListener(event, handler) { this.handlers[event] = handler; },
  });
  const fields = { webhook: node(), enabled: node(), otherTabs: node() };
  const form = { ...node(), elements: { namedItem: name => fields[name] } };
  const relayStatus = node();
  const remove = node();
  const elements = {
    form, "#discord-status": node(), "#discord-relay-status": relayStatus,
    "#discord-test": node(), "#discord-remove": remove,
  };
  const show = setupDiscordPanel({ querySelector: selector => elements[selector] });
  show();
  assert.equal(fields.webhook.value, "");
  assert.equal(fields.webhook.placeholder, "Webhook URL saved");
  assert.equal(fields.enabled.checked, true);
  assert.equal(fields.otherTabs.checked, true);
  fields.otherTabs.checked = false;
  await form.handlers.submit({ preventDefault() {} });
  assert.deepEqual(JSON.parse(storage.get(savedKey)), { url, enabled: true, otherTabs: false });
  await setImmediate();
  testDiscordChannel.onmessage({ data: { type: "discord-status", message: "Relay active" } });
  assert.equal(relayStatus.textContent, "Relay active");
  await remove.handlers.click();
  assert.equal(storage.has(savedKey), false);
});


test("an unconfigured room uses the new defaults and explicit settings take precedence", () => {
  for (const key of [ABOVE_FOG, COMBINE_COMBAT_CHAT, ROLL_DAMAGE_FROM_COMBAT_LOG]) {
    assert.equal(roomToggle({}, key), true);
    assert.equal(roomToggle({ [key]: false }, key), false);
  }
  assert.equal(roomToggle({}, HABBO_MODE), false);
  assert.equal(roomToggle({ [HABBO_MODE]: true }, HABBO_MODE), true);
  assert.equal(roomToggle({}, HIDE_MONSTER_ROLLS), false);
  assert.equal(hitConfirmMode({}), "automatic");
  assert.equal(hitConfirmMode({ [REQUIRE_HIT_CONFIRM]: "never" }), "never");
  assert.equal(normalizeHabboScale(), 3);
  assert.equal(normalizeHabboScale(2), 2);

  assert.deepEqual(availableSkills({}, "token"), ["spear", "sleep"]);
  assert.deepEqual(availableSkills({ enabled: false }, "token"), ["sleep"]);
  assert.equal(catalogSnapshot({}).enabled, true);
  assert.equal(catalogSnapshot({ enabled: false }).enabled, false);
});
