import { canSpeak } from "./rules.js";

export const TOKEN_PROFILE = "chat.overhead.token-profile.v1";
const grantKeys = {
  weaponsByToken: "weapons",
  rangedWeaponsByToken: "rangedWeapons",
  spellsByToken: "spells",
  customSkillsByToken: "skills",
  teamsByToken: "teams",
  spellParametersByToken: "spellParameters",
};
const record = (value) => value && typeof value === "object" && !Array.isArray(value);
export const isCharacter = (item) => item?.type === "IMAGE" && item.layer === "CHARACTER";

export function tokenProfile(item) {
  const data = item?.metadata?.[TOKEN_PROFILE];
  return record(data) ? data : {};
}

export function tokenGrants(config, id) {
  return Object.fromEntries(Object.entries(grantKeys).flatMap(([map, field]) => {
    const value = Object.hasOwn(config[map] ?? {}, id) ? config[map][id] : undefined;
    if (map === "spellParametersByToken" ? record(value) : Array.isArray(value)) return [[field, value]];
    if (map === "spellsByToken" && Array.isArray(config.missileTokens) && config.missileTokens.includes(id)) {
      return [[field, ["missile"]]];
    }
    return [];
  }));
}

export function withTokenGrants(config, items) {
  const combined = { ...config };
  for (const item of items) {
    const grants = tokenProfile(item).grants;
    if (!record(grants)) continue;
    for (const [map, field] of Object.entries(grantKeys)) {
      const value = grants[field];
      if (map === "spellParametersByToken" ? !record(value) : !Array.isArray(value)) continue;
      if (combined[map] === config[map]) combined[map] = { ...config[map] };
      Object.defineProperty(combined[map], item.id, {
        value, enumerable: true, writable: true, configurable: true,
      });
    }
  }
  return combined;
}

export function legacyEquipment(settings, item) {
  const weapon = settings.weaponsByToken?.[item?.id];
  const rangedWeapon = settings.rangedWeaponsByToken?.[item?.id];
  const facing = settings.facings?.[item?.image?.url];
  return {
    ...(typeof weapon === "string" && weapon ? { weapon } : {}),
    ...(typeof rangedWeapon === "string" && rangedWeapon ? { rangedWeapon } : {}),
    ...(Number.isInteger(facing) && facing >= 0 && facing < 360 && facing % 45 === 0 ? { facing } : {}),
  };
}

export function tokenEquipment(settings, item) {
  return { ...legacyEquipment(settings, item), ...tokenProfile(item).equipment };
}

async function updateCharacter(obr, id, { gm = false, current = () => true }, change) {
  const [role, permissions, ready] = await Promise.all([
    obr.player.getRole(), gm ? [] : obr.room.getPermissions(), obr.scene.isReady(),
  ]);
  if (!ready || !current()) throw Error("The selected token changed.");
  let applied = false;
  await obr.scene.items.updateItems([id], ([item]) => {
    if (!current() || !isCharacter(item)) throw Error("The selected token changed.");
    if (gm ? role !== "GM" : !canSpeak({ role, id: obr.player.id }, item, permissions) || item.locked) {
      throw Error("You can’t edit this token.");
    }
    change(item);
    applied = true;
  });
  if (!applied) throw Error("The selected token is unavailable.");
}

export async function updateTokenProfile(obr, id, options, change) {
  let patch;
  await updateCharacter(obr, id, options, (item) => {
    const previous = item.metadata[TOKEN_PROFILE];
    if (previous !== undefined && !record(previous)) throw Error("This token has an unreadable profile.");
    const next = change(tokenProfile(item), item);
    if (next === undefined || next === previous) return;
    patch = Object.entries(next).filter(([key, value]) =>
      JSON.stringify(value) !== JSON.stringify(previous?.[key]));
    item.metadata[TOKEN_PROFILE] = next;
  });
  if (!patch?.length) return;
  const [item] = await obr.scene.items.getItems([id]);
  if (patch.some(([key, value]) => JSON.stringify(tokenProfile(item)[key]) !== JSON.stringify(value))) {
    throw Error("Owlbear didn’t confirm the token change. Refresh and try again.");
  }
}

export function migrateTokenGrants(obr, item, legacy, current) {
  const grants = tokenGrants(legacy, item.id);
  if (!Object.keys(grants).length || tokenProfile(item).grants !== undefined) return;
  return updateTokenProfile(obr, item.id, { gm: true, current }, (profile) => {
    if (profile.grants === undefined) return { ...profile, grants };
  });
}

export function migrateTokenEquipment(obr, item, legacy, current) {
  const equipment = legacyEquipment(legacy, item);
  if (!Object.keys(equipment).length || tokenProfile(item).equipment !== undefined) return;
  return updateTokenProfile(obr, item.id, { current }, (profile) => {
    if (profile.equipment === undefined) return { ...profile, equipment };
  });
}
