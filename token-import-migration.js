import { CUSTOM_ID } from "./combat-catalog.js?v=4.2.22";
import { CONDITION_KEY, TOKEN_CONDITIONS, normalizeCondition } from "./conditions.js?v=4.2.22";
import { chronicleTokenTag, readChronicleToken } from "./chronicle-source.js?v=4.2.22";
import { tokenProfile, updateTokenProfile } from "./token-profile.js?v=4.2.15";

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const own = (object, id) => Object.hasOwn(object ?? {}, id);

export function splitTokenCombat(room, before, next, token) {
  const local = { ...tokenProfile(token).combatDefinitions };
  let catalog = room.catalog;
  for (const id of new Set([...Object.keys(before ?? {}), ...Object.keys(next ?? {})])) {
    const definition = next?.[id];
    if (same(before?.[id], definition)) continue;
    const owner = readChronicleToken(definition?.chronicleToken);
    if (own(local, id) || CUSTOM_ID.test(id) && owner?.id === token.id) {
      if (definition) local[id] = definition;
      else delete local[id];
    } else {
      if (catalog === room.catalog) catalog = { ...catalog };
      if (definition) catalog[id] = definition;
      else delete catalog[id];
    }
  }
  return { catalog, combatDefinitions: local };
}

function tokenUses(item, id) {
  const { grants, equipment, quickbar } = tokenProfile(item);
  return Object.values(grants ?? {}).some(value => Array.isArray(value) && value.includes(id)) ||
    equipment?.weapon === id || equipment?.rangedWeapon === id ||
    quickbar?.some?.(slot => [slot?.skill, slot?.weapon, slot?.effect].includes(id)) ||
    own(item.metadata?.[TOKEN_CONDITIONS]?.grants, id);
}

export function planImportMigration(room, metadata, tokens) {
  const patches = new Map();
  const catalog = { ...room.catalog };
  const roomEffects = {};
  const pending = [];
  let count = 0;
  function add(id, definition, field) {
    const owner = readChronicleToken(definition?.chronicleToken);
    if (!owner) return false;
    if (!tokens.some(item => item.id === owner.id)) {
      pending.push(definition.name);
      return false;
    }
    for (const item of tokens.filter(item => item.id === owner.id || tokenUses(item, id))) {
      const patch = patches.get(item.id) ?? {};
      patch[field] ??= { ...tokenProfile(item)[field] };
      if (!own(patch[field], id)) patch[field][id] = { ...definition, chronicleToken: chronicleTokenTag(item, owner.source) };
      patches.set(item.id, patch);
    }
    if (field === "combatDefinitions" && ["weaponsByToken", "rangedWeaponsByToken", "customSkillsByToken"].some(map =>
      Object.entries(room[map] ?? {}).some(([tokenId, grants]) =>
        Array.isArray(grants) && grants.includes(id) && !tokens.some(item => item.id === tokenId)))) {
      pending.push(definition.name);
      return false;
    }
    count++;
    return true;
  }
  for (const [id, definition] of Object.entries(catalog)) {
    if (CUSTOM_ID.test(id) && add(id, definition, "combatDefinitions")) delete catalog[id];
  }
  for (const [key, definition] of Object.entries(metadata)) {
    if (!key.startsWith(CONDITION_KEY) || !readChronicleToken(definition?.chronicleToken)) continue;
    const id = key.slice(CONDITION_KEY.length);
    // Room-level spell links still need a room definition.
    if (Object.entries(metadata).some(([name, link]) => name.startsWith("chat.overhead.spell-condition.v1/") && link?.id === id) ||
        Object.values(catalog).some(entry => entry?.appliedEffect?.id === id)) {
      pending.push(definition.name);
      continue;
    }
    if (add(id, normalizeCondition(definition), "conditionDefinitions")) roomEffects[key] = undefined;
  }
  return { patches, catalog, roomEffects, pending, count };
}

export async function writeMigratedImports(obr, tokens, plan, current) {
  for (const [id, patch] of plan.patches) {
    const before = tokenProfile(tokens.find(item => item.id === id));
    await updateTokenProfile(obr, id, { gm: true, current }, profile => {
      if (Object.keys(patch).some(field => !same(profile[field], before[field]))) {
        throw Error("A token’s definitions changed. Run the migration again.");
      }
      return { ...profile, ...patch };
    });
  }
}
