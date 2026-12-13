import assert from "node:assert/strict";
import test from "node:test";
import { startChat } from "../chat-startup.js";

for (const detached of [false, true]) test("chat startup, detached = " + detached, () => {
  const calls = [];
  const noop = () => {};
  startChat({}, {
    combatWindow: detached,
    combatOpenButton: { addEventListener: noop },
    startRolls() { calls.push("roll inbox"); },
    setupSettings() { calls.push("settings"); return noop; },
    async openCombatPanel() { calls.push("detached"); },
    setupRoomSetting: noop, setupHabboScale: noop, setupCharacterButton: noop,
    setupClearHistory: id => calls.push(id),
    connectTranscript: () => calls.push("transcript"),
  }, noop);
  assert.deepEqual(calls, ["roll inbox", "settings",
    ...(detached ? ["detached"] : ["gm-clear-chat", "gm-clear-combat"]), "transcript"]);
});
