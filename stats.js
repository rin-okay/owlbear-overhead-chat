import { canSpeak, isPublicToken } from "./rules.js?v=4.9.11";

export const TOKEN_STATS = "chat.overhead.token-stats.v1";
export const ABILITIES = {
  str: "strength", dex: "dexterity", con: "constitution",
  int: "intelligence", wis: "wisdom", cha: "charisma",
};
export const SKILL_ABILITIES = {
  acrobatics: "dex", "animal handling": "wis", arcana: "int", athletics: "str",
  deception: "cha", history: "int", insight: "wis", intimidation: "cha",
  investigation: "int", medicine: "wis", nature: "int", perception: "wis",
  performance: "cha", persuasion: "cha", religion: "int", "sleight of hand": "dex",
  stealth: "dex", survival: "wis",
};

export const COMBAT_STATS = {
  ac: { label: "armor class", minimum: 0, initial: 10 },
  maxHP: { label: "max HP", minimum: 0, optional: true },
  tempHP: { label: "temporary HP", minimum: 0, optional: true },
  initiative: { label: "initiative bonus + DEX", minimum: -99, maximum: 99, optional: true },
  currentHP: { label: "current HP", minimum: 0, optional: true },
  spellDC: { label: "spell DC", minimum: 0, initial: 10 },
  level: { label: "level", minimum: 1, maximum: 20, initial: 1 },
  proficiency: { label: "proficiency bonus", minimum: 0, initial: 2 },
  spellLevel: { label: "spell level", minimum: 0, maximum: 9, initial: 9 },
};
export const ARMOR_COMPONENTS = { base: "Base", armor: "Armor", other: "Other", dex: "Dex" };

export function armorClassTotal({ base, armor, dex, other, effects = 0 }) {
  return base + armor + dex + other + effects;
}

export function armorFields({ base, armor, other }) {
  return { base, armor, other };
}

export function validArmorClass(value, dex = value?.dex) {
  if (!value || typeof value !== "object" || Array.isArray(value) || value.effects !== undefined) return false;
  const components = { ...armorFields(value), dex };
  const total = armorClassTotal(components);
  return Object.values(components).every(Number.isSafeInteger) &&
    components.base >= 0 && components.armor >= 0 && Number.isSafeInteger(total) && total >= 0;
}

function readArmorClass(value, ac, dex) {
  if (validArmorClass(value, value?.dex ?? dex)) {
    const fields = armorFields(value);
    if (value.dex !== undefined) fields.other += value.dex - dex;
    return { ...fields, dex };
  }
  return { base: 10, armor: 0, other: ac - 10 - dex, dex };
}

export function armorClassText(armorClass) {
  return [...Object.entries(ARMOR_COMPONENTS), ["effects", "Effects"]]
    .map(([key, label]) => label + ": " + (key === "base" || !armorClass[key] ? armorClass[key] ?? 0 : signedBonus(armorClass[key])))
    .join("\n");
}

const keys = Object.keys(ABILITIES);
const validDetail = (key, value) => {
  const { minimum, maximum = Number.MAX_SAFE_INTEGER } = COMBAT_STATS[key];
  return Number.isSafeInteger(value) && value >= minimum && value <= maximum;
};
export function readTokenHealth(token) {
  const details = token?.metadata?.[TOKEN_STATS]?.details;
  const read = key => validDetail(key, details?.[key]) ? details[key] : undefined;
  const max = read("maxHP");
  return { hp: read("currentHP") ?? max, max, temp: read("tempHP") ?? 0 };
}

export const validAbilityScore = (score) => Number.isInteger(score) && score >= 1 && score <= 30;
export const validAbilitySave = (value) => Number.isInteger(value) && Math.abs(value) <= 99;
export const validAbilitySaves = (saves) => saves !== null && typeof saves === "object" && !Array.isArray(saves) &&
  Object.entries(saves).every(([key, value]) => Object.hasOwn(ABILITIES, key) && validAbilitySave(value));
export const validSkillBonuses = (bonuses) => bonuses !== null && typeof bonuses === "object" && !Array.isArray(bonuses) &&
  Object.entries(bonuses).every(([key, value]) => Object.hasOwn(SKILL_ABILITIES, key) && validAbilitySave(value));
export const abilitySaveModifier = (stats, key) => stats.saves?.[key] ?? stats.modifiers[key];
export const checkModifier = (stats, key) => key === "initiative" ? stats.modifiers.dex + (stats.details.initiative ?? 0) : Object.hasOwn(SKILL_ABILITIES, key)
  ? stats.skillBonuses[key] ?? stats.modifiers[SKILL_ABILITIES[key]] : stats.modifiers[key];
export const isCheck = (key) => typeof key === "string" && (key === "initiative" || Object.hasOwn(ABILITIES, key) || Object.hasOwn(SKILL_ABILITIES, key));
export const checkLabel = (key) => key === "initiative" ? key : (Object.hasOwn(ABILITIES, key) ? ABILITIES[key] : key) + " check";
export const signedBonus = value => (value >= 0 ? "+" : "") + value;
export const abilityModifier = (score) => Math.floor((score - 10) / 2);

export function readTokenStats(token) {
  const data = token?.metadata?.[TOKEN_STATS];
  const scores = Object.fromEntries(keys.map((key) => {
    const score = data?.scores?.[key];
    return [key, validAbilityScore(score) ? score : 10];
  }));
  const modifiers = Object.fromEntries(keys.map(key => [key, abilityModifier(scores[key])]));
  const details = Object.fromEntries(Object.entries(COMBAT_STATS).flatMap(([key, { initial }]) => {
    const value = data?.details?.[key];
    return validDetail(key, value) ? [[key, value]] : initial === undefined ? [] : [[key, initial]];
  }));
  const armorClass = readArmorClass(data?.armorClass, details.ac, modifiers.dex);
  details.ac = armorClassTotal(armorClass);
  return {
    scores, modifiers, details, armorClass,
    saves: Object.fromEntries(keys.flatMap(key => validAbilitySave(data?.saves?.[key]) ? [[key, data.saves[key]]] : [])),
    skillBonuses: Object.fromEntries(Object.keys(SKILL_ABILITIES).flatMap(key =>
      validAbilitySave(data?.skillBonuses?.[key]) ? [[key, data.skillBonuses[key]]] : [])),
    editable: data?.editable === true,
  };
}

export async function writeTokenStats(obr, tokenId, scores, { gm, editable, expected, current, details, saves, skillBonuses, armorClass }) {
  if (!keys.every((key) => validAbilityScore(scores?.[key]))) {
    throw Error("Enter whole scores from 1 to 30.");
  }
  const dex = abilityModifier(scores.dex);
  if (armorClass !== undefined && !validArmorClass(armorClass, dex)) {
    throw Error("Enter whole numbers for AC. Base, Armor, and total AC must be zero or higher.");
  }
  if (saves !== undefined && !validAbilitySaves(saves)) throw Error("Enter saving throw bonuses from −99 to 99.");
  if (skillBonuses !== undefined && !validSkillBonuses(skillBonuses)) throw Error("Enter skill bonuses from −99 to 99.");
  if (details && !Object.entries(COMBAT_STATS).every(([key, { optional }]) => {
    const value = details[key];
    if (optional && value == null) return true;
    if (value === undefined && (key === "spellDC" || key === "ac" && armorClass !== undefined)) return true;
    return validDetail(key, value);
  })) {
    throw Error("Enter valid whole numbers for the combat stats. Spell level must be 0 to 9.");
  }
  const [role, permissions, ready] = await Promise.all([
    obr.player.getRole(), obr.room.getPermissions(), obr.scene.isReady(),
  ]);
  if (!ready || !current()) throw Error("The selected token changed.");
  let applied = false;
  await obr.scene.items.updateItems([tokenId], ([item]) => {
    if (!current() || !(gm ? item?.type === "IMAGE" && item.layer === "CHARACTER" : isPublicToken(item))) throw Error("The selected token changed.");
    const previous = readTokenStats(item);
    const allowed = gm ? role === "GM" : previous.editable && canSpeak({ role, id: obr.player.id }, item, permissions);
    if (!allowed) throw Error("You can’t edit stats for this token.");
    if (JSON.stringify(previous) !== expected) throw Error("The stats changed. Review the latest scores and try again.");
    const saveValues = saves ?? previous.saves;
    const skillValues = skillBonuses ?? previous.skillBonuses;
    const values = Object.fromEntries(Object.keys(COMBAT_STATS).flatMap(key => {
      const value = COMBAT_STATS[key].optional && details && Object.hasOwn(details, key)
        ? details[key] : details?.[key] ?? previous.details[key];
      return value == null ? [] : [[key, value]];
    }));
    const components = armorFields(armorClass ?? (details?.ac === undefined || details.ac === previous.details.ac
      ? previous.armorClass : readArmorClass(undefined, values.ac, dex)));
    if (!validArmorClass(components, dex)) throw Error("Total AC must be zero or higher.");
    values.ac = armorClassTotal({ ...components, dex });
    item.metadata[TOKEN_STATS] = {
      scores: Object.fromEntries(keys.map((key) => [key, scores[key]])),
      details: values,
      armorClass: components,
      ...(Object.keys(saveValues).length ? { saves: saveValues } : {}),
      ...(Object.keys(skillValues).length ? { skillBonuses: skillValues } : {}),
      editable: gm ? editable === true : previous.editable,
    };
    applied = true;
  });
  if (!applied) throw Error("The selected token is unavailable.");
}
