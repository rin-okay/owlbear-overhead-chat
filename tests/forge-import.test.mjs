import assert from "node:assert/strict";
import test from "node:test";
import { readForge, readForgeToken } from "../forge-import.js";
import { applyChronicle, chronicleDefinitionId, planChronicleEffects, suggestChronicleMapping } from "../chronicle-import.js";
import { chronicleTokenLabel } from "../chronicle-source.js";
import { conditionCatalog, conditionGrants, applyConditionImport } from "../conditions.js";
import { catalogEntries } from "../gm-combat.js";
import { abilitySaveModifier, checkModifier, readTokenStats, TOKEN_STATS } from "../stats.js";

const fixture = JSON.stringify({
  name: "Monster", metadata: {
    "com.battle-system.forge/Z035": [
      { id: "attack", name: "Rapier", description: "Melee Weapon Attack: [1d20+9] to hit, reach 5 ft. Hit: [1d8+7] piercing damage plus 5 (1d6+2) lightning damage.\nSneak attack [1d8+7+4d6]" },
      { id: "trip", name: "Trip", description: "One creature within 5 feet must succeed on a DC 17 Dexterity saving throw or fall prone." },
      { id: "disarm", name: "Disarming Flourish", description: "Rapier attack: [1d20+9] to hit. Hit: [1d4+7] piercing damage. The target must make a DC 17 Strength or Dexterity saving throw." },
      { id: "multi", name: "Multiattack", description: "The monster makes two Rapier attacks." },
    ],
    "com.battle-system.forge/Z037": [{ id: "evasion", name: "Evasion", description: "When the monster makes a Dexterity saving throw, it takes no damage on a success." }],
    "com.battle-system.forge/Z039": [{ id: "focus", name: "Keen Focus", description: "For 2 rounds, the monster has advantage on attack rolls." }],
    "com.battle-system.forge/Z040": [{ id: "gear", name: "Armor", description: "Leather armor." }],
  },
});

test("Forge parses mixed weapons, save skills, and separate effects for the selected token", async () => {
  const sheet = readForge(fixture);
  const token = { id: "monster", name: "Monster", metadata: {} };
  const catalog = conditionCatalog();
  const options = [...catalogEntries({}), { id: "sneak-attack", name: "Sneak Attack", kind: "buff" }];
  const rows = await Promise.all(sheet.actions.map(async action => ({
    action, id: await chronicleDefinitionId(token.id, action.id, "forge"),
    mapping: suggestChronicleMapping(action, options), override: action.attack, effectOverride: Boolean(action.effect?.damage),
    ...(action.name === "Trip" ? { saveAbility: "str", appliedEffect: { id: "prone", target: "hit", logOnly: true } } : {}),
    ...(action.name === "Keen Focus" ? { definition: { ...action.effect, name: action.name, marker: "" } } : {}),
  })));
  assert.deepEqual(rows.map(({ mapping }) => mapping),
    ["weapon:rapier", "skill", "skill", "skip", "skip", "buff", "buff:sneak-attack"]);

  const config = {};
  applyChronicle(config, token, sheet, rows, false);
  const [rapier, trip, disarm] = rows.map(row => config.catalog[row.id]);
  assert.equal(rapier.toHit, "+9");
  assert.deepEqual(rapier.damageRows, [
    { expression: "1d8+7", type: "piercing" }, { expression: "1d6+2", type: "lightning" },
  ]);
  assert.equal(rapier.animation, "rapier");
  assert.equal(trip.saveAbility, "str");
  assert.deepEqual(trip.appliedEffect, { id: "prone", target: "hit", logOnly: true });
  assert.equal(trip.range, 1);
  assert.equal(disarm.saveAbility, undefined);
  assert.equal(disarm.attackKind, "weapon");
  assert.equal(chronicleTokenLabel(trip.chronicleToken, () => token), "Forge! · Monster");
  assert.deepEqual(config.weaponsByToken[token.id], [rows[0].id]);
  assert.deepEqual(config.customSkillsByToken[token.id], [rows[1].id, rows[2].id]);

  const effects = planChronicleEffects({}, token, rows, sheet.source);
  applyConditionImport(token, effects);
  const granted = conditionGrants(token, conditionCatalog(effects.definitions));
  assert.equal(granted.find(({ id }) => id === "sneak-attack").definition.damage.dice[0].count, 4);
  assert.equal(granted.find(({ definition }) => definition.name === "Keen Focus").definition.chronicleToken.source, "Forge!");
  assert.notEqual(rows[0].id, await chronicleDefinitionId(token.id, rows[0].action.id));
  assert.throws(() => readForge('{"metadata":{}}'), /Forge!/);
});

test("Forge stats on a token use room HP mappings and can be previewed without actions", () => {
  const prefix = "com.battle-system.forge/";
  const token = { metadata: {
    [prefix + "vitality"]: { current: "0", max: 37 },
    [prefix + "Z005"]: 90,
    [prefix + "Z007"]: "17",
  } };
  const room = { [prefix + "hpcurrbid"]: "vitality", [prefix + "hpmaxbid"]: "vitality" };
  assert.deepEqual(readForgeToken(token, room).details, { currentHP: 0, maxHP: 37, ac: 17 });
  assert.deepEqual(readForgeToken(token, room).actions, []);
  assert.deepEqual(readForge(JSON.stringify({ metadata: {
    [prefix + "Z005"]: { current: 6, max: 11 },
  } })).details, { currentHP: 6, maxHP: 11 });
});

test("Forge imports the default 5e scores, saves, skill bonuses, and details from a token or export", () => {
  const metadata = Object.fromEntries(Object.entries({
    Z001: 7, Z017: "15", Z018: 18, Z019: 13, Z020: 9, Z021: 11, Z022: 8,
    Z023: "+5", Z024: 7, Z025: "−1", Z026: 0, Z027: 999,
    Z041: "DEX +2, Wisdom +3, Cha [1d20 - 1]",
    Z014: "<p>Acrobatics [1d20 + 7], Sleight of Hand +6,<br>Animal&nbsp;Handling (−2), Perception +0</p>",
    Z029: 3, Z042: 4,
  }).map(([id, value]) => ["com.battle-system.forge/" + id, value]));
  const token = { metadata };
  const sheet = readForgeToken(token);
  assert.deepEqual(readForge(JSON.stringify(token)), sheet);
  assert.deepEqual(sheet.scores, { str: 15, dex: 18, con: 13, int: 9, wis: 11, cha: 8 });
  assert.deepEqual(sheet.saves, { str: 5, dex: 7, con: -1, int: 0, wis: 3, cha: -1 });
  assert.deepEqual(sheet.skillBonuses, { acrobatics: 7, "sleight of hand": 6, "animal handling": -2, perception: 0 });
  assert.deepEqual(sheet.details, { level: 7, proficiency: 3, tempHP: 4 });
  assert.deepEqual(sheet.actions, []);

  token.metadata[TOKEN_STATS] = { skillBonuses: { survival: 5 } };
  token.metadata[TOKEN_STATS] = applyChronicle({}, token, sheet, [], true).stats;
  const saved = readTokenStats(token);
  assert.deepEqual(saved.scores, sheet.scores);
  assert.equal(abilitySaveModifier(saved, "dex"), 7);
  assert.equal(checkModifier(saved, "animal handling"), -2);
  assert.equal(checkModifier(saved, "survival"), 5);
});
