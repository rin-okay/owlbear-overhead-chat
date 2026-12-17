import { readShieldArmorBonus } from "./shield.js?v=4.9.11";
import { adjustmentFormula } from "./gm-combat-commands.js?v=4.9.11";
import { acceptGameplayCast, gameplayConnections, gameplayEnvelope } from "./gameplay.js?v=4.9.11";
import { GENERIC_ID } from "./generic-actions.js?v=4.9.11";
import { normalizeAppearance } from "./appearance.js?v=4.9.11";
import { parseDice, scoreDice } from "./dice.js?v=4.9.11";
import { CUSTOM_ID, DAMAGE_TYPES, damageComponents, damageFromDice, damageModifier, diceGroups, rollAttackDamage, validAppliedEffect } from "./combat-catalog.js?v=4.9.11";
import { activeConditions, attackBlockingCondition, CONDITION_MODES, conditionAdjustment, conditionRollModifierText, d20Notation, effectiveConditions } from "./conditions.js?v=4.9.11";
import { MAX_CAST_LEVEL, SKILLS, skillConnections } from "./skills.js?v=4.9.11";
import { publicCombatRoll, publicDamage, validRollTotal } from "./monster-rolls.js?v=4.9.11";
import { HIDE_MONSTER_ROLLS, hitConfirmMode, isPublicToken, ROLL_DAMAGE_FROM_COMBAT_LOG, roomToggle } from "./rules.js?v=4.9.11";
import { ABILITIES, armorClassTotal, readTokenStats } from "./stats.js?v=4.9.11";
import { savingThrowNotation } from "./saving-throws.js?v=4.9.11";

import { setupRollInbox } from "./roll-inbox.js?v=4.9.11";

export const COMBAT_POPOVER = "chat.overhead.combat-log.v1";
const COMBAT_EVENT = "chat.overhead.combat-event.v1";
const LOG_LIMIT = 100;
const ROLL_TIMEOUT = 70_000;
const conditionCriticalNote = ": critical damage if the attack hits";
const HISTORY_LIMIT = 20;
export const COMBAT_HISTORY_SCENE = "chat.overhead.combat-history-scene.v1";
export const COMBAT_HISTORY_CLEAR = "chat.overhead.combat-history-clear.v1";
const historyKey = obr => JSON.stringify(["chat.overhead.combat-history.v1", obr.room.id, obr.player.id]);
const combatId = (value) => typeof value === "string" && /^[0-9a-f-]{36}$/i.test(value);
const name = (value) => String(value || "unnamed token").slice(0, 80);

export function combatHitEffectReady(entry, rollFromLog) {
  return !entry.resolution && !entry.damage?.blocked && (!entry.appliedEffect?.logOnly || rollFromLog);
}

export const needsHitConfirmation = entry => entry.hitConfirm === "always" || entry.hitConfirm === "automatic";
export const attackMissedOnMap = entry => entry.attack && entry.hits?.length === 0 && !entry.untargeted;
const combatMissed = entry => attackMissedOnMap(entry) || entry.hitConfirmed === false ||
  Boolean(entry.defense && entry.defense !== "hit");
export const combatOutcomesReady = entry => !combatMissed(entry) &&
  (!needsHitConfirmation(entry) || entry.hitConfirmed === true);
const attackRollAvailable = entry => entry && !entry.resolution && !combatMissed(entry) && !entry.attackRoll &&
  Number.isSafeInteger(entry.hitBonus) && Math.abs(entry.hitBonus) <= 10000;
export const canRollCombatAttack = (entry, rollFromLog) =>
  attackRollAvailable(entry) && (rollFromLog || needsHitConfirmation(entry));

export function damageChoiceForSave(entry, total) {
  if (!entry.resolution && entry.adjustment !== "healing" && entry.saveAbility &&
      Number.isSafeInteger(total) && Number.isSafeInteger(entry.saveDC)) {
    return total >= entry.saveDC ? "half" : "full";
  }
}

export function mayReadTargetAC(role, playerId, target, hideMonsterRolls) {
  return role === "GM" || role === "PLAYER" && (!hideMonsterRolls || target?.createdUserId === playerId);
}

export function attackOutcomeText(entry, armorClass) {
  const { attackRoll, defense, hitConfirmed } = entry;
  const ac = Number.isSafeInteger(armorClass) && armorClass >= 0 ? armorClass : undefined;
  let result = "";
  if (defense === "blocked") result = "Blocked";
  else if (defense === "dodged") result = "Dodged";
  else if (defense === "miss" || hitConfirmed === false) result = "Miss";
  else if (defense === "hit" || entry.resolution === "automatic" ||
      entry.hitConfirm === "automatic" && hitConfirmed === true) result = "Hit";
  else if (ac !== undefined && Number.isSafeInteger(attackRoll?.total)) {
    result = attackRoll.total >= ac ? "Hit" : "Miss";
  }
  return result && ac !== undefined ? result + " vs. AC " + ac : result;
}

function shareTargetAC(attackRoll, hideArmor) {
  if (!attackRoll || !hideArmor) return attackRoll;
  const { targetAC, targetACBreakdown, ...visible } = attackRoll;
  return visible;
}

const multipleDarts = count => Number.isInteger(count) && count > 1 && count <= MAX_CAST_LEVEL + 2;

export function concentrationSaveCount(hit) {
  if (hit?.concentration !== true) return 0;
  return multipleDarts(hit.concentrationCount) ? hit.concentrationCount : 1;
}

export function concentrationSaveDC(damage, count = 1, index) {
  if (!Number.isSafeInteger(damage?.amount) || damage.amount <= 0 || damage.blocked) return;
  if (count === 1) return Math.max(10, Math.floor(damage.amount / 2));
  if (damage.amount < 22) return 10;
  // A single die and equal flat modifier per dart can be read back from a combined roll.
  const { dice, modifier } = damage;
  if (Number.isInteger(index) && !damage.components && dice?.length === count && Number.isInteger(modifier) &&
      modifier % count === 0) return Math.max(10, Math.floor((dice[index] + modifier / count) / 2));
}

function validConcentrationIndex(count, index) {
  return count === 1 ? index === undefined : Number.isInteger(index) && index >= 0 && index < count;
}

function validConcentrationBatch(count, totals) {
  return count > 1 && Array.isArray(totals) && totals.length === count && totals.every(validRollTotal);
}

export async function requestAttackControl(obr, entry, action) {
  await obr.broadcast.sendMessage(COMBAT_EVENT, {
    type: "attack-control-request", id: entry.id.split(".")[0], action, rollId: entry.attackRollId ?? null,
  }, { destination: "ALL" });
}

export function collapsedCombatIds(entries, mode) {
  const collapsed = mode === "on" ? entries : mode === "old" ? entries.slice(0, -2) : [];
  return new Set(collapsed.map(({ id }) => id));
}

export async function openCombatChannel(obr) {
  const connectionId = await obr.player.getConnectionId();
  return new BroadcastChannel(JSON.stringify([COMBAT_POPOVER, obr.room.id, connectionId]));
}

function combatPopoverKey(obr) {
  return JSON.stringify([COMBAT_POPOVER, obr.room.id, obr.player.id, "open"]);
}

let combatPopoverOpen = false;

function isCombatLogOpen(obr) {
  try { return sessionStorage.getItem(combatPopoverKey(obr)) === "1"; }
  catch { return combatPopoverOpen; }
}

export function observeCombatLogPopover(obr, onChange) {
  const key = combatPopoverKey(obr);
  const refresh = () => onChange(isCombatLogOpen(obr));
  window.addEventListener("storage", event => {
    if (event.storageArea === sessionStorage && (event.key === key || event.key === null)) refresh();
  });
  refresh();
  return refresh;
}

function setCombatLogOpen(obr, open) {
  combatPopoverOpen = open;
  try {
    if (open) sessionStorage.setItem(combatPopoverKey(obr), "1");
    else sessionStorage.removeItem(combatPopoverKey(obr));
  } catch {}
}

export function resetCombatLogPopover(obr) {
  setCombatLogOpen(obr, false);
}

export async function closeCombatLog(obr) {
  setCombatLogOpen(obr, false);
  try {
    await obr.popover.close(COMBAT_POPOVER);
  } catch (error) {
    setCombatLogOpen(obr, true);
    throw error;
  }
}

export async function toggleCombatLog(obr, open = () => openCombatLog(obr)) {
  if (isCombatLogOpen(obr)) return closeCombatLog(obr);
  return open();
}

export async function openCombatLog(obr) {
  const [width, height] = await Promise.all([obr.viewport.getWidth(), obr.viewport.getHeight()]);
  await obr.popover.open({
    id: COMBAT_POPOVER,
    url: new URL("./index.html?v=4.9.11&combat-log=1", import.meta.url).href,
    width: Math.max(1, Math.min(380, width - 24)), height: Math.max(1, Math.min(340, height - 64)),
    anchorReference: "POSITION",
    anchorOrigin: { horizontal: "LEFT", vertical: "TOP" },
    anchorPosition: { left: width - 14, top: height - 14 },
    transformOrigin: { horizontal: "RIGHT", vertical: "BOTTOM" },
    disableClickAway: true,
  });
  setCombatLogOpen(obr, true);
}

export function combatDamage(rolls) {
  if (!rolls?.length) return;
  const first = rolls[0];
  if (first.blocked) return { amount: 0, type: first.type, blocked: true };
  const components = new Map();
  if (rolls.some(roll => roll.components)) {
    for (const roll of rolls) {
      for (const component of roll.components ?? [roll]) {
        const group = components.get(component.type) ?? [];
        group.push(component);
        components.set(component.type, group);
      }
    }
  }
  return {
    ...(components.size ? { components: [...components.values()].map(combatDamage) } : {}),
    amount: rolls.reduce((sum, roll) => sum + roll.amount, 0),
    type: first.type,
    dice: rolls.flatMap((roll) => roll.dice ?? []),
    sides: first.sides,
    groups: rolls.length > 1 && rolls.some(roll => roll.groups) ? rolls.flatMap(roll =>
      roll.groups ?? [{ count: roll.dice.length, sides: roll.sides }]) : first.groups,
    modifier: rolls.reduce((sum, roll) => sum + (roll.modifier ?? 0), 0),
  };
}

export function formatCombatDamage(damage) {
  return combatDamageParts(damage).map(part => typeof part === "string" ? part : part.text).join("");
}

export function combatDamageParts(damage) {
  if (damage.blocked) return ["blocked by shield · 0 " + damage.type + " damage"];
  if (damage.components) return damage.components.flatMap((part, index) =>
    [...(index ? ["\n"] : []), ...combatDamageParts(part)]);
  const { amount, dice, modifier = 0, type } = damage;
  const total = amount + " " + type;
  if (!dice?.length) return [total];
  const formula = { ...damage, count: dice.length };
  const notation = damageNotation(formula);
  const sizes = diceGroups(formula).flatMap(({ count, sides }) => Array(count).fill(sides));
  const face = (value, index, text) => ({ text, value, sides: sizes[index] });
  const parts = [notation + " = "];
  if (!damage.halved && dice.length === 1 && !modifier && dice[0] === amount) {
    parts.push(face(amount, 0, String(amount)), " " + type);
    return parts;
  }
  for (const [index, value] of dice.entries()) {
    if (index) parts.push(value < 0 ? " - " : " + ");
    else if (value < 0) parts.push("-");
    parts.push(face(value, index, String(Math.abs(value))));
  }
  if (modifier) parts.push((modifier < 0 ? " - " : " + ") + Math.abs(modifier));
  const rolled = dice.reduce((sum, die) => sum + die, modifier);
  parts.push(damage.halved ? " = " + Math.max(0, rolled) + " ÷ 2 → " + total
    : (rolled < 0 ? " → " : " = ") + total);
  return parts;
}

export function damageNotation(formula, spaced = false) {
  const plus = spaced ? " + " : "+";
  const minus = spaced ? " - " : "-";
  const modifier = damageModifier(formula);
  const dice = diceGroups(formula).map(({ count, sides, factor = 1 }, index) =>
    (factor < 0 ? (index ? minus : "-") : index ? plus : "") + count + "d" + sides).join("");
  if (!dice) return String(modifier);
  return dice + (modifier ? (modifier < 0 ? minus : plus) + Math.abs(modifier) : "");
}

export function damageFormulaForRoll(entry, mode) {
  const formula = entry?.damageFormula;
  if (mode === "normal") return formula;
  if (mode !== "critical" || !formula || !hasCriticalDamage(entry.attackRoll)) return;
  const [base, ...bonus] = damageComponents(formula).map(component => ({
    type: component.type, modifier: component.modifier ?? 0,
    groups: diceGroups(component).map(group => ({ ...group, count: group.count * 2 })),
  }));
  return bonus.length ? { ...base, bonus } : base;
}

export function damageRollPreview(entry, mode) {
  const notation = damageComponents(damageFormulaForRoll(entry, mode))
    .map(formula => damageNotation(formula, true) + " " + formula.type).join(" + ");
  const modifiers = entry.damageFormula?.conditionModifiers;
  const effects = Array.isArray(modifiers) ? modifiers.slice(0, 8).flatMap(modifier =>
    typeof modifier?.name === "string" && Number.isInteger(modifier.flat) && Array.isArray(modifier.dice)
      ? [modifier.name + ": " + conditionRollModifierText(modifier, mode === "critical") +
        (modifier.type ? " " + modifier.type : "")] : []) : [];
  if (mode === "critical" && entry.attackRoll?.criticalOnHit && Array.isArray(entry.attackRoll.effects)) {
    effects.push(...entry.attackRoll.effects.filter(note => typeof note === "string" && note.endsWith(conditionCriticalNote)));
  }
  return { notation, effects };
}

export function attackD20Face(roll) {
  if (typeof roll?.notation !== "string" || !Array.isArray(roll.breakdown)) return;
  let terms;
  try { terms = parseDice(roll.notation); } catch { return; }
  const [{ sides, count, factor, filter, filterCount }] = terms;
  const single = count === 1 && !filter;
  const paired = count === 2 && filterCount === 1 && (filter === "kh" || filter === "kl");
  if (sides !== 20 || factor !== 1 || !single && !paired) return;
  if (roll.breakdown.length !== terms.reduce((length, term) => length + (term.count ?? 1), 0)) return;

  const attackDice = roll.breakdown.slice(0, count);
  const faces = attackDice.map(value => typeof value === "string" && /^~[1-9]\d?$/.test(value)
    ? Number(value.slice(1)) : value);
  if (!faces.every(face => Number.isInteger(face) && face >= 1 && face <= 20)) return;
  const kept = attackDice.filter(Number.isInteger);
  const expected = filter === "kl" ? Math.min(...faces) : Math.max(...faces);
  if (kept.length === 1 && kept[0] === expected) return kept[0];
}

export function isCriticalAttack(roll) {
  return attackD20Face(roll) === 20;
}

export function hasCriticalDamage(roll) {
  return isCriticalAttack(roll) || roll?.criticalOnHit === true;
}

export function damageFromRoll(formula, roll) {
  if (roll?.notation !== damageNotation(formula) || !Array.isArray(roll.breakdown)) return;
  const modifier = damageModifier(formula);
  let count = 0;
  for (const group of diceGroups(formula)) {
    for (let i = 0; i < group.count; i++) {
      const die = roll.breakdown[count++];
      if (!Number.isInteger(die) || die * (group.factor ?? 1) < 1 || die * (group.factor ?? 1) > group.sides) return;
    }
  }
  const dice = roll.breakdown.slice(0, count);
  if (roll.breakdown.length !== count + Number(modifier !== 0) ||
      (modifier !== 0 && roll.breakdown[count] !== modifier) ||
      dice.reduce((sum, die) => sum + die, modifier) !== roll.total) return;
  return damageFromDice(formula, dice);
}

export function validSavingThrowResult(expectedNotation, roll) {
  if (!expectedNotation || roll?.notation !== expectedNotation || !Number.isInteger(roll.total)) return false;
  const [minimum, maximum] = parseDice(expectedNotation).reduce(([low, high], term) => {
    if (term.constant !== undefined) return [low + term.constant, high + term.constant];
    const count = term.filter ? term.filterCount : term.count;
    return term.factor < 0 ? [low - count * term.sides, high - count] : [low + count, high + count * term.sides];
  }, [0, 0]);
  return roll.total >= minimum && roll.total <= maximum;
}

export function attackCheck(hitBonus, token, mode = "normal", { target, withinFiveFeet, ability } = {}) {
  const conditions = effectiveConditions(token);
  const adjustment = conditionAdjustment(token, "attack");
  const modifiers = new Map(adjustment.modifiers?.map(modifier => [modifier.instance, conditionRollModifierText(modifier)]));
  const modes = new Set(conditions.map(({ definition }) => definition.attack.mode));
  const sources = [];
  const effects = conditions.flatMap(({ instance, definition: { name, attack } }) => {
    const modifier = modifiers.get(instance);
    const parts = [attack.mode === "normal" ? "" : attack.mode, modifier].filter(Boolean);
    if (attack.mode !== "normal") sources.push({ kind: attack.mode, name });
    if (modifier) sources.push({ kind: "modifier", name: name + " (" + modifier + ")" });
    return parts.length ? [name + ": " + parts.join(", ")] : [];
  });
  for (const { definition } of conditions) {
    if (definition.strengthAttack && ability === "str") {
      modes.add("advantage");
      effects.push(definition.name + ": advantage on Strength attacks");
      sources.push({ kind: "advantage", name: definition.name });
    }
  }
  let criticalOnHit = false;
  for (const { definition } of effectiveConditions(target)) {
    const { incomingAttack, criticalNear, name } = definition;
    const incoming = incomingAttack === "prone" && withinFiveFeet !== undefined
      ? withinFiveFeet ? "advantage" : "disadvantage" : incomingAttack;
    if (incoming === "advantage" || incoming === "disadvantage") {
      modes.add(incoming);
      effects.push(name + " (target): " + incoming);
      sources.push({ kind: incoming, name: name + " (target)" });
    }
    if (withinFiveFeet && criticalNear) {
      criticalOnHit = true;
      effects.push(name + " (target)" + conditionCriticalNote);
    }
  }
  const advantage = modes.has("advantage"), disadvantage = modes.has("disadvantage");
  adjustment.mode = advantage === disadvantage ? "normal" : advantage ? "advantage" : "disadvantage";
  if (mode === "advantage" || mode === "disadvantage") {
    adjustment.mode = mode;
    effects.unshift("Roll override: " + mode);
  }
  return { notation: d20Notation(hitBonus, adjustment), effects, sources, ...(criticalOnHit ? { criticalOnHit } : {}) };
}

export function attackPreviewText({ notation, sources }) {
  return [notation, ...["disadvantage", "advantage", "modifier"].flatMap(kind =>
    sources.filter(source => source.kind === kind).map(({ name }) => kind[0].toUpperCase() + kind.slice(1) + ": " + name))]
    .join("\n");
}

export async function prepareCombatAttack(obr, entry, token, mode) {
  const blocked = attackBlockingCondition(token);
  if (blocked) throw Error(blocked + " prevents this token from attacking.");
  return attackCheck(entry.hitBonus, token, mode, await attackTargetContext(obr, entry, token));
}

export async function attackTargetContext(obr, entry, token, target) {
  const ability = entry.attackAbility;
  const targetId = entry.hits?.length === 1 ? entry.hits[0].id : !entry.hits?.length ? entry.selected?.id : undefined;
  if (!targetId) return { ability };
  target ??= (await obr.scene.items.getItems([targetId]))[0];
  if (!target) return { ability };
  const needsDistance = activeConditions(target).some(({ definition }) =>
    definition.incomingAttack === "prone" || definition.criticalNear);
  if (!needsDistance) return { target, ability };
  const grid = obr.scene.grid;
  if (!grid?.getDistance || !grid.getScale || !obr.scene.items.getItemBounds) return { target, ability };
  const [from, to, scale] = await Promise.all([
    obr.scene.items.getItemBounds([token.id]), obr.scene.items.getItemBounds([target.id]), grid.getScale(),
  ]);
  if (![from?.center?.x, from?.center?.y, to?.center?.x, to?.center?.y].every(Number.isFinite)) return { target, ability };
  const cells = await grid.getDistance(from.center, to.center);
  const multiplier = scale?.parsed?.multiplier;
  const unit = scale?.parsed?.unit?.toLowerCase();
  const feetPerCell = Number.isFinite(multiplier) && multiplier > 0
    ? unit === "m" ? multiplier / 0.3048 : ["ft", "feet", "'"].includes(unit) ? multiplier : 5
    : 5;
  return { target, ability, ...(Number.isFinite(cells) ? { withinFiveFeet: cells * feetPerCell <= 5 + 1e-7 } : {}) };
}

export function armorOutcome(total, { armorClass }, bonus = 0) {
  const effectiveAC = armorClassTotal({ ...armorClass, effects: bonus });
  if (total >= effectiveAC) return "hit";
  if (total < 10) return "miss";
  return total <= effectiveAC - armorClass.dex ? "blocked" : "dodged";
}

export async function resolveAutomaticCombat(obr, {
  target, hitBonus, compareArmor, damageFormula, sharedDamage, shieldBonus,
}, random = Math.random) {
  const roll = notation => ({ notation, ...scoreDice(parseDice(notation), sides => 1 + Math.floor(random() * sides)) });
  let attackRoll;
  if (Number.isSafeInteger(hitBonus) && Math.abs(hitBonus) <= 10000) {
    attackRoll = { ...roll(d20Notation(hitBonus, { mode: "normal", flat: 0, dice: [] })), effects: [] };
  }
  let defense = "hit";
  if (target && compareArmor && attackRoll) {
    const stats = readTokenStats(target);
    const bonus = shieldBonus ?? await readShieldArmorBonus(obr, target.id);
    attackRoll.targetACBreakdown = { ...stats.armorClass, effects: bonus };
    attackRoll.targetAC = armorClassTotal(attackRoll.targetACBreakdown);
    defense = armorOutcome(attackRoll.total, stats, bonus);
  }
  if (defense !== "hit") return { attackRoll, defense };
  const critical = isCriticalAttack(attackRoll);
  let damage = sharedDamage?.roll;
  if (!damage) {
    const formula = await damageFormula?.();
    if (!formula) return { attackRoll, defense };
    damage = rollAttackDamage(critical ? damageFormulaForRoll({ damageFormula: formula, attackRoll }, "critical") : formula, random);
    if (sharedDamage) sharedDamage.roll = damage;
  }
  return { attackRoll, defense, damage: { ...damage, ...(critical ? { critical: true } : {}) } };
}

export function setupCombatLog(obr, waitForRollReveal = async () => {}, playHiddenRoll = async () => {}) {
  let log = new Map();
  const damageClaims = new Map();
  const attackClaims = new Map();
  const attackReveals = new Map();
  const automaticReveals = new Map();
  let channel;
  let sceneVersion = 0;
  let historyScene;
  let observedClear;
  let historyRole;
  let historyGeneration = 0;
  let incoming = Promise.resolve();
  const liveInboxEntries = new Set();
  const inbox = setupRollInbox(obr, { outcomesReady: combatOutcomesReady, hasCriticalDamage,
    canRollAttack: canRollCombatAttack, concentrationCount: concentrationSaveCount });
  const publish = () => {
    const entries = [...log.values()];
    for (const id of liveInboxEntries) if (!log.has(id)) liveInboxEntries.delete(id);
    inbox.update(entries.filter(entry => liveInboxEntries.has(entry.id)));
    channel?.postMessage({ type: "entries", entries });
  };

  function readHistory(raw) {
    try {
      const records = JSON.parse(raw === undefined ? localStorage.getItem(historyKey(obr)) : raw);
      return Array.isArray(records) ? records.slice(-HISTORY_LIMIT).filter(({ scene, entry } = {}) =>
        combatId(scene) && typeof entry?.id === "string" && entry.id.length <= 256 &&
        (Array.isArray(entry.hits) || entry.saveRoll && typeof entry.saveRoll.ability === "string")) : [];
    } catch { return []; }
  }

  function remember(entries, add = false) {
    if (!historyScene || !entries.length) return;
    const key = historyKey(obr);
    let raw;
    try { raw = localStorage.getItem(key); } catch { return; }
    const records = readHistory(raw);
    let changed = false;
    for (let entry of entries) {
      const rolled = automaticReveals.get(entry.id.split(".")[0]);
      if (rolled && entry.damagePending) entry = { ...entry, damagePending: false, damage: rolled };
      const index = records.findIndex(record => record.scene === historyScene && record.entry.id === entry.id);
      const record = { scene: historyScene, entry };
      if (index >= 0) records[index] = record;
      else if (add) records.push(record);
      else continue;
      changed = true;
    }
    if (!changed) return;
    const next = JSON.stringify(records.slice(-HISTORY_LIMIT));
    if (next === raw) return;
    try { localStorage.setItem(key, next); } catch {}
  }

  function resetLiveHistory() {
    sceneVersion++;
    historyGeneration++;
    historyScene = undefined;
    log.clear();
    liveInboxEntries.clear();
    inbox.reset();
    damageClaims.clear();
    attackClaims.clear();
    attackReveals.clear();
    automaticReveals.clear();
    publish();
  }

  function observeHistoryClear(metadata, initial = false) {
    const current = metadata[COMBAT_HISTORY_SCENE];
    const cleared = metadata[COMBAT_HISTORY_CLEAR];
    if (!combatId(current) || !combatId(cleared) || current === cleared || current === observedClear) return;
    observedClear = current;

    const saved = readHistory();
    const kept = saved.filter(record => record.scene !== cleared);
    if (kept.length !== saved.length) {
      try { localStorage.setItem(historyKey(obr), JSON.stringify(kept)); } catch {}
    }
    if (!initial) resetLiveHistory();
  }

  async function loadHistory() {
    const generation = ++historyGeneration;
    const current = () => generation === historyGeneration;
    if (!obr.scene.getMetadata || !await obr.scene.isReady?.()) return;
    const role = await obr.player.getRole();
    if (!current()) return;
    historyRole = role;
    const metadata = await obr.scene.getMetadata();
    if (!current()) return;
    observeHistoryClear(metadata, true);
    if (role !== "GM") return;
    let id = metadata[COMBAT_HISTORY_SCENE];
    if (!combatId(id)) {
      const { self, gm } = await skillConnections(obr);
      if (!current() || gm?.connectionId !== self.connectionId || !obr.scene.setMetadata) return;
      id = (await obr.scene.getMetadata())[COMBAT_HISTORY_SCENE];
      if (!current()) return;
      if (!combatId(id)) {
        await obr.scene.setMetadata({ [COMBAT_HISTORY_SCENE]: crypto.randomUUID() });
        id = (await obr.scene.getMetadata())[COMBAT_HISTORY_SCENE];
      }
    }
    if (!current() || !combatId(id) || historyScene === id) return;
    historyScene = id;
    const live = [...log.values()];
    const recovered = readHistory().filter(record => record.scene === id).map(({ entry }) => [entry.id, entry]);
    log = new Map([...new Map([...recovered, ...log])].slice(-LOG_LIMIT));
    remember(live.slice(-HISTORY_LIMIT), true);
    publish();
  }

  function receive(entry) {
    if (log.has(entry.id)) return;
    entry = { ...entry, receivedAt: Date.now() };
    const siblings = entriesForCast(entry.id.split(".")[0]);
    if ((entry.damageFormula || entry.damagePending) && !entry.damage) {
      const previous = siblings.find(({ damage }) => damage);
      if (previous) entry = { ...entry, damage: previous.damage, damagePending: false };
    }
    const rolled = siblings.find(({ attackRoll }) => attackRoll);
    if (rolled) entry = { ...entry, attackRoll: rolled.attackRoll, attackRollId: rolled.attackRollId,
      hitConfirmed: rolled.hitConfirmed };
    log.set(entry.id, entry);
    liveInboxEntries.add(entry.id);
    if (log.size > LOG_LIMIT) {
      const oldest = log.keys().next().value;
      log.delete(oldest);
      const cast = oldest.split(".")[0];
      if (!entriesForCast(cast).length) {
        damageClaims.delete(cast);
        attackClaims.delete(cast);
        automaticReveals.delete(cast);
      }
    }
    remember([entry], true);
    publish();
  }

  function entriesForCast(id) {
    return [...log.values()].filter((entry) => entry.id.split(".")[0] === id);
  }

  function receivePublicEntry(entry) {
    if (log.has(entry.id)) return;
    if (entry.resolution || !entry.hiddenRoll || !entry.damage || entry.damage.blocked) return receive(entry);
    const id = entry.id.split(".")[0];
    const alreadyRevealing = automaticReveals.has(id);
    automaticReveals.set(id, entry.damage);
    receive({ ...entry, damage: undefined, damagePending: true });
    if (alreadyRevealing) return;
    const version = sceneVersion;
    void Promise.resolve(playHiddenRoll(entry)).catch(console.error).then(() => {
      if (version === sceneVersion) receiveResult({ id, damage: entry.damage });
    });
  }

  function receiveResult({ id, casterId, damage, save, attackRoll, hitConfirmed, chatId, attackControl, rollId }) {
    const changed = [];
    for (const original of entriesForCast(id)) {
      let entry = original;
      if (damage && (entry.damageFormula || entry.damagePending) && !entry.damage) {
        entry = { ...entry, damage, damagePending: false };
      }
      if (save?.concentration) {
        const count = concentrationSaveCount(entry.hits.find(hit => hit.id === save.tokenId));
        if (validConcentrationBatch(count, save.totals)) {
          entry = { ...entry, concentrationSaves: { ...entry.concentrationSaves, [save.tokenId]: save.totals } };
        } else if (save.totals === undefined && validConcentrationIndex(count, save.concentrationIndex)) {
          let total = save.total;
          if (count > 1) {
            const previous = entry.concentrationSaves?.[save.tokenId];
            total = Array.from({ length: count }, (_, index) =>
              index === save.concentrationIndex ? save.total : previous?.[index] ?? null);
          }
          entry = { ...entry, concentrationSaves: { ...entry.concentrationSaves, [save.tokenId]: total } };
        }
      } else if (save && entry.saveAbility && entry.hits.some(hit => hit.id === save.tokenId)) {
        entry = { ...entry, saves: { ...entry.saves, [save.tokenId]: save.total } };
      }
      if (attackRoll && !entry.attackRoll && (entry.hiddenRoll || Number.isSafeInteger(entry.hitBonus)) &&
          (casterId === undefined || casterId === entry.casterId)) {
        entry = { ...entry, attackRoll, attackRollId: chatId, hitConfirmed };
      }
      if (entry.attackRoll && (entry.attackRollId ?? null) === rollId) {
        if (attackControl === "confirm" && entry.hitConfirm === "always") entry = { ...entry, hitConfirmed: true };
        if (attackControl === "reset") entry = { ...entry, attackRoll: undefined, attackRollId: undefined, hitConfirmed: undefined };
      }
      if (entry === original) continue;
      log.set(entry.id, entry);
      changed.push(entry);
    }
    if (changed.length) {
      remember(changed);
      publish();
    }
  }

  obr.scene.onReadyChange((ready) => {
    observedClear = undefined;
    resetLiveHistory();
    if (ready) void loadHistory().catch(console.error);
  });
  obr.scene.onMetadataChange?.((metadata) => {
    observeHistoryClear(metadata);
    if (!historyScene && historyRole !== "PLAYER" && combatId(metadata[COMBAT_HISTORY_SCENE])) void loadHistory().catch(console.error);
  });
  obr.room.onMetadataChange?.(() => {
    if (!historyScene && historyRole === "GM") void loadHistory().catch(console.error);
  });
  obr.player.onChange?.(({ role }) => {
    if (role === historyRole) return;
    historyGeneration++;
    historyRole = role;
    if (role === "GM") void loadHistory().catch(console.error);
    else if (historyScene) {
      historyScene = undefined;
      log.clear();
      publish();
    }
  });
  void loadHistory().catch(console.error);
  void openCombatChannel(obr).then((result) => {
    channel = result;
    channel.onmessage = ({ data }) => { if (data?.type === "history") publish(); else inbox.handle(data); };
    inbox.attach(channel);
    publish();
  }).catch(console.error);

  obr.broadcast.onMessage(COMBAT_EVENT, ({ connectionId, data }) => {
    if (data?.type === "attack-control-request") return acceptAttackControl(connectionId, data);
    const version = sceneVersion;
    const update = data?.type === "roll";
    const adjustment = data?.adjustment === "damage" || data?.adjustment === "healing";
    const entry = typeof data?.id === "string" && /^[0-9a-f-]{36}(?:\.\d+)?$/i.test(data.id) &&
      (adjustment || Object.hasOwn(SKILLS, data.skill) || typeof data.skill === "string" && (CUSTOM_ID.test(data.skill) || GENERIC_ID.test(data.skill))) &&
      Array.isArray(data.hits) && data.hits.length <= 20;
    if (update ? !combatId(data.id) : !entry) return;
    incoming = incoming.then(async () => {
      if (!await obr.scene.isReady()) return;
      const authority = adjustment ? await gameplayConnections(obr) : undefined;
      if (adjustment && authority.gm?.connectionId !== connectionId ||
          !await acceptGameplayCast(obr, connectionId, data, authority) || version !== sceneVersion) return;
      if (!update) receivePublicEntry(data);
      else if (data.attackRoll || data.attackControl) {
        const reveal = Promise.all([
          attackReveals.get(data.id),
          typeof data.chatId === "string" && waitForRollReveal(data.chatId),
        ]).then(() => {
          if (version === sceneVersion) receiveResult(data);
        }).catch(console.error).finally(() => {
          if (attackReveals.get(data.id) === reveal) attackReveals.delete(data.id);
        });
        attackReveals.set(data.id, reveal);
      } else if (typeof data.chatId !== "string") receiveResult(data);
      else void waitForRollReveal(data.chatId).then(() => {
        if (version === sceneVersion) receiveResult(data);
      }).catch(console.error);
    }).catch((error) => console.error("Overhead Chat combat log", error));
    return incoming;
  });

  async function acceptAttackControl(connectionId, { id, action, rollId }) {
    if (!combatId(id) || !["confirm", "reset"].includes(action) ||
        rollId !== null && (typeof rollId !== "string" || rollId.length > 256)) return;
    const version = sceneVersion;
    try {
      if (!await obr.scene.isReady()) return;
      const authority = await gameplayConnections(obr);
      const { gm, self, players } = authority;
      const actor = players.find(player => player.connectionId === connectionId);
      const [entry] = entriesForCast(id);
      if (actor?.role !== "GM" || !entry?.attackRoll || entry.resolution || (entry.attackRollId ?? null) !== rollId) return;
      const envelope = gameplayEnvelope(authority, entry.casterId);
      if (gm ? gm.connectionId !== self.connectionId :
        connectionId !== self.connectionId || !await acceptGameplayCast(obr, connectionId, envelope, authority)) return;
      if (action === "confirm" && (entry.hitConfirm !== "always" || entry.hitConfirmed === true)) return;
      const [current] = entriesForCast(id);
      if (version !== sceneVersion || !current?.attackRoll || (current.attackRollId ?? null) !== rollId) return;
      if (action === "reset") {
        attackClaims.delete(id);
        damageClaims.delete(id);
      }
      const result = { id, type: "roll", attackControl: action, rollId, chatId: rollId, ...envelope };
      receiveResult(result);
      await obr.broadcast.sendMessage(COMBAT_EVENT, result, { destination: "REMOTE" });
    } catch (error) { console.error("Overhead Chat attack control", error); }
  }

  async function record({ requestId, caster, skill, level, selected, hits = [], damage, damageFormula, action,
    attack = false, hitBonus, attackAbility, appliedEffect, hiddenRoll = false, definition = SKILLS[skill], gameplayRevision,
    roomSettings, resolution, attackRoll, saves, concentrationSaves, dartCount, defense, untargeted = false }) {
    const version = sceneVersion;
    const summary = resolution === "summary";
    if (summary && (!hits.length || damage?.blocked || defense && defense !== "hit")) return;
    const damagingAttack = !damage?.blocked && (attack || GENERIC_ID.test(skill) && Boolean(definition.toHit || damage || damageFormula));
    const targets = [...new Map(hits.map(token => [token.id, {
      id: token.id,
      name: name(token.name),
      ...(!resolution && damagingAttack && activeConditions(token).some(({ id }) => id === "concentrating") ? {
        concentration: true, ...(multipleDarts(dartCount) ? { concentrationCount: dartCount } : {}),
      } : {}),
    }])).values()];
    const groups = [];
    const perTarget = Number.isSafeInteger(hitBonus) && targets.length > 1;
    const groupSize = perTarget ? 1 : 20;
    for (let i = 0; i < targets.length; i += groupSize) groups.push(targets.slice(i, i + groupSize));
    if (!groups.length) groups.push([]);
    try {
      const hitConfirm = !resolution && Number.isSafeInteger(hitBonus) && Math.abs(hitBonus) <= 10000 && targets.length && !damage?.blocked
        ? hitConfirmMode(roomSettings ?? await obr.room.getMetadata()) : "never";
      const localDetails = summary || !hiddenRoll || await obr.player.getRole() === "GM";
      for (const [index, group] of groups.entries()) {
        if (version !== sceneVersion) break;
        const entry = {
          id: index ? perTarget ? crypto.randomUUID() : requestId + "." + index : requestId,
          actor: name(caster.name), casterId: caster.id, skill, action: action || definition.name, level, attack,
          selected: selected ? { id: selected.id, name: name(selected.name) } : undefined,
          hits: group, ...(untargeted ? { untargeted: true } : {}), ...(gameplayRevision ? { gameplayRevision } : {}),
          ...(resolution ? { resolution } : {}),
          ...(!summary ? {
            saveAbility: !resolution ? definition.saveAbility : undefined,
            saveDC: !resolution && definition.saveAbility ? readTokenStats(caster).details.spellDC : undefined,
            appliedEffect: !resolution && validAppliedEffect(appliedEffect) && (!index || appliedEffect.target === "hit") ? appliedEffect : undefined,
            hitBonus, attackAbility, hiddenRoll,
            ...(hitConfirm !== "never" ? { hitConfirm } : {}),
            damage, damageFormula, attackRoll, saves, concentrationSaves, defense,
          } : {}),
        };
        const hideArmor = attackRoll?.targetAC !== undefined &&
          (roomSettings ?? await obr.room.getMetadata())[HIDE_MONSTER_ROLLS] === true;
        if (version !== sceneVersion) break;
        const sharedAttackRoll = shareTargetAC(attackRoll, hideArmor);
        const publicEntry = hiddenRoll && !summary ? publicCombatRoll(entry)
          : sharedAttackRoll !== attackRoll ? { ...entry, attackRoll: sharedAttackRoll } : entry;
        if (localDetails) receive(entry);
        else receivePublicEntry(publicEntry);
        await obr.broadcast.sendMessage(COMBAT_EVENT, publicEntry, { destination: "REMOTE" });
      }
    } catch (error) { console.error("Overhead Chat combat log", error); }
  }

  async function recordAdjustment({ requestId, tokenId, expression, type, saveAbility }, current) {
    const version = sceneVersion;
    const healing = type === "healing";
    if (!combatId(requestId) || typeof tokenId !== "string" || !tokenId || tokenId.length > 128 ||
        !healing && !DAMAGE_TYPES.includes(type) ||
        saveAbility !== undefined && (healing || typeof saveAbility !== "string" || !Object.hasOwn(ABILITIES, saveAbility))) {
      throw Error("Invalid damage or healing command.");
    }
    if (log.has(requestId)) return;
    const formula = adjustmentFormula(expression, type);
    const [token] = await obr.scene.items.getItems([tokenId]);
    if (version !== sceneVersion || !current()) throw Error("The scene or active GM changed. Try again.");
    if (!isPublicToken(token)) throw Error("Choose a visible token in the current scene.");
    const damage = rollAttackDamage(formula);
    const concentration = !healing && damage.amount > 0 &&
      roomToggle(await obr.room?.getMetadata?.(), ROLL_DAMAGE_FROM_COMBAT_LOG) &&
      activeConditions(token).some(({ id }) => id === "concentrating");
    if (version !== sceneVersion || !current()) throw Error("The scene or active GM changed. Try again.");
    const entry = {
      id: requestId, actor: "gm", casterId: tokenId, action: healing ? "Healing" : "Damage",
      adjustment: healing ? "healing" : "damage", adjustmentExpression: expression.trim(), saveAbility,
      hits: [{ id: tokenId, name: name(token.name), ...(concentration ? { concentration: true } : {}) }], damage,
    };
    await obr.broadcast.sendMessage(COMBAT_EVENT, entry, { destination: "REMOTE" });
    if (version === sceneVersion && current()) receive(entry);
  }

  async function acceptRoll({ id, kind, token, tokenId, notation, roll, phase, chatId, saveAbility, expectedNotation,
    sender, privateRoll, appearance, mode, concentrationIndex, concentrationCount, rolls }) {
    if (!combatId(id) || !["attack", "damage", "save", "concentration"].includes(kind)) return;
    const version = sceneVersion;
    const authority = await gameplayConnections(obr);
    const { gm, self } = authority;
    const envelope = gameplayEnvelope(authority, tokenId);
    if (gm ? gm.connectionId !== self.connectionId :
      sender !== self.connectionId || !await acceptGameplayCast(obr, sender, envelope, authority)) return;
    if (version !== sceneVersion) return;
    const entries = entriesForCast(id);
    const result = { id, type: "roll", chatId, ...envelope };
    if (kind === "damage") {
      const entry = entries[0];
      if (!entry?.damageFormula || entry.damage || tokenId !== entry.casterId || !combatOutcomesReady(entry)) return;
      const claim = damageClaims.get(id);
      const now = Date.now();
      if (phase === "pending") {
        if (claim?.expires > now) return;
        const formula = damageFormulaForRoll(entry, mode ?? "normal");
        if (formula && notation === damageNotation(formula)) {
          const criticalPalette = mode === "critical" ? entry.attackRoll?.palette ?? {} : undefined;
          damageClaims.set(id, { chatId, formula, criticalPalette, expires: now + ROLL_TIMEOUT });
        }
        return;
      }
      if (claim?.chatId !== chatId || claim.expires <= now) return;
      damageClaims.delete(id);
      if (phase !== "resolved") return;
      result.damage = damageFromRoll(claim.formula, roll);
      if (!result.damage) return;
      if (claim.criticalPalette) result.damage.criticalPalette = claim.criticalPalette;
    } else if (kind === "attack") {
      const attackMode = mode ?? "normal";
      const entry = entries[0];
      if (!attackRollAvailable(entry) || tokenId !== entry.casterId) return;
      const claim = attackClaims.get(id);
      const now = Date.now();
      if (phase === "pending") {
        if (claim?.expires > now || !CONDITION_MODES.includes(attackMode) || attackBlockingCondition(token)) return;
        const context = await attackTargetContext(obr, entry, token);
        if (version !== sceneVersion || attackClaims.get(id)?.expires > Date.now()) return;
        const check = attackCheck(entry.hitBonus, token, attackMode, context);
        if (notation === check.notation) {
          const { border, fill, color } = normalizeAppearance(appearance);
          attackClaims.set(id, { ...check, chatId, palette: { border, fill, color }, expires: now + ROLL_TIMEOUT });
        }
        return;
      }
      if (claim?.chatId !== chatId || claim.expires <= now) return;
      if (phase !== "resolved" || !validSavingThrowResult(claim.notation, roll)) {
        attackClaims.delete(id);
        return;
      }
      let targetACBreakdown;
      if (entry.hits.length === 1) {
        const targetId = entry.hits[0].id;
        const [[target], shieldBonus] = await Promise.all([
          obr.scene.items.getItems([targetId]), readShieldArmorBonus(obr, targetId),
        ]);
        if (version !== sceneVersion || attackClaims.get(id) !== claim) return;
        if (target) targetACBreakdown = { ...readTokenStats(target).armorClass, effects: shieldBonus };
      }
      const targetAC = targetACBreakdown && armorClassTotal(targetACBreakdown);
      if (entry.hitConfirm === "automatic") result.hitConfirmed = targetAC !== undefined && roll.total >= targetAC;
      attackClaims.delete(id);
      result.attackRoll = { total: roll.total, notation: claim.notation, detail: roll.detail, effects: claim.effects,
        palette: claim.palette, ...(targetAC === undefined ? {} : { targetAC, targetACBreakdown }),
        ...(roll.breakdown ? { breakdown: roll.breakdown } : {}),
        ...(isCriticalAttack(roll) ? { critical: true } : {}),
        ...(claim.criticalOnHit ? { criticalOnHit: true } : {}) };
    } else {
      const concentration = kind === "concentration";
      if (phase !== "resolved" || notation !== expectedNotation ||
          !entries.some(entry => acceptsSave(entry, tokenId, saveAbility, concentration, concentrationIndex, concentrationCount))) return;
      if (concentrationCount !== undefined) {
        if (!Array.isArray(rolls) || rolls.length !== concentrationCount ||
            !rolls.every(roll => validSavingThrowResult(expectedNotation, roll))) return;
        result.save = { tokenId, concentration: true, totals: rolls.map(roll => roll.total) };
      } else {
        if (!validSavingThrowResult(expectedNotation, roll)) return;
        result.save = { tokenId, total: roll.total, ...(concentration ? { concentration: true } : {}),
          ...(concentrationIndex !== undefined ? { concentrationIndex } : {}) };
      }
    }
    const hideArmor = result.attackRoll?.targetAC !== undefined && authority.metadata?.[HIDE_MONSTER_ROLLS] === true;
    receiveResult(result);
    const attackRoll = shareTargetAC(result.attackRoll, hideArmor);
    const shared = privateRoll || entries[0]?.hiddenRoll
      ? { ...result, damage: publicDamage(result.damage), attackRoll: attackRoll && { total: attackRoll.total } }
      : attackRoll !== result.attackRoll ? { ...result, attackRoll } : result;
    await obr.broadcast.sendMessage(COMBAT_EVENT, shared, { destination: "REMOTE" });
  }

  function recordSave({ id, token, ability, expectedNotation, roll }) {
    if (!validSavingThrowResult(expectedNotation, roll)) return;
    receive({ id: "save:" + id, actor: name(token.name), saveRoll: {
      ability, total: roll.total, notation: roll.notation, detail: roll.detail,
      ...(roll.breakdown ? { breakdown: roll.breakdown } : {}),
    } });
  }

  function recordPublicSave({ id, token, ability, total }) {
    receive({ id: "save:" + id, actor: name(token.name), saveRoll: { ability, total } });
  }

  function acceptsSave(entry, tokenId, ability, concentration, concentrationIndex, concentrationCount) {
    if (entry.resolution || !combatOutcomesReady(entry)) return false;
    const hit = entry.hits.find(hit => hit.id === tokenId);
    if (!concentration) return Boolean(hit && entry.saveAbility === ability &&
      concentrationIndex === undefined && concentrationCount === undefined);
    if (ability !== "con") return false;
    const count = concentrationSaveCount(hit);
    return concentrationCount === undefined ? validConcentrationIndex(count, concentrationIndex)
      : count > 1 && count === concentrationCount && concentrationIndex === undefined;
  }

  function acceptPublicSave({ id, tokenId, ability, total, totals, concentration, concentrationIndex, concentrationCount }) {
    if (!combatId(id) ||
        !entriesForCast(id).some(entry => acceptsSave(entry, tokenId, ability, concentration, concentrationIndex, concentrationCount))) return;
    if (concentrationCount === undefined ? totals !== undefined || !validRollTotal(total)
      : !validConcentrationBatch(concentrationCount, totals)) return;
    receiveResult({ id, save: { tokenId, total, totals, concentration, concentrationIndex } });
  }

  return { record, recordAdjustment, recordSave, acceptRoll, recordPublicSave, acceptPublicSave, updateOffers: inbox.updateOffers };
}
