import { evaluateToHit, parseCombatFormula, evaluateDamageRows } from "../combat-catalog.js";
import { applyConditionDamage } from "../conditions.js";
import assert from "node:assert/strict";
import test from "node:test";
import { customSkill, parseDamageDice, rollAttackDamage } from "../combat-catalog.js?v=3.1.0";
import { combatDamage, damageFromRoll, damageNotation, formatCombatDamage } from "../combat-log.js?v=3.2.15";
import { attackDamageFormula, weaponDefinition } from "../melee-damage.js?v=3.2.15";
import { availableSkills, availableWeapons, configuredSkill } from "../skills.js?v=3.2.15";
import { TOKEN_STATS } from "../stats.js?v=3.1.0";

const actor = { metadata: { [TOKEN_STATS]: { scores: { str: 16, dex: 18 } } } };
const trip = { kind: "skill", name: "Trip Attack", uses: "weapon", dice: parseDamageDice("d8"),
  damageType: "slashing", saveAbility: "dex" };

test("Trip Attack combines like dice with the equipped weapon’s bonus and ability modifier", () => {
  const sword = { ...weaponDefinition({}, "weapon", "sword"), damageRows: [{ expression: "1d8+STR+1", type: "slashing" }] };
  const formula = attackDamageFormula(sword, customSkill(trip), actor);
  assert.equal(damageNotation(formula), "2d8+4");
  const roll = rollAttackDamage(formula, () => .999);
  assert.equal(roll.amount, 20);
  assert.equal(roll.maxRoll, true);
  assert.equal(customSkill(trip).saveAbility, "dex");
});

test("mixed weapon and skill dice retain separate groups in the combat log", () => {
  const dagger = { ...weaponDefinition({}, "weapon", "dagger"), damageRows: [{ expression: "1d4+DEX+2", type: "piercing" }] };
  const formula = attackDamageFormula(dagger, customSkill(trip), actor);
  assert.equal(damageNotation(formula), "1d4+1d8+6");
  const roll = rollAttackDamage(formula, () => .999);
  assert.equal(formatCombatDamage(combatDamage([roll])), "1d4+1d8+6 = 4 + 8 + 6 = 18 piercing");
});

test("only a grant on the active token makes a custom skill or weapon available", () => {
  const id = "custom-00000000-0000-4000-8000-000000000001";
  const weapon = "custom-00000000-0000-4000-8000-000000000002";
  const config = {
    enabled: true, catalog: { [id]: trip, [weapon]: { ...weaponDefinition({}, "weapon", "dagger"), name: "Dagger +2" } },
    customSkillsByToken: { actor: [id] }, weaponsByToken: { actor: [weapon] },
  };
  assert.equal(configuredSkill(config, id).name, "Trip Attack");
  assert.ok(availableSkills(config, "actor").includes(id));
  assert.ok(!availableSkills(config, "other").includes(id));
  assert.ok(!availableSkills({ ...config, enabled: false }, "actor").includes(id));
  assert.ok(availableWeapons(config.weaponsByToken.actor, config).includes(weapon));
  assert.ok(!availableWeapons(undefined, config).includes(weapon));
});

test("weapon formulas resolve exactly once and leave typed damage separate in a manual combat roll", () => {
  const maul = weaponDefinition({}, "weapon", "maul");
  assert.equal(evaluateToHit(maul.toHit, actor), 5);
  assert.equal(damageNotation(attackDamageFormula(maul, {}, actor)), "2d6+3");
  const weapon = { ...maul, toHit: "+INT+PROF", damageRows: [
    { expression: "2d6+STR", type: "bludgeoning" }, { expression: "1d4+INT", type: "psychic" },
  ], modifier: "dex", damageBonus: 99, hitBonus: 99 };
  assert.equal(evaluateToHit(weapon.toHit, actor), 2);
  const formula = applyConditionDamage(attackDamageFormula(weapon, {}, actor), {
    flat: 1, dice: [], typed: [{ type: "psychic", flat: 2, dice: [] }],
  });
  assert.equal(damageNotation(formula), "2d6+1d4+6");
  const roll = rollAttackDamage(formula, () => 0);
  assert.deepEqual(roll.components.map(({ type, amount }) => [type, amount]), [["bludgeoning", 6], ["psychic", 3]]);
  const manual = damageFromRoll(formula, { notation: "2d6+1d4+6", total: 9, breakdown: [1, 1, 1, 6] });
  assert.deepEqual(manual.components, roll.components);
  assert.throws(() => parseCombatFormula("2d6+UNKNOWN"), /formula/);
  assert.throws(() => parseCombatFormula("1d20+STR", false), /to-hit/);
  assert.equal(damageNotation(evaluateDamageRows([{ expression: "1d8+PROF", type: "fire" }], actor, { extraDice: 2 })), "3d8+2");
});

test("legacy flat hit and automatic ability damage translate without changing their result", () => {
  const legacy = { kind: "weapon", dice: { count: 1, sides: 8 }, damageType: "piercing", modifier: "dex", damageBonus: 2, hitBonus: 7 };
  assert.equal(damageNotation(attackDamageFormula(legacy, {}, actor)), "1d8+6");
});

test("mixed damage uses one line per type and a single die skips the intermediate math", () => {
  const roll = { components: [
    { groups: [{ count: 1, sides: 12 }], dice: [10], modifier: 5, amount: 15, type: "slashing" },
    { groups: [{ count: 1, sides: 6 }], dice: [5], modifier: 0, amount: 5, type: "lightning" },
    { groups: [], dice: [], modifier: 2, amount: 2, type: "psychic" },
  ] };
  assert.equal(formatCombatDamage(roll), "1d12+5 = 10 + 5 = 15 slashing\n1d6 = 5 lightning\n2 psychic");
});
