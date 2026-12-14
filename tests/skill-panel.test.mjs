import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { SKILLS } from "../skills.js";
import { KEY_ACTIONS, resolveBindings } from "../key-bindings.js";
import { setupSkillPanel } from "../skill-panel.js";
import { setupFacingControl } from "../facing-control.js";
import { TOKEN_PROFILE } from "../token-profile.js";

const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");
const ids = [...html.matchAll(/\bid="([^"]+)"/g)].map(([, id]) => id);

test("every skill is available to the shared editor, including Sleep", () => {
  const defaultCodes = { sleep: "Backslash", ranged: "KeyC" };
  for (const [id, skill] of Object.entries(SKILLS)) {
    const actionId = "skill-" + id;
    assert.equal(KEY_ACTIONS[actionId].skill, id);
    const defaultCode = defaultCodes[id] ?? (skill.key ? "Key" + skill.key.toUpperCase() : undefined);
    assert.equal(resolveBindings()[actionId]?.code, defaultCode);
  }
  assert.ok(KEY_ACTIONS["generic-panel"]);
});

test("Loadout has one keyboard settings launcher above its skill shortcuts", () => {
  assert.ok(!ids.includes("edit-skill-keys"));
  assert.ok(!ids.includes("generic-panel-binding"));
  assert.equal(ids.filter(id => id === "open-keyboard").length, 1);
  const loadout = /<section id="player-skills"[^>]*>([\s\S]*?)<\/section>/.exec(html)[1];
  assert.match(loadout, /id="open-keyboard"[\s\S]*id="skill-key-summary"/);
});

function startPanel(t, markupIds) {
  const node = { add() {}, addEventListener() {} };
  const querySelector = (selector) => selector.startsWith("#") && !markupIds.includes(selector.slice(1)) ? null : node;
  node.querySelector = querySelector;
  const obr = { broadcast: { onMessage() {} }, party: { onChange() {} } };
  Object.defineProperty(globalThis, "document", { value: { querySelector }, configurable: true });
  Object.defineProperty(globalThis, "Option", { value: function () {}, configurable: true });
  Object.defineProperty(globalThis, "window", { value: new EventTarget(), configurable: true });
  t.after(() => {
    delete globalThis.document;
    delete globalThis.Option;
    delete globalThis.window;
  });
  return setupSkillPanel(obr, () => null, () => {});
}

test("the loadout initializes with the new keyboard summary", (t) => {
  assert.equal(typeof startPanel(t, ids).refresh, "function");
});

test("older popover markup without a keyboard summary can still initialize", (t) => {
  assert.equal(typeof startPanel(t, ids.filter((id) => id !== "skill-key-summary")).refresh, "function");
});

test("the shared facing editor shows and saves the selected token's direction", t => {
  Object.defineProperty(globalThis, "Option", { value: function (label, value) { return { label, value }; }, configurable: true });
  t.after(() => delete globalThis.Option);
  const select = new EventTarget();
  const options = [], saved = [];
  select.add = option => options.push(option);
  const portrait = { getAttribute: () => portrait.src, removeAttribute: () => delete portrait.src };
  const arrow = { style: {} };
  const preview = { querySelector: tag => tag === "img" ? portrait : arrow };
  const render = setupFacingControl(select, preview, value => saved.push(value));
  render({ image: { url: "token.png" }, metadata: { [TOKEN_PROFILE]: { equipment: { facing: 225 } } } });
  assert.equal(options.length, 8);
  assert.equal(select.value, "225");
  assert.equal(arrow.style.transform, "rotate(225deg)");
  assert.equal(portrait.src, "token.png");
  select.value = "0";
  select.dispatchEvent(new Event("change"));
  render(null);
  select.dispatchEvent(new Event("change"));
  assert.equal(preview.hidden, true);
  assert.equal(select.disabled, true);
  assert.deepEqual(saved, [0]);
});
