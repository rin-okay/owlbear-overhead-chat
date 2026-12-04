import { conditionGrants } from "./conditions.js?v=4.2.22";
import { genericActions } from "./generic-actions.js?v=4.2.22";
import { tokenProfile } from "./token-profile.js?v=4.2.15";
import { availableSkills, availableWeapons, availableRangedWeapons, SKILLS, weaponNames } from "./skills.js?v=4.2.22";

export const QUICKBAR_TYPES = {
  spell: "Spell", skill: "Skill", weapon: "Melee weapon", "ranged-weapon": "Ranged weapon", effect: "Buff or debuff", generic: "Generic action",
};

export function quickbarActionType(slot) {
  if (slot?.kind === "spell") {
    if (slot.skill === "spear") return "weapon";
    if (slot.skill === "ranged") return "ranged-weapon";
    if (slot.skill !== "sleep" && !Number.isInteger(SKILLS[slot.skill]?.spellLevel)) return "skill";
  }
  return slot?.kind ?? "";
}

export function quickbarActionKey(slot) {
  if (slot?.kind === "spell") return "spell/" + slot.skill;
  if (slot?.kind === "weapon" || slot?.kind === "ranged-weapon") return slot.kind + "/" + slot.weapon;
  if (slot?.kind === "effect") return "effect/" + slot.effect;
  if (slot?.kind === "generic") return "generic/" + slot.action;
  return "";
}

export function quickbarAttack(slot) {
  if (slot?.kind === "spell") return { skill: slot.skill };
  if (slot?.kind === "weapon") return { skill: "spear", weapon: slot.weapon };
  if (slot?.kind === "ranged-weapon") return { skill: "ranged", weapon: slot.weapon };
}

export function quickbarActionName(slot, options = []) {
  return options.find(({ key }) => key === quickbarActionKey(slot))?.name ??
    (slot.kind === "spell" ? SKILLS[slot.skill]?.name ?? "Skill" : QUICKBAR_TYPES[slot.kind]);
}

export function quickbarActions({ skills = [], skillLabels = {}, spellIds = [], weapons = [], rangedWeapons = [], weaponLabels = {} }, token, catalog) {
  const options = [];
  const add = (slot, name) => options.push({ slot, name, key: quickbarActionKey(slot), type: quickbarActionType(slot) });
  for (const skill of skills) {
    const name = skillLabels[skill] ?? SKILLS[skill]?.name;
    if (name) {
      add({ kind: "spell", skill }, name);
      if (spellIds.includes(skill)) options.at(-1).type = "spell";
    }
  }
  for (const [kind, ids] of [["weapon", weapons], ["ranged-weapon", rangedWeapons]]) {
    for (const weapon of ids) if (weaponLabels[weapon]) add({ kind, weapon }, weaponLabels[weapon]);
  }
  for (const { id, definition } of conditionGrants(token, catalog)) add({ kind: "effect", effect: id }, definition.name);
  for (const [id, action] of Object.entries(genericActions(tokenProfile(token).genericActions))) add({ kind: "generic", action: id }, action.name);
  return options;
}

export function gmQuickbarActions(config, token, catalog) {
  return quickbarActions({
    skills: availableSkills({ ...config, enabled: true }, token.id),
    spellIds: Object.keys(config.catalog ?? {}).filter(id => Number.isInteger(config.catalog[id].spellLevel)),
    skillLabels: Object.fromEntries(Object.entries(config.catalog ?? {}).map(([id, definition]) => [id, definition.name])),
    weapons: availableWeapons(config.weaponsByToken?.[token.id], config),
    rangedWeapons: availableRangedWeapons(config.rangedWeaponsByToken?.[token.id], config),
    weaponLabels: { ...weaponNames(config, "weapon"), ...weaponNames(config, "ranged-weapon") },
  }, token, catalog);
}
