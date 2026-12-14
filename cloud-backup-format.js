export const BACKUP_PARTS = {
  catalog: "Combat catalog and settings",
  roster: "Saved player profiles",
  characters: "Token library and combat planner",
  sounds: "Motif custom sounds",
};
export const WRITE_LIMIT = 10_000;
export const STORAGE_LIMIT = 2_000_000_000;
export const MAX_CLOUD_BYTES = 4 * 1024 * 1024;
export const CLOUD_INTERVAL = 20 * 60 * 1000;

const record = value => value !== null && typeof value === "object" && !Array.isArray(value);
const arraySize = value => Array.isArray(value) ? value.length : null;
const recordSize = value => record(value) ? Object.keys(value).length : null;

export function sectionCounts(part, data) {
  if (!record(data)) throw Error("Invalid backup section.");
  const counts = {
    catalog: () => [recordSize(data.catalog), recordSize(data.spellSounds)],
    roster: () => [arraySize(data.profiles)],
    characters: () => [arraySize(data.characters), arraySize(data.excludedArrivals)],
    sounds: () => [recordSize(data.sounds)],
  };
  if (!Object.hasOwn(counts, part)) throw Error("Unknown backup section.");
  const sizes = counts[part]();
  if (sizes.includes(null)) throw Error("Invalid backup section.");
  return sizes;
}

function canonical(value) {
  if (Array.isArray(value)) return value.map(canonical);
  if (!record(value)) return value;
  return Object.fromEntries(Object.keys(value).sort().filter(key => value[key] !== undefined)
    .map(key => [key, canonical(value[key])]));
}

export async function fingerprint(data) {
  const bytes = new TextEncoder().encode(JSON.stringify(canonical(data)));
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, "0")).join("");
}

export function backupDecision(local, remote, baseline) {
  if (!remote) return "upload";
  if (remote.hash === local.hash) return "unchanged";
  if (remote.counts.some((count, index) => count > local.counts[index])) return "loss";
  if (baseline && baseline !== remote.revision) return "conflict";
  return "upload";
}

export function cloudCampaign(roomId, snapshots) {
  const chat = {};
  const sections = {};
  let createdAt;
  for (const { part, data, savedAt } of snapshots) {
    if (part === "sounds") sections.motif = { type: "motif-configuration", version: 1, sounds: data.sounds };
    else if (part === "characters") {
      const { planner, ...library } = data;
      chat.characters = library;
      if (planner) chat.planner = planner;
    } else chat[part] = data;
    if (!createdAt || savedAt < createdAt) createdAt = savedAt;
  }
  if (Object.keys(chat).length) sections.chat = chat;
  return { type: "owlbear-campaign-backup", version: 1, createdAt, roomId, sections };
}
