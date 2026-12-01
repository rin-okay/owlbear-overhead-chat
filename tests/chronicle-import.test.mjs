import assert from "node:assert/strict";
import test from "node:test";
import { applyChronicle, chronicleDefinitionId, readChronicle, suggestChronicleMapping } from "../chronicle-import.js";
import { importToken, tokenSnapshot } from "../assignment-backup.js";
import { catalogEntries, updateGrant } from "../gm-combat.js";
import { spellParameter } from "../skills.js";
import { TOKEN_STATS } from "../stats.js";
import { TOKEN_PROFILE, tokenGrants } from "../token-profile.js";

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
  assert.deepEqual(sheet.actions.map((action) => suggestChronicleMapping(action, catalogEntries({}))), ["weapon:great_axe", "skip", "skip"]);
  assert.equal(sheet.actions[0].damageBonus, 4);
  assert.equal(sheet.actions[1].kind, "ranged-weapon");
  assert.throws(() => readChronicle('{"System":"OTHER","Action":[]}'), /D&D 5e/);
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
  assert.equal(config.catalog[id].hitBonus, 7);
  assert.equal(config.catalog[id].damageBonus, 4);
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
  assert.deepEqual(restored.spellParametersByToken.restored.fireball, { parameter: 5, damage, hitBonus: 0 });
  updateGrant(config, token.id, fireball, false);
  assert.equal(spellParameter(config, token.id, fireball.id, "damage"), undefined);
});
