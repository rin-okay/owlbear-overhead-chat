import assert from "node:assert/strict";
import test from "node:test";
import { rollDetailsButton } from "../roll-details.js";

test("click opens and closes the same roll breakdown shown on hover", context => {
  class Element extends EventTarget {
    attributes = {};
    style = {};
    open = false;
    setAttribute(name, value) { this.attributes[name] = value; }
    after(element) { this.sibling = element; }
    matches(selector) { return selector === ":popover-open" && this.open; }
    showPopover() { this.open = true; this.dispatchEvent(new Event("toggle")); }
    hidePopover() { this.open = false; this.dispatchEvent(new Event("toggle")); }
    getBoundingClientRect() { return { left: 150, top: 60, bottom: 80, width: 70, height: 35 }; }
  }
  globalThis.document = { createElement: () => new Element() };
  globalThis.window = { innerWidth: 200, innerHeight: 100 };
  context.after(() => { delete globalThis.document; delete globalThis.window; });
  const button = rollDetailsButton("14", "1d20 + 3\n11 + 3\nTotal: 14", "chat-roll");
  assert.equal(button.attributes["aria-expanded"], "false");
  button.dispatchEvent(new Event("click", { cancelable: true }));
  assert.equal(button.sibling.textContent, button.title);
  assert.equal(button.attributes["aria-expanded"], "true");
  assert.equal(button.sibling.style.left, "124px");
  assert.equal(button.sibling.style.top, "19px");
  button.dispatchEvent(new Event("click", { cancelable: true }));
  assert.equal(button.attributes["aria-expanded"], "false");
});
