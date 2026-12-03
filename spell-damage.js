import { DAMAGE_TYPES, rollAttackDamage } from "./combat-catalog.js?v=3.6.28";
import { applyConditionDamage } from "./conditions.js?v=3.6.28";
import { readTokenStats } from "./stats.js?v=3.6.25";

export const MAGIC_MISSILE_INTERVAL = 200;
export const MAGIC_MISSILE_MAX_LEVEL = 9;
export const BLOCKED_MAGIC_MISSILE = { amount: 0, type: "force", maxRoll: false, blocked: true };

export function eldritchBeamCount(token) {
  const { level } = readTokenStats(token).details;
  return 1 + Number(level >= 5) + Number(level >= 11) + Number(level >= 17);
}

export function rollMagicMissileDart(random = Math.random) {
  const amount = 2 + Math.floor(random() * 4);
  return { amount, type: "force", maxRoll: amount === 5, dice: [amount - 1], sides: 4, modifier: 1 };
}

export function rollAdjustedMagicMissile(effect, random = Math.random) {
  if (!effect.flat && !effect.dice.length && !effect.typed?.length) return rollMagicMissileDart(random);
  return { ...rollAttackDamage(applyConditionDamage({ count: 1, sides: 4, type: "force", modifier: 1 }, effect), random),
    conditionAdjusted: true };
}

export function validMagicMissileDamage(damage) {
  if (damage?.blocked === true) {
    return damage.amount === 0 && damage.type === "force" && damage.maxRoll === false;
  }
  if (damage?.conditionAdjusted === true) return DAMAGE_TYPES.includes(damage.type) && Number.isSafeInteger(damage.amount) &&
    damage.amount >= 0 && damage.amount <= 5000 && typeof damage.maxRoll === "boolean";
  return validSpellDamage(damage) && damage.type === "force" && damage.amount >= 2 && damage.amount <= 5;
}

export function spellDamageFormula(skill, token, spellLevel = skill.spellLevel) {
  if (!skill.damage) return;
  const { dice, sides, type } = skill.damage;
  const { level } = readTokenStats(token).details;
  const extra = skill.spellLevel === 0
    ? Number(level >= 5) + Number(level >= 11) + Number(level >= 17)
    : spellLevel - skill.spellLevel;
  return { count: dice + extra, sides, type, modifier: 0 };
}

export function rollSpellDamage({ count, sides, type }, random = Math.random) {
  const dice = Array.from({ length: count }, () => 1 + Math.floor(random() * sides));
  const amount = dice.reduce((sum, value) => sum + value, 0);
  return { amount, type, maxRoll: amount === count * sides, dice, sides };
}

export function validSpellDamage(damage) {
  const max = damage?.type === "force" ? 40 : damage?.type === "thunder" ? 80 : damage?.type === "fire" ? 84 : 0;
  return Number.isInteger(damage?.amount) && damage.amount >= 1 && damage.amount <= max &&
    typeof damage.maxRoll === "boolean";
}
