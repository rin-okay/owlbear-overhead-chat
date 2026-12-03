import { DAMAGE_TYPES } from "./combat-catalog.js?v=3.6.28";
import { CONDITION_MARKERS, normalizeCondition, parseConditionDice } from "./conditions.js?v=3.6.28";
import { ABILITIES } from "./stats.js?v=3.6.25";

const cleanName = name => name.toLowerCase().trim();
const attackRoll = /\b(?:attack rolls?|to hit)\b/i;
const damageRoll = /\b(?:damage rolls?|(?:bonus|extra|additional)\b[^.!?;]*\bdamage)\b/i;
const saveRoll = /\b(?:saving throws?|saves?)\b/i;
const effectName = /\b(?:buff|debuff|rage|sneak attack|infus(?:ed weapon|ion)|bless|bane|poisoned|weakened|hex|guidance)\b/i;

function diceAndFlat(notation) {
  const compact = notation.trim().replaceAll(" ", "").replaceAll("−", "-").toLowerCase();
  if (!/^[+-]?(?:\d*d\d+|\d+)(?:[+-](?:\d*d\d+|\d+))*$/.test(compact)) return;
  const terms = compact.match(/[+-]?\d*d\d+|[+-]?\d+/g);
  const dice = terms.filter(term => term.includes("d") && !/^[+-]?0+d/.test(term));
  const flat = terms.filter(term => !term.includes("d")).reduce((sum, term) => sum + Number(term), 0);
  if (!Number.isInteger(flat) || Math.abs(flat) > 99) return;
  try {
    return { dice: parseConditionDice(dice.map((term, index) => index && !/^[+-]/.test(term) ? "+" + term : term).join("")), flat };
  } catch { return undefined; }
}

function adjustment(text) {
  const mode = /\bdisadvantage\b/i.test(text) ? "disadvantage" : /\badvantage\b/i.test(text) ? "advantage" : undefined;
  const dice = /(?<![\w-])([+-]?\s*\d{0,2}d\d{1,2}(?:\s*[+-]\s*\d{1,2}(?:d\d{1,2})?)?)(?!\w)/i.exec(text)?.[1];
  const flat = /(?:^|\s)([+−-]\s*\d{1,2})(?![\wd])/i.exec(text)?.[1] ??
    /\b(\d{1,2})\s+(?:bonus|penalty)\b/i.exec(text)?.[1];
  const negative = /\b(?:subtracts?|penalty|reduc(?:e|es))\b/i.test(text);
  const values = diceAndFlat((dice ?? flat ?? "").trim().replace(/^\+?(?=\d)/, negative ? "-" : ""));
  if (!mode && !values) return undefined;
  return { ...values, ...(mode ? { mode } : {}) };
}

export function detectChronicleEffect(action, source) {
  const name = cleanName(action.name);
  const mode = String(source.A8 ?? "").toLowerCase();
  const declared = [source.Type, source.ActionType, source.Kind, source.A8].map(value => String(value ?? "").trim().toLowerCase())
    .find(value => /^(?:buff|debuff)$/.test(value));
  if (action.attack && !declared) return;
  if (action.hitBonus !== undefined && !declared) return;
  const text = action.description;
  const named = effectName.test(name) && !/\b(?:change|recall|end|remove|choose|switch)\b/.test(name);
  let attack, damage;
  const saves = {};
  for (const phrase of text.split(/[.!?;\n]+/)) {
    const value = adjustment(phrase);
    if (!value) continue;
    if (attackRoll.test(phrase)) attack ??= value;
    if (damageRoll.test(phrase) && (value.flat || value.dice?.length)) {
      const types = DAMAGE_TYPES.filter(type => new RegExp("\\b" + type + "\\b", "i").test(phrase));
      damage ??= { ...value, ...(types.length === 1 ? { type: types[0] } : {}) };
    }
    if (saveRoll.test(phrase)) {
      const specific = Object.entries(ABILITIES).filter(([, label]) => new RegExp("\\b" + label + "\\b", "i").test(phrase));
      for (const key of specific.length ? specific.map(([id]) => id) : ["all"]) saves[key] ??= value;
    }
  }
  if (!declared && !named && !attack && !damage && !Object.keys(saves).length) return;
  if (!damage && (named || declared) && (mode.includes("self") || declared)) {
    const value = diceAndFlat(action.source);
    if (value?.flat || value?.dice.length) damage = value;
  }
  if (damage && action.damageType) damage = { ...damage, type: action.damageType };
  if (damage && /\b(?:infused weapon|sneak attack)\b/i.test(name)) damage = { ...damage, scope: "weapon" };
  if (damage && /^rage(?: damage)?$/.test(name)) damage = { ...damage, scope: "strength-melee" };
  const durationMatch = /\b(\d{1,3})\s+(rounds?|turns?|minutes?)\b/i.exec(text);
  const duration = Math.min(999, Math.max(1, durationMatch
    ? Number(durationMatch[1]) * (/^minute/i.test(durationMatch[2]) ? 10 : 1)
    : /^(?:rage|rage damage|bless|bane)$/.test(name) ? 10 : 1));
  const harmful = [attack, damage, ...Object.values(saves)].filter(Boolean)
    .some(value => value.mode === "disadvantage" || value.flat < 0 || value.dice?.some(die => die.factor < 0));
  const kind = declared ?? (harmful || /\b(?:bane|debuff|poisoned|weakened|hex)\b/.test(name) ? "debuff" : "buff");
  return { kind, duration, attack, damage, saves, explicit: Boolean(declared), hasDuration: Boolean(durationMatch) };
}

export function suggestedEffectDraft(action, kind, base) {
  const effect = action.effect;
  return normalizeCondition({
    name: action.name.slice(0, 60), kind, duration: effect?.duration ?? base?.duration ?? 1,
    marker: base?.marker ?? Object.keys(CONDITION_MARKERS).find(marker => marker.includes(kind === "buff" ? ".green." : ".red.")),
    attack: effect?.attack ?? base?.attack,
    damage: { ...base?.damage, ...effect?.damage },
    saves: { ...base?.saves, ...effect?.saves },
  });
}
