import { HIDE_MONSTER_ROLLS, PLAYER_CHARACTER_MARKER } from "./rules.js?v=3.6.25";

export const MONSTER_ROLL = "chat.overhead.monster-roll.v1";
export const BLANK_ROLL_DURATION = 1400;
export const validRollTotal = value => Number.isSafeInteger(value) && Math.abs(value) <= 999999999;
export const hiddenRollText = totals => "Rolled " + totals.join(" · ");

export function hideMonsterRoll(metadata, token) {
  return metadata?.[HIDE_MONSTER_ROLLS] === true && !token?.metadata?.[PLAYER_CHARACTER_MARKER]?.id;
}

export function hiddenRollPacket(message, result) {
  if (result.rollPhase !== "resolved" || !Array.isArray(result.rolls)) return;
  const totals = result.rolls.map(({ total }) => total);
  if (!totals.length || totals.length > 20 || !totals.every(validRollTotal)) return;
  const { tokenId, roomId, rollId, appearance, standaloneSave, saveAbility, combatRoll } = message;
  return {
    tokenId, roomId, rollId, appearance, totals, standaloneSave, saveAbility,
    ...(combatRoll?.kind === "save" ? { saveCastId: combatRoll.id } : {}),
  };
}

export function publicDamage(damage) {
  if (!damage) return;
  const { amount, type, blocked, components } = damage;
  return { amount, type, ...(blocked ? { blocked: true } : {}),
    ...(components ? { components: components.map(publicDamage) } : {}) };
}

export function publicCombatRoll(entry) {
  const { hitBonus, damageFormula, damage, attackRoll, saveRoll, ...summary } = entry;
  return {
    ...summary, hiddenRoll: true, damagePending: Boolean(damageFormula && !damage),
    damage: publicDamage(damage),
    ...(attackRoll ? { attackRoll: { total: attackRoll.total } } : {}),
    ...(saveRoll ? { saveRoll: { ability: saveRoll.ability, total: saveRoll.total } } : {}),
  };
}
