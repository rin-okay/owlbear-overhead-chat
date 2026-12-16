import { DAMAGE_TYPES, MAX_DAMAGE_ROWS, parseCombatFormula } from "./combat-catalog.js?v=4.8.29";
import { detectChronicleEffect } from "./chronicle-effects.js?v=4.8.29";
import { parseConditionDice } from "./conditions.js?v=4.8.29";
import { ABILITIES, COMBAT_STATS, SKILL_ABILITIES, validAbilitySave, validAbilityScore } from "./stats.js?v=4.8.29";
import { readNamedBonuses } from "./imported-bonuses.js?v=4.8.29";

const prefix = "com.battle-system.forge/";
const sections = ["Z034", "Z035", "Z036", "Z037", "Z038", "Z039"];
// Forge's built-in D&D 5e attribute IDs.
const abilities = [
  ["str", "Z017", "Z023"], ["dex", "Z018", "Z024"], ["con", "Z019", "Z025"],
  ["int", "Z020", "Z026"], ["wis", "Z021", "Z027"], ["cha", "Z022", "Z028"],
];
const saveNames = Object.fromEntries(Object.entries(ABILITIES).flatMap(([key, name]) => [[key, key], [name, key]]));
const skillNames = Object.fromEntries(Object.keys(SKILL_ABILITIES).map(name => [name, name]));
const typePattern = DAMAGE_TYPES.join("|");
const damageRoll = new RegExp(
  String.raw`(?:\[([^\]\n]+)\]|\(([^)\n]+)\)|([+-]?\d*d\d+(?:\s*[+-]\s*\d+)*|\d+))\s+(${typePattern})\s+damage\b`, "gi",
);
const savePattern = new RegExp(String.raw`\b(${Object.values(ABILITIES).join("|")})(?:\s+or\s+(${Object.values(ABILITIES).join("|")}))?\s+saving throw\b`, "gi");
const conditional = /\b(?:if|when|whenever|instead|against that attack|once per round)\b/i;
const tidy = value => value.replace(/\s+/g, "").replaceAll("−", "-").toLowerCase();

function formulas(description) {
  const rows = [];
  const text = description.split(/\n\s*sneak attack\b/i)[0];
  const hit = /\bhit:\s*/i.exec(text);
  const damage = hit ? text.slice(hit.index + hit[0].length) : text;
  // Extra damage gated on separate triggers belongs in the review notes.
  const immediate = damage.split(/\b(?:if|when|whenever|unless)\b/i)[0];
  for (const match of immediate.matchAll(damageRoll)) {
    if (rows.length >= MAX_DAMAGE_ROWS) break;
    const [_, bracketed, parenthetical, plain, type] = match;
    const expression = tidy(bracketed ?? parenthetical ?? plain);
    try {
      parseCombatFormula(expression);
      rows.push({ expression, type: type.toLowerCase() });
    } catch { /* Leave unsupported formulas in the action notes. */ }
  }
  const bracketed = /\[\s*1?d20([^\]]*)\]\s*to hit/i.exec(text);
  const flat = /([+−-]\s*\d+)\s+to hit\b/i.exec(text);
  const toHit = tidy(bracketed ? bracketed[1] || "0" : flat?.[1] ?? "");
  try { if (toHit) parseCombatFormula(toHit, false); }
  catch { return { damageRows: rows, toHit: "" }; }
  return { damageRows: rows, toHit };
}

function actionDetails(record, id) {
  const name = record.name.trim().slice(0, 80);
  const description = record.description.slice(0, 3000);
  const { damageRows, toHit } = formulas(description);
  const saves = [...new Set([...description.matchAll(savePattern)].flatMap(match =>
    match.slice(1).filter(Boolean).map(ability => ability.slice(0, 3).toLowerCase())))];
  const feet = /\b(?:reach|range|within)\s+(\d{1,4})(?:\/\d{1,4})?\s*(?:ft\b|feet\b)/i.exec(description)?.[1];
  const range = feet ? Math.min(120, Math.max(1, Math.ceil(Number(feet) / 5))) : 1;
  const attack = Boolean(toHit && damageRows.length);
  const weapon = /\b(?:melee|ranged)(?:\s+or\s+(?:melee|ranged))?\s+weapon attack\b/i.test(description);
  const ranged = /\branged weapon attack\b/i.test(description) && !/\bmelee\b/i.test(description);
  const kind = ranged ? "ranged-weapon" : "weapon";
  const weaponAttack = attack && (weapon || /\b(?:rapier|sword|dagger|axe|bow|crossbow|spear|mace|weapon) attack:/i.test(description));
  const suggested = weapon && attack && !saves.length ? kind : damageRows.length || saves.length === 1 && !conditional.test(description) ? "skill" : "";
  const effect = !suggested && !conditional.test(description) ? detectChronicleEffect({
    name, description, attack: false, source: "",
  }, {}) : undefined;
  const damageType = damageRows[0]?.type ?? "";
  return { id, name, description, source: damageRows.map(({ expression, type }) => expression + " " + type).join(" · "),
    damageType, attack, kind, effect, forge: { damageRows, toHit, range, saves, suggested, ...(weaponAttack ? { attackKind: kind } : {}) } };
}

function sneakAttack(actions) {
  const bonuses = new Set();
  for (const action of actions) {
    const base = action.forge.damageRows[0]?.expression;
    const alternate = /\n\s*sneak attack\s*\[([^\]\n]+)\]/i.exec(action.description)?.[1];
    if (!base || !alternate || !tidy(alternate).startsWith(base + "+")) continue;
    bonuses.add(tidy(alternate).slice(base.length));
  }
  if (bonuses.size !== 1) return;
  const [extra] = bonuses;
  try {
    const dice = parseConditionDice(extra);
    if (!dice.length) return;
    const name = "Sneak Attack";
    return { id: "derived-sneak-attack", name, description: "Extra damage shown on the Forge! Sneak Attack variants.",
      attack: false, source: extra, forge: { damageRows: [], toHit: "", range: 1, saves: [] },
      effect: { kind: "buff", duration: 1, damage: { dice, flat: 0, scope: "weapon", consume: true }, saves: {}, explicit: true } };
  } catch { return undefined; }
}

export function readMonsterActions(lists, label) {
  const rows = Object.entries(lists).flatMap(([key, list]) => Array.isArray(list)
    ? list.map((entry, index) => ({ entry, key, index })) : []);
  if (rows.length > 250) throw Error("Choose a " + label + " export with up to 250 actions.");
  const seen = new Set();
  const actions = [];
  for (const { entry, key, index } of rows) {
    if (typeof entry?.name !== "string" || !entry.name.trim() || typeof entry.description !== "string") continue;
    const id = key + "/" + (typeof entry.id === "string" ? entry.id.slice(0, 128) : index);
    if (seen.has(id)) throw Error("The " + label + " export has duplicate action IDs.");
    seen.add(id);
    actions.push(actionDetails(entry, id));
  }
  const sneak = sneakAttack(actions);
  if (sneak && !actions.some(action => /^sneak attack$/i.test(action.name))) actions.push(sneak);
  return actions;
}

export function readForge(text) {
  let token;
  try { token = JSON.parse(text); } catch { throw Error("Choose a valid Forge! JSON export."); }
  return readForgeToken(token);
}

function readStat(value) {
  if (typeof value === "string") {
    const text = value.trim().replace(/[−–]/gu, "-");
    if (/^[+-]?\d+$/.test(text)) value = Number(text);
  }
  return Number.isSafeInteger(value) ? value : undefined;
}

export function readForgeToken(token, roomMetadata = {}) {
  const metadata = token?.metadata ?? {};
  const field = id => metadata[prefix + id];
  const hp = (setting, fallback, field) => {
    const bid = roomMetadata[prefix + setting];
    const value = metadata[prefix + (typeof bid === "string" && /^[\w-]{1,32}$/.test(bid) ? bid : fallback)];
    return readStat(value?.[field] ?? value);
  };
  const currentHP = hp("hpcurrbid", "Z005", "current");
  let maxHP = hp("hpmaxbid", "Z006", "max");
  if (maxHP === undefined && !roomMetadata[prefix + "hpmaxbid"]) {
    const bid = roomMetadata[prefix + "hpcurrbid"] ?? "Z005";
    maxHP = readStat(metadata[prefix + bid]?.max);
  }
  const details = {};
  if (currentHP !== undefined) details.currentHP = Math.max(0, currentHP);
  if (maxHP >= 0) details.maxHP = maxHP;
  for (const [key, id] of [["ac", "Z007"], ["tempHP", "Z042"], ["level", "Z001"], ["proficiency", "Z029"]]) {
    const value = readStat(field(id));
    const { minimum, maximum = Number.MAX_SAFE_INTEGER } = COMBAT_STATS[key];
    if (value >= minimum && value <= maximum) details[key] = value;
  }
  const scores = {};
  const saves = readNamedBonuses(field("Z041"), saveNames);
  for (const [key, scoreId, saveId] of abilities) {
    const score = readStat(field(scoreId));
    const save = readStat(field(saveId));
    if (validAbilityScore(score)) scores[key] = score;
    if (validAbilitySave(save)) saves[key] = save;
  }
  const skillBonuses = readNamedBonuses(field("Z014"), skillNames);
  const lists = Object.fromEntries(sections.map(key => [key, metadata[prefix + key]]));
  const actions = readMonsterActions(lists, "Forge!");
  if (!actions.length && ![details, scores, saves, skillBonuses].some(values => Object.keys(values).length)) {
    throw Error("No supported Forge! stats or actions were found.");
  }
  return { source: "Forge!", scores, saves, details, skillBonuses, actions };
}
