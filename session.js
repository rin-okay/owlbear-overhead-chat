import OBR from "./obr.js";
import { appearanceStorageKey, normalizeAppearance, readAppearanceStorage } from "./appearance.js?v=4.8.11";
import { normalizeQuickbar, quickbarSlots, tokenProfile, updateTokenProfile } from "./token-profile.js?v=4.8.11";
import { AVATAR } from "./rules.js?v=4.8.11";

export function avatarKey() {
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
  if (event.key === null) avatarSlots = avatarMode = undefined;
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
    if (localStorage.getItem(avatarKey() + ":mode") === "talk") avatarMode = "talk";
  } catch {}
  return avatarMode ??= "change";
}

export function saveAvatarMode(mode) {
  avatarMode = mode === "change" ? "change" : "talk";
  try { localStorage.setItem(avatarKey() + ":mode", avatarMode); } catch {}
}

export function savedQuickbarSlots(token) {
  return quickbarSlots(tokenProfile(token).quickbar);
}

export function saveQuickbarSlot(token, index, value, current) {
  const slot = normalizeQuickbar(value);
  if (value && !slot) throw Error("This quickbar action couldn’t be saved. Choose another action.");
  return updateTokenProfile(OBR, token.id, { current }, (profile, item) => {
    const slots = savedQuickbarSlots(item);
    slots[index] = slot;
    return { ...profile, quickbar: slots };
  });
}

export async function openSessionChannel() {
  const connectionId = await OBR.player.getConnectionId();
  return new BroadcastChannel(JSON.stringify(["chat.overhead.transcript", OBR.room.id, connectionId]));
}

let currentAppearance;
let lastAppearance;

export function savedAppearance() {
  try {
    const raw = readAppearanceStorage(OBR);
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
    localStorage.setItem(appearanceStorageKey(OBR), raw);
    lastAppearance = raw;
  } catch {
    // The open panel can still use the settings for outgoing messages.
  }
  return currentAppearance;
}
