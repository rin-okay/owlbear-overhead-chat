import { CUSTOM_ID, customSkill } from "./combat-catalog.js?v=3.1.0";
import { DEFAULT_WEAPON, SKILLS, SPELLS, availableCustomSkills, availableRangedWeapons, availableSpells,
  availableWeapons, weaponNames } from "./skills.js?v=3.5.2";

const parameterFields = ["parameter", "targetLimit"];
const catalogFields = { spell: "spellsByToken", weapon: "weaponsByToken", "ranged-weapon": "rangedWeaponsByToken",
  skill: "customSkillsByToken", ability: "customSkillsByToken" };

export function catalogEntries(config) {
  return [
    ...SPELLS.map((id) => ({
      id, kind: "spell", category: id === "heart" || id === "sleep" ? "skill" : "spell",
      name: SKILLS[id].name, fields: parameterFields.filter((field) => SKILLS[id][field]),
      always: id === "sleep",
    })),
    ...["weapon", "ranged-weapon"].flatMap((kind) => Object.entries(weaponNames(config, kind))
      .map(([id, name]) => ({ id, kind, name }))),
    ...Object.entries(config.catalog ?? {}).flatMap(([id, definition]) => CUSTOM_ID.test(id) && customSkill(definition)
      ? [{ id, kind: definition.kind, name: definition.name }] : []),
  ];
}

export function grantedIds(config, kind, token) {
  if (kind === "spell") return availableSpells(config, token);
  if (kind === "weapon") return availableWeapons(config.weaponsByToken?.[token], config);
  if (kind === "ranged-weapon") return availableRangedWeapons(config.rangedWeaponsByToken?.[token], config);
  return availableCustomSkills(config, token);
}

export function updateGrant(config, token, entry, grant, parameters) {
  const field = catalogFields[entry.kind];
  const stored = config[field]?.[token];
  const ids = new Set(Array.isArray(stored) ? stored.filter(id => typeof id === "string") : []);
  const added = grant && !ids.has(entry.id);
  if (grant) ids.add(entry.id);
  else ids.delete(entry.id);
  config[field] = { ...config[field], [token]: [...ids].filter((id) => id !== DEFAULT_WEAPON) };
  if (entry.kind === "spell" && (parameters || !grant)) {
    const tokenParameters = { ...config.spellParametersByToken?.[token] };
    if (!grant) delete tokenParameters[entry.id];
    else {
      const { damage, hitBonus } = tokenParameters[entry.id] ?? {};
      const next = { ...parameters, ...(damage ? { damage } : {}),
        ...(hitBonus !== undefined ? { hitBonus } : {}) };
      if (Object.keys(next).length) tokenParameters[entry.id] = next;
      else delete tokenParameters[entry.id];
    }
    config.spellParametersByToken = { ...config.spellParametersByToken, [token]: tokenParameters };
  }
  return added ? { kind: entry.kind, variant: entry.id, name: entry.name, tokenId: token, id: crypto.randomUUID() } : {};
}
