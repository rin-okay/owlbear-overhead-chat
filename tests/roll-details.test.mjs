import assert from "node:assert/strict";
import test from "node:test";
import { rollDetailsButton } from "../roll-details.js";
import { rollResultClass } from "../roll-display.js";
import { combatDamageParts } from "../combat-log.js";

test("click opens and closes the same roll breakdown shown on hover", context => {
  class Element extends EventTarget {
    attributes = {};
    style = {};
    children = [];
    text = "";
    open = false;
    get textContent() { return this.text + this.children.map(node => typeof node === "string" ? node : node.textContent).join(""); }
    set textContent(value) { this.text = value; }
    append(node) { this.children.push(node); }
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
  const roll = { notation: "1d20+3", detail: "1d20 → [20]\n+3", total: 23, breakdown: [20, 3] };
  const button = rollDetailsButton("23", "1d20+3\n1d20 → [20]\n+3\nTotal: 23", "chat-roll", "23", roll);
  assert.match(button.className, /die-maximum/);
  assert.equal(button.attributes["aria-expanded"], "false");
  button.dispatchEvent(new Event("click", { cancelable: true }));
  assert.equal(button.sibling.textContent, button.title);
  assert.equal(button.sibling.children.find(node => node.className === "die-maximum")?.textContent, "20");
  assert.equal(button.attributes["aria-expanded"], "true");
  assert.equal(button.sibling.style.left, "124px");
  assert.equal(button.sibling.style.top, "19px");
  button.dispatchEvent(new Event("click", { cancelable: true }));
  assert.equal(button.attributes["aria-expanded"], "false");
});

test("highlighting uses die faces and leaves flat modifiers and mixed totals alone", () => {
  assert.equal(rollResultClass({ notation: "2d20kh1+20", breakdown: ["~1", 16, 20] }), "");
  assert.equal(rollResultClass({ notation: "2d20kl1+8", detail: "2d20kl1 → [1, 20 dropped]\n+8" }), "die-minimum");
  assert.equal(rollResultClass({ notation: "1d100", detail: "1d100 → [00 + 0 → 100]" }), "die-maximum");
  assert.equal(rollResultClass({ notation: "1d6+1d8", breakdown: [6, 1] }), "");
  const parts = combatDamageParts({ amount: 13, dice: [4, 1], modifier: 8, type: "slashing",
    groups: [{ count: 1, sides: 4 }, { count: 1, sides: 8 }] });
  assert.deepEqual(parts.filter(part => typeof part !== "string"), [
    { text: "4", value: 4, sides: 4 }, { text: "1", value: 1, sides: 8 },
  ]);
  assert.deepEqual(combatDamageParts({ amount: 1, type: "fire" }), ["1 fire"]);
});
