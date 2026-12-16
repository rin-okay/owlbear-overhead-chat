import { HIDE_MONSTER_ROLLS, PLAYER_CHARACTER_MARKER } from "./rules.js?v=4.8.28";
import { concentrationBatchSize, parseDice, rollSpans } from "./dice.js?v=4.8.28";
import { isPhysicalDie, MAX_DICE_SHOWN } from "./dice-replay.js?v=4.8.28";
import { isCheck } from "./stats.js?v=4.8.28";

export const MONSTER_ROLL = "chat.overhead.monster-roll.v1";
export const BLANK_ROLL_DURATION = 1400;
export const validRollTotal = value => Number.isSafeInteger(value) && Math.abs(value) <= 999999999;
export const hiddenRollText = totals => "Rolled " + totals.join(" · ");

export function hideMonsterRoll(metadata, token) {
  const character = token?.metadata?.[PLAYER_CHARACTER_MARKER];
  return metadata?.[HIDE_MONSTER_ROLLS] === true && (!character?.id || character.kind === "npc");
}

function describeDice(terms) {
  const counts = new Map();
  for (const { sides, count } of terms) {
    if (!Number.isInteger(sides) || sides < 2 || sides > 1000 || !Number.isInteger(count) || count < 1) continue;
    counts.set(sides, (counts.get(sides) ?? 0) + count);
  }
  return [...counts].map(([sides, count]) => [sides, count]);
}

export function readDiceSizes(sizes) {
  if (!Array.isArray(sizes) || sizes.length > 999 || !sizes.every(entry =>
    Array.isArray(entry) && entry.length === 2 && Number.isInteger(entry[0]) && entry[0] >= 2 && entry[0] <= 1000 &&
    Number.isInteger(entry[1]) && entry[1] > 0 && entry[1] <= 2000)) return [];
  return sizes;
}

export function blankDiceLayout(sizes) {
  const dice = [];
  const extras = [];
  for (const [sides, count] of readDiceSizes(sizes)) {
    const percentile = sides === 100;
    const perDie = percentile ? 2 : 1;
    const shown = percentile || isPhysicalDie(sides) ? Math.min(count, Math.floor((MAX_DICE_SHOWN - dice.length) / perDie)) : 0;
    for (let index = 0; index < shown; index++) {
      // Percentile dice normally use two d10s. Both are plain d10 geometry here.
      if (percentile) dice.push({ sides: 10, kept: true }, { sides: 10, kept: true });
      else dice.push({ sides, kept: true });
    }
    if (shown < count) extras.push([sides, count - shown]);
  }
  return { dice, extras };
}

export function hiddenRollPacket(message, result) {
  if (result.rollPhase !== "resolved" || !Array.isArray(result.rolls)) return;
  const totals = result.rolls.map(({ total }) => total);
  if (!totals.length || totals.length > 20 || !totals.every(validRollTotal)) return;
  const { tokenId, roomId, rollId, appearance, standaloneSave, saveAbility, abilityCheck, combatRoll } = message;
  const critical = combatRoll?.kind === "damage" && combatRoll.mode === "critical";
  const concentrationCount = concentrationBatchSize(combatRoll);
  const diceSizes = describeDice(rollSpans(message.text, concentrationCount).flatMap(({ notation }) => parseDice(notation, critical)));
  return {
    tokenId, roomId, rollId, appearance, totals, diceSizes, standaloneSave, saveAbility,
    ...(typeof message.offerId === "string" ? { offerId: message.offerId } : {}),
    ...(isCheck(abilityCheck) ? { abilityCheck } : {}),
    ...(["save", "concentration"].includes(combatRoll?.kind) ? { saveCastId: combatRoll.id } : {}),
    ...(combatRoll?.kind === "concentration" ? {
      concentration: true,
      ...(Number.isInteger(combatRoll.concentrationIndex) ? { concentrationIndex: combatRoll.concentrationIndex } : {}),
      ...(concentrationCount > 1 ? { concentrationCount } : {}),
    } : {}),
  };
}

function damageDice(damage) {
  if (!damage || damage.blocked) return [];
  if (damage.components?.length) return damage.components.flatMap(damageDice);
  return damage.groups ?? [{ sides: damage.sides, count: damage.dice?.length }];
}

export function publicDamage(damage) {
  if (!damage) return;
  const { amount, type, blocked, components, critical } = damage;
  return { amount, type, ...(blocked ? { blocked: true } : {}),
    ...(critical ? { critical: true } : {}),
    ...(components ? { components: components.map(publicDamage) } : {}) };
}

export function publicCombatRoll(entry) {
  const { hitBonus, attackAbility, damageFormula, damage, attackRoll, saveRoll, ...summary } = entry;
  return {
    ...summary, hiddenRoll: true, damagePending: Boolean(damageFormula && !damage),
    damage: publicDamage(damage),
    ...(damage && !damage.blocked && !entry.resolution ? { diceSizes: describeDice(damageDice(damage)) } : {}),
    ...(attackRoll ? { attackRoll: { total: attackRoll.total } } : {}),
    ...(saveRoll ? { saveRoll: { ability: saveRoll.ability, total: saveRoll.total } } : {}),
  };
}
