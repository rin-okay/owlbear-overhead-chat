import assert from "node:assert/strict";
import test from "node:test";
import { setupEffectAdjustments } from "../condition-panel.js";
import { conditionCatalog, normalizeCondition } from "../conditions.js";
import { avatarActionGrants, canBindAvatarAction } from "../keyboard-availability.js";

function field(tag) {
  return {
    tag, children: [], value: "", handlers: {},
    get valueAsNumber() { return this.value === "" ? NaN : Number(this.value); },
    append(...children) { this.children.push(...children); },
    setAttribute() {},
    addEventListener(event, handler) { this.handlers[event] = handler; },
    change(checked) { this.checked = checked; this.handlers.change(); },
  };
}

test("save checkboxes share one adjustment and keep individual options available", (context) => {
  const { document, Option } = globalThis;
  globalThis.document = { createElement: field };
  globalThis.Option = function (label, value) { Object.assign(this, { label, value }); };
  context.after(() => { globalThis.document = document; globalThis.Option = Option; });
  const controls = Object.fromEntries(["has-attack", "has-damage", "has-saves", "scope", "consume"].map(key => [key, field("input")]));
  const props = field("div");
  const trigger = field("div");
  const editor = {
    querySelector(selector) {
      if (selector === ".condition-adjustments") return props;
      if (selector === ".condition-damage-trigger") return trigger;
      return controls[selector.split('"')[1]];
    },
  };
  const options = setupEffectAdjustments(editor);
  options.fill();
  const [attack, damage, saves] = props.children;
  assert.equal(attack.hidden && damage.hidden && saves.hidden, true);
  assert.equal(damage.children.at(-1), trigger);
  const typed = normalizeCondition({ ...conditionCatalog().rage, damage: { flat: 2, type: "fire" } });
  options.fill(typed);
  assert.equal(damage.hidden, false);
  assert.equal(options.read().damage.type, "fire");
  options.fill();
  const [, checkboxes, individual, shared, all, ...rows] = saves.children;
  const [allCheck, strCheck, dexCheck] = checkboxes.children.map(label => label.children[0]);
  controls["has-saves"].change(true);
  strCheck.change(true);
  dexCheck.change(true);
  assert.equal(shared.hidden, false);
  assert.equal(rows.every(row => row.hidden), true);
  shared.children[2].children[0].value = "4";
  assert.deepEqual(Object.keys(options.read().saves), ["str", "dex"]);
  assert.equal(options.read().saves.dex.flat, 4);
  allCheck.change(true);
  assert.equal(strCheck.disabled, true);
  assert.deepEqual(Object.keys(options.read().saves), ["all"]);
  allCheck.change(false);
  individual.children[0].change(true);
  assert.equal(shared.hidden, true);
  assert.equal(rows[0].hidden, false);
  assert.equal(rows[1].hidden, false);
  rows[1].children[2].children[0].value = "-2";
  assert.equal(options.read().saves.str.flat, 4);
  assert.equal(options.read().saves.dex.flat, -2);
  const legacy = normalizeCondition({ ...conditionCatalog().bless, saves: { all: { flat: 1 }, str: { flat: 1 } } });
  options.fill(legacy);
  assert.equal(individual.children[0].checked, true);
  assert.equal(all.hidden, false);
  assert.deepEqual(options.read().saves, legacy.saves);
  options.fill(conditionCatalog().blinded);
  assert.equal(options.read().incomingAttack, "advantage");
  assert.equal(options.read().abilityCheck, "fail-sight");
  options.fill(conditionCatalog().paralyzed);
  assert.equal(options.read().criticalNear, true);
  assert.equal(options.read().preventsAttacks, true);

});

test("keyboard editor offers the Bless spell and Rage only to an eligible avatar with their grants", () => {
  const actor = { role: "PLAYER", id: "player" };
  const avatar = { type: "IMAGE", layer: "CHARACTER", createdUserId: "player", visible: true, metadata: {} };
  const permissions = ["CHARACTER_UPDATE", "CHARACTER_OWNER_ONLY"];
  const catalog = conditionCatalog();
  const actions = [{ skill: "bless" }, { condition: "bless" }, { condition: "rage" }];
  const availability = () => actions.map(action => canBindAvatarAction(action, avatarActionGrants(actor, avatar, permissions, catalog)));
  assert.deepEqual(availability(), [false, false, false]);
  avatar.metadata["chat.overhead.token-profile.v1"] = { grants: { spells: ["bless"] } };
  avatar.metadata["chat.overhead.conditions.v1"] = { grants: { rage: {} } };
  assert.deepEqual(availability(), [true, false, true]);
  avatar.createdUserId = "other";
  assert.deepEqual(availability(), [false, false, false]);
});
