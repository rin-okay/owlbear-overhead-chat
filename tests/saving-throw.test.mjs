import assert from "node:assert/strict";
import test from "node:test";
import { assignBinding, resolveBindings, actionForEvent } from "../key-bindings.js";
import { handleRoomKey } from "../keyboard-shortcuts.js";
import { setupCombatLog, validSavingThrowResult } from "../combat-log.js";
import { registerSavingThrowTool } from "../saving-throw-window.js";
import { savingThrowNotation } from "../saving-throws.js";

test("F6 opens the save popup and the player can bind a second shortcut", async () => {
  const overrides = assignBinding({}, "saving-throw", { code: "KeyY", modifiers: 0 });
  assert.equal(actionForEvent(resolveBindings(overrides), { code: "KeyY" }).id, "saving-throw");
  let opened = 0;
  const prevented = () => {};
  const event = { code: "F6", preventDefault: prevented, stopPropagation: prevented };
  assert.equal(handleRoomKey({}, event, { "saving-throw": () => { opened++; } }), true);
  assert.equal(opened, 1);
  const obr = { tool: { create: definition => definition } };
  const tool = registerSavingThrowTool(obr);
  assert.equal(tool.shortcut, "F6");
  assert.match(tool.icons[0].label, /Saving Throw/);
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
  assert.deepEqual(sent.at(-1).entries, [{
    id: "save:roll-1", actor: "Scout", saveRoll: { ability: "dex", total: 18, notation, detail: roll.detail },
  }]);
});
