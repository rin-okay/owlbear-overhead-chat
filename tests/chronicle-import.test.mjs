import { chronicleTokenLabel, matchesGrantFilters } from "../chronicle-source.js";
import assert from "node:assert/strict";
import test from "node:test";
import { applyChronicle, chronicleDefinitionId, planChronicleEffects, readChronicle, suggestChronicleMapping } from "../chronicle-import.js";
import { cleanGenericAction, genericFromChronicle } from "../generic-actions.js";
import { importToken, tokenSnapshot } from "../assignment-backup.js";
import { catalogEntries, deleteCustomDefinition, updateGrant } from "../gm-combat.js";
import { spellParameter } from "../skills.js";
import { TOKEN_STATS } from "../stats.js";
import { readClash } from "../clash-import.js";
import { TOKEN_PROFILE, tokenGrants } from "../token-profile.js";

import { suggestedEffectDraft } from "../chronicle-effects.js";
import { applyConditionImport, conditionCatalog, conditionGrants, TOKEN_CONDITIONS, writeConditionImport } from "../conditions.js";

const sheet = readChronicle(JSON.stringify({
  System: "DND5E", 2: "7", 3: "15", 9: "16", 10: "14",
  Action: [
    { Name: "Greataxe", O5: "1d12 + 1", A9: "7", A8: "Melee", A4: "Strength", O6: "Slashing" },
    { Name: "Revolver", O5: "1d8", A9: "5", O6: "Simple Ranged", A4: "Dexterity" },
    { Name: "Rage", A8: "Self" },
  ],
}));
const token = { name: "Test", id: "character", metadata: { [TOKEN_STATS]: { scores: { wis: 17 }, editable: true } } };

test("Chronicle suggests a matching attack, skips incomplete damage types and parses the sheet stats", () => {
  assert.deepEqual(sheet.scores, { str: 16, dex: 14 });
  assert.deepEqual(sheet.details, { level: 7, ac: 15, proficiency: 3 });
  assert.deepEqual(sheet.actions.map((action) => suggestChronicleMapping(action, catalogEntries({}))), ["weapon:great_axe", "skip", "buff"]);
  assert.equal(sheet.actions[0].damageBonus, 4);
  assert.equal(sheet.actions[1].kind, "ranged-weapon");
  assert.throws(() => readChronicle('{"System":"OTHER","Action":[]}'), /D&D 5e/);
});

test("Chronicle reads Skerris-style weapon damage and spell saves without dropping the dice", () => {
  const { actions } = readChronicle(JSON.stringify({
    System: "DND5E", 9: "14", 10: "12",
    Action: [
      { Name: "Greatsword", O5: "2d6", A9: "+5", A8: "Melee", A4: "Strength", O1: "Slashing Damage, Two-Handed" },
      { Name: "Jackhammer Maul", O5: "2d6+1", A9: "+5", A8: "Self", A4: "Strength",
        O1: "Heavy weapon, bludgeoning damage. When overcharged, add 1d6 thunder damage." },
      { Name: "Unknown Blade", O5: "1d6", A9: "+5", O1: "The target takes fire damage and cold damage." },
    ],
    Spells: [
      { Name: "ATK: Electric Whip", O5: "2d8",
        O1: "The target must succeed on a Strength saving throw or take 1d8 lightning damage." },
      { Name: "ATK: Magnify Gravity", O5: "2d8", A9: "CON/half", O1: "The creature takes force damage." },
      { Name: "ATK: Radioactive Beacon", O5: "4d6", O6: "Radiant", A9: "+5",
        O1: "The secondary effect calls for a Constitution saving throw." },
      { Name: "Alternate Save", O5: "1d6", O6: "Fire", O1: "The target makes a Strength or Dexterity saving throw." },
      { Name: "Cure Wounds", O5: "1d8+2", O6: "Healing", O1: "Cures ongoing fire damage." },
    ],
  }));
  const [sword, maul, ambiguous, whip, gravity, beacon, alternate, cure] = actions;
  assert.deepEqual(genericFromChronicle(sword).damageRows, [{ expression: "2d6+2", type: "slashing" }]);
  assert.deepEqual(genericFromChronicle(maul).damageRows, [{ expression: "2d6+3", type: "bludgeoning" }]);
  assert.equal(suggestChronicleMapping(maul, []), "weapon");
  const draft = genericFromChronicle(ambiguous, undefined, undefined, { draft: true });
  assert.deepEqual(draft.damageRows, [{ expression: "1d6", type: "" }]);
  assert.throws(() => genericFromChronicle(ambiguous), /Choose a damage type for Unknown Blade/);
  assert.throws(() => cleanGenericAction(draft), /Enter valid attack and damage formulas/);
  assert.deepEqual(genericFromChronicle(whip).damageRows, [{ expression: "2d8", type: "lightning" }]);
  assert.equal(genericFromChronicle(whip).saveAbility, "str");
  assert.equal(genericFromChronicle(gravity).saveAbility, "con");
  assert.equal(genericFromChronicle(beacon).toHit, "5");
  assert.equal(genericFromChronicle(alternate).saveAbility, undefined);
  assert.equal(genericFromChronicle(cure).output, "check");
});

test("Chronicle and Clash skill bonuses merge into token stats and survive backup and restore", () => {
  const chronicle = readChronicle(JSON.stringify({
    System: "DND5E", Action: [], 2: "7", 10: "14", 12: "16",
    27: "+2", 32: "7", 64: "2", 79: "1",
  }));
  assert.deepEqual(chronicle.skillBonuses, { acrobatics: 2, arcana: 9, history: 7 });
  const clash = readClash(JSON.stringify({
    unitName: "Scout", strScore: 14, dexSave: "+5", armorClass: 16,
    skills: "Athletics +5, <strong>Sleight of Hand</strong> [1d20+3], Stealth −1",
    standardActions: [{ name: "Bite", desc: "Melee Weapon Attack +3 to hit, reach 5 ft. (1d6 + 1) piercing damage." }],
  }));
  assert.deepEqual(clash.skillBonuses, { athletics: 5, "sleight of hand": 3, stealth: -1 });
  assert.deepEqual(clash.scores, { str: 14 });
  assert.deepEqual(clash.saves, { dex: 5 });
  assert.equal(clash.actions[0].forge.toHit, "+3");
  assert.deepEqual(readClash(JSON.stringify({ unitName: "Scout", skills: "History +7" })).actions, []);
  const chronicleStats = applyChronicle({}, token, chronicle, [], true).stats;
  const selected = { ...token, metadata: { [TOKEN_STATS]: chronicleStats } };
  selected.metadata[TOKEN_STATS] = applyChronicle({}, selected, clash, [], true).stats;
  const backup = tokenSnapshot({}, selected);
  const restored = importToken({}, selected.id, backup);
  assert.deepEqual(restored.stats.skillBonuses, { ...chronicle.skillBonuses, ...clash.skillBonuses });
});

test("mapped attack overrides grant a custom copy without changing the original or other grants", async () => {
  const action = sheet.actions[0];
  const id = await chronicleDefinitionId(token.id, action.id);
  assert.equal(id, await chronicleDefinitionId(token.id, action.id));
  assert.notEqual(id, await chronicleDefinitionId("another character", action.id));
  const config = { weaponsByToken: { [token.id]: ["dagger"] } };
  const rows = [{ action, id, mapping: "weapon:great_axe", override: true,
    dice: "1d12", damageBonus: "4", damageType: "slashing", hitBonus: "7" }];
  const applied = applyChronicle(config, token, sheet, rows, true);
  applyChronicle(config, token, sheet, rows, false);
  assert.deepEqual(config.weaponsByToken[token.id], ["dagger", id]);
  assert.deepEqual(Object.keys(config.catalog), [id]);
  assert.equal(config.catalog[id].animation, "great_axe");
  assert.equal(config.catalog[id].toHit, "7");
  assert.deepEqual(config.catalog[id].chronicleToken, { id: token.id, name: token.name });
  assert.deepEqual(config.catalog[id].damageRows, [{ expression: "1d12+4", type: "slashing" }]);
  assert.equal(applied.stats.scores.wis, 17);
  assert.equal(applied.stats.editable, true);
});

test("a token-specific spell damage override survives backup, import and radius changes", () => {
  const config = { spellParametersByToken: { [token.id]: { fireball: 6 } } };
  const fireball = catalogEntries(config).find(({ id }) => id === "fireball");
  applyChronicle(config, token, sheet, [{ action: sheet.actions[0], mapping: "spell:fireball", override: true,
    dice: "4d8", damageBonus: "-1", damageType: "cold", hitBonus: "0" }], false);
  updateGrant(config, token.id, fireball, true, { parameter: 5 });
  const damage = { count: 4, sides: 8, modifier: -1, type: "cold" };
  assert.deepEqual(spellParameter(config, token.id, fireball.id, "damage"), damage);
  assert.equal(spellParameter(config, "other", fireball.id, "damage"), undefined);
  const saved = tokenSnapshot(config, { ...token, metadata: { [TOKEN_PROFILE]: { grants: tokenGrants(config, token.id) } } });
  const restored = {};
  importToken(restored, "restored", saved);
  assert.deepEqual(restored.spellParametersByToken.restored.fireball, { parameter: 5, unassignedByDefault: true, damage, hitBonus: 0 });
  updateGrant(config, token.id, fireball, false);
  assert.equal(spellParameter(config, token.id, fireball.id, "damage"), undefined);
});

test("Chronicle suggests effect creation and grants it alongside existing effects", async () => {
  const imported = readChronicle(JSON.stringify({ System: "DND5E", Action: [
    { Name: "Infused Weapon", A8: "Self", O5: "1d6", O6: "fire" },
    { Name: "Change Weapon Infusion", A8: "Self" },
    { Name: "Rage", A8: "Self" },
    { Name: "Rage Damage", A8: "Self", O5: "0d6+2" },
    { Name: "Slow Reflexes", O1: "The target subtracts 1d4 from Dexterity saving throws for 3 rounds." },
    { Name: "Bless", A8: "Self" },
  ] }));
  const [infusion, change, rage, rageDamage, slow, bless] = imported.actions;
  const entries = [...catalogEntries({}), { id: "rage", name: "Rage", kind: "buff" }];
  assert.deepEqual(imported.actions.map(action => suggestChronicleMapping(action, entries)),
    ["buff", "skip", "buff:rage", "skip", "debuff", "spell:bless"]);
  assert.equal(rageDamage.includedWith, "Rage");
  assert.equal(rage.effect.damage.flat, 2);
  assert.equal(infusion.effect.damage.type, "fire");
  assert.equal(slow.effect.saves.dex.dice[0].factor, -1);
  assert.equal(slow.effect.duration, 3);
  assert.equal(change.effect, undefined);
  assert.equal(bless.effect.kind, "buff");

  const active = [{ instance: "untouched" }];
  const item = { ...token, metadata: { [TOKEN_CONDITIONS]: { grants: { bless: {} }, active } } };
  const rows = [
    { action: infusion, id: await chronicleDefinitionId(item.id, infusion.id), mapping: "buff", definition: suggestedEffectDraft(infusion, "buff") },
    { action: rage, mapping: "buff:rage", effectOverride: true },
    { action: slow, id: await chronicleDefinitionId(item.id, slow.id), mapping: "debuff", definition: suggestedEffectDraft(slow, "debuff") },
  ];
  const plan = planChronicleEffects({}, item, rows);
  const importedCatalog = conditionCatalog(plan.definitions);
  assert.equal(Object.keys(plan.definitions).length, 2);
  assert.throws(() => planChronicleEffects({}, item, [rows[1], rows[1]]), /different effect/);
  let metadata = {};
  const obr = { player: { getRole: async () => "GM" }, room: {
    getMetadata: async () => metadata,
    setMetadata: async patch => { metadata = { ...metadata, ...patch }; },
  } };
  const rollback = await writeConditionImport(obr, plan, () => true);
  assert.deepEqual(metadata, plan.definitions);
  await rollback();
  assert.ok(Object.values(metadata).every(value => value === undefined));
  applyConditionImport(item, plan);
  assert.throws(() => applyConditionImport(item, plan), /grants changed/);
  assert.equal(item.metadata[TOKEN_CONDITIONS].active, active);
  const grants = conditionGrants(item, importedCatalog).map(({ definition }) => definition);
  assert.deepEqual(grants.map(definition => definition.name), ["Bless", "Infused Weapon", "Rage", "Slow Reflexes"]);
  assert.equal(grants[1].damage.type, "fire");
  assert.deepEqual(grants[1].chronicleToken, { id: item.id, name: item.name });
  assert.equal(grants[2].chronicleToken, undefined);
});

test("Chronicle assignments are scoped to the intended token until explicitly revealed", async () => {
  const action = sheet.actions[0];
  const bliqtaz = { id: "bliqtaz", name: "Bliqtaz" };
  const id = await chronicleDefinitionId(bliqtaz.id, action.id);
  const olderImport = { name: action.name, kind: "weapon" };
  const config = { catalog: { [id]: olderImport } };
  applyChronicle(config, bliqtaz, sheet, [{ id, action, mapping: "weapon:" + id }], false);
  const tag = catalogEntries(config).find(entry => entry.id === id).chronicleToken;
  assert.deepEqual(tag, bliqtaz);
  assert.equal(chronicleTokenLabel(tag, () => undefined), "Chronicle · Bliqtaz");
  assert.equal(chronicleTokenLabel(tag, () => ({ name: "Bliqtaz renamed" })), "Chronicle · Bliqtaz renamed");
  assert.equal(matchesGrantFilters(tag, "rin", true, {}), false);
  assert.equal(matchesGrantFilters(tag, "bliqtaz", false, {}), true);
  assert.equal(matchesGrantFilters(tag, "rin", true, { showOtherImports: true, assignedOnly: true }), true);
  assert.equal(matchesGrantFilters(tag, "rin", false, { showOtherImports: true, assignedOnly: true }), false);
  assert.equal(matchesGrantFilters(undefined, "rin", true, { assignedOnly: true }), true);
  assert.equal(matchesGrantFilters(undefined, "rin", false, { assignedOnly: true }), false);
});

test("the catalog can delete a custom definition while protecting stock and changed entries", async () => {
  const action = sheet.actions[0];
  const id = await chronicleDefinitionId(token.id, action.id);
  const config = {};
  applyChronicle(config, token, sheet, [{ id, action, mapping: "weapon:great_axe", override: true,
    dice: "1d12", damageBonus: "4", damageType: "slashing", hitBonus: "7" }], false);
  const expected = JSON.stringify(config.catalog[id]);
  const stock = { ...config.catalog[id] };
  config.catalog.great_axe = stock;
  assert.throws(() => deleteCustomDefinition(config, "great_axe", JSON.stringify(stock)), /only custom/i);
  assert.throws(() => deleteCustomDefinition(config, id, "{}"), /definition changed/i);
  deleteCustomDefinition(config, id, expected);
  assert.equal(catalogEntries(config).some(entry => entry.id === id), false);
  assert.equal(config.catalog.great_axe, stock);
});

test("Chronicle accepts attribute formulas in source or preview and preserves per-token spell formulas", async () => {
  const sheet = readChronicle(JSON.stringify({ System: "DND5E", 10: 18, Action: [
    { Name: "Dagger", A8: "Melee", A4: "Dexterity", A9: "+DEX+PROF", O5: "1d4+DEX", O6: "piercing" },
  ] }));
  const [action] = sheet.actions;
  assert.equal(action.attack, true);
  assert.deepEqual(action.combat, { toHit: "+DEX+PROF", damageRows: [{ expression: "1d4+DEX", type: "piercing" }] });
  const config = {};
  const id = await chronicleDefinitionId(token.id, action.id);
  const formulas = { toHit: "+DEX+PROF", damageRows: [
    { expression: "1d4+DEX", type: "piercing" }, { expression: "1d6+INT", type: "lightning" },
  ] };
  applyChronicle(config, token, sheet, [{ action, id, mapping: "weapon:dagger", override: true, formulas }], false);
  assert.deepEqual(config.catalog[id].damageRows, formulas.damageRows);
  assert.equal(config.catalog[id].toHit, "+DEX+PROF");

  applyChronicle(config, token, sheet, [{ action, mapping: "spell:fireball", override: true, formulas }], false);
  const spell = catalogEntries(config).find(({ id }) => id === "fireball");
  updateGrant(config, token.id, spell, true, { parameter: 5 });
  const exported = tokenSnapshot(config, { ...token, metadata: { [TOKEN_PROFILE]: { grants: tokenGrants(config, token.id) } } });
  const restored = {};
  importToken(restored, "restored", exported);
  assert.deepEqual(spellParameter(restored, "restored", "fireball", "combat"), formulas);
  assert.equal(spellParameter(restored, "restored", "fireball"), 5);
});

test("a renamed mapped attack gets its own definition and keeps the original weapon mechanics", async () => {
  const action = sheet.actions[0];
  const id = await chronicleDefinitionId(token.id, action.id);
  const config = {};
  applyChronicle(config, token, sheet, [{ action, mapping: "weapon:great_axe", name: "Practice Club", id }], false);
  assert.equal(config.catalog[id].name, "Practice Club");
  assert.equal(config.catalog[id].animation, "great_axe");
  assert.deepEqual(config.weaponsByToken[token.id], [id]);
  assert.equal(catalogEntries(config).find(entry => entry.id === "great_axe").name.toLowerCase(), "greataxe");
});

test("a generic import preserves the edited name and note", () => {
  const action = { name: "Disengage" };
  const result = genericFromChronicle(action, undefined, undefined, {
    name: "Quick Retreat", text: "Disengage as a bonus action.",
  });
  assert.equal(result.name, "Quick Retreat");
  assert.equal(result.text, "Disengage as a bonus action.");
  assert.equal(result.output, "announce");
});

test("a generic import can add, change, or remove the target's saving throw", () => {
  const action = { name: "Tripwire" };
  const added = genericFromChronicle(action, undefined, undefined, { saveAbility: "dex" });
  assert.equal(added.output, "combat");
  assert.equal(added.saveAbility, "dex");
  assert.deepEqual(added.damageRows, []);

  const inferred = { ...action, saveAbility: "con" };
  assert.equal(genericFromChronicle(inferred).saveAbility, "con");
  assert.equal(genericFromChronicle(inferred, undefined, undefined, { saveAbility: "str" }).saveAbility, "str");
  assert.equal(genericFromChronicle(inferred, undefined, undefined, { saveAbility: "" }).output, "announce");
});
