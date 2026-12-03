import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { runInNewContext } from "node:vm";

test("the drag frame waits for its outline and a quick drop commits without waiting for the modal", async () => {
  const source = readFileSync(new URL("../hotbar-placement.js", import.meta.url), "utf8").replace(/^import .*;$/gm, "");
  const listeners = new Map();
  const canvas = {
    hidden: true,
    style: {},
    classList: { add() {}, remove() {} },
    addEventListener: (type, listener) => listeners.set(type, listener),
    setPointerCapture(id) { this.captured = id; },
  };
  const cancel = { disabled: true, addEventListener() {} };
  const posts = [];
  const commands = [];
  let receive;
  let overlays = 0;
  const location = new URL("https://extension.example/hotbar-placement.html?id=drag&left=120&top=631&width=760&height=57&viewportWidth=1000&viewportHeight=700");
  runInNewContext(source, {
    location, URL, URLSearchParams, console,
    document: { querySelector: selector => selector === "#preview" ? canvas : cancel, addEventListener() {} },
    window: { addEventListener() {} },
    setTimeout: () => 1, clearTimeout() {},
    HOTBAR_PLACEMENT_OUTLINE: "outline", HOTBAR_PLACEMENT_ERROR: "error",
    BroadcastChannel: class {
      addEventListener(_, handler) { receive = handler; }
      postMessage(data) { posts.push(data); }
    },
    OBR: {
      onReady: callback => callback(),
      player: { async getConnectionId() { return "client"; } },
      broadcast: { onMessage() {} },
      modal: { open(options) {
        overlays++;
        assert.equal(options.hideBackdrop, true);
        assert.equal(options.disablePointerEvents, true);
        return new Promise(() => {});
      } },
    },
    sendHotbarCommand: async (_, command, data) => commands.push({ command, ...data }),
  });

  function emit(type, clientX, clientY) {
    return listeners.get(type)({
      isPrimary: true, button: 0, pointerId: 4, clientX, clientY,
      target: { closest: () => null }, preventDefault() {},
    });
  }

  assert.equal(overlays, 1);
  assert.equal(canvas.hidden, true);
  emit("pointerdown", 40, 10);
  assert.equal(canvas.captured, undefined);

  receive({ data: "ready" });
  assert.equal(canvas.hidden, false);
  emit("pointerdown", 40, 10);
  assert.equal(canvas.captured, 4);
  emit("pointermove", 57.25, -356.625);
  await emit("pointerup", 57.25, -356.625);

  assert.equal(overlays, 1);
  assert.equal(posts[0].left, 137.25);
  assert.equal(posts[0].top, 264.375);
  assert.deepEqual(commands, [{ command: "move", id: "drag", x: 137.25 / 240, y: 264.375 / 643 }]);
});
