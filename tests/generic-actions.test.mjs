import assert from "node:assert/strict";
import test from "node:test";
import { genericFromChronicle } from "../generic-actions.js";
import { importToken, tokenSnapshot } from "../assignment-backup.js";
import { conditionCatalog, conditionGrants, CONDITION_KEY, TOKEN_CONDITIONS } from "../conditions.js";
import { actionForChord, assignBinding, keyboardProfile, writeKeyboard } from "../key-bindings.js";
import { gmQuickbarActions, quickbarActionKey } from "../quickbar-actions.js";
import { genericTargets, nextTarget } from "../target-cycle.js";
import { planImportMigration, splitTokenCombat, writeMigratedImports } from "../token-import-migration.js";
import { TOKEN_PROFILE, tokenProfile, withTokenGrants } from "../token-profile.js";

const action = "generic-00000000-0000-4000-8000-000000000001";
const weapon = "custom-00000000-0000-4000-8000-000000000002";
const effect = "condition-example";
const item = (id, x = 0, extra = {}) => ({
  id, name: id, type: "IMAGE", layer: "CHARACTER", visible: true, position: { x, y: 0 }, metadata: {}, ...extra,
});
const source = id => ({ id, name: id });
const weaponDef = id => ({
  name: "Imported Bite", kind: "weapon", animation: "bite", toHit: "+STR+PROF",
  damageRows: [{ expression: "1d6+STR", type: "piercing" }], chronicleToken: source(id),
});
const effectDef = id => ({ name: "Imported Rage", kind: "buff", duration: 4, marker: "", chronicleToken: source(id) });

test("generic definitions survive a token backup and continue to resolve from a quickbar or keyboard binding", t => {
  const memory = new Map();
  const original = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  Object.defineProperty(globalThis, "localStorage", { configurable: true, value: {
    getItem: key => memory.get(key) ?? null, setItem: (key, value) => memory.set(key, value),
  } });
  t.after(() => original ? Object.defineProperty(globalThis, "localStorage", original) : delete globalThis.localStorage);
  const definition = genericFromChronicle({ name: "Bite", combat: {
    toHit: "+STR+PROF", damageRows: [{ type: "piercing", expression: "1d6+STR" }],
  } });
  const quickbar = [{ kind: "generic", action }];
  const avatar = item("Rin", 0, { metadata: {
    [TOKEN_PROFILE]: { genericActions: { [action]: definition }, quickbar, conditionDefinitions: { [effect]: effectDef("Rin") } },
    [TOKEN_CONDITIONS]: { grants: { [effect]: { duration: 3 } } },
  } });
  const backup = tokenSnapshot({}, avatar);
  const { setup, conditionGrants: grants } = importToken({}, "restored", backup);
  const restored = item("restored", 0, { metadata: { [TOKEN_PROFILE]: setup, [TOKEN_CONDITIONS]: { grants } } });
  assert.deepEqual(setup.genericActions[action], definition);
  assert.deepEqual(conditionGrants(restored, conditionCatalog()).map(grant => grant.definition.duration), [3]);
  assert.equal(setup.conditionDefinitions[effect].chronicleToken.id, "restored");
  const bar = gmQuickbarActions({}, restored, conditionCatalog());
  assert.equal(bar.find(entry => entry.key === quickbarActionKey(quickbar[0])).name, "Bite");

  const obr = { room: { id: "room" }, player: { id: "player" } };
  const chord = { code: "KeyY", modifiers: 0 };
  keyboardProfile(obr, restored);
  writeKeyboard(obr, { overrides: assignBinding({}, action, chord) });
  assert.equal(actionForChord(keyboardProfile(obr, restored).bindings, chord).generic, action);
  assert.equal(actionForChord(keyboardProfile(obr, item("different")).bindings, chord), undefined);
});

test("moving imported definitions preserves grants and leaves missing owners and room links alone", async () => {
  const otherWeapon = "custom-00000000-0000-4000-8000-000000000003";
  const rin = item("Rin");
  const other = item("Other", 20, { metadata: { [TOKEN_PROFILE]: { grants: { weapons: [weapon] } } } });
  const room = { catalog: { [weapon]: weaponDef("Rin"), [otherWeapon]: weaponDef("Absent") } };
  const sharedEffect = "condition-shared";
  const metadata = {
    [CONDITION_KEY + effect]: effectDef("Rin"), [CONDITION_KEY + sharedEffect]: effectDef("Rin"),
    "chat.overhead.spell-condition.v1/bless": { id: sharedEffect },
  };
  const tokens = [rin, other];
  const plan = planImportMigration(room, metadata, tokens);
  assert.equal(plan.count, 2);
  assert.equal(plan.pending.length, 2);
  assert.ok(plan.catalog[otherWeapon]);
  assert.equal(plan.catalog[weapon], undefined);
  assert.deepEqual(Object.keys(plan.roomEffects), [CONDITION_KEY + effect]);
  const sdk = { player: { async getRole() { return "GM"; } }, scene: {
    async isReady() { return true; },
    items: {
      async getItems(ids) { return tokens.filter(({ id }) => ids.includes(id)); },
      async updateItems(ids, update) { update(tokens.filter(({ id }) => ids.includes(id))); },
    },
  } };
  await writeMigratedImports(sdk, tokens, plan, () => true);
  assert.deepEqual(tokenProfile(other).grants, { weapons: [weapon] });
  assert.equal(withTokenGrants({ catalog: plan.catalog }, [other]).catalog[weapon].chronicleToken.id, "Other");
  assert.equal(conditionCatalog({}, [rin])[effect].name, "Imported Rage");
  const retry = planImportMigration({ catalog: plan.catalog }, { [CONDITION_KEY + sharedEffect]: metadata[CONDITION_KEY + sharedEffect],
    "chat.overhead.spell-condition.v1/bless": { id: sharedEffect } }, tokens);
  assert.equal(retry.count, 0);
  const split = splitTokenCombat({ catalog: {} }, {}, { [weapon]: weaponDef("Rin") }, rin);
  assert.deepEqual(split.catalog, {});
  assert.equal(split.combatDefinitions[weapon].name, "Imported Bite");
});

test("generic targeting is distance-based and omits hidden tokens and unconfirmed native-fog targets", async () => {
  const items = [item("Rin"), item("near", 10), item("far", 900), item("hidden", 6, { visible: false })];
  let fog = false;
  const sdk = {
    player: { async getRole() { return "PLAYER"; }, async getSelection() { return ["far"]; } },
    scene: {
      fog: { async getFilled() { return fog; } }, grid: { async getDpi() { return 10; } },
      items: { async getItemBounds() { return { center: { x: 0, y: 0 } }; }, async getItems(filter) { return items.filter(filter); } },
      local: { async getItems() { return []; } },
    },
  };
  const first = await genericTargets(sdk, "Rin");
  const others = first.targets.filter(target => target.id !== "Rin");
  assert.deepEqual(others.map(target => target.id), ["near", "far"]);
  assert.equal(nextTarget(others, first.source, undefined, 1).id, "near");
  assert.equal(nextTarget(others, first.source, "near", 1).id, "far");
  fog = true;
  assert.deepEqual((await genericTargets(sdk, "Rin")).targets.map(target => target.id), ["far"]);
});
