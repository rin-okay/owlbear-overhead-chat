import { readMonsterActions } from "./forge-import.js?v=4.2.22";
import { ABILITIES, SKILL_ABILITIES, validAbilitySave, validAbilityScore } from "./stats.js?v=4.2.22";

const prefix = "com.battle-system.clash/clash_";
const actionKeys = ["standardActions", "bonusActions", "reactions", "legendaryActions", "specialAbilities", "spellActions"];
const skillPattern = new RegExp(
  "\\b(" + Object.keys(SKILL_ABILITIES).join("|") + ")\\s*:?\\s*(?:\\[\\s*|\\(\\s*)?(?:1?d20\\s*)?([+-]?\\s*\\d{1,2})(?![\\w.])",
  "gi",
);
const integer = value => /^[+-]?\d+$/.test(String(value).trim()) ? Number(value) : undefined;
const plainText = text => typeof text === "string"
  ? text.replace(/<[^>]*>/g, " ").replaceAll("&nbsp;", " ").replaceAll("−", "-").replace(/\s+/g, " ").trim()
  : "";

export function readClash(text) {
  let unit;
  try { unit = JSON.parse(text); } catch { throw Error("Choose a valid Clash! JSON export."); }
  const field = key => unit?.[key] ?? unit?.metadata?.[prefix + key];
  if (typeof field("unitName") !== "string" || !field("unitName").trim()) {
    throw Error("Choose a Clash! unit JSON export.");
  }
  const scores = {}, saves = {};
  for (const key of Object.keys(ABILITIES)) {
    const score = integer(field(key + "Score"));
    const save = integer(field(key + "Save"));
    if (validAbilityScore(score)) scores[key] = score;
    if (validAbilitySave(save)) saves[key] = save;
  }
  const ac = integer(field("armorClass"));
  const details = Number.isSafeInteger(ac) && ac >= 0 ? { ac } : {};
  const skillBonuses = {};
  for (const [, name, modifier] of plainText(field("skills")).matchAll(skillPattern)) {
    const value = integer(modifier.replace(/\s/g, ""));
    if (validAbilitySave(value)) skillBonuses[name.toLowerCase()] = value;
  }
  const lists = Object.fromEntries(actionKeys.flatMap(key => {
    const list = field(key);
    if (!Array.isArray(list)) return [];
    return [[key, list.map(entry => ({
      id: entry?.id, name: plainText(entry?.name), description: plainText(entry?.desc),
    }))]];
  }));
  const actions = readMonsterActions(lists, "Clash!");
  if (!actions.length && !Object.keys({ ...scores, ...saves, ...details, ...skillBonuses }).length) {
    throw Error("No supported stats or actions were found in the Clash! export.");
  }
  return { source: "Clash!", scores, saves, details, skillBonuses, actions };
}
