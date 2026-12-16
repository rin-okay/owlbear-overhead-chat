import { conditionCatalog, TOKEN_CONDITIONS } from "../conditions.js";
import assert from "node:assert/strict";
import test from "node:test";
import { setImmediate } from "node:timers/promises";
import { COMBAT_HISTORY_CLEAR, COMBAT_HISTORY_SCENE, closeCombatLog, collapsedCombatIds, combatHitEffectReady, observeCombatLogPopover, setupCombatLog, toggleCombatLog } from "../combat-log.js";

test("the Settings toggle reflects opening the detached log and closing it from its own window", async context => {
  const saved = new Map();
  const storage = {
    getItem: key => saved.get(key) ?? null,
    setItem: (key, value) => saved.set(key, value),
    removeItem: key => saved.delete(key),
  };
  const events = {};
  for (const [key, value] of Object.entries({
    sessionStorage: storage,
    window: { addEventListener(type, callback) { events[type] = callback; } },
  })) {
    const previous = Object.getOwnPropertyDescriptor(globalThis, key);
    Object.defineProperty(globalThis, key, { value, configurable: true });
    context.after(() => previous ? Object.defineProperty(globalThis, key, previous) : delete globalThis[key]);
  }
  const commands = [], states = [];
  const obr = {
    room: { id: "room" }, player: { id: "player" },
    viewport: { getWidth: async () => 900, getHeight: async () => 700 },
    popover: { open: async () => commands.push("open"), close: async () => commands.push("close") },
  };
  const refresh = observeCombatLogPopover(obr, open => states.push(open));
  await toggleCombatLog(obr);
  refresh();
  const [key] = saved.keys();
  await closeCombatLog(obr);
  events.storage({ key, storageArea: storage });
  await toggleCombatLog(obr);
  refresh();
  await toggleCombatLog(obr);
  refresh();
  assert.deepEqual(commands, ["open", "close", "open", "close"]);
  assert.deepEqual(states, [false, true, false, true, false]);
});

test("a GM restores only the latest 20 local entries for the room and sees the current scene's entries", async context => {
  const storage = new Map();
  const channels = [];
  for (const [key, value] of Object.entries({
    localStorage: { getItem: key => storage.get(key) ?? null, setItem: (key, data) => storage.set(key, data) },
    BroadcastChannel: class {
      constructor() { channels.push(this); }
      postMessage(message) { this.entries = message.entries; }
    },
  })) {
    const previous = Object.getOwnPropertyDescriptor(globalThis, key);
    Object.defineProperty(globalThis, key, { value, configurable: true });
    context.after(() => previous ? Object.defineProperty(globalThis, key, previous) : delete globalThis[key]);
  }
  const scenes = [{}, {}];
  const shared = [];
  const observers = [];
  let scene = 0;
  const open = (role = "GM", playerId = "gm", roomId = "room") => {
    let ready;
    const obr = {
      room: { id: roomId, getMetadata: async () => ({}) },
      player: { id: playerId, getRole: async () => role, getConnectionId: async () => playerId },
      party: { getPlayers: async () => [] },
      scene: {
        isReady: async () => true,
        onReadyChange(callback) { ready = callback; },
        onMetadataChange(callback) { observers.push(callback); },
        getMetadata: async () => ({ ...scenes[scene] }),
        setMetadata: async patch => {
          shared.push(patch);
          Object.assign(scenes[scene], patch);
          for (const observer of observers) observer(scenes[scene]);
        },
      },
      broadcast: { onMessage() {}, sendMessage: async () => { sends++; } },
    };
    let sends = 0;
    const log = setupCombatLog(obr);
    return {
      log, get sends() { return sends; },
      writeScene: obr.scene.setMetadata,
      switchScene(next) { ready(false); scene = next; ready(true); },
    };
  };
  const record = (log, requestId, action, hitBonus) =>
    log.record({ requestId, caster: { id: "actor", name: "Scout" }, skill: "spear", action, hitBonus });

  const first = open();
  await setImmediate();
  for (let i = 1; i <= 23; i++) await record(first.log, crypto.randomUUID(), "attack " + i);
  const last = crypto.randomUUID();
  await record(first.log, last, "attack 24", 4);
  const check = { id: last, kind: "attack", tokenId: "actor", notation: "1d20+4", chatId: "gm:attack", sender: "gm" };
  await first.log.acceptRoll({ ...check, phase: "pending" });
  await first.log.acceptRoll({ ...check, phase: "resolved", roll: { notation: check.notation, total: 17, detail: "13+4" } });
  const receivedAt = channels[0].entries.at(-1).receivedAt;
  assert.ok(Number.isSafeInteger(receivedAt) && receivedAt > 0);
  assert.equal(channels[0].entries.length, 24);
  assert.equal(JSON.parse([...storage.values()][0]).length, 20);
  assert.equal(shared.length, 1);
  assert.deepEqual(Object.keys(shared[0]), ["chat.overhead.combat-history-scene.v1"]);

  const reload = open();
  await setImmediate();
  assert.equal(reload.sends, 0);
  assert.equal(channels[1].entries.length, 20);
  assert.equal(channels[1].entries[0].action, "attack 5");
  assert.equal(channels[1].entries.at(-1).attackRoll.total, 17);
  assert.equal(channels[1].entries.at(-1).receivedAt, receivedAt);

  reload.switchScene(1);
  await setImmediate();
  assert.deepEqual(channels[1].entries, []);
  await record(reload.log, crypto.randomUUID(), "other scene");
  reload.switchScene(0);
  await setImmediate();
  assert.equal(channels[1].entries.length, 19);
  assert.equal(channels[1].entries[0].action, "attack 6");

  open("PLAYER");
  open("GM", "other-gm");
  open("GM", "gm", "other-room");
  await setImmediate();
  assert.ok(channels.slice(2).every(channel => channel.entries.length === 0));
  assert.equal(JSON.parse([...storage.values()][0]).length, 20);

  const previousScene = scenes[0][COMBAT_HISTORY_SCENE];
  const nextScene = crypto.randomUUID();
  await reload.writeScene({ [COMBAT_HISTORY_SCENE]: nextScene, [COMBAT_HISTORY_CLEAR]: previousScene });
  await setImmediate();
  assert.ok(channels.every(channel => channel.entries.length === 0));
  const history = JSON.parse([...storage.values()][0]);
  assert.deepEqual(history.map(record => record.entry.action), ["other scene"]);
  await record(reload.log, crypto.randomUUID(), "new combat");
  assert.deepEqual(channels[1].entries.map(entry => entry.action), ["new combat"]);
  open();
  await setImmediate();
  assert.deepEqual(channels.at(-1).entries.map(entry => entry.action), ["new combat"]);
  reload.switchScene(1);
  await setImmediate();
  assert.deepEqual(channels[1].entries.map(entry => entry.action), ["other scene"]);
});

test("old-only collapse starts with the third entry and retains two expanded entries", () => {
  const log = ["first", "second", "third", "fourth"].map(id => ({ id }));
  assert.deepEqual([...collapsedCombatIds([], "old")], []);
  assert.deepEqual([...collapsedCombatIds(log.slice(0, 2), "old")], []);
  assert.deepEqual([...collapsedCombatIds(log.slice(0, 3), "old")], ["first"]);
  assert.deepEqual([...collapsedCombatIds(log, "old")], ["first", "second"]);
  assert.deepEqual([...collapsedCombatIds(log, "on")], ["first", "second", "third", "fourth"]);
  assert.deepEqual([...collapsedCombatIds(log, "off")], []);
});

test("the condition button is available before attack and damage rolls", () => {
  const entry = { appliedEffect: { id: "restrained", target: "hit", logOnly: true }, hitBonus: 5, damageFormula: {} };
  assert.equal(combatHitEffectReady(entry, false), false);
  assert.equal(combatHitEffectReady(entry, true), true);
  assert.equal(combatHitEffectReady({ ...entry, resolution: "automatic" }, false), false);
  assert.equal(combatHitEffectReady({ ...entry, attackRoll: { total: 21 }, damagePending: true }, true), true);
  assert.equal(combatHitEffectReady({ ...entry, damage: { amount: 6 } }, true), true);
  assert.equal(combatHitEffectReady({ ...entry, damage: { blocked: true } }, true), false);
  assert.equal(combatHitEffectReady({ ...entry, damageFormula: undefined, attackRoll: { total: 21 } }, true), true);
});

test("combat payloads record concentration but omit Generic Action notes", async () => {
  const messages = [];
  const obr = {
    room: { id: "room" },
    player: { id: "player", getConnectionId: async () => "player", onChange() {} },
    scene: { onReadyChange() {}, onMetadataChange() {} },
    broadcast: { onMessage() {}, async sendMessage(_topic, message) { messages.push(message); } },
  };
  const original = globalThis.BroadcastChannel;
  globalThis.BroadcastChannel = class { postMessage() {} };
  try {
    const log = setupCombatLog(obr);
    const token = { id: "defender", name: "Defender", metadata: { [TOKEN_CONDITIONS]: { active: [
      { id: "concentrating", instance: "effect", source: "defender", remaining: 10, definition: conditionCatalog().concentrating },
    ] } } };
    const entry = { caster: { id: "attacker" }, skill: "spear", attack: true, hits: [token] };
    await log.record({ ...entry, requestId: crypto.randomUUID() });
    await log.record({ ...entry, requestId: crypto.randomUUID(), damage: { blocked: true } });
    assert.equal(messages[0].hits[0].concentration, true);
    assert.equal(messages[1].hits[0].concentration, undefined);
    await log.record({ ...entry, requestId: crypto.randomUUID(), skill: "generic-00000000-0000-4000-8000-000000000001",
      definition: { name: "Grab", text: "Only show this on hover" }, note: "Older clients used to pass this" });
    assert.equal(messages[2].action, "Grab");
    assert.equal(Object.hasOwn(messages[2], "note"), false);
    const summary = { ...entry, requestId: crypto.randomUUID(), resolution: "summary", hiddenRoll: true,
      attackRoll: { total: 20 }, damage: { amount: 12, type: "slashing" }, concentrationSaves: { defender: 15 } };
    await log.record(summary);
    assert.equal(messages[3].resolution, "summary");
    assert.deepEqual(messages[3].hits, [{ id: "defender", name: "Defender" }]);
    for (const key of ["attackRoll", "damage", "saves", "concentrationSaves", "hitConfirm"]) {
      assert.equal(Object.hasOwn(messages[3], key), false);
    }
    await log.record({ ...summary, requestId: crypto.randomUUID(), hits: [] });
    await log.record({ ...summary, requestId: crypto.randomUUID(), damage: { blocked: true } });
    assert.equal(messages.length, 4);
  } finally { globalThis.BroadcastChannel = original; }
});
