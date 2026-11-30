import OBR from "./obr.js";
import { normalizeAppearance } from "./appearance.js?v=2.7.9";
import { parseEmote } from "./emotes.js?v=2.7.21";
import { tokenProfile, updateTokenProfile } from "./token-profile.js";
import { AVATAR } from "./rules.js";

function avatarKey() {
  return JSON.stringify([AVATAR, OBR.room.id, OBR.player.id]);
}

export function savedAvatar() {
  try {
    return localStorage.getItem(avatarKey());
  } catch {
    return null;
  }
}

export function saveAvatar(tokenId) {
  try {
    if (tokenId === null) localStorage.removeItem(avatarKey());
    else localStorage.setItem(avatarKey(), tokenId);
  } catch {
    // Player metadata still shares the selection within this room session.
  }
}

let avatarSlots;
let avatarMode;

window.addEventListener("storage", (event) => {
  const key = avatarKey();
  if (event.key === key + ":slots") avatarSlots = undefined;
  if (event.key === key + ":mode") avatarMode = undefined;
});

export function savedAvatarSlots() {
  if (avatarSlots) return avatarSlots;
  let stored;
  try { stored = JSON.parse(localStorage.getItem(avatarKey() + ":slots")); } catch {}
  avatarSlots = Array.from({ length: 9 }, (_, index) =>
    typeof stored?.[index] === "string" ? stored[index] : "");
  return avatarSlots;
}

export function saveAvatarSlot(index, tokenId) {
  const slots = savedAvatarSlots();
  slots[index] = tokenId;
  try { localStorage.setItem(avatarKey() + ":slots", JSON.stringify(slots)); } catch {}
}

export function savedAvatarMode() {
  if (avatarMode) return avatarMode;
  try {
    if (localStorage.getItem(avatarKey() + ":mode") === "change") avatarMode = "change";
  } catch {}
  return avatarMode ??= "talk";
}

export function saveAvatarMode(mode) {
  avatarMode = mode === "change" ? "change" : "talk";
  try { localStorage.setItem(avatarKey() + ":mode", avatarMode); } catch {}
}

function normalizeAvatarArt(asset) {
  const { name, image, grid } = asset ?? {};
  if (!image || !grid ||
      typeof image.url !== "string" || !image.url ||
      typeof image.mime !== "string" || !image.mime ||
      ![image.width, image.height, grid.dpi].every((value) => Number.isFinite(value) && value > 0) ||
      !Number.isFinite(grid.offset?.x) || !Number.isFinite(grid.offset?.y)) return null;
  return {
    name: typeof name === "string" && name.trim() ? name : "Character art",
    image: { url: image.url, mime: image.mime, width: image.width, height: image.height },
    grid: { dpi: grid.dpi, offset: { x: grid.offset.x, y: grid.offset.y } },
  };
}

function normalizeQuickbar(slot) {
  if (slot?.kind === "avatar") {
    const artwork = normalizeAvatarArt(slot.artwork);
    if (artwork) return { kind: "avatar", artwork };
  }
  if (slot?.kind === "emote") {
    const emote = parseEmote(slot.emote);
    if (emote) return { kind: "emote", emote, name: typeof slot.name === "string" ? slot.name.slice(0, 100) : "" };
  }
  if (slot?.kind === "spell" && typeof slot.skill === "string") return { kind: "spell", skill: slot.skill };
  return null;
}

function normalizedSlots(stored) {
  return Array.from({ length: 10 }, (_, index) => {
    if (index === 9 && stored?.[index] === undefined) return { kind: "spell", skill: "sleep" };
    return normalizeQuickbar(stored?.[index]);
  });
}

export function savedQuickbarSlots(token) {
  return normalizedSlots(tokenProfile(token).quickbar);
}

export function legacyQuickbarSlots() {
  try {
    const saved = JSON.parse(localStorage.getItem(avatarKey() + ":quickbar"));
    const artwork = Array.isArray(saved) ? null : JSON.parse(localStorage.getItem(avatarKey() + ":art"));
    const slots = Array.isArray(saved) ? saved : artwork?.map?.((value) => ({ kind: "avatar", artwork: value }));
    if (slots?.some(normalizeQuickbar) || slots?.[9] === null) return normalizedSlots(slots);
  } catch {
    // An unreadable legacy record remains available in browser storage.
  }
}

export function saveQuickbarSlot(token, index, value, current) {
  const slot = normalizeQuickbar(value);
  if (value && !slot) throw Error("This image couldn’t be saved. Choose another asset.");
  return updateTokenProfile(OBR, token.id, { current }, (profile, item) => {
    const slots = savedQuickbarSlots(item);
    slots[index] = slot;
    return { ...profile, quickbar: slots };
  });
}

export function importLegacyQuickbar(token, slots, current) {
  return updateTokenProfile(OBR, token.id, { current }, (profile) => {
    if (profile.quickbar !== undefined) throw Error("This token already has a quickbar.");
    return { ...profile, quickbar: slots };
  });
}

export async function openSessionChannel() {
  const connectionId = await OBR.player.getConnectionId();
  return new BroadcastChannel(JSON.stringify(["chat.overhead.transcript", OBR.room.id, connectionId]));
}

function appearanceKey() {
  return JSON.stringify(["chat.overhead.appearance.v1", OBR.player.id]);
}

let currentAppearance;
let lastAppearance;

export function savedAppearance() {
  try {
    const raw = localStorage.getItem(appearanceKey());
    if (currentAppearance && raw === lastAppearance) return currentAppearance;
    lastAppearance = raw;
    return currentAppearance = normalizeAppearance(JSON.parse(raw));
  } catch {
    return currentAppearance ?? normalizeAppearance();
  }
}

export function saveAppearance(value) {
  currentAppearance = normalizeAppearance(value);
  try {
    const raw = JSON.stringify(currentAppearance);
    localStorage.setItem(appearanceKey(), raw);
    lastAppearance = raw;
  } catch {
    // The open panel can still use the settings for outgoing messages.
  }
  return currentAppearance;
}
