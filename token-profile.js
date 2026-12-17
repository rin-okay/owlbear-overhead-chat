import { TOKEN_STYLES, tokenStyleFromMirrors } from "./token-style.js?v=4.9.10";
import { parseEmote } from "./emotes.js?v=4.9.10";
import { canSpeak } from "./rules.js?v=4.9.10";

export const TOKEN_PROFILE = "chat.overhead.token-profile.v1";
const grantKeys = {
  weaponsByToken: "weapons",
  rangedWeaponsByToken: "rangedWeapons",
  spellsByToken: "spells",
  customSkillsByToken: "skills",
  autoHotkeySkillsByToken: "autoHotkeySkills",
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
    return [];
  }));
}

export function roomCombatSettings(config) {
  const room = { ...config };
  for (const map of [...Object.keys(grantKeys), "missileTokens"]) delete room[map];
  return room;
}

export function withTokenGrants(config, items) {
  const combined = roomCombatSettings(config);
  for (const item of items) {
    const definitions = tokenProfile(item).combatDefinitions;
    if (record(definitions) && Object.keys(definitions).length) {
      if (combined.catalog === config.catalog) combined.catalog = { ...config.catalog };
      for (const [id, definition] of Object.entries(definitions)) {
        if (/^custom-[a-f0-9-]{36}$/i.test(id) && record(definition)) combined.catalog[id] = definition;
      }
    }
    const grants = tokenProfile(item).grants;
    if (!record(grants)) continue;
    for (const [map, field] of Object.entries(grantKeys)) {
      const value = grants[field];
      if (map === "spellParametersByToken" ? !record(value) : !Array.isArray(value)) continue;
      combined[map] ??= {};
      Object.defineProperty(combined[map], item.id, {
        value, enumerable: true, writable: true, configurable: true,
      });
    }
  }
  return combined;
}

export function normalizeTokenMovement(value) {
  if (!record(value) || typeof value.override !== "boolean" || !["directional", "forward"].includes(value.mode)) return;
  const { override, mode } = value;
  const style = value.style === undefined && typeof value.x === "boolean" && typeof value.y === "boolean"
    ? tokenStyleFromMirrors(value.x, value.y) : value.style;
  if (TOKEN_STYLES.includes(style)) return { override, mode, style,
    ...(typeof value.areaPreview === "boolean" ? { areaPreview: value.areaPreview } : {}) };
}

export function tokenMovement(item) {
  return normalizeTokenMovement(tokenProfile(item).movement);
}

export function effectiveTokenMovement(item, playerMovement) {
  const saved = tokenMovement(item);
  return saved?.override ? saved : playerMovement;
}

export function tokenEquipment(item) {
  return normalizeEquipment(tokenProfile(item).equipment);
}

export function normalizeEquipment(value) {
  if (!record(value)) return {};
  return {
    ...(typeof value.weapon === "string" ? { weapon: value.weapon } : {}),
    ...(typeof value.rangedWeapon === "string" ? { rangedWeapon: value.rangedWeapon } : {}),
    ...(Number.isInteger(value.facing) && value.facing >= 0 && value.facing < 360 && value.facing % 45 === 0
      ? { facing: value.facing } : {}),
  };
}

function normalizeAvatarArt(asset) {
  const { name, image, grid } = asset ?? {};
  if (!image || !grid ||
      typeof image.url !== "string" || !/^https:\/\//i.test(image.url) || image.url.length > 4096 ||
      typeof image.mime !== "string" || !image.mime ||
      ![image.width, image.height, grid.dpi].every((value) => Number.isFinite(value) && value > 0) ||
      !Number.isFinite(grid.offset?.x) || !Number.isFinite(grid.offset?.y)) return null;
  return {
    name: typeof name === "string" && name.trim() ? name : "Character art",
    image: { url: image.url, mime: image.mime, width: image.width, height: image.height },
    grid: { dpi: grid.dpi, offset: { x: grid.offset.x, y: grid.offset.y } },
  };
}

export function normalizeQuickbar(slot) {
  if (slot?.kind === "avatar") {
    const artwork = normalizeAvatarArt(slot.artwork);
    if (artwork) return { kind: "avatar", artwork };
  }
  if (slot?.kind === "emote") {
    const emote = parseEmote(slot.emote);
    if (emote) return { kind: "emote", emote, name: typeof slot.name === "string" ? slot.name.slice(0, 100) : "" };
  }
  if (slot?.kind === "spell" && typeof slot.skill === "string") return { kind: "spell", skill: slot.skill };
  if (["weapon", "ranged-weapon"].includes(slot?.kind) && typeof slot.weapon === "string" && /^[a-z0-9_.-]{1,80}$/.test(slot.weapon)) {
    return { kind: slot.kind, weapon: slot.weapon };
  }
  if (slot?.kind === "effect" && typeof slot.effect === "string" && /^[a-z0-9][a-z0-9-]{0,79}$/.test(slot.effect)) {
    return { kind: "effect", effect: slot.effect };
  }
  if (slot?.kind === "generic" && typeof slot.action === "string" && /^generic-[a-f0-9-]{36}$/i.test(slot.action)) {
    return { kind: "generic", action: slot.action };
  }
  return null;
}

export function quickbarSlots(stored) {
  return Array.from({ length: 10 }, (_, index) => {
    if (index === 9 && stored?.[index] === undefined) return { kind: "spell", skill: "sleep" };
    return normalizeQuickbar(stored?.[index]);
  });
}

export function addedQuickbarGrants(before = {}, after = {}) {
  return [
    ["spells", "spell", "skill"], ["skills", "spell", "skill"],
    ["weapons", "weapon", "weapon"], ["rangedWeapons", "ranged-weapon", "weapon"],
  ].flatMap(([field, kind, action]) => {
    const previous = new Set(Array.isArray(before?.[field]) ? before[field] : []);
    return Array.isArray(after[field]) ? after[field].filter(id => !previous.has(id))
      .map(id => ({ kind, [action]: id })) : [];
  });
}

export function fillQuickbar(stored, actions) {
  if (!actions.length) return stored;
  const slots = quickbarSlots(stored);
  const assigned = new Set(slots.filter(Boolean).map(slot => JSON.stringify(slot)));
  let filled = false;
  for (const action of actions) {
    const slot = normalizeQuickbar(action);
    if (!slot) continue;
    const key = JSON.stringify(slot);
    if (assigned.has(key)) continue;
    const index = slots.indexOf(null);
    if (index === -1) break;
    slots[index] = slot;
    assigned.add(key);
    filled = true;
  }
  return filled ? slots : stored;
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
