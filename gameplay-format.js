const motifPrefix = "io.github.rin-okay.motif-v2";
export const MOTIF_LIBRARY_KEY = motifPrefix + "/spell-list";
export const MOTIF_SOUND_PREFIX = motifPrefix + "/spells/";

export const GAMEPLAY = "chat.overhead.player-gameplay.v1";
export const GAMEPLAY_MEMBER = GAMEPLAY + "/client";
export const GAMEPLAY_CUES = GAMEPLAY + "/cues";
const RAW_LIMIT = 128 * 1024;
const ENCODED_LIMIT = 16_000;

async function transform(bytes, stream, maxBytes) {
  const reader = new Blob([bytes]).stream().pipeThrough(stream).getReader();
  const parts = [];
  let length = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      length += value.length;
      if (length > maxBytes) throw Error("The player handoff package is too large.");
      parts.push(value);
    }
  } catch (error) {
    await reader.cancel().catch(() => {});
    throw error;
  }
  return new Uint8Array(await new Blob(parts).arrayBuffer());
}

export async function encodeGameplay(data) {
  const bytes = new TextEncoder().encode(JSON.stringify(data));
  if (bytes.length > RAW_LIMIT) throw Error("The player handoff package is too large.");
  const compressed = await transform(bytes, new CompressionStream("gzip"), ENCODED_LIMIT);
  let binary = "";
  for (const byte of compressed) binary += String.fromCharCode(byte);
  return btoa(binary);
}

export async function decodeGameplay(value) {
  if (typeof value !== "string" || value.length > ENCODED_LIMIT || !/^[A-Za-z0-9+/]+={0,2}$/.test(value)) {
    throw Error("The player handoff package is invalid.");
  }
  const bytes = Uint8Array.from(atob(value), char => char.charCodeAt(0));
  return JSON.parse(new TextDecoder().decode(await transform(bytes, new DecompressionStream("gzip"), RAW_LIMIT)));
}

export function electPlayer(players) {
  return players.filter(player => player.role === "PLAYER" &&
    player.metadata?.[GAMEPLAY_MEMBER] === player.connectionId)
    .sort((a, b) => a.connectionId.localeCompare(b.connectionId))[0];
}
