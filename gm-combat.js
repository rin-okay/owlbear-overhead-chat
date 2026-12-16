import { readChronicleToken } from "./chronicle-source.js?v=4.8.16";
import { CUSTOM_ID } from "./combat-catalog.js?v=4.8.16";
import { DEFAULT_WEAPON, SKILLS, SPELLS, availableCustomSkills, availableRangedWeapons, availableSpells,
  availableWeapons, configuredSkill, weaponNames } from "./skills.js?v=4.8.16";

const parameterFields = ["parameter", "targetLimit"];
const catalogFields = { spell: "spellsByToken", weapon: "weaponsByToken", "ranged-weapon": "rangedWeaponsByToken",
  skill: "customSkillsByToken", ability: "customSkillsByToken" };

export function catalogEntries(config) {
  const tag = id => {
    const source = readChronicleToken(config.catalog?.[id]?.chronicleToken);
    return source && CUSTOM_ID.test(id) ? { chronicleToken: source } : {};
  };
  return [
    ...SPELLS.map((id) => ({
      id, kind: "spell", category: id === "heart" || id === "sleep" ? "skill" : "spell",
      name: SKILLS[id].name, fields: parameterFields.filter((field) => SKILLS[id][field]),
      always: id === "sleep",
    })),
    ...["weapon", "ranged-weapon"].flatMap((kind) => Object.entries(weaponNames(config, kind))
      .map(([id, name]) => ({ id, kind, name, ...tag(id) }))),
    ...Object.entries(config.catalog ?? {}).flatMap(([id, definition]) => CUSTOM_ID.test(id) && configuredSkill(config, id)
      ? [{ id, kind: definition.kind, name: definition.name,
        ...(Number.isInteger(definition.spellLevel) ? { category: "spell" } : {}), ...tag(id) }] : []),
  ];
}

export function deleteCustomDefinition(config, id, expected) {
  if (!CUSTOM_ID.test(id)) throw Error("Only custom definitions can be deleted.");
  const definition = config.catalog?.[id];
  if (!definition || JSON.stringify(definition) !== expected) {
    throw Error("This definition changed. Open its menu again before deleting it.");
  }
  const catalog = { ...config.catalog };
  delete catalog[id];
  config.catalog = catalog;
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
  if (["spell", "skill", "ability"].includes(entry.kind) && (added || !grant)) {
    const queued = new Set(config.autoHotkeySkillsByToken?.[token] ?? []);
    if (added) queued.add(entry.id);
    else queued.delete(entry.id);
    config.autoHotkeySkillsByToken = { ...config.autoHotkeySkillsByToken, [token]: [...queued] };
  }
  if (entry.kind === "spell" && (added || parameters || !grant)) {
    const tokenParameters = { ...config.spellParametersByToken?.[token] };
    if (!grant) delete tokenParameters[entry.id];
    else {
      const { damage, hitBonus, combat, unassignedByDefault } = tokenParameters[entry.id] ?? {};
      const next = { ...parameters, ...(added || unassignedByDefault === true ? { unassignedByDefault: true } : {}),
        ...(damage ? { damage } : {}), ...(combat ? { combat } : {}),
        ...(hitBonus !== undefined ? { hitBonus } : {}) };
      if (Object.keys(next).length) tokenParameters[entry.id] = next;
      else delete tokenParameters[entry.id];
    }
    config.spellParametersByToken = { ...config.spellParametersByToken, [token]: tokenParameters };
  }
  return added ? { kind: entry.kind, variant: entry.id, name: entry.name, tokenId: token, id: crypto.randomUUID() } : {};
}
