import { ABILITIES, readTokenStats } from "./stats.js?v=4.2.18";

export const CUSTOM_ID = /^custom-[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
export const DAMAGE_TYPES = [
  "bludgeoning", "piercing", "slashing", "acid", "cold", "fire", "force", "lightning",
  "necrotic", "poison", "psychic", "radiant", "thunder",
];
export const DAMAGE_MODIFIERS = { str: "Strength", dex: "Dexterity", finesse: "Higher of STR or DEX", none: "None" };
export const isWeapon = (kind) => kind === "weapon" || kind === "ranged-weapon";
export const isAbility = (kind) => kind === "skill" || kind === "ability";
const validReach = (value) => Number.isInteger(value) && value >= 1 && value <= 120;

export function validAppliedEffect(effect) {
  return typeof effect?.id === "string" && /^[a-z0-9][a-z0-9-]{0,79}$/.test(effect.id) &&
    ["caster", "hit"].includes(effect.target) && (effect.logOnly === undefined || effect.logOnly === true);
}

export function parseDamageDice(text, optional = false) {
  if (!text.trim() && optional) return null;
  const match = /^(\d{0,2})d(\d{1,2})$/i.exec(text.trim());
  const count = match && Number(match[1] || 1);
  const sides = match && Number(match[2]);
  if (!match || count < 1 || count > 20 || sides < 2 || sides > 99) {
    throw Error("Enter damage dice like 1d8 (up to 20 dice with 2–99 sides).");
  }
  return { count, sides };
}

export function validDice(dice) {
  return Number.isInteger(dice?.count) && dice.count >= 1 && dice.count <= 20 &&
    Number.isInteger(dice.sides) && dice.sides >= 2 && dice.sides <= 99;
}

const variables = [...Object.keys(ABILITIES).map(key => key.toUpperCase()), "PROF", "FINESSE"];
export const MAX_DAMAGE_ROWS = 4;

export function parseCombatFormula(value, allowDice = true) {
  if (typeof value !== "string" || value.length > 80) throw Error("Enter a formula of up to 80 characters.");
  const text = value.replace(/\s/g, "").replaceAll("−", "-").toUpperCase();
  const term = /([+-]?)(?:(\d{0,2})D(\d{1,2})|([A-Z]+)|(\d{1,3}))/y;
  const terms = [];
  let index = 0;
  let count = 0;
  while (index < text.length) {
    term.lastIndex = index;
    const match = term.exec(text);
    if (!match || index && !match[1]) break;
    const [, sign, amount, sides, variable, flat] = match;
    const factor = sign === "-" ? -1 : 1;
    if (sides !== undefined) {
      const dice = { count: Number(amount || 1), sides: Number(sides), factor };
      if (!allowDice || !validDice(dice) || (count += dice.count) > 20) break;
      terms.push(dice);
    } else if (variable && !variables.includes(variable)) break;
    else terms.push({ factor, ...(variable ? { variable } : { flat: Number(flat) }) });
    index = term.lastIndex;
  }
  if (!terms.length || index !== text.length) {
    throw Error(allowDice ? "Use a formula like 2d6+STR or 1d8+INT+2 (up to 20 dice)."
      : "Use a to-hit modifier like +STR+PROF, +INT, or +5.");
  }
  return terms;
}

export function validCombatFormulas({ damageRows, toHit } = {}, { matchWeapon = false, required = false } = {}) {
  if (!Array.isArray(damageRows) || damageRows.length > MAX_DAMAGE_ROWS || required && !damageRows.length ||
      typeof toHit !== "string") return false;
  try {
    if (toHit.trim()) parseCombatFormula(toHit, false);
    return damageRows.every(row => (DAMAGE_TYPES.includes(row?.type) || matchWeapon && row?.type === "") &&
      parseCombatFormula(row.expression).length);
  } catch { return false; }
}

function formulaValues(terms, stats) {
  const { str, dex } = stats.modifiers;
  let modifier = 0;
  const groups = [];
  for (const term of terms) {
    if (term.count) groups.push(term);
    else {
      const value = term.variable === "PROF" ? stats.details.proficiency
        : term.variable === "FINESSE" ? Math.max(str, dex)
        : term.variable ? stats.modifiers[term.variable.toLowerCase()] : term.flat;
      modifier += value * term.factor;
    }
  }
  return { groups, modifier: Math.max(-9999, Math.min(9999, modifier)) };
}

export function evaluateToHit(expression, token) {
  if (!expression?.trim()) return;
  return formulaValues(parseCombatFormula(expression, false), readTokenStats(token)).modifier;
}

export function formulaAbility(expression, token, allowDice = false) {
  if (!expression?.trim()) return;
  const ability = parseCombatFormula(expression, allowDice).find(term => term.factor > 0 &&
    term.variable && term.variable !== "PROF")?.variable;
  if (ability === "FINESSE") {
    const { str, dex } = readTokenStats(token).modifiers;
    return str > dex ? "str" : "dex";
  }
  return ability?.toLowerCase();
}

export function damageComponents(formula) {
  if (!formula) return [];
  const { bonus = [], ...base } = formula;
  return [base, ...bonus];
}

export function mergeDamage(formulas) {
  const byType = new Map();
  for (const formula of formulas.flatMap(damageComponents)) {
    const groups = byType.get(formula.type)?.groups ?? [];
    const modifier = (byType.get(formula.type)?.modifier ?? 0) + (formula.modifier ?? 0);
    for (const { count, sides, factor = 1 } of diceGroups(formula)) {
      const same = groups.find(group => group.sides === sides && group.factor === factor);
      if (same) same.count += count;
      else groups.push({ count, sides, factor });
    }
    byType.set(formula.type, { type: formula.type, groups, modifier });
  }
  const [base, ...bonus] = byType.values();
  return bonus.length ? { ...base, bonus } : base;
}

export function evaluateDamageRows(rows, token, { weaponType, extraDice = 0, copies = 1 } = {}) {
  const stats = readTokenStats(token);
  const formulas = (rows ?? []).map(({ expression, type }, index) => {
    const { groups, modifier } = formulaValues(parseCombatFormula(expression), stats);
    const first = index === 0 && groups.find(group => group.factor === 1);
    if (first) first.count += extraDice;
    return { groups: groups.map(group => ({ ...group, count: group.count * copies })), modifier: modifier * copies,
      type: type || weaponType };
  });
  return mergeDamage(formulas);
}

export function scaleDamage(formula, copies) {
  return mergeDamage(damageComponents(formula).map(component => ({
    type: component.type, modifier: (component.modifier ?? 0) * copies,
    groups: diceGroups(component).map(group => ({ ...group, count: group.count * copies })),
  })));
}

export function defaultSpellFormulas(id, skill) {
  if (id === "missile") return { toHit: "", damageRows: [{ expression: "1d4+1", type: "force" }] };
  if (!skill?.damage) return;
  const { dice, sides, type } = skill.damage;
  return { toHit: skill.saveAbility ? "" : "0", damageRows: [{ expression: dice + "d" + sides, type }] };
}

export function customSkill(definition) {
  if (!isAbility(definition?.kind) || typeof definition.name !== "string" || !definition.name.trim() ||
      definition.name.length > 80 || !["weapon", "ranged-weapon", "none"].includes(definition.uses) ||
      (definition.saveAbility && !Object.hasOwn(ABILITIES, definition.saveAbility)) ||
      (definition.targeting !== undefined && (!["melee", "projectile", "area"].includes(definition.targeting) ||
        (!validReach(definition.range) && !(definition.targeting === "area" && definition.areaOrigin === "caster")) ||
        (definition.targeting === "area" &&
          (!validReach(definition.radius) || !["caster", "target"].includes(definition.areaOrigin))))) ||
      (definition.appliedEffect !== undefined && !validAppliedEffect(definition.appliedEffect)) ||
      (definition.spellBase !== undefined && (typeof definition.spellBase !== "string" ||
        !/^[a-z-]{1,40}$/.test(definition.spellBase) || !Number.isInteger(definition.spellLevel))) ||
      (definition.spellArea !== undefined && (!Number.isFinite(definition.spellArea) ||
        definition.spellArea < 1 || definition.spellArea > 120)) ||
      (definition.spellTargets !== undefined && !validReach(definition.spellTargets)) ||
      (definition.autoApplyEffect !== undefined && (definition.autoApplyEffect !== true || !definition.spellBase || !definition.appliedEffect)) ||
      (definition.animationClone !== undefined && (!["weapon", "ranged-weapon", "spell"].includes(definition.animationClone?.kind) ||
        typeof definition.animationClone.id !== "string" || !/^[a-z0-9_.-]{1,80}$/.test(definition.animationClone.id))) ||
      (definition.attackKind !== undefined && (!isWeapon(definition.attackKind) || definition.uses !== "none")) ||
      (definition.spellLevel !== undefined && (definition.kind !== "skill" || definition.uses !== "none" ||
        !Number.isInteger(definition.spellLevel) || definition.spellLevel < 0 || definition.spellLevel > 9))) return;
  if (definition.damageRows !== undefined
    ? !validCombatFormulas(definition, { matchWeapon: definition.uses !== "none" })
    : (definition.dice && !validDice(definition.dice)) || !DAMAGE_TYPES.includes(definition.damageType)) return;
  if (definition.uses === "none" &&
      ((definition.targeting === undefined && !validReach(definition.range)) ||
       (!definition.dice && !definition.damageRows?.length && !definition.saveAbility && !definition.appliedEffect && !definition.spellBase &&
        definition.kind !== "ability"))) return;
  const { name, uses, dice, saveAbility, damageType, damageRows, toHit, spellLevel, attackKind } = definition;
  const { targeting, range, radius, areaOrigin, appliedEffect, animationClone } = definition;
  const geometry = targeting === "melee" ? { meleeReach: range } :
    targeting === "area" ? { range: areaOrigin === "caster" ? radius : range, location: "area", radius, areaOrigin, hitDelay: 800 } :
    targeting === "projectile" ? { range, hitDelay: 800 } :
    uses === "weapon" ? { meleeReach: 1 } : { range: uses === "ranged-weapon" ? 30 : range, hitDelay: 800 };
  return {
    name, uses, dice, saveAbility, damageType, damageRows, toHit, spellLevel, attackKind, custom: true, key: "",
    appliedEffect, animationClone, ...geometry,
  };
}

export function diceGroups({ count, sides, groups, bonus = [] }) {
  return [...groups ?? [{ count, sides }], ...bonus.flatMap(diceGroups)];
}

export function damageModifier({ modifier = 0, bonus = [] }) {
  return modifier + bonus.reduce((sum, component) => sum + component.modifier, 0);
}

export function damageFromDice(formula, dice) {
  const { type, sides, modifier = 0, bonus } = formula;
  const groups = diceGroups(formula);
  const sum = dice.reduce((total, value) => total + value, 0);
  const result = { amount: Math.max(0, sum + modifier), type, dice, modifier,
    ...(formula.groups ? { groups } : { sides }) };
  if (!bonus?.length) return result;
  let offset = 0;
  const components = [{ ...formula, bonus: undefined }, ...bonus].map(component => {
    const count = diceGroups(component).reduce((total, group) => total + group.count, 0);
    const rolled = damageFromDice(component, dice.slice(offset, offset + count));
    offset += count;
    return rolled;
  });
  return { ...result, modifier: damageModifier(formula), components,
    amount: components.reduce((total, component) => total + component.amount, 0) };
}

export function rollAttackDamage(formula, random = Math.random) {
  const groups = diceGroups(formula);
  const dice = groups.flatMap(({ count, sides, factor = 1 }) =>
    Array.from({ length: count }, () => factor * (1 + Math.floor(random() * sides))));
  const sum = dice.reduce((total, value) => total + value, 0);
  return { ...damageFromDice(formula, dice),
    maxRoll: sum === groups.reduce((total, { count, sides, factor = 1 }) => total + count * (factor < 0 ? -1 : sides), 0) };
}
