import assert from "node:assert/strict";
import test from "node:test";
import { TOKEN_STATS } from "../stats.js";
import { setupStatsEditor } from "../stats-panel.js";

function statsEditorFixture(context) {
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
      addEventListener(name, handler) { (this.listeners ??= {})[name] = handler; },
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
  const form = {
    dataset: {}, listeners: {}, reportValidity: () => true,
    querySelector: selector => section[selector], elements: { namedItem: () => undefined },
    addEventListener(name, handler) { this.listeners[name] = handler; },
  };
  return { section, form };
}

test("six adjacent dice controls roll normally or use the right-click and keyboard menu", async (context) => {
  const { section, form } = statsEditorFixture(context);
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

test("GM stats pair editable scores and saves and keep a separate field for every skill", context => {
  const { section, form } = statsEditorFixture(context);
  const render = setupStatsEditor({}, form, { gm: true });
  const [abilityCard] = section.fieldset.beforeNodes;
  assert.equal(abilityCard.hidden, true);
  render({ id: "gm-token", metadata: {} });
  assert.equal(abilityCard.hidden, false);
  assert.equal(section.fieldset.children.length, 6);
  for (const { children: [score, ability, row] } of section.fieldset.children) {
    assert.equal(score.children[0].readOnly, false);
    assert.equal(score.children[1].tag, "output");
    assert.equal(row.children[0].children.length, 1);
    const [save, caption] = row.children[0].children[0].children;
    assert.equal(save.name, "save-" + ability.textContent);
    assert.equal(save.readOnly, false);
    assert.equal(caption.textContent, "Save");
  }
  const [skills] = section[".stats-details"].afterNodes;
  assert.equal(skills.children.length, 18);
  assert.ok(skills.children.every(label => label.children[1].readOnly === false));
});

test("the stats editor updates effective AC from Shield without resetting Armor edits", async context => {
  const { section, form } = statsEditorFixture(context);
  let updateItems;
  const obr = { scene: { items: {
    getItems: async () => [],
    onChange: listener => { updateItems = listener; },
  } } };
  const render = setupStatsEditor(obr, form, { gm: true });
  const token = { id: "avatar", metadata: { [TOKEN_STATS]: { scores: { dex: 14 }, armorClass: { base: 10, armor: 3, other: 1 } } } };
  render(token);
  const [armorClass] = section[".stats-details"].children;
  const [label, grid] = armorClass.children;
  assert.deepEqual(grid.children.map(column => column.children[0].textContent), ["Base", "Armor", "Other", "Dex", "Effects", "Total"]);
  const [base, armor, other, dex, effects, total] = grid.children.map(column => column.children[1]);
  assert.equal(label.textContent, "AC");
  assert.equal(total.tag, "output");
  assert.equal(dex.tag, "output");
  assert.deepEqual([base, armor, dex, other].map(input => input.value), ["10", "+3", "+2", "+1"]);
  assert.equal(total.value, "16");
  assert.equal(effects.value, "0");
  assert.ok([base, armor, other].every(input => !input.readOnly));
  armor.value = "+4";
  const shield = { type: "IMAGE", layer: "ATTACHMENT", attachedTo: "avatar",
    metadata: { "chat.overhead.shield.v1": true },
    image: { url: "https://jb2a-free.s3.eu-west-3.amazonaws.com/1st_Level/Shield/Shield_01_Regular_Blue_Loop_400x400.webm" } };
  updateItems([token, shield]);
  assert.equal(effects.tag, "output");
  assert.equal(effects.value, "+2");
  assert.equal(total.value, "19");
  updateItems([token]);
  assert.equal(effects.value, "0");
  assert.equal(armor.value, "+4");
  const dexterity = section.fieldset.children[1].children[0].children[0];
  dexterity.valueAsNumber = 16;
  dexterity.listeners.input();
  assert.equal(dex.value, "+3");
  assert.equal(total.value, "18");
  await Promise.resolve();
});

test("a pending stats save keeps the editor's editable appearance", async context => {
  const { section, form } = statsEditorFixture(context);
  let complete;
  const render = setupStatsEditor({}, form, { gm: true, save: () => new Promise(resolve => { complete = resolve; }) });
  render({ id: "token", metadata: {} });
  const score = section.fieldset.children[0].children[0].children[0];
  const saving = form.listeners.submit({ preventDefault() {} });
  assert.equal(score.readOnly, true);
  assert.equal(form.dataset.viewOnly, "false");
  complete();
  await saving;
  assert.equal(score.readOnly, false);
  assert.equal(form.dataset.viewOnly, "false");
});
