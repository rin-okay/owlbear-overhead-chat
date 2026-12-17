import { sameData } from "./same-data.js?v=4.9.10";
import { chronicleTokenTag, readChronicleToken } from "./chronicle-source.js?v=4.9.10";
import { DAMAGE_TYPES, mergeDamage } from "./combat-catalog.js?v=4.9.10";
import { canSpeak, isPublicToken } from "./rules.js?v=4.9.10";
import { ABILITIES } from "./stats.js?v=4.9.10";
import { fillQuickbar, TOKEN_PROFILE, tokenProfile, updateTokenProfile } from "./token-profile.js?v=4.9.10";

export const CONDITION_KEY = "chat.overhead.condition-definition.v1/";
const SPELL_CONDITION = "chat.overhead.spell-condition.v1/";
export const TOKEN_CONDITIONS = "chat.overhead.conditions.v1";
export const CONDITION_ANIMATION = "chat.overhead.condition-animation.v1";
export const CONDITION_TEXT_MARKER = "text";
export const CONDITION_MODES = ["normal", "advantage", "disadvantage"];
export const INCOMING_ATTACK_MODES = [...CONDITION_MODES, "prone"];
export const ABILITY_CHECK_MODES = [...CONDITION_MODES, "fail-sight"];
export const CONDITION_SCOPES = { any: "Any damage", weapon: "Weapon attacks", "strength-melee": "Strength melee attacks", "finesse-ranged": "Finesse or ranged weapon attacks" };
export const MAX_CONDITION_STACKS = 99;
export const CONDITION_MARKERS = Object.fromEntries(["blue", "green", "purple", "red", "yellow"].map(color =>
  ["generic.marker.simple." + color + ".loop", color]));
const abilityKeys = Object.keys(ABILITIES);
const textId = /^[a-z0-9][a-z0-9-]{0,79}$/;
const maxActive = 8;
const regularConditions = ["prone", "blinded", "restrained", "paralyzed", "unconscious", "incapacitated", "concentrating", "flanking"];
const maxGranted = 64;
const maxBonusDice = 20;
const dieSizes = [4, 6, 8, 10, 12, 20];
const isRecord = v => v && typeof v === "object" && !Array.isArray(v);
const bounded = (n, min, max) => Number.isInteger(n) && n >= min && n <= max;

const builtinConditions = {
  flanking: { name: "Flanking", kind: "buff", duration: 1, marker: CONDITION_TEXT_MARKER,
    attack: { mode: "advantage" } },
  concentrating: { name: "Concentrating", kind: "buff", duration: 10, marker: CONDITION_TEXT_MARKER },
  prone: { name: "Prone", kind: "debuff", duration: 1, marker: CONDITION_TEXT_MARKER,
    attack: { mode: "disadvantage" }, incomingAttack: "prone" },
  blinded: { name: "Blinded", kind: "debuff", duration: 1, marker: CONDITION_TEXT_MARKER,
    attack: { mode: "disadvantage" }, incomingAttack: "advantage", abilityCheck: "fail-sight" },
  restrained: { name: "Restrained", kind: "debuff", duration: 1, marker: CONDITION_TEXT_MARKER,
    attack: { mode: "disadvantage" }, incomingAttack: "advantage", saves: { dex: { mode: "disadvantage" } } },
  paralyzed: { name: "Paralyzed", kind: "debuff", duration: 1, marker: CONDITION_TEXT_MARKER,
    incomingAttack: "advantage", criticalNear: true, preventsAttacks: true },
  unconscious: { name: "Unconscious", kind: "debuff", duration: 1, marker: CONDITION_TEXT_MARKER,
    incomingAttack: "advantage", criticalNear: true, preventsAttacks: true },
  incapacitated: { name: "Incapacitated", kind: "debuff", duration: 1, marker: CONDITION_TEXT_MARKER,
    preventsAttacks: true },
  reckless: { name: "Reckless", kind: "buff", duration: 1, marker: CONDITION_TEXT_MARKER,
    incomingAttack: "advantage", strengthAttack: true },
  bless: { name: "Bless", kind: "buff", duration: 10, marker: "bless", attack: { dice: [{ count: 1, sides: 4, factor: 1 }] },
    saves: { all: { dice: [{ count: 1, sides: 4, factor: 1 }] } } },
  rage: { name: "Rage", kind: "buff", duration: 10, marker: "generic.marker.simple.red.loop",
    damage: { flat: 2, scope: "strength-melee" }, saves: { str: { mode: "advantage" } } },
  "sneak-attack": { name: "Sneak Attack", kind: "buff", duration: 1, marker: "generic.marker.simple.green.loop",
    damage: { dice: [{ count: 2, sides: 6, factor: 1 }], scope: "weapon", consume: true } },
};

export function parseConditionDice(text) {
  if (!text.trim()) return [];
  const source = text.replace(/\s/g, "").replaceAll("−", "-").toLowerCase();
  const terms = source.match(/[+-]?\d*d\d+/g) ?? [];
  if (terms.join("") !== source || terms.slice(1).some(term => !/^[+-]/.test(term))) {
    throw Error("Use dice such as 1d4, -1d6, or 2d6+1d4.");
  }
  return normalizeDice(terms.map(term => {
    const [, sign, count, sides] = /^([+-]?)(\d*)d(\d+)$/.exec(term);
    return { count: Number(count || 1), sides: Number(sides), factor: sign === "-" ? -1 : 1 };
  }));
}

export function parseConditionModifier(text) {
  const source = text.replace(/\s/g, "").replaceAll("−", "-").toUpperCase();
  const match = /^(?:([+-]?\d+)([+-]INC)?|([+-]?INC))$/.exec(source || "0");
  const flat = Number(match?.[1] ?? 0);
  if (!match || !bounded(flat, -99, 99)) throw Error("Use a whole modifier from −99 to 99, optionally with +INC or -INC.");
  const increment = match[2] ?? match[3];
  return { flat, inc: increment ? increment.startsWith("-") ? -1 : 1 : 0 };
}

export function formatConditionModifier({ flat = 0, inc = 0 } = {}) {
  return inc ? (flat ? String(flat) : "") + (inc < 0 ? "-INC" : "+INC") : String(flat);
}

export function conditionUsesIncrement(definition) {
  return Boolean(definition.attack.inc || definition.damage.inc || Object.values(definition.saves).some(save => save.inc));
}

function normalizeDice(dice = []) {
  if (!Array.isArray(dice) || dice.some(die => !bounded(die?.count, 1, maxBonusDice) ||
      !dieSizes.includes(die.sides) || ![-1, 1].includes(die.factor)) ||
      dice.reduce((sum, die) => sum + die.count, 0) > maxBonusDice) {
    throw Error("Use up to 20 bonus dice per adjustment (d4, d6, d8, d10, d12 or d20).");
  }
  return combineDice(dice);
}

function adjustment(value = {}) {
  const { mode = "normal", flat = 0, dice, inc = 0 } = value ?? {};
  if (!CONDITION_MODES.includes(mode) || !bounded(flat, -99, 99) || !bounded(inc, -1, 1)) {
    throw Error("Choose a roll mode and a whole modifier from −99 to 99, optionally with +INC or -INC.");
  }
  return { mode, flat, dice: normalizeDice(dice), ...(inc ? { inc } : {}) };
}

export function normalizeCondition(value) {
  const name = typeof value?.name === "string" ? value.name.trim() : "";
  if (!name || name.length > 60 || !["buff", "debuff"].includes(value.kind) || !bounded(value.duration, 0, 999) ||
      !(value.marker === "" || value.marker === "bless" || value.marker === CONDITION_TEXT_MARKER || Object.hasOwn(CONDITION_MARKERS, value.marker))) {
    throw Error("Enter a name, an effect type, and a duration from 0 to 999 turns. Use 0 for an effect that lasts until removed.");
  }
  const { scope = "any", consume = false, type = "", ...damage } = value.damage ?? {};
  if (!Object.hasOwn(CONDITION_SCOPES, scope) || typeof consume !== "boolean") throw Error("Choose a valid damage trigger.");
  if (type !== "" && !DAMAGE_TYPES.includes(type)) throw Error("Choose a valid damage type.");
  const saves = Object.fromEntries(["all", ...abilityKeys].flatMap(ability =>
    value.saves?.[ability] ? [[ability, adjustment(value.saves[ability])]] : []));
  const { incomingAttack, abilityCheck, criticalNear, preventsAttacks, strengthAttack } = value;
  const repeat = value.repeatSave;
  if (repeat !== undefined && (!abilityKeys.includes(repeat?.ability) || !["start", "end"].includes(repeat.timing) ||
      !bounded(repeat.dc, 0, 99))) throw Error("Choose a repeat saving throw, turn timing, and DC from 0 to 99.");
  if (incomingAttack !== undefined && !INCOMING_ATTACK_MODES.includes(incomingAttack) ||
      abilityCheck !== undefined && !ABILITY_CHECK_MODES.includes(abilityCheck)) throw Error("Choose a valid roll mode.");
  const chronicleToken = readChronicleToken(value.chronicleToken);
  return { name, kind: value.kind, duration: value.duration, marker: value.marker,
    ...(value.availableToAll === true ? { availableToAll: true } : {}),
    ...(repeat ? { repeatSave: { ability: repeat.ability, timing: repeat.timing, dc: repeat.dc } } : {}),
    ...(chronicleToken ? { chronicleToken } : {}),
    ...(incomingAttack === undefined ? {} : { incomingAttack }),
    ...(abilityCheck === undefined ? {} : { abilityCheck }),
    ...(criticalNear === true ? { criticalNear } : {}),
    ...(preventsAttacks === true ? { preventsAttacks } : {}),
    ...(strengthAttack === true ? { strengthAttack } : {}),
    attack: adjustment(value.attack), damage: { ...adjustment(damage), scope, consume, ...(type ? { type } : {}) }, saves };
}

export function conditionCatalog(metadata, tokens = []) {
  const catalog = Object.fromEntries(Object.entries(builtinConditions).map(([id, value]) => [id, normalizeCondition(value)]));
  for (const [key, value] of Object.entries(metadata ?? {})) {
    if (!key.startsWith(CONDITION_KEY)) continue;
    const id = key.slice(CONDITION_KEY.length);
    if (!textId.test(id) || (!Object.hasOwn(builtinConditions, id) && !id.startsWith("condition-"))) continue;
    try { catalog[id] = normalizeCondition(value); } catch { /* Ignore an unreadable definition. */ }
  }
  return withTokenConditions(catalog, tokens);
}

export function withTokenConditions(catalog, tokens) {
  let combined = catalog;
  for (const token of tokens) {
    for (const [id, definition] of Object.entries(tokenProfile(token).conditionDefinitions ?? {})) {
      if (!id.startsWith("condition-") || !textId.test(id)) continue;
      try {
        const value = normalizeCondition(definition);
        if (combined === catalog) combined = { ...catalog };
        combined[id] = value;
      } catch {}
    }
  }
  return combined;
}

export function linkedSpellCondition(metadata, spell, catalog) {
  const link = metadata?.[SPELL_CONDITION + spell];
  if (!link && spell !== "bless") return;
  catalog ??= conditionCatalog(metadata);
  if (typeof link?.id === "string" && Object.hasOwn(catalog, link.id) && ["caster", "hit", "bless"].includes(link.target)) {
    return { id: link.id, target: link.target, definition: catalog[link.id],
      ...(bounded(link.duration, 1, 999) ? { duration: link.duration } : {}) };
  }
  if (spell === "bless") return { id: "bless", target: "bless", definition: catalog.bless };
}

export async function saveSpellCondition(obr, spell, id, target, current = () => true, duration) {
  if (await obr.player.getRole() !== "GM" || !current()) throw Error("GM access is required.");
  if (!textId.test(spell) || !(spell === "bless" ? target === "bless" && id : ["caster", "hit"].includes(target))) {
    throw Error("Choose a recipient for this spell.");
  }
  if (id && duration !== undefined && !bounded(duration, 1, 999)) throw Error("Enter a duration from 1 to 999 turns.");
  const metadata = await obr.room.getMetadata();
  if (id && !Object.hasOwn(conditionCatalog(metadata), id)) throw Error("This effect is unavailable.");
  if (!current()) throw Error("The room changed. Open the editor again.");
  await obr.room.setMetadata({ [SPELL_CONDITION + spell]: id ? { id, target, ...(duration === undefined ? {} : { duration }) } : undefined });
}

export async function saveCondition(obr, id, value, { current = () => true, token } = {}) {
  if (await obr.player.getRole() !== "GM" || !current()) throw Error("GM access is required.");
  if (!textId.test(id) || (!Object.hasOwn(builtinConditions, id) && !id.startsWith("condition-"))) throw Error("Invalid effect ID.");
  const definition = normalizeCondition(value);
  if (token && Object.hasOwn(tokenProfile(token).conditionDefinitions ?? {}, id)) {
    if (definition.availableToAll) throw Error("Use Create from to share a token-specific effect.");
    return updateTokenProfile(obr, token.id, { gm: true, current }, profile => ({
      ...profile, conditionDefinitions: { ...profile.conditionDefinitions, [id]: definition },
    }));
  }
  const metadata = await obr.room.getMetadata();
  if (!current()) throw Error("The room changed. Open the editor again.");
  const key = CONDITION_KEY + id;
  if (!metadata[key] && Object.keys(metadata).filter(key => key.startsWith(CONDITION_KEY)).length >= 100) {
    throw Error("This room has 100 custom or edited effects.");
  }
  await obr.room.setMetadata({ [key]: definition });
}

function readGrants(token) {
  return (token?.metadata?.[TOKEN_CONDITIONS]?.grants ?? {});
}

export function planConditionImport(metadata, token, entries) {
  const catalog = conditionCatalog(metadata, [token]);
  const beforeGrants = readGrants(token);
  const grants = { ...beforeGrants };
  const definitions = {};
  const previous = {};
  const used = new Set();
  for (const { id, kind, definition, settings, name } of entries) {
    try {
      if (!textId.test(id) || used.has(id)) throw Error("Choose a different effect for this row.");
      const effect = definition ?? catalog[id];
      if (effect?.kind !== kind) throw Error("The mapped effect is unavailable.");
      if (definition) {
        if (!id.startsWith("condition-")) throw Error("Invalid custom effect ID.");
        const key = CONDITION_KEY + id;
        previous[key] = metadata[key];
        definitions[key] = normalizeCondition(definition);
      }
      const options = { ...grants[id], ...settings };
      if (settings?.damage) options.damage = { ...effect.damage, ...grants[id]?.damage, ...settings.damage };
      normalizeCondition({ ...effect, ...options });
      grants[id] = options;
      used.add(id);
    } catch (error) {
      throw Error(name + ": " + error.message);
    }
  }
  if (Object.keys(grants).length > maxGranted) throw Error("This token has too many effect grants.");
  return { beforeGrants, grants, definitions, previous };
}

export function applyConditionImport(token, { beforeGrants, grants }) {
  if (JSON.stringify(readGrants(token)) !== JSON.stringify(beforeGrants)) {
    throw Error("The token’s effect grants changed. Review its assignments and try again.");
  }
  replaceState(token, { grants });
}

export async function writeConditionImport(obr, { definitions, previous }, current) {
  const keys = Object.keys(definitions);
  if (!keys.length) return;
  if (await obr.player.getRole() !== "GM" || !current()) throw Error("GM access is required.");
  const metadata = await obr.room.getMetadata();
  if (keys.some(key => JSON.stringify(metadata[key]) !== JSON.stringify(previous[key])) || !current()) {
    throw Error("The room’s effects changed. Review the assignments and try again.");
  }
  if (Object.keys({ ...metadata, ...definitions }).filter(key => key.startsWith(CONDITION_KEY)).length > 100) {
    throw Error("This import would exceed the room’s limit of 100 custom or edited effects.");
  }
  await obr.room.setMetadata(definitions);
  return async () => {
    if (!current()) return;
    const latest = await obr.room.getMetadata();
    if (!current()) return;
    const owned = keys.filter(key => JSON.stringify(latest[key]) === JSON.stringify(definitions[key]));
    if (owned.length) await obr.room.setMetadata(Object.fromEntries(owned.map(key => [key, previous[key]])));
  };
}

export function conditionGrants(token, catalog) {
  catalog = withTokenConditions(catalog, [token]);
  return Object.entries(readGrants(token)).flatMap(([id, settings]) => {
    if (!Object.hasOwn(catalog, id) || !isRecord(settings)) return [];
    try { return [{ id, definition: normalizeCondition({ ...catalog[id], ...settings }) }]; } catch { return []; }
  });
}

export function manualConditionChoices(token, catalog) {
  const available = new Map(Object.entries(catalog)
    .filter(([id, definition]) => definition.availableToAll || regularConditions.includes(id))
    .map(([id, definition]) => [id, { id, definition }]));
  for (const grant of conditionGrants(token, catalog)) available.set(grant.id, grant);
  return [...available.values()].sort((a, b) => a.definition.name.localeCompare(b.definition.name));
}

export function activeConditions(token) {
  const { active } = token?.metadata?.[TOKEN_CONDITIONS] ?? {};
  if (!Array.isArray(active)) return [];
  return active.slice(0, maxActive).flatMap(entry => {
    if (typeof entry?.instance !== "string" || typeof entry.id !== "string" || typeof entry.source !== "string" ||
        !bounded(entry.remaining, 1, 999)) return [];
    try {
      const definition = normalizeCondition(entry.definition);
      const { stacks, ...stored } = entry;
      return [{ ...stored, definition, ...(bounded(stacks, 2, MAX_CONDITION_STACKS) ? { stacks } : {}) }];
    } catch { return []; }
  });
}

export function effectiveConditions(token) {
  return newestByCondition(activeConditions(token));
}

function newestByCondition(entries) {
  return [...new Map(entries.map(entry => [entry.id, entry])).values()];
}

export function conditionTiming({ id, timing, definition }) {
  if (["manual", "start", "end", "source"].includes(timing)) return timing;
  if (id === "reckless") return "start";
  // Older entries stored an explicitly chosen duration on the definition itself.
  if (regularConditions.includes(id) && (id === "prone" || definition.duration === builtinConditions[id].duration)) return "manual";
  return "end";
}

const statusWords = {
  prone: "prone", blinded: "blinded", restrained: "restrained", paralyzed: "paralyzed",
  unconscious: "unconscious", incapacitated: "incapacitated", reckless: "attacking recklessly",
  concentrating: "concentrating", flanking: "flanking", bless: "blessed", rage: "raging", "sneak-attack": "ready to sneak attack",
};

export function conditionChatChanges(previous, current) {
  if (!previous) return [];
  const relevant = new Set();
  for (const items of [previous, current]) {
    for (const item of items) {
      if (item.metadata?.[TOKEN_CONDITIONS]?.active?.length && isPublicToken(item)) relevant.add(item.id);
    }
  }
  if (!relevant.size) return [];
  const before = new Map(previous.filter(item => relevant.has(item.id) && isPublicToken(item)).map(item => [item.id, item]));
  return current.flatMap(token => {
    const prior = before.get(token.id);
    if (!prior || !isPublicToken(token) ||
        sameData(prior.metadata?.[TOKEN_CONDITIONS]?.active, token.metadata?.[TOKEN_CONDITIONS]?.active)) return [];
    const older = new Map(activeConditions(prior).map(effect => [effect.id, effect]));
    const newer = new Map(activeConditions(token).map(effect => [effect.id, effect]));
    const name = String(token.name || "Character").trim().slice(0, 80) || "Character";
    const changes = [];
    const notice = (effect, active) => {
      const words = Object.hasOwn(statusWords, effect.id) ? statusWords[effect.id] : "affected by " + effect.definition.name;
      return {
        id: ["condition", token.id, typeof effect.activationId === "string" ? effect.activationId : effect.instance,
          active ? "start" : "end"].join(":"),
        name, text: !active && token.metadata[TOKEN_CONDITIONS]?.expired?.includes(effect.instance)
          ? name + "’s " + effect.definition.name + " has expired!" : name + (active ? " is " : " is no longer ") + words + "!",
      };
    };
    for (const [id, effect] of older) if (!newer.has(id)) changes.push(notice(effect, false));
    for (const [id, effect] of newer) if (!older.has(id)) changes.push(notice(effect, true));
    return changes;
  });
}

export function mayControlConditions(user, token, permissions = []) {
  if (token?.type !== "IMAGE" || token.layer !== "CHARACTER") return false;
  return user?.role === "GM" || user?.id === token.createdUserId && canSpeak(user, token, permissions);
}

function replaceState(token, patch) {
  token.metadata[TOKEN_CONDITIONS] = { ...token.metadata[TOKEN_CONDITIONS], ...patch };
}

async function editToken(obr, id, change, current = () => true) {
  const [role, permissions, ready] = await Promise.all([obr.player.getRole(), obr.room.getPermissions(), obr.scene.isReady()]);
  let changed = false;
  if (!ready || !current()) throw Error("Open a scene to change an effect.");
  await obr.scene.items.updateItems([id], ([token]) => {
    if (!current() || !mayControlConditions({ role, id: obr.player.id }, token, permissions)) return;
    change(token);
    changed = true;
  });
  if (!changed) throw Error("You can only manage effects on a token you own.");
}

export async function grantCondition(obr, tokenId, id, settings, current, importedDefinition) {
  if (await obr.player.getRole() !== "GM") throw Error("GM access is required.");
  const catalog = conditionCatalog(await obr.room.getMetadata());
  return editToken(obr, tokenId, (token) => {
    const local = tokenProfile(token).conditionDefinitions?.[id];
    const definition = local ?? importedDefinition ?? catalog[id];
    if (!definition && settings !== null) throw Error("This effect is unavailable.");
    const overrides = settings === null ? null : {
      ...(settings?.duration === undefined ? {} : { duration: settings.duration }),
      ...(settings?.damage === undefined ? {} : { damage: { ...definition.damage, ...settings.damage } }),
    };
    if (overrides) normalizeCondition({ ...definition, ...overrides });
    const grants = { ...readGrants(token) };
    const added = overrides && !Object.hasOwn(grants, id);
    if (overrides) grants[id] = overrides;
    else delete grants[id];
    if (Object.keys(grants).length > maxGranted) throw Error("This token has too many effect grants.");
    replaceState(token, { grants });
    if (added) {
      const stored = token.metadata[TOKEN_PROFILE];
      const profile = tokenProfile(token);
      if (stored !== undefined && stored !== profile) return;
      const quickbar = fillQuickbar(profile.quickbar, [{ kind: "effect", effect: id }]);
      if (quickbar !== profile.quickbar || importedDefinition && !local) token.metadata[TOKEN_PROFILE] = {
        ...profile, quickbar, ...(importedDefinition && !local ? { conditionDefinitions: {
          ...profile.conditionDefinitions, [id]: normalizeCondition({
            ...importedDefinition, chronicleToken: chronicleTokenTag(token, importedDefinition.chronicleToken?.source),
          }),
        } } : {}),
      };
    }
  }, current);
}

function makeActive(entries, id, definition, source, visualAt, spell, duration) {
  const active = id === "concentrating" ? entries.filter(entry => entry.id !== id) : entries;
  if (active.length >= maxActive) throw Error("This token already has eight active effects.");
  const turns = duration ?? definition.duration;
  const timing = turns === 0 ? "manual" : duration === undefined ? undefined : id === "reckless" ? "start" : "end";
  // Active manual effects keep a positive remaining count and skip the turn timer.
  const entry = { id, definition, source, remaining: turns === 0 ? 1 : turns, instance: crypto.randomUUID(), visualAt,
    ...(spell ? { spell } : {}), ...(timing ? { timing } : {}) };
  const next = [...active, entry];
  const dice = value => value?.dice.reduce((sum, die) => sum + die.count, 0) ?? 0;
  if (["attack", "damage", ...abilityKeys].some(field => newestByCondition(next).reduce((sum, { definition: def }) =>
    sum + (abilityKeys.includes(field) ? dice(def.saves.all) + dice(def.saves[field]) : dice(def[field])), 0) > maxBonusDice)) {
    throw Error("This effect would exceed 20 bonus dice on one roll.");
  }
  return next;
}

async function changeGrantedCondition(obr, tokenId, id, current, toggle) {
  const catalog = conditionCatalog(await obr.room.getMetadata());
  let outcome;
  await editToken(obr, tokenId, (token) => {
    const grant = conditionGrants(token, catalog).find(entry => entry.id === id);
    if (!grant) throw Error("The GM hasn’t granted this effect.");
    const active = activeConditions(token);
    const previous = toggle && active.findLast(entry => entry.id === id && entry.source === token.id && !entry.spell);
    replaceState(token, { active: previous ? active.filter(entry => entry.instance !== previous.instance)
      : makeActive(active, id, grant.definition, token.id, 0) });
    outcome = { active: !previous, name: grant.definition.name };
  }, current);
  return outcome;
}

export function activateCondition(obr, tokenId, id, current) {
  return changeGrantedCondition(obr, tokenId, id, current, false);
}

export function toggleGrantedCondition(obr, tokenId, id, current) {
  return changeGrantedCondition(obr, tokenId, id, current, true);
}

export async function applyManualConditions(obr, tokenId, ids, duration, current) {
  if (!Array.isArray(ids) || !ids.length || ids.length > maxActive || duration !== undefined && !bounded(duration, 1, 999)) {
    throw Error("Select up to eight conditions. If you set a duration, enter 1 to 999 turns.");
  }
  const catalog = conditionCatalog(await obr.room.getMetadata());
  let applied;
  await editToken(obr, tokenId, token => {
    const choices = new Map(manualConditionChoices(token, catalog).map(({ id, definition }) => [id, definition]));
    let active = activeConditions(token);
    for (const id of new Set(ids)) {
      const definition = choices.get(id);
      if (!definition) throw Error("This token does not have access to one of the selected conditions.");
      active = makeActive(active, id, definition, token.id, 0, undefined, duration);
    }
    replaceState(token, { active });
    applied = active;
  }, current);
  return applied;
}

export async function removeActiveCondition(obr, tokenId, instance, current) {
  let remaining;
  await editToken(obr, tokenId, token => {
    remaining = activeConditions(token).filter(entry => entry.instance !== instance);
    replaceState(token, { active: remaining });
  }, current);
  return remaining;
}

export async function changeConditionStacks(obr, tokenId, instance, delta, current) {
  if (delta !== 1 && delta !== -1) throw Error("Change stacks one at a time.");
  let active;
  await editToken(obr, tokenId, token => {
    const existing = activeConditions(token);
    const entry = existing.find(effect => effect.instance === instance);
    if (!entry || !conditionUsesIncrement(entry.definition)) throw Error("This effect no longer has an INC modifier.");
    const stacks = (entry.stacks ?? 1) + delta;
    if (stacks > MAX_CONDITION_STACKS) throw Error("This application already has 99 stacks.");
    active = existing.flatMap(effect => effect !== entry ? [effect] : stacks ? [{ ...entry, stacks }] : []);
    replaceState(token, { active });
  }, current);
  return active;
}

export function endConcentration(obr, tokenId, current) {
  return editToken(obr, tokenId, token => {
    replaceState(token, { active: activeConditions(token).filter(entry => entry.id !== "concentrating") });
  }, current);
}

export function startConcentration(obr, casterId, spell, castId, current, details = {}) {
  return editToken(obr, casterId, token => {
    const previous = activeConditions(token);
    const oldCast = previous.find(entry => entry.id === "concentrating")?.castId;
    const remaining = oldCast ? previous.filter(entry => entry.castId !== oldCast) : previous;
    const active = makeActive(remaining, "concentrating", conditionCatalog().concentrating,
      casterId, 0, spell, 10);
    Object.assign(active.at(-1), { castId, timing: "start", ...details });
    replaceState(token, { active });
  }, current);
}

export async function setEntangleRestraint(obr, tokenId, casterId, castId, apply, current) {
  if (await obr.player.getRole() !== "GM") throw Error("Only the GM can manage this restraint.");
  if (!await obr.scene.isReady() || !current()) throw Error("Open a scene to change an effect.");
  const instance = `entangle:${castId}:${tokenId}`;
  await obr.scene.items.updateItems([...new Set([tokenId, casterId])], tokens => {
    if (!current()) throw Error("This effect belongs to another scene.");
    const token = tokens.find(item => item.id === tokenId);
    const caster = tokens.find(item => item.id === casterId);
    if (!mayControlConditions({ role: "GM" }, token)) throw Error("This target is unavailable.");
    const active = activeConditions(token);
    const casterActive = caster === token ? active : activeConditions(caster);
    const cast = casterActive.find(entry => entry.id === "concentrating" && entry.castId === castId);
    if (!cast?.zone?.targets?.includes(tokenId)) {
      throw Error("That Entangle has ended or no longer affects this token.");
    }
    if (!apply) {
      replaceState(token, { active: active.filter(entry => entry.instance !== instance) });
    } else if (!active.some(entry => entry.instance === instance)) {
      if (active.length >= maxActive) throw Error("This token already has eight active effects.");
      active.push({ id: "restrained", definition: conditionCatalog().restrained, source: casterId, castId,
        instance, activationId: crypto.randomUUID(), remaining: 1, timing: "manual" });
      replaceState(token, { active });
    }
  });
}

export async function clearEndedConcentration(obr, ids, current) {
  if (!ids.length || !current()) return;
  const snapshot = await obr.scene.items.getItems(item => item.metadata?.[TOKEN_CONDITIONS]?.active?.some(entry => entry.castId));
  const ended = new Set(ids);
  for (const token of snapshot) for (const entry of activeConditions(token)) {
    if (entry.id === "concentrating") ended.delete(entry.castId);
  }
  const affected = snapshot.filter(token => activeConditions(token).some(entry => ended.has(entry.castId)));
  if (!affected.length || !current()) return;
  await obr.scene.items.updateItems(affected.map(token => token.id), tokens => {
    if (!current()) return;
    for (const token of tokens) replaceState(token, { active: activeConditions(token).filter(entry => !ended.has(entry.castId)) });
  });
}

export function decrementCondition(obr, tokenId, instance, current) {
  return editToken(obr, tokenId, (token) => {
    const active = activeConditions(token).flatMap(entry => entry.instance !== instance ? [entry]
      : entry.remaining > 1 ? [{ ...entry, remaining: entry.remaining - 1 }] : []);
    replaceState(token, { active });
  }, current);
}

export function combatConditionActive(token, entryId, id) {
  return activeConditions(token).some(entry => entry.id === id && entry.instance === "combat:" + entryId + ":" + token.id);
}

export async function setCombatCondition(obr, { tokenId, casterId, entryId, id, apply }, current) {
  const instance = "combat:" + entryId + ":" + tokenId;
  const catalog = apply ? conditionCatalog(await obr.room.getMetadata(), await obr.scene.items.getItems([casterId])) : undefined;
  await editToken(obr, tokenId, token => {
    const active = activeConditions(token);
    if (!apply) {
      replaceState(token, { active: active.filter(entry => entry.id !== id || entry.instance !== instance) });
      return;
    }
    if (!Object.hasOwn(catalog, id)) throw Error("This effect is unavailable.");
    if (combatConditionActive(token, entryId, id)) return;
    const next = makeActive(active, id, catalog[id], casterId, 0);
    const entry = next.at(-1);
    entry.activationId = entry.instance;
    entry.instance = instance;
    replaceState(token, { active: next });
  }, current);
}

export async function applySpellCondition(obr, spell, casterId, targets, visualAt, current, metadata, actor, permissions, selection, castId) {
  if (selection === null) return;
  metadata ??= await obr.room.getMetadata();
  const link = selection ? { ...selection, definition: conditionCatalog(metadata,
    await obr.scene.items.getItems([casterId]))[selection.id] } : linkedSpellCondition(metadata, spell);
  if (!link?.definition || !current()) return;
  const duration = bounded(link.duration, 1, 999) ? link.duration : undefined;
  const ids = [...new Set(link.target === "caster" ? [casterId] : targets)];
  if (!ids.length) return;
  await obr.scene.items.updateItems(ids, (items) => {
    if (!current() || items.length !== ids.length || items.some(token => token.type !== "IMAGE" || token.layer !== "CHARACTER")) {
      throw Error("The effect’s targets changed.");
    }
    if (actor && items.some(token => !mayControlConditions(actor, token, permissions))) return;
    const staged = items.map(token => [token, makeActive(activeConditions(token), link.id, link.definition, casterId, visualAt, spell, duration)]);
    for (const [token, active] of staged) {
      if (castId) Object.assign(active.at(-1), { castId, timing: "manual" });
      replaceState(token, { active });
    }
  });
}

export async function clearSpellConditions(obr, targets, casterId, instances, current) {
  if (!targets.length || !current()) return;
  await obr.scene.items.updateItems(targets, (items) => {
    if (!current()) return;
    for (const token of items) replaceState(token, { active: activeConditions(token).filter(entry =>
      entry.source !== casterId || !instances.includes(entry.instance)) });
  });
}

export function attackBlockingCondition(token) {
  return effectiveConditions(token).find(({ definition }) => definition.preventsAttacks)?.definition.name;
}

export function abilityCheckAdjustment(token, requiresSight = false) {
  const modes = effectiveConditions(token).map(({ definition }) => definition.abilityCheck);
  const advantage = modes.includes("advantage");
  const disadvantage = modes.includes("disadvantage");
  return {
    failed: requiresSight && modes.includes("fail-sight"),
    mode: advantage === disadvantage ? "normal" : advantage ? "advantage" : "disadvantage",
    dice: [],
    flat: 0,
  };
}

export function combineDice(dice) {
  const groups = new Map();
  for (const die of dice) {
    const key = die.sides * die.factor;
    groups.set(key, (groups.get(key) ?? 0) + die.count);
  }
  return [...groups].map(([key, count]) => ({ sides: Math.abs(key), factor: Math.sign(key), count }));
}

function matchesScope(scope, attack) {
  if (scope === "weapon") return Boolean(attack?.weapon);
  if (scope === "strength-melee") return attack?.weapon === "weapon" && attack.ability === "str";
  if (scope === "finesse-ranged") return attack?.weapon === "ranged-weapon" || attack?.finesse === true;
  return true;
}

export function conditionAdjustment(token, type, context, choice = "normal", excluded) {
  const active = activeConditions(token);
  const stackCounts = new Map();
  for (const entry of active) {
    if (!excluded?.has(entry.instance)) stackCounts.set(entry.id, (stackCounts.get(entry.id) ?? 0) + (entry.stacks ?? 1));
  }
  const modifiers = [];
  const effects = newestByCondition(active).flatMap(({ id, definition, instance }) => {
    if (excluded?.has(instance)) return [];
    const stacks = stackCounts.get(id);
    const scaled = effect => ({ ...effect, flat: effect.flat + (effect.inc ?? 0) * stacks });
    if (type === "save") return [definition.saves.all, definition.saves[context]].filter(Boolean).map(scaled);
    const effect = scaled(definition[type]);
    if (type === "damage" && !matchesScope(effect.scope, context)) return [];
    if (effect.flat || effect.dice.length) {
      const { flat, dice, type: damageType } = effect;
      modifiers.push({ instance, name: definition.name, flat, dice, ...(damageType ? { type: damageType } : {}) });
    }
    return [{ ...effect, instance }];
  });
  const typed = type === "damage" ? effects.filter(effect => effect.type && (effect.flat || effect.dice.length)) : [];
  const base = typed.length ? effects.filter(effect => !effect.type) : effects;
  const mode = new Set(effects.map(effect => effect.mode));
  const advantage = mode.has("advantage");
  const disadvantage = mode.has("disadvantage");
  return { flat: base.reduce((sum, effect) => sum + effect.flat, 0),
    mode: choice !== "normal" ? choice : advantage === disadvantage ? "normal" : advantage ? "advantage" : "disadvantage",
    dice: combineDice(base.flatMap(effect => effect.dice)),
    ...(typed.length ? { typed } : {}),
    ...(modifiers.length ? { modifiers } : {}),
    consumed: effects.filter(effect => effect.consume).map(effect => effect.instance) };
}

export function formatConditionDice(groups) {
  return groups.map(({ factor, count, sides }) => (factor < 0 ? "-" : "+") + count + "d" + sides).join("");
}

export function conditionRollModifierText({ flat, dice }, critical = false) {
  const groups = critical ? dice.map(group => ({ ...group, count: group.count * 2 })) : dice;
  return formatConditionDice(groups) + (flat > 0 ? "+" + flat : flat || "");
}

export function d20Notation(base, { mode, flat, dice }) {
  const modifier = base + flat;
  const main = mode === "advantage" ? "2d20kh1" : mode === "disadvantage" ? "2d20kl1" : "1d20";
  return main + formatConditionDice(dice) + (modifier >= 0 ? "+" : "") + modifier;
}

export function applyConditionDamage(formula, effect) {
  if (!formula) return formula;
  const result = effect.flat || effect.dice.length || effect.typed?.length
    ? mergeDamage([formula, ...[effect, ...effect.typed ?? []].map(({ type = formula.type, flat, dice }) =>
      ({ type, groups: dice, modifier: flat }))])
    : formula;
  const modifiers = (effect.modifiers ?? []).map(({ name, flat, dice, type }) =>
    ({ name, flat, dice, ...(type ? { type } : {}) }));
  const conditionModifiers = [...formula.conditionModifiers ?? [], ...modifiers];
  return conditionModifiers.length ? { ...result, conditionModifiers } : result;
}

export async function resolveHitDamageConditions(obr, tokenId, context, current) {
  const [latest] = await obr.scene.items.getItems([tokenId]);
  if (!current() || !latest) return conditionAdjustment(undefined, "damage", context);
  const preview = conditionAdjustment(latest, "damage", context);
  if (!preview.consumed.length) return preview;
  let damage = conditionAdjustment(undefined, "damage", context);
  await obr.scene.items.updateItems([tokenId], ([token]) => {
    if (!token || !current()) return;
    // Resolve and claim on the same token revision so a later hit cannot take these dice.
    damage = conditionAdjustment(token, "damage", context);
    if (damage.consumed.length) {
      const spent = new Set(damage.consumed);
      replaceState(token, { active: activeConditions(token).filter(entry => !spent.has(entry.instance)) });
    }
  });
  return damage;
}
