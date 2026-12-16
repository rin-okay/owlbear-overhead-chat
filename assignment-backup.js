import { normalizeEquipment, normalizeQuickbar, normalizeTokenMovement, quickbarSlots, tokenEquipment, tokenMovement, tokenProfile, withTokenGrants } from "./token-profile.js?v=4.8.15";
import { CUSTOM_ID, customSkill, defaultSpellFormulas, isWeapon, validAppliedEffect, validCombatFormulas } from "./combat-catalog.js?v=4.8.15";
import {
  DEFAULT_WEAPON, FRIENDLY_FIRE_MODES, RANGED_WEAPONS, SKILLS, SPELLS, TEAMS, WEAPONS,
  availableCustomSkills, availableRangedWeapons, availableSpells, availableWeapons, canCloneSpell,
  friendlyFireMode, tokenTeams, validSpellParameter,
} from "./skills.js?v=4.8.15";
import { ABILITIES, COMBAT_STATS, TOKEN_STATS, abilityModifier, armorClassTotal, armorFields, validArmorClass, readTokenStats, validAbilityScore, validAbilitySaves, validSkillBonuses } from "./stats.js?v=4.8.15";
import { weaponDefinition } from "./melee-damage.js?v=4.8.15";
import { skillAnimationSource } from "./skill-animation.js?v=4.8.15";
import { validWeaponDelay } from "./weapon-timing.js?v=4.8.15";
import { normalizeCondition, TOKEN_CONDITIONS } from "./conditions.js?v=4.8.15";
import { chronicleTokenTag } from "./chronicle-source.js?v=4.8.15";
import { genericActions } from "./generic-actions.js?v=4.8.15";

const TOKEN_BACKUP = "overhead-chat-token";
const record = (value) => value && typeof value === "object" && !Array.isArray(value);
const bounded = (value, min, max) => Number.isSafeInteger(value) && value >= min && value <= max;
const sound = (value) => typeof value === "string" && (value === "" || /^(?:\$\.)?[\w-]{1,80}$/.test(value));
const requireValid = (valid, message) => { if (!valid) throw Error(message); };
const grantFields = ["weaponsByToken", "rangedWeaponsByToken", "spellsByToken", "customSkillsByToken", "teamsByToken"];

export function saveTokenBackup(data, filename) {
  const url = URL.createObjectURL(new Blob([JSON.stringify({ type: TOKEN_BACKUP, version: 2, data }, null, 2)], { type: "application/json" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = filename + ".json";
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

export async function readTokenBackup(file) {
  requireValid(file.size <= 2 * 1024 * 1024, "The backup file is larger than 2 MB.");
  let backup;
  try { backup = JSON.parse(await file.text()); } catch { throw Error("Choose a valid JSON backup."); }
  requireValid(backup?.type === TOKEN_BACKUP && backup.version === 2 && record(backup.data?.setup),
    "Choose a version 2 Overhead Chat token backup.");
  return backup.data;
}

function completeStockWeapons(catalog) {
  return Object.fromEntries(Object.entries(catalog).map(([id, definition]) => {
    const stock = definition?.kind === "weapon" ? WEAPONS : definition?.kind === "ranged-weapon" ? RANGED_WEAPONS : null;
    return [id, stock && Object.hasOwn(stock, id) ? weaponDefinition({ catalog }, definition.kind, id) : definition];
  }));
}

function checkCatalog(catalog) {
  requireValid(record(catalog) && Object.keys(catalog).length <= 1000, "The catalog contains invalid definitions.");
  const complete = completeStockWeapons(catalog);
  for (const [id, definition] of Object.entries(complete)) {
    const name = definition?.name;
    requireValid(typeof name === "string" && name.trim() && name.length <= 80, "A definition has an invalid name.");
    if (isWeapon(definition.kind)) {
      const stock = definition.kind === "weapon" ? WEAPONS : RANGED_WEAPONS;
      requireValid((CUSTOM_ID.test(id) || Object.hasOwn(stock, id)) &&
        Object.hasOwn(stock, definition.animation) &&
        (definition.appliedEffect === undefined || validAppliedEffect(definition.appliedEffect) && definition.appliedEffect.target === "hit") &&
        validCombatFormulas(definition, { required: true }) &&
        ["sound", "swingSound", "hitSound", "missSound"].every(key => definition[key] === undefined || sound(definition[key])) &&
        ["hitDelay", "soundDelay", "swingDelay", "hitSoundDelay", "missDelay"].every(key =>
          definition[key] === undefined || validWeaponDelay(definition[key])),
        "Invalid weapon definition: " + name);
    } else {
      requireValid(CUSTOM_ID.test(id) && customSkill(definition) &&
        (definition.spellBase === undefined || canCloneSpell(definition.spellBase)) &&
        (!definition.animationClone || skillAnimationSource(definition.animationClone.kind, definition.animationClone.id)) &&
        ["castSound", "hitSound", "missSound", "loopSound"].every(key => definition[key] === undefined || sound(definition[key])) &&
        ["castDelay", "missDelay"].every(key => definition[key] === undefined || bounded(definition[key], 0, 10000)), "Invalid skill definition: " + name);
    }
  }
  return complete;
}

export function catalogSnapshot(config) {
  return { catalog: completeStockWeapons(config.catalog ?? {}), spellSounds: config.spellSounds ?? {},
    enabled: config.enabled !== false, friendlyFire: friendlyFireMode(config) };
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
    const fields = saved;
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
  const { scores, details, editable, saves, skillBonuses, armorClass } = readTokenStats(token);
  const savedArmor = token.metadata?.[TOKEN_STATS]?.armorClass;
  const hasArmorClass = validArmorClass(savedArmor, savedArmor?.dex ?? armorClass.dex);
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
  for (const id of Object.keys(profile.combatDefinitions ?? {})) delete catalog[id];
  return { name: token.name || "Character", stats: { scores, details, editable, ...(hasArmorClass ? { armorClass } : {}), ...(Object.keys(saves).length ? { saves } : {}),
    ...(Object.keys(skillBonuses).length ? { skillBonuses } : {}) }, grants, catalog: completeStockWeapons(catalog),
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
  const setup = readTokenSetup(data.setup);
  const catalog = { ...checkCatalog(data.catalog), ...setup.combatDefinitions };
  const { stats, grants } = data;
  requireValid(record(stats?.scores) && record(stats?.details) && typeof stats.editable === "boolean" &&
    Object.keys(ABILITIES).every(key => validAbilityScore(stats.scores[key])) &&
    (stats.saves === undefined || validAbilitySaves(stats.saves)) &&
    (stats.armorClass === undefined || validArmorClass(stats.armorClass) && armorClassTotal(stats.armorClass) === stats.details.ac) &&
    (stats.skillBonuses === undefined || validSkillBonuses(stats.skillBonuses)) &&
    Object.entries(COMBAT_STATS).every(([key, { minimum, maximum, optional }]) =>
      optional && stats.details[key] === undefined || bounded(stats.details[key], minimum, maximum ?? Number.MAX_SAFE_INTEGER)), "This token backup has invalid stats.");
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
  const owned = setup.combatDefinitions ? { ...setup.combatDefinitions } : {};
  const owner = { id: tokenId, name: data.name };
  const remap = new Map();
  const used = new Set([...weapons, ...ranged, ...skills, ...setupReferences(setup)]);
  const sameDefinition = (a, b) => a && Object.keys(a).length === Object.keys(b).length &&
    Object.entries(b).every(([key, value]) => JSON.stringify(value) === JSON.stringify(a[key]));
  for (const [id, definition] of Object.entries(catalog)) {
    if (Object.hasOwn(owned, id)) {
      owned[id] = { ...definition, chronicleToken: chronicleTokenTag(owner, definition.chronicleToken?.source) };
      continue;
    }
    if (!used.has(id)) continue;
    const existing = definitions[id];
    const previous = isWeapon(definition.kind) && (!existing || existing.kind === definition.kind)
      ? weaponDefinition({ catalog: definitions }, definition.kind, id) : existing;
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
  const restoredStats = {
    scores: Object.fromEntries(Object.keys(ABILITIES).map(key => [key, stats.scores[key]])),
    details: Object.fromEntries(Object.keys(COMBAT_STATS).flatMap(key => stats.details[key] === undefined ? [] : [[key, stats.details[key]]])),
    ...(stats.armorClass ? { armorClass: {
      ...armorFields(stats.armorClass),
      other: stats.details.ac - stats.armorClass.base - stats.armorClass.armor - abilityModifier(stats.scores.dex),
    } } : {}),
    ...(stats.saves && Object.keys(stats.saves).length ? { saves: stats.saves } : {}),
    ...(stats.skillBonuses && Object.keys(stats.skillBonuses).length ? { skillBonuses: stats.skillBonuses } : {}),
    editable: stats.editable,
  };
  const { conditionGrants } = setup;
  delete setup.conditionGrants;
  return { stats: restoredStats, setup,
    ...(conditionGrants !== undefined ? { conditionGrants } : {}) };
}

export function restoredConditions(item, scopedGrants) {
  if (scopedGrants === undefined) return;
  const current = item?.metadata?.[TOKEN_CONDITIONS] ?? {};
  const owned = tokenProfile(item).conditionDefinitions ?? {};
  const grants = Object.fromEntries(Object.entries(current.grants ?? {}).filter(([id]) => !Object.hasOwn(owned, id)));
  return { ...current, grants: { ...grants, ...scopedGrants } };
}
