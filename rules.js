export const ROLL_DAMAGE_FROM_COMBAT_LOG = "chat.overhead.roll-damage-from-combat-log.v1";
export const REQUIRE_HIT_CONFIRM = "chat.overhead.require-hit-confirm.v1";
export const HIT_CONFIRM_MODES = ["never", "always", "automatic"];
export const COMBINE_COMBAT_CHAT = "chat.overhead.combine-combat-chat.v1";
export const HIDE_MONSTER_ROLLS = "chat.overhead.hide-monster-rolls.v1";
export const PLAYER_CHARACTER_MARKER = "chat.overhead.player-character.v1";
export const GM_AVATAR = "chat.overhead.gm-avatar.v1";
export const AVATAR = "chat.overhead.avatar.v1";
export const avatarStorageKey = obr => JSON.stringify([AVATAR, obr.room?.id, obr.player.id]);

export function readSavedAvatar(obr) {
  try {
    return globalThis.localStorage.getItem(avatarStorageKey(obr));
  } catch {
    return null;
  }
}
export const ABOVE_FOG = "chat.overhead.above-fog.v1";
export const HABBO_MODE = "chat.overhead.habbo-mode.v1";
export const HABBO_SCALE = "chat.overhead.habbo-scale.v1";
export const DEFAULT_HABBO_SCALE = 3;
export const SPEECH = "chat.overhead.speech.v1";
export const MAX_LENGTH = 180;
export const BUBBLE_MS = 6000;
export const GENERAL_CHAT_ROOM = "general";
const CHAT_ROOMS = new Set([GENERAL_CHAT_ROOM, "rin", "kim"]);

const enabledByDefault = new Set([ABOVE_FOG, COMBINE_COMBAT_CHAT, ROLL_DAMAGE_FROM_COMBAT_LOG]);

export function roomToggle(metadata, key) {
  const saved = metadata?.[key];
  return typeof saved === "boolean" ? saved : enabledByDefault.has(key);
}

export function hitConfirmMode(metadata) {
  const mode = metadata?.[REQUIRE_HIT_CONFIRM];
  return HIT_CONFIRM_MODES.includes(mode) ? mode : "automatic";
}

export function normalizeHabboScale(value) {
  return Number.isFinite(value) ? Math.min(5, Math.max(0.5, value)) : DEFAULT_HABBO_SCALE;
}


export function isChatRoom(roomId) {
  return CHAT_ROOMS.has(roomId);
}

export function isPublicToken(token) {
  return token?.type === "IMAGE" && token.layer === "CHARACTER" && token.visible === true;
}

export function canSpeak(player, token, permissions) {
  if (!player || !isPublicToken(token)) return false;
  if (player.role === "GM") return true;

  return player.role === "PLAYER" &&
    !token.locked &&
    permissions.includes("CHARACTER_UPDATE") &&
    (!permissions.includes("CHARACTER_OWNER_ONLY") || token.createdUserId === player.id);
}

export function parseSpeech(data) {
  if (!data || typeof data !== "object") return null;
  const { tokenId, gmSpeech, text, roomId = GENERAL_CHAT_ROOM } = data;
  const validSpeaker = gmSpeech === true ? tokenId === undefined
    : typeof tokenId === "string" && Boolean(tokenId) && tokenId.length <= 128;
  if (!validSpeaker || typeof text !== "string" || text.length > MAX_LENGTH || !isChatRoom(roomId)) return null;
  const line = text.replace(/\r\n?/gu, "\n").trim().split("\n")
    .map((part) => part.trim().replace(/[^\S\n]+/gu, " ")).join("\n");
  return line ? { ...(gmSpeech === true ? { gmSpeech: true } : { tokenId }), text: line, roomId } : null;
}
