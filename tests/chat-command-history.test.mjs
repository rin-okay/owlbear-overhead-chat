import assert from "node:assert/strict";
import test from "node:test";
import { setupChatCommandHistory } from "../chat-command-history.js";

test("Up and Down recall five submitted slash commands and restore the starting draft", t => {
  const original = Object.getOwnPropertyDescriptor(globalThis, "sessionStorage");
  const values = new Map();
  Object.defineProperty(globalThis, "sessionStorage", { configurable: true, value: {
    getItem: key => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value),
  } });
  t.after(() => {
    if (original) Object.defineProperty(globalThis, "sessionStorage", original);
    else delete globalThis.sessionStorage;
  });
  function panel(key) {
    const listeners = {};
    const input = {
      value: "", selectionStart: 0, selectionEnd: 0,
      addEventListener(event, handler) { listeners[event] = handler; },
      setSelectionRange(start, end) { this.selectionStart = start; this.selectionEnd = end; },
    };
    const remember = setupChatCommandHistory(input, () => {}, () => key);
    function type(value) {
      input.value = value;
      input.setSelectionRange(value.length, value.length);
      listeners.input();
    }
    function press(key) {
      let intercepted = false;
      listeners.keydown({ key, preventDefault() { intercepted = true; } });
      return intercepted;
    }
    return { input, remember, type, press };
  }

  const originalPanel = panel("room-a");
  for (const command of ["/r 1d4", "/r 1d6", "/r 1d8", "/r 1d10", "/r 1d12", "/o athletics Kim", "hello", "/"]) {
    originalPanel.remember(command);
  }
  const reopened = panel("room-a");
  for (const originalDraft of ["", "/"]) {
    reopened.type(originalDraft);
    const expected = ["/o athletics Kim", "/r 1d12", "/r 1d10", "/r 1d8", "/r 1d6"];
    for (const command of [...expected, expected.at(-1)]) {
      assert.ok(reopened.press("ArrowUp"));
      assert.equal(reopened.input.value, command);
    }
    for (const command of [...expected.slice(0, -1).reverse(), originalDraft]) {
      assert.ok(reopened.press("ArrowDown"));
      assert.equal(reopened.input.value, command);
    }
  }
  reopened.type("/r 2");
  assert.equal(reopened.press("ArrowUp"), false);
  reopened.type("");
  reopened.input.readOnly = true;
  assert.equal(reopened.press("ArrowUp"), false);
  assert.equal(panel("room-b").press("ArrowUp"), false);
});
