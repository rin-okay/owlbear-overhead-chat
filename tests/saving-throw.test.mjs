import { conditionCatalog, TOKEN_CONDITIONS } from "../conditions.js";
import assert from "node:assert/strict";
import test from "node:test";
import { assignBinding, resolveBindings, actionForEvent } from "../key-bindings.js";
import { handleRoomKey } from "../keyboard-shortcuts.js";
import { createRollQueue, savingThrowBubbleText } from "../roll-presentation.js";
import { concentrationSaveDC, setupCombatLog, validSavingThrowResult } from "../combat-log.js";
import { openSavingThrow, registerSavingThrowTool } from "../saving-throw-window.js";
import { checkNotation, matchingRollChoices, rollChoices, savingThrowCharacter, savingThrowNotation } from "../saving-throws.js";

test("saving throw bubbles show the abbreviated ability and resolved totals", () => {
  assert.equal(savingThrowBubbleText("con", [17]), "con save: 17");
  assert.equal(savingThrowBubbleText("dex", [-2]), "dex save: -2");
  assert.equal(savingThrowBubbleText("con", [17, 8, 12]), "con saves: 17 · 8 · 12");
  assert.equal(savingThrowBubbleText("str", []), undefined);
  assert.equal(savingThrowBubbleText("perception", [17]), undefined);
});

test("F3 opens the save popup and the player can bind a second shortcut", async () => {
  const overrides = assignBinding({}, "saving-throw", { code: "KeyY", modifiers: 0 });
  assert.equal(actionForEvent(resolveBindings(overrides), { code: "KeyY" }).id, "saving-throw");
  let opened = 0;
  const prevented = () => {};
  const event = { code: "F3", preventDefault: prevented, stopPropagation: prevented };
  assert.equal(handleRoomKey({}, event, { "saving-throw": () => { opened++; } }), true);
  assert.equal(opened, 1);
  const obr = { tool: { create: definition => definition } };
  const tool = registerSavingThrowTool(obr);
  assert.equal(tool.shortcut, "F3");
  assert.match(tool.icons[0].label, /^Saves and Checks$/);
});

test("standalone saving throw entries keep notation and roll details without relying on a host", async context => {
  const Original = globalThis.BroadcastChannel;
  const sent = [];
  globalThis.BroadcastChannel = class {
    postMessage(message) { sent.push(message); }
  };
  context.after(() => { globalThis.BroadcastChannel = Original; });
  const obr = {
    room: { id: "r" }, player: { getConnectionId: async () => "p" },
    scene: { onReadyChange() {} },
    broadcast: { onMessage() {} },
  };
  const log = setupCombatLog(obr);
  await new Promise(resolve => setImmediate(resolve));
  const token = { name: "Scout", metadata: { "chat.overhead.token-stats.v1": { saves: { dex: 5 } } } };
  const notation = savingThrowNotation(token, "dex", "advantage");
  assert.equal(notation, "2d20kh1+5");
  const roll = { notation, total: 18, detail: "2d20 → [13, 2 dropped]" };
  assert.equal(validSavingThrowResult(notation, { ...roll, total: 40 }), false);
  log.recordSave({ id: "roll-1", token, ability: "dex", expectedNotation: notation, roll });
  assert.equal(sent.at(-1).entries.length, 1);
  const { receivedAt, ...entry } = sent.at(-1).entries[0];
  assert.ok(Number.isSafeInteger(receivedAt) && receivedAt > 0);
  assert.deepEqual(entry, {
    id: "save:roll-1", actor: "Scout", saveRoll: { ability: "dex", total: 18, notation, detail: roll.detail },
  });
});

test("the F3 popup loads the avatar without requiring a map selection", async () => {
  const avatar = { id: "avatar", type: "IMAGE", layer: "CHARACTER", visible: true, createdUserId: "p" };
  const metadata = { "chat.overhead.avatar.v1": { tokenId: avatar.id } };
  let selectionCalls = 0;
  const obr = {
    player: {
      id: "p", getRole: async () => "PLAYER", getMetadata: async () => metadata,
      getSelection: async () => { selectionCalls++; return undefined; },
    },
    room: { getPermissions: async () => ["CHARACTER_UPDATE", "CHARACTER_OWNER_ONLY"] },
    scene: { isReady: async () => true, items: { getItems: async ids => ids.includes(avatar.id) ? [avatar] : [] } },
  };
  assert.deepEqual(await savingThrowCharacter(obr), { role: "PLAYER", token: avatar });
  assert.equal(selectionCalls, 0);
  delete metadata["chat.overhead.avatar.v1"];
  assert.deepEqual(await savingThrowCharacter(obr, avatar.id), { role: "PLAYER", token: avatar });
  assert.equal(selectionCalls, 0);
  assert.deepEqual(await savingThrowCharacter(obr), { role: "PLAYER", token: undefined });
  assert.equal(selectionCalls, 1);
  obr.player.getSelection = async () => [avatar.id];
  assert.deepEqual(await savingThrowCharacter(obr), { role: "PLAYER", token: avatar });
  obr.player.getSelection = async () => { throw Error("Selection unavailable"); };
  assert.deepEqual(await savingThrowCharacter(obr), { role: "PLAYER", token: undefined });
});

test("a token-menu save targets the clicked token and never falls back to the avatar", async () => {
  const avatar = { id: "avatar", type: "IMAGE", layer: "CHARACTER", visible: true, createdUserId: "owner" };
  const clicked = { ...avatar, id: "clicked" };
  const obr = {
    player: { id: "owner", getRole: async () => "PLAYER",
      getMetadata: async () => ({ "chat.overhead.avatar.v1": { tokenId: "avatar" } }) },
    room: { getPermissions: async () => ["CHARACTER_UPDATE", "CHARACTER_OWNER_ONLY"] },
    scene: { isReady: async () => true, items: { getItems: async ids => [avatar, clicked].filter(token => ids.includes(token.id)) } },
  };
  assert.deepEqual(await savingThrowCharacter(obr, undefined, "clicked"), { role: "PLAYER", token: clicked });
  clicked.createdUserId = "other";
  assert.deepEqual(await savingThrowCharacter(obr, undefined, "clicked"), { role: "PLAYER", token: undefined });
});

test("saving throw popup has room for its menu and fits smaller viewports", async () => {
  let viewport = [1024, 768];
  const obr = {
    viewport: { getWidth: async () => viewport[0], getHeight: async () => viewport[1] },
    popover: { open: async options => options },
  };
  const { width, height, anchorPosition, transformOrigin } = await openSavingThrow(obr);
  assert.deepEqual([width, height], [360, 450]);
  assert.deepEqual(anchorPosition, { left: 512, top: 384 });
  assert.deepEqual(transformOrigin, { horizontal: "CENTER", vertical: "CENTER" });
  assert.equal(new URL((await openSavingThrow(obr, "clicked")).url).searchParams.get("token"), "clicked");
  viewport = [200, 100];
  const small = await openSavingThrow(obr);
  assert.deepEqual([small.width, small.height], [176, 76]);
});

test("F3 finds saves by abbreviation and lists checks with overrides and default ability bonuses", () => {
  const token = { metadata: { "chat.overhead.token-stats.v1": {
    scores: { str: 16, dex: 14, int: 14 },
    saves: { str: 6 },
    skillBonuses: { history: 7, arcana: 0 },
  } } };
  const choices = rollChoices(token);
  assert.equal(choices.length, 30);
  assert.deepEqual(matchingRollChoices(choices, "STR saving throw").map(({ label, bonus }) => [label, bonus]),
    [["strength save", "+6"]]);
  for (const [query, label, bonus] of [
    ["history", "history check", "+7"], ["acrobatics", "acrobatics check", "+2"],
    ["arcana", "arcana check", "+0"], ["str check", "strength check", "+3"],
  ]) {
    const [result] = matchingRollChoices(choices, query);
    assert.equal(result.label, label);
    assert.equal(result.bonus, bonus);
  }
  assert.equal(checkNotation(token, "history", "advantage"), "2d20kh1+7");
  assert.equal(checkNotation(token, "acrobatics", "disadvantage"), "2d20kl1+2");
  assert.throws(() => checkNotation(token, "unknown"), /valid check/);
});

test("the sender starts the next roll only after the previous local result is revealed", async () => {
  const { publishRollResult } = await import("../roll-presentation.js");
  let sent;
  let closed = false;
  const channel = { close: () => { closed = true; } };
  const obr = { broadcast: { sendMessage: async (_topic, message) => { sent = message; } } };
  const enqueue = createRollQueue();
  const result = enqueue(() => publishRollResult(obr, "speech", { rollId: "right" },
    { rollPhase: "resolved", tray: {} }, async () => channel));
  let started = false;
  const nextRoll = enqueue(() => { started = true; });
  let revealed = false;
  void result.then(() => { revealed = true; });
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(sent.rollPhase, "resolved");
  const announce = entry => channel.onmessage({ data: { entry } });
  announce({ own: true, id: "connection:right", rollPhase: "pending" });
  announce({ own: true, id: "connection:wrong", rollPhase: "resolved" });
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(revealed, false);
  assert.equal(started, false);
  announce({ own: true, id: "connection:right", rollPhase: "resolved" });
  assert.equal(await result, true);
  await nextRoll;
  assert.equal(closed, true);
  assert.equal(started, true);
});

test("rolls keep their submission order when a queued roll fails", async () => {
  const enqueue = createRollQueue();
  const started = [];
  let release;
  const animation = new Promise(resolve => { release = resolve; });
  const first = enqueue(async () => {
    started.push("first");
    await animation;
  });
  const second = enqueue(() => {
    started.push("second");
    throw Error("Unable to publish roll");
  });
  const third = enqueue(() => started.push("third"));
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(started, ["first"]);
  release();
  await first;
  await assert.rejects(second, /Unable to publish roll/);
  await third;
  assert.deepEqual(started, ["first", "second", "third"]);
});

test("a remote combat update waits for that client’s dice tray", async context => {
  const original = globalThis.BroadcastChannel;
  const sent = [];
  globalThis.BroadcastChannel = class {
    postMessage(message) { sent.push(message); }
  };
  context.after(() => { globalThis.BroadcastChannel = original; });
  let receive, finish;
  const tray = new Promise(resolve => { finish = resolve; });
  const gm = { id: "gm", connectionId: "gm", role: "GM" };
  const obr = {
    room: { id: "room", getMetadata: async () => ({}) },
    player: { id: "player", getRole: async () => "PLAYER", getConnectionId: async () => "player" },
    party: { getPlayers: async () => [gm] },
    scene: { onReadyChange() {}, isReady: async () => true },
    broadcast: { onMessage(_topic, handler) { receive = handler; } },
  };
  setupCombatLog(obr, id => {
    assert.equal(id, "player:roll");
    return tray;
  });
  await new Promise(resolve => setImmediate(resolve));
  const id = crypto.randomUUID();
  const offer = data => receive({ connectionId: gm.connectionId, data });
  await offer({ id, skill: "spear", hits: [], damageFormula: { count: 1, sides: 6, type: "piercing" } });
  await offer({ id, type: "roll", chatId: "player:roll", damage: { amount: 5, type: "piercing" } });
  assert.equal(sent.at(-1).entries[0].damage, undefined);
  finish();
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(sent.at(-1).entries[0].damage.amount, 5);
});


test("leaving the scene releases the sender’s wait for a tray that was closed", async () => {
  const { publishRollResult } = await import("../roll-presentation.js");
  let scene, unsubscribed = false;
  const obr = {
    scene: { onReadyChange(callback) { scene = callback; return () => { unsubscribed = true; }; } },
    broadcast: { sendMessage: async () => {} },
  };
  const result = publishRollResult(obr, "speech", { rollId: "roll" }, { rollPhase: "resolved", tray: {} },
    async () => ({ close() {} }));
  await new Promise(resolve => setImmediate(resolve));
  scene(false);
  assert.equal(await result, false);
  assert.equal(unsubscribed, true);
});

test("save overrides keep flat and dice bonuses, and concentration DC uses the damage event", () => {
  const token = { metadata: { [TOKEN_CONDITIONS]: { active: ["restrained", "bless"].map(id => ({
    id, instance: id, source: "caster", remaining: 1, definition: conditionCatalog()[id],
  })) } } };
  assert.equal(savingThrowNotation(token, "dex", "normal"), "2d20kl1+1d4+0");
  assert.equal(savingThrowNotation(token, "dex", "advantage"), "2d20kh1+1d4+0");
  assert.equal(concentrationSaveDC({ amount: 24 }), 12);
  assert.equal(concentrationSaveDC({ amount: 21 }, 3, 0), 10);
  assert.equal(concentrationSaveDC({ amount: 36, dice: [2, 10, 21], modifier: 3 }, 3, 2), 11);
  assert.equal(concentrationSaveDC({ amount: 36 }, 3, 2), undefined);
});
