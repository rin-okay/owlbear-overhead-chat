import assert from "node:assert/strict";
import test from "node:test";
import { setupStatsEditor } from "../stats-panel.js";

test("six adjacent dice controls roll normally or use the right-click and keyboard menu", async (context) => {
  function node(tag) {
    const attrs = {};
    return {
      tag, attrs, children: [], dataset: {}, style: {}, offsetHeight: 60, offsetWidth: 150,
      classList: { add() {} },
      append(...children) { this.children.push(...children); },
      replaceChildren(...children) { this.children = children; },
      after(...children) { this.afterNodes = children; },
      before(...children) { this.beforeNodes = children; },
      get firstElementChild() { return this.children[0]; },
      setAttribute(name, value) { attrs[name] = value; },
      addEventListener() {},
      focus() {},
      getBoundingClientRect: () => ({ left: 30, top: 30, bottom: 60 }),
      showPopover() { this.open = true; },
      hidePopover() { this.open = false; },
      matches() { return this.open === true; },
    };
  }
  const { document, window } = globalThis;
  globalThis.document = { createElement: node };
  globalThis.window = { innerWidth: 300, innerHeight: 300 };
  context.after(() => { globalThis.document = document; globalThis.window = window; });
  const section = { fieldset: node("fieldset"), ".stats-details": node("fieldset"), "[type=submit]": node("button"), "[role=status]": node("p") };
  const form = { querySelector: selector => section[selector], elements: { namedItem: () => undefined }, addEventListener() {} };
  const rolls = [];
  const render = setupStatsEditor({}, form, { rollSave: async (...args) => rolls.push(args) });
  render({ id: "avatar", metadata: {} });
  const [abilityCard] = section.fieldset.beforeNodes;
  const [menu] = abilityCard.afterNodes;
  assert.equal(section.fieldset.children.length, 6);
  const [strength, dexterity, constitution] = section.fieldset.children.map(column => {
    const [score, ability, row] = column.children;
    assert.equal(score.children[0].type, "number");
    assert.equal(score.children[1].tag, "output");
    assert.equal(ability.tag, "span");
    const [label, die] = row.children[0].children;
    assert.equal(label.children[0].type, "number");
    assert.equal(die.textContent, "⚄");
    return die;
  });
  assert.equal(section[".stats-details"].afterNodes[0].children.length, 18);
  const event = { preventDefault() {}, stopPropagation() {} };
  strength.onclick();
  await Promise.resolve();
  dexterity.oncontextmenu(event);
  assert.equal(menu.open, true);
  menu.children[0].onclick();
  await Promise.resolve();
  constitution.onkeydown({ ...event, key: "F10", shiftKey: true });
  menu.children[1].onclick();
  await Promise.resolve();
  assert.deepEqual(rolls, [
    ["avatar", "str", "normal"], ["avatar", "dex", "advantage"], ["avatar", "con", "disadvantage"],
  ]);
});
