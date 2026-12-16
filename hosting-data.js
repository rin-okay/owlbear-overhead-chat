import { plannerStorageKey, readPlannerCampaign, validatePlannerCampaign } from "./planner-storage.js?v=4.8.36";
import { catalogSnapshot, importCatalog } from "./assignment-backup.js?v=4.8.36";
import { characterLibraryKey, planCharacterLibrary, readCharacterLibrary } from "./player-characters.js?v=4.8.36";
import { parseProfileBackup, playerRosterBackup, playerRosterKey } from "./player-profiles.js?v=4.8.36";
import { readSkills, skillCacheKey, skillsStorageKey } from "./skills.js?v=4.8.36";

import { MOTIF_LIBRARY_KEY, MOTIF_SOUND_PREFIX } from "./gameplay-format.js?v=4.8.36";

const libraryKey = MOTIF_LIBRARY_KEY;
const soundKey = (id) => MOTIF_SOUND_PREFIX + id;
const read = (key) => JSON.parse(localStorage.getItem(key) ?? "null");
const cacheKey = (obr, kind) => JSON.stringify(["chat.overhead.hosting.v1", obr.room.id, obr.player.id, kind]);
const emptyLibrary = { version: 1, characters: [], excludedArrivals: [] };
const decodedCopies = new Map();
const soundIds = (storageKey) => {
  const ids = read(storageKey);
  return Array.isArray(ids) ? ids.filter(id => typeof id === "string" && /^[\w-]{1,80}$/.test(id)) : [];
};

export function readHostedSounds() {
  return Object.fromEntries(soundIds(libraryKey).flatMap(id => {
    const value = read(soundKey(id));
    return value ? [[id, value]] : [];
  }));
}

export function hostedSoundStorageKeys() {
  return [libraryKey, ...soundIds(libraryKey).map(soundKey)];
}

export function hostData(obr) {
  const rawRoster = read(playerRosterKey(obr));
  return {
    version: 1, room: obr.room.id, savedAt: Date.now(),
    catalog: catalogSnapshot(readSkills(obr, "gm")),
    roster: playerRosterBackup(obr),
    ignoredUsers: Array.isArray(rawRoster?.ignoredUsers) ? rawRoster.ignoredUsers : [],
    characters: readCharacterLibrary(obr),
    planner: readPlannerCampaign(obr),
    sounds: readHostedSounds(),
  };
}

export function summarizeHostData(data) {
  return {
    catalog: Object.keys(data.catalog.catalog).length,
    spellSounds: Object.keys(data.catalog.spellSounds).length,
    profiles: data.roster.profiles.length,
    characters: data.characters.characters.length + (data.characters.tokens?.length ?? 0),
    sounds: Object.keys(data.sounds).length,
    skills: data.catalog.enabled ? "on" : "off",
    friendlyFire: data.catalog.friendlyFire,
  };
}

export async function prepareHostData(obr, data) {
  if (data?.version !== 1 || data.room !== obr.room.id || !Number.isFinite(data.savedAt)) throw Error("This sync belongs to another room or version.");
  const config = {};
  importCatalog(config, data.catalog);
  const roster = parseProfileBackup(data.roster);
  if (roster.roomId !== obr.room.id) throw Error("The roster belongs to another room.");
  const characters = planCharacterLibrary(data.characters, emptyLibrary, true).library;
  const motif = await import("./motif/configuration-backup.js?v=0.5.8");
  // Validate the incoming Motif definitions against their own package size, independent of this browser's library.
  const sounds = motif.validateHostedSounds(data.sounds);
  return { config, roster: { ...data.roster, profiles: roster.profiles,
    ignoredUsers: Array.isArray(data.ignoredUsers) ? data.ignoredUsers.filter(id => typeof id === "string" && id.length <= 128).slice(0, 1000) : [] },
    characters, sounds, planner: data.planner === undefined ? undefined : validatePlannerCampaign(data.planner) };
}

function writeTogether(values) {
  const originals = new Map([...values.keys()].map(key => [key, localStorage.getItem(key)]));
  try {
    for (const [key, value] of values) {
      if (value === null) localStorage.removeItem(key);
      else localStorage.setItem(key, JSON.stringify(value));
    }
  } catch (error) {
    for (const [key, value] of originals) {
      if (value === null) localStorage.removeItem(key);
      else localStorage.setItem(key, value);
    }
    throw error;
  }
}

export async function packHostCopy(data) {
  const json = JSON.stringify(data);
  if (json.length < 16_384 || typeof CompressionStream !== "function" ||
      typeof DecompressionStream !== "function") return data;
  try {
    const stream = new Blob([json]).stream().pipeThrough(new CompressionStream("gzip"));
    const bytes = new Uint8Array(await new Response(stream).arrayBuffer());
    const chunks = [];
    for (let index = 0; index < bytes.length; index += 0x8000) {
      chunks.push(String.fromCharCode(...bytes.subarray(index, index + 0x8000)));
    }
    const packed = { gzip: btoa(chunks.join("")) };
    return packed.gzip.length + 11 < json.length ? packed : data;
  } catch {
    return data;
  }
}

async function decodeCopy(raw) {
  const data = JSON.parse(raw);
  if (typeof data?.gzip !== "string") return data;
  const bytes = Uint8Array.from(atob(data.gzip), char => char.charCodeAt(0));
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream("gzip"));
  return new Response(stream).json();
}

async function readCopy(obr, kind) {
  const key = cacheKey(obr, kind);
  try {
    const raw = localStorage.getItem(key);
    if (raw === null) { decodedCopies.delete(key); return null; }
    const cached = decodedCopies.get(key);
    if (cached?.raw === raw) return cached.data;
    if (decodedCopies.size >= 3) decodedCopies.delete(decodedCopies.keys().next().value);
    const data = decodeCopy(raw).catch(() => null);
    decodedCopies.set(key, { raw, data });
    return data;
  } catch { return null; }
}

export function hostStorageUsage(obr) {
  const size = keys => keys.reduce((sum, key) => sum + new Blob([localStorage.getItem(key) ?? ""]).size, 0);
  return {
    campaign: size([skillsStorageKey(obr, "gm"), playerRosterKey(obr), characterLibraryKey(obr), plannerStorageKey(obr), ...hostedSoundStorageKeys()]),
    copies: size(["sync", "recovery", "combat-sync", "combat-offer"].map(kind => cacheKey(obr, kind))),
    skillCache: size([skillCacheKey(obr)]),
  };
}

export function installHostData(obr, prepared, before) {
  const ids = Object.keys(prepared.sounds);
  const values = new Map([
    [cacheKey(obr, "recovery"), before],
    [skillsStorageKey(obr, "gm"), prepared.config],
    [playerRosterKey(obr), prepared.roster],
    [characterLibraryKey(obr), prepared.characters],
    ...(prepared.planner ? [[plannerStorageKey(obr), prepared.planner]] : []),
    [libraryKey, ids],
    ...soundIds(libraryKey).filter(id => !ids.includes(id)).map(id => [soundKey(id), null]),
    ...Object.entries(prepared.sounds).map(([id, sound]) => [soundKey(id), sound]),
  ]);
  writeTogether(values);
}

export function savedHostSync(obr) {
  return readCopy(obr, "sync");
}

export async function saveHostSync(obr, copy) {
  localStorage.setItem(cacheKey(obr, "sync"), JSON.stringify(await packHostCopy(copy)));
}

export function saveHostingRecovery(obr, data) {
  localStorage.setItem(cacheKey(obr, "recovery"), JSON.stringify(data));
}

export function hostingRecovery(obr) {
  return readCopy(obr, "recovery");
}

export function savedCombatSync(obr) {
  return readCopy(obr, "combat-sync");
}

export async function saveCombatSync(obr, snapshot) {
  localStorage.setItem(cacheKey(obr, "combat-sync"), JSON.stringify(await packHostCopy(snapshot)));
}

export function savedCombatOffer(obr) {
  try { return read(cacheKey(obr, "combat-offer")); } catch { return null; }
}

export function saveCombatOffer(obr, offer) {
  if (offer) localStorage.setItem(cacheKey(obr, "combat-offer"), JSON.stringify(offer));
  else localStorage.removeItem(cacheKey(obr, "combat-offer"));
}

export function validatedCombat(catalog) {
  const config = {};
  importCatalog(config, catalog);
  return config;
}

export function mergeMissingCombat(obr, catalog) {
  const incoming = validatedCombat(catalog);
  const current = readSkills(obr, "gm");
  const additions = Object.fromEntries(Object.entries(incoming.catalog).filter(([id]) => !Object.hasOwn(current.catalog ?? {}, id)));
  const sounds = Object.fromEntries(Object.entries(incoming.spellSounds).filter(([id]) => !Object.hasOwn(current.spellSounds ?? {}, id)));
  const fallback = {};
  for (const field of ["enabled", "friendlyFire"]) if (!Object.hasOwn(current, field)) fallback[field] = incoming[field];
  const next = { ...current, ...fallback, catalog: { ...current.catalog, ...additions }, spellSounds: { ...current.spellSounds, ...sounds } };
  localStorage.setItem(skillsStorageKey(obr, "gm"), JSON.stringify(next));
  return { definitions: Object.keys(additions).length, spellSounds: Object.keys(sounds).length, settings: Object.keys(fallback).length };
}
