import { DAMAGE_TYPES, evaluateDamageRows, mergeDamage } from "./combat-catalog.js?v=4.8.34";
import { RANGED_WEAPONS, WEAPONS } from "./skills.js?v=4.8.34";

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
export function definitionFormulas(definition) {
  return { damageRows: definition.damageRows ?? [], toHit: definition.toHit ?? "" };
}

export function weaponDefinition(config, kind, id) {
  const stock = kind === "weapon" ? WEAPONS : RANGED_WEAPONS;
  const candidate = config.catalog?.[id];
  const edited = candidate?.kind === kind ? candidate : undefined;
  if (!Object.hasOwn(stock, id)) return edited;
  const damage = kind === "weapon" ? MELEE_WEAPON_DAMAGE[id] : { count: 1, sides: 8, type: piercing };
  const modifier = kind === "ranged-weapon" ? "DEX" : damage.finesse ? "FINESSE" : "STR";
  const defaults = {
    kind, name: stock[id], animation: id, toHit: "+" + modifier + "+PROF",
    damageRows: [{ expression: damage.count + "d" + damage.sides + "+" + modifier, type: damage.type }],
    sound: "",
  };
  if (!edited) return defaults;
  return {
    ...defaults, ...edited,
    toHit: edited.toHit ?? defaults.toHit,
    damageRows: edited.damageRows == null || Array.isArray(edited.damageRows) && !edited.damageRows.length
      ? defaults.damageRows : edited.damageRows,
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
