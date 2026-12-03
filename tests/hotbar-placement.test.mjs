import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { runInNewContext } from "node:vm";
import { setImmediate } from "node:timers/promises";
import { openHotbarOutline } from "../hotbar-outline.js";

test("a quick drop commits directly from the visible bar", async () => {
  const source = readFileSync(new URL("../hotbar-placement.js", import.meta.url), "utf8")
    .replace(/^import .*;$/gm, "").replace(/^export /m, "");
  const listeners = new Map();
  const canvas = {
    classList: { add() {}, remove() {} },
    addEventListener: (type, listener) => listeners.set(type, listener),
    setPointerCapture(id) { this.captured = id; },
    hasPointerCapture(id) { return this.captured === id; },
    releasePointerCapture() { this.captured = undefined; },
  };
  const button = { disabled: true, addEventListener() {}, setAttribute() {}, contains: () => false };
  const posts = [];
  const commands = [];
  runInNewContext(source + "\nsetupHotbarPlacement(OBR, button, frame);", {
    console, button, frame: { id: "drag", left: 120, top: 631, travelX: 240, travelY: 643 },
    document: { body: canvas, addEventListener() {} },
    window: { addEventListener() {} },
    setTimeout: () => 1, clearTimeout() {},
    HOTBAR_PLACEMENT: "placement", HOTBAR_PLACEMENT_OUTLINE: "outline", HOTBAR_PLACEMENT_ERROR: "error",
    BroadcastChannel: class {
      postMessage(data) { posts.push(data); }
    },
    OBR: {
      player: { async getConnectionId() { return "client"; } },
      broadcast: { onMessage() {} },
    },
    sendHotbarCommand: async (_, command, data) => commands.push({ command, ...data }),
  });

  function emit(type, clientX, clientY) {
    return listeners.get(type)({
      isPrimary: true, button: 0, pointerId: 4, clientX, clientY,
      target: { closest: () => null }, preventDefault() {},
    });
  }

  assert.equal(button.disabled, false);
  emit("pointerdown", 40, 10);
  assert.equal(canvas.captured, 4);
  emit("pointermove", 57.25, -356.625);
  await emit("pointerup", 57.25, -356.625);

  assert.equal(posts[0].left, 137.25);
  assert.equal(posts[0].top, 264.375);
  assert.deepEqual(commands, [{ command: "move", id: "drag", x: 137.25 / 240, y: 264.375 / 643 }]);
});

test("the outline projects to scene coordinates and is removed if placement ends while drawing", async t => {
  let receive;
  const channel = { addEventListener(_, listener) { receive = listener; }, close() {} };
  t.mock.method(globalThis, "BroadcastChannel", function () { return channel; });
  const items = new Map();
  let finishAdd;
  const obr = {
    viewport: { async inverseTransformPoint({ x, y }) { return { x: 5 + x * 2, y: 11 + y * 2 }; } },
    scene: {
      async isReady() { return true; },
      local: {
        addItems([item]) { return new Promise(resolve => {
          finishAdd = () => { items.set(item.id, item); resolve(); };
        }); },
        async deleteItems(ids) { for (const id of ids) items.delete(id); },
      },
    },
  };
  const dispose = openHotbarOutline(obr, "outline", { width: 146, height: 450 }, (position, width, height, stroke) => ({
    id: "local-outline", position, width, height, stroke,
  }));
  receive({ data: { left: 120, top: 264 } });
  await setImmediate();
  dispose();
  finishAdd();
  assert.deepEqual(items.get("local-outline"), {
    id: "local-outline", position: { x: 245, y: 539 }, width: 292, height: 900, stroke: 4,
  });
  await setImmediate();
  assert.equal(items.size, 0);
});
