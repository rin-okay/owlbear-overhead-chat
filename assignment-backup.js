import { normalizeEquipment, normalizeQuickbar, normalizeTokenMovement, quickbarSlots, tokenEquipment, tokenMovement, tokenProfile, withTokenGrants } from "./token-profile.js?v=4.3.21";
import { CUSTOM_ID, DAMAGE_MODIFIERS, DAMAGE_TYPES, customSkill, defaultSpellFormulas, isWeapon, validAppliedEffect, validCombatFormulas, validDice } from "./combat-catalog.js?v=4.3.6";
import {
  DEFAULT_WEAPON, FRIENDLY_FIRE_MODES, RANGED_WEAPONS, SKILLS, SPELLS, TEAMS, WEAPONS,
  availableCustomSkills, availableRangedWeapons, availableSpells, availableWeapons, canCloneSpell,
  friendlyFireMode, tokenTeams, validSpellParameter,
} from "./skills.js?v=4.4.9";
import { ABILITIES, COMBAT_STATS, readTokenStats, validAbilityScore, validAbilitySaves, validSkillBonuses } from "./stats.js?v=4.3.6";
import { weaponDefinition } from "./melee-damage.js?v=4.4.9";
import { skillAnimationSource } from "./skill-animation.js?v=4.4.9";
import { validWeaponDelay } from "./weapon-timing.js?v=4.4.9";
import { normalizeCondition, TOKEN_CONDITIONS } from "./conditions.js?v=4.3.21";
import { chronicleTokenTag, readChronicleToken } from "./chronicle-source.js?v=4.2.22";
import { genericActions } from "./generic-actions.js?v=4.4.12";

export const CATALOG_BACKUP = "overhead-chat-catalog";
export const TOKEN_BACKUP = "overhead-chat-token";
const record = (value) => value && typeof value === "object" && !Array.isArray(value);
const bounded = (value, min, max) => Number.isSafeInteger(value) && value >= min && value <= max;
const sound = (value) => typeof value === "string" && (value === "" || /^(?:\$\.)?[\w-]{1,80}$/.test(value));
const requireValid = (valid, message) => { if (!valid) throw Error(message); };
const grantFields = ["weaponsByToken", "rangedWeaponsByToken", "spellsByToken", "customSkillsByToken", "teamsByToken"];

export function saveBackup(type, data, filename) {
  const url = URL.createObjectURL(new Blob([JSON.stringify({ type, version: type === TOKEN_BACKUP ? 2 : 1, data }, null, 2)], { type: "application/json" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = filename + ".json";
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

export async function readBackup(file, type) {
  requireValid(file.size <= 2 * 1024 * 1024, "The backup file is larger than 2 MB.");
  let backup;
  try { backup = JSON.parse(await file.text()); } catch { throw Error("Choose a valid JSON backup."); }
  requireValid(backup?.type === type && record(backup.data) &&
    (backup.version === 1 || type === TOKEN_BACKUP && backup.version === 2 && record(backup.data.setup)),
    type === TOKEN_BACKUP ? "Choose an Overhead Chat token backup." : "Choose an Overhead Chat catalog backup.");
  if (backup.version === 1 && type === TOKEN_BACKUP) {
    const { setup, ...data } = backup.data;
    return data;
  }
  return backup.data;
}

function checkCatalog(catalog) {
  requireValid(record(catalog) && Object.keys(catalog).length <= 1000, "The catalog contains invalid definitions.");
  for (const [id, definition] of Object.entries(catalog)) {
    const name = definition?.name;
    requireValid(typeof name === "string" && name.trim() && name.length <= 80, "A definition has an invalid name.");
    if (isWeapon(definition.kind)) {
      const stock = definition.kind === "weapon" ? WEAPONS : RANGED_WEAPONS;
      requireValid((CUSTOM_ID.test(id) || Object.hasOwn(stock, id)) &&
        Object.hasOwn(stock, definition.animation) &&
        (definition.appliedEffect === undefined || validAppliedEffect(definition.appliedEffect) && definition.appliedEffect.target === "hit") &&
        (definition.damageRows === undefined ? validDice(definition.dice) &&
          DAMAGE_TYPES.includes(definition.damageType) && Object.hasOwn(DAMAGE_MODIFIERS, definition.modifier) &&
          bounded(definition.damageBonus, -99, 99) && bounded(definition.hitBonus, -99, 99)
          : validCombatFormulas(definition, { required: true })) &&
        ["sound", "swingSound", "hitSound", "missSound"].every(key => definition[key] === undefined || sound(definition[key])) &&
        ["hitDelay", "soundDelay", "swingDelay", "hitSoundDelay", "missDelay"].every(key =>
          definition[key] === undefined || validWeaponDelay(definition[key])),
        "Invalid weapon definition: " + name);
    } else {
      requireValid(CUSTOM_ID.test(id) && customSkill(definition) &&
        (definition.spellBase === undefined || canCloneSpell(definition.spellBase)) &&
        (!definition.animationClone || skillAnimationSource(definition.animationClone.kind, definition.animationClone.id)) &&
        (definition.dice == null || validDice(definition.dice)) &&
        ["castSound", "hitSound", "missSound", "loopSound"].every(key => definition[key] === undefined || sound(definition[key])) &&
        ["castDelay", "missDelay"].every(key => definition[key] === undefined || bounded(definition[key], 0, 10000)), "Invalid skill definition: " + name);
    }
  }
  return catalog;
}

export function catalogSnapshot(config) {
  return { catalog: config.catalog ?? {}, spellSounds: config.spellSounds ?? {},
    enabled: config.enabled === true, friendlyFire: friendlyFireMode(config) };
}

export function importCatalog(config, data) {
  const catalog = checkCatalog(data.catalog);
  requireValid(record(data.spellSounds) && typeof data.enabled === "boolean" && FRIENDLY_FIRE_MODES.includes(data.friendlyFire),
    "The file contains invalid spell or combat settings.");
  for (const [id, cue] of Object.entries(data.spellSounds)) {
    requireValid(SPELLS.includes(id) && record(cue) &&
      ["castSound", "hitSound", "loopSound"].every(key => sound(cue[key])) &&
      bounded(cue.castDelay, 0, 10000) && (cue.missSound === undefined || sound(cue.missSound)) &&
      ["hitDelay", "missDelay"].every(key => cue[key] === undefined || bounded(cue[key], 0, 10000)) &&
      (cue.combat === undefined || defaultSpellFormulas(id, SKILLS[id]) && validCombatFormulas(cue.combat, { required: true })),
      "Invalid spell settings: " + id);
  }
  config.catalog = { ...config.catalog, ...catalog };
  config.spellSounds = { ...config.spellSounds, ...data.spellSounds };
  config.enabled = data.enabled;
  config.friendlyFire = data.friendlyFire;
}

function spellParameters(values, spells) {
  requireValid(record(values), "The spell options are invalid.");
  return Object.fromEntries(Object.entries(values).filter(([id]) => spells.includes(id)).map(([id, saved]) => {
    const fields = typeof saved === "number" ? { parameter: saved } : saved;
    requireValid(record(fields) && Object.entries(fields).every(([field, value]) =>
      field === "unassignedByDefault" ? value === true
        : ["parameter", "targetLimit", "damage", "hitBonus", "combat"].includes(field) && validSpellParameter(id, value, field)), "Invalid spell options: " + id);
    return [id, fields];
  }));
}

export function tokenSnapshot(config, token) {
  config = withTokenGrants(config, [token]);
  const id = token.id;
  const grants = {
    weaponsByToken: availableWeapons(config.weaponsByToken?.[id], config),
    rangedWeaponsByToken: availableRangedWeapons(config.rangedWeaponsByToken?.[id], config),
    spellsByToken: availableSpells(config, id),
    customSkillsByToken: availableCustomSkills(config, id),
    teamsByToken: tokenTeams(config, id),
  };
  const autoHotkeys = config.autoHotkeySkillsByToken?.[id];
  if (Array.isArray(autoHotkeys) && autoHotkeys.length) {
    const granted = new Set([...grants.spellsByToken, ...grants.customSkillsByToken]);
    grants.autoHotkeySkillsByToken = autoHotkeys.filter(id => granted.has(id));
  }
  const { scores, details, editable, saves, skillBonuses } = readTokenStats(token);
  const equipment = tokenEquipment(token);
  const profile = tokenProfile(token);
  const movement = tokenMovement(token);
  const quickbar = quickbarSlots(profile.quickbar);
  const actions = profile.genericActions && genericActions(profile.genericActions, profile.genericActionOrder);
  const catalog = Object.fromEntries([
    ...grants.weaponsByToken.map(id => [id, weaponDefinition(config, "weapon", id)]),
    ...grants.rangedWeaponsByToken.map(id => [id, weaponDefinition(config, "ranged-weapon", id)]),
    ...grants.customSkillsByToken.map(id => [id, config.catalog[id]]),
    ...setupReferences({ equipment, quickbar }).flatMap(id => Object.hasOwn(config.catalog ?? {}, id) ? [[id, config.catalog[id]]] : []),
  ]);
  return { name: token.name || "Character", stats: { scores, details, editable, ...(Object.keys(saves).length ? { saves } : {}),
    ...(Object.keys(skillBonuses).length ? { skillBonuses } : {}) }, grants, catalog,
    spellParameters: spellParameters(config.spellParametersByToken?.[id] ?? {}, grants.spellsByToken), setup: {
      equipment, quickbar, ...(movement ? { movement } : {}),
      ...(actions ? { genericActions: actions, genericActionOrder: Object.keys(actions) } : {}),
      ...(profile.combatDefinitions ? { combatDefinitions: profile.combatDefinitions } : {}),
      ...(profile.conditionDefinitions ? { conditionDefinitions: profile.conditionDefinitions,
        conditionGrants: Object.fromEntries(Object.entries(token.metadata?.[TOKEN_CONDITIONS]?.grants ?? {}).filter(([id]) =>
          Object.hasOwn(profile.conditionDefinitions, id))) } : {}),
    } };
}

function setupReferences({ equipment = {}, quickbar = [] } = {}) {
  return [equipment.weapon, equipment.rangedWeapon, ...quickbar.map(slot => slot?.skill ?? slot?.weapon)]
    .filter((id) => typeof id === "string");
}

function readTokenSetup(setup) {
  if (setup === undefined) return;
  requireValid(record(setup) && record(setup.equipment) && Array.isArray(setup.quickbar) && setup.quickbar.length === 10,
    "This token backup has invalid equipment or quickbar slots.");
  const equipment = normalizeEquipment(setup.equipment);
  const movement = normalizeTokenMovement(setup.movement);
  requireValid(setup.movement === undefined || movement, "This token backup has invalid movement settings.");
  for (const [field, stock] of [["weapon", WEAPONS], ["rangedWeapon", RANGED_WEAPONS]]) {
    const id = equipment[field];
    requireValid(setup.equipment[field] === undefined || id && (Object.hasOwn(stock, id) || CUSTOM_ID.test(id)),
      "This token backup has invalid equipped weapons.");
  }
  requireValid(setup.equipment.facing === undefined || equipment.facing !== undefined, "This token backup has an invalid facing.");
  const quickbar = setup.quickbar.map((value) => {
    if (value === null) return null;
    const slot = normalizeQuickbar(value);
    requireValid(slot && (slot.kind !== "spell" || ["spear", "ranged"].includes(slot.skill) || SPELLS.includes(slot.skill) || CUSTOM_ID.test(slot.skill)),
      "This token backup has an invalid quickbar slot.");
    return slot;
  });
  const actions = setup.genericActions && genericActions(setup.genericActions, setup.genericActionOrder);
  if (actions) requireValid(record(setup.genericActions) && Object.keys(actions).length === Object.keys(setup.genericActions).length,
    "This token backup has invalid generic actions.");
  const combat = setup.combatDefinitions && checkCatalog(setup.combatDefinitions);
  let conditions, conditionGrants;
  if (setup.conditionDefinitions !== undefined) {
    requireValid(record(setup.conditionDefinitions) && Object.keys(setup.conditionDefinitions).length <= 100 &&
      record(setup.conditionGrants ?? {}), "This token backup has invalid effects.");
    conditions = Object.fromEntries(Object.entries(setup.conditionDefinitions).map(([id, value]) => {
      requireValid(/^condition-[a-z0-9-]{1,70}$/.test(id), "This token backup has an invalid effect ID.");
      return [id, normalizeCondition(value)];
    }));
    conditionGrants = Object.fromEntries(Object.entries(setup.conditionGrants ?? {}).map(([id, options]) => {
      requireValid(Object.hasOwn(conditions, id) && record(options), "This token backup has an invalid effect grant.");
      normalizeCondition({ ...conditions[id], ...options });
      return [id, options];
    }));
  }
  return { equipment, quickbar, ...(movement ? { movement } : {}), ...(actions ? { genericActions: actions, genericActionOrder: Object.keys(actions) } : {}),
    ...(combat ? { combatDefinitions: combat } : {}),
    ...(conditions ? { conditionDefinitions: conditions, conditionGrants } : {}) };
}

export function importToken(config, tokenId, data) {
  const catalog = { ...checkCatalog(data.catalog), ...data.setup?.combatDefinitions };
  const { stats, grants } = data;
  const setup = readTokenSetup(data.setup);
  requireValid(record(stats?.scores) && record(stats?.details) && typeof stats.editable === "boolean" &&
    Object.keys(ABILITIES).every(key => validAbilityScore(stats.scores[key])) &&
    (stats.saves === undefined || validAbilitySaves(stats.saves)) &&
    (stats.skillBonuses === undefined || validSkillBonuses(stats.skillBonuses)) &&
    Object.entries(COMBAT_STATS).every(([key, { minimum, maximum }]) =>
      bounded(stats.details[key], minimum, maximum ?? Number.MAX_SAFE_INTEGER)), "This token backup has invalid stats.");
  requireValid(record(grants) && grantFields.every(key => Array.isArray(grants[key]) &&
    grants[key].length <= 1000 && grants[key].every(id => typeof id === "string")), "This token backup has invalid assignments.");

  const { weaponsByToken: weapons, rangedWeaponsByToken: ranged, spellsByToken: spells, customSkillsByToken: skills, teamsByToken: teams } = grants;
  requireValid(weapons.every(id => catalog[id]?.kind === "weapon" || Object.hasOwn(WEAPONS, id)) &&
    ranged.every(id => catalog[id]?.kind === "ranged-weapon" || Object.hasOwn(RANGED_WEAPONS, id)) &&
    skills.every(id => CUSTOM_ID.test(id) && customSkill(catalog[id])) && spells.every(id => SPELLS.includes(id) && id !== "sleep") &&
    teams.every(team => TEAMS.includes(team)), "This token backup references an unknown assignment.");

  const autoHotkeys = grants.autoHotkeySkillsByToken ?? [];
  const hotkeyable = new Set([...spells, ...skills]);
  requireValid(Array.isArray(autoHotkeys) && autoHotkeys.length <= 1000 && autoHotkeys.every(id => hotkeyable.has(id)),
    "This token backup has invalid automatic shortcut assignments.");

  const params = spellParameters(data.spellParameters, spells);
  const definitions = { ...config.catalog };
  const owned = setup?.combatDefinitions ? { ...setup.combatDefinitions } : {};
  const owner = { id: tokenId, name: data.name };
  const remap = new Map();
  const used = new Set([...weapons, ...ranged, ...skills, ...setupReferences(setup)]);
  const sameDefinition = (a, b) => a && Object.keys(a).length === Object.keys(b).length &&
    Object.entries(b).every(([key, value]) => JSON.stringify(value) === JSON.stringify(a[key]));
  for (const [id, definition] of Object.entries(catalog)) {
    if (Object.hasOwn(owned, id) || readChronicleToken(definition.chronicleToken)) {
      owned[id] = { ...definition, chronicleToken: chronicleTokenTag(owner, definition.chronicleToken?.source) };
      continue;
    }
    if (!used.has(id)) continue;
    const previous = definitions[id] ?? (isWeapon(definition.kind)
      ? weaponDefinition({ catalog: definitions }, definition.kind, id) : undefined);
    // Keep existing stock overrides and custom definitions in use by other characters.
    if (sameDefinition(previous, definition)) continue;
    const equivalent = previous && Object.entries(definitions).find(([other, entry]) =>
      CUSTOM_ID.test(other) && sameDefinition(entry, definition))?.[0];
    const target = !previous ? id : equivalent ?? "custom-" + crypto.randomUUID();
    definitions[target] = definition;
    remap.set(id, target);
  }
  config.catalog = definitions;
  for (const key of grantFields) {
    const ids = [...new Set(grants[key].map(id => remap.get(id) ?? id))];
    config[key] = { ...config[key], [tokenId]: key === "weaponsByToken" ? ids.filter(id => id !== DEFAULT_WEAPON) : ids };
  }
  config.spellParametersByToken = { ...config.spellParametersByToken, [tokenId]: params };
  if (autoHotkeys.length || Object.hasOwn(config.autoHotkeySkillsByToken ?? {}, tokenId)) {
    config.autoHotkeySkillsByToken = { ...config.autoHotkeySkillsByToken,
      [tokenId]: [...new Set(autoHotkeys.map(id => remap.get(id) ?? id))] };
  }
  if (setup) {
    if (Object.keys(owned).length || setup.combatDefinitions) setup.combatDefinitions = owned;
    if (setup.conditionDefinitions) setup.conditionDefinitions = Object.fromEntries(Object.entries(setup.conditionDefinitions).map(([id, value]) =>
      [id, { ...value, chronicleToken: chronicleTokenTag(owner, value.chronicleToken?.source) }]));
    for (const field of ["weapon", "rangedWeapon"]) {
      const mapped = remap.get(setup.equipment[field]);
      if (mapped) setup.equipment[field] = mapped;
    }
    for (const slot of setup.quickbar) {
      if (slot?.skill && remap.has(slot.skill)) slot.skill = remap.get(slot.skill);
      if (slot?.weapon && remap.has(slot.weapon)) slot.weapon = remap.get(slot.weapon);
    }
  }
  const restoredStats = {
    scores: Object.fromEntries(Object.keys(ABILITIES).map(key => [key, stats.scores[key]])),
    details: Object.fromEntries(Object.keys(COMBAT_STATS).map(key => [key, stats.details[key]])),
    ...(stats.saves && Object.keys(stats.saves).length ? { saves: stats.saves } : {}),
    ...(stats.skillBonuses && Object.keys(stats.skillBonuses).length ? { skillBonuses: stats.skillBonuses } : {}),
    editable: stats.editable,
  };
  const conditionGrants = setup?.conditionGrants;
  if (setup) delete setup.conditionGrants;
  return { stats: restoredStats, setup: !setup && Object.keys(owned).length ? { combatDefinitions: owned } : setup,
    ...(conditionGrants !== undefined ? { conditionGrants } : {}) };
}

export function restoredConditions(item, scopedGrants) {
  if (scopedGrants === undefined) return;
  const current = item?.metadata?.[TOKEN_CONDITIONS] ?? {};
  const owned = tokenProfile(item).conditionDefinitions ?? {};
  const grants = Object.fromEntries(Object.entries(current.grants ?? {}).filter(([id]) => !Object.hasOwn(owned, id)));
  return { ...current, grants: { ...grants, ...scopedGrants } };
}
