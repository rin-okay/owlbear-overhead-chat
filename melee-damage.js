import { DAMAGE_TYPES, evaluateDamageRows, mergeDamage } from "./combat-catalog.js?v=4.2.10";
import { RANGED_WEAPONS, WEAPONS } from "./skills.js?v=4.2.10";

const bludgeoning = "bludgeoning";
const piercing = "piercing";
const slashing = "slashing";
const radiant = "radiant";
const improvisedSlash = { count: 1, sides: 4, type: slashing };
const improvisedBlunt = { count: 1, sides: 4, type: bludgeoning };
const longsword = { count: 1, sides: 8, type: slashing };

// Versatile weapons use their one-handed dice. Embers-only skins use the closest profile.
export const MELEE_WEAPON_DAMAGE = {
  generic_slash: improvisedSlash,
  bite: { count: 1, sides: 4, type: piercing },
  club: { count: 1, sides: 4, type: bludgeoning },
  dagger: { count: 1, sides: 4, type: piercing, finesse: true },
  falchion: longsword,
  generic_whirlwind: improvisedSlash,
  glaive: { count: 1, sides: 10, type: slashing },
  great_axe: { count: 1, sides: 12, type: slashing },
  great_club: { count: 1, sides: 8, type: bludgeoning },
  great_sword: { count: 2, sides: 6, type: slashing },
  halberd: { count: 1, sides: 10, type: slashing },
  hammer: { count: 1, sides: 4, type: bludgeoning },
  hand_axe: { count: 1, sides: 6, type: slashing },
  laser_sword: { ...longsword, type: radiant, finesse: true },
  mace: { count: 1, sides: 6, type: bludgeoning },
  maul: { count: 2, sides: 6, type: bludgeoning },
  quarterstaff: { count: 1, sides: 6, type: bludgeoning },
  rapier: { count: 1, sides: 8, type: piercing, finesse: true },
  scimitar: { count: 1, sides: 6, type: slashing, finesse: true },
  shortsword: { count: 1, sides: 6, type: piercing, finesse: true },
  spear: { count: 1, sides: 6, type: piercing },
  sword: longsword,
  warhammer: { count: 1, sides: 8, type: bludgeoning },
  wrench: improvisedBlunt,
};
function signed(value) {
  return value === 0 || value === undefined ? "" : value < 0 ? String(value) : "+" + value;
}

export function definitionFormulas(definition) {
  if (definition.damageRows !== undefined) return { damageRows: definition.damageRows, toHit: definition.toHit };
  const weapon = definition.kind === "weapon" || definition.kind === "ranged-weapon";
  const mod = weapon && definition.modifier !== "none" ? definition.modifier?.toUpperCase() : "";
  const dice = definition.dice;
  const damageRows = dice ? [{
    expression: dice.count + "d" + dice.sides + (mod ? "+" + mod : "") + (weapon ? signed(definition.damageBonus) : ""),
    type: !weapon && definition.uses && definition.uses !== "none" ? "" : definition.damageType,
  }] : [];
  return { damageRows, toHit: weapon ? String(definition.hitBonus ?? 0) : "" };
}

export function weaponDefinition(config, kind, id) {
  const stock = kind === "weapon" ? WEAPONS : RANGED_WEAPONS;
  const edited = config.catalog?.[id];
  if (edited?.kind === kind) return edited;
  if (!Object.hasOwn(stock, id)) return;
  const damage = kind === "weapon" ? MELEE_WEAPON_DAMAGE[id] : { count: 1, sides: 8, type: piercing };
  const modifier = kind === "ranged-weapon" ? "DEX" : damage.finesse ? "FINESSE" : "STR";
  return {
    kind, name: stock[id], animation: id, toHit: "+" + modifier + "+PROF",
    damageRows: [{ expression: damage.count + "d" + damage.sides + "+" + modifier, type: damage.type }],
    sound: "",
  };
}

export function attackDamageFormula(weapon, skill, token) {
  const base = weapon && evaluateDamageRows(definitionFormulas(weapon).damageRows, token);
  const extra = evaluateDamageRows(definitionFormulas(skill).damageRows, token, { weaponType: base?.type });
  return mergeDamage([base, extra]);
}

export function validMeleeDamage(damage) {
  return Number.isSafeInteger(damage?.amount) && damage.amount >= 0 &&
    damage.amount <= 5000 && DAMAGE_TYPES.includes(damage.type) && typeof damage.maxRoll === "boolean";
}
