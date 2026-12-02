import { catalogSnapshot, importCatalog } from "./assignment-backup.js?v=3.6.23";
import { characterLibraryKey, planCharacterLibrary, readCharacterLibrary } from "./player-characters.js?v=3.6.23";
import { parseProfileBackup, playerRosterBackup, playerRosterKey } from "./player-profiles.js?v=3.6.24";
import { readSkills, skillsStorageKey } from "./skills.js?v=3.6.23";

const motifPrefix = "io.github.rin-okay.motif-v2";
const libraryKey = motifPrefix + "/spell-list";
const soundKey = (id) => motifPrefix + "/spells/" + id;
const read = (key) => JSON.parse(localStorage.getItem(key) ?? "null");
const cacheKey = (obr, kind) => JSON.stringify(["chat.overhead.hosting.v1", obr.room.id, obr.player.id, kind]);
const emptyLibrary = { version: 1, characters: [], excludedArrivals: [] };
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

export function hostData(obr) {
  const rawRoster = read(playerRosterKey(obr));
  return {
    version: 1, room: obr.room.id, savedAt: Date.now(),
    catalog: catalogSnapshot(readSkills(obr, "gm")),
    roster: playerRosterBackup(obr),
    ignoredUsers: Array.isArray(rawRoster?.ignoredUsers) ? rawRoster.ignoredUsers : [],
    characters: readCharacterLibrary(obr),
    sounds: readHostedSounds(),
  };
}

export function summarizeHostData(data) {
  return {
    catalog: Object.keys(data.catalog.catalog).length,
    spellSounds: Object.keys(data.catalog.spellSounds).length,
    profiles: data.roster.profiles.length,
    characters: data.characters.characters.length,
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
  const motif = await import("./motif/configuration-backup.js?v=3.5.0");
  // Validate the incoming Motif definitions against their own package size, independent of this browser's library.
  const sounds = motif.validateHostedSounds(data.sounds);
  return { config, roster: { ...data.roster, profiles: roster.profiles,
    ignoredUsers: Array.isArray(data.ignoredUsers) ? data.ignoredUsers.filter(id => typeof id === "string" && id.length <= 128).slice(0, 1000) : [] },
    characters, sounds };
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

export function installHostData(obr, prepared, before) {
  const ids = Object.keys(prepared.sounds);
  const values = new Map([
    [cacheKey(obr, "recovery"), before],
    [skillsStorageKey(obr, "gm"), prepared.config],
    [playerRosterKey(obr), prepared.roster],
    [characterLibraryKey(obr), prepared.characters],
    [libraryKey, ids],
    ...soundIds(libraryKey).filter(id => !ids.includes(id)).map(id => [soundKey(id), null]),
    ...Object.entries(prepared.sounds).map(([id, sound]) => [soundKey(id), sound]),
  ]);
  writeTogether(values);
}

export function savedHostSync(obr) {
  try { return read(cacheKey(obr, "sync")); } catch { return null; }
}

export function saveHostSync(obr, copy) {
  localStorage.setItem(cacheKey(obr, "sync"), JSON.stringify(copy));
}

export function saveHostingRecovery(obr, data) {
  localStorage.setItem(cacheKey(obr, "recovery"), JSON.stringify(data));
}

export function hostingRecovery(obr) {
  try { return read(cacheKey(obr, "recovery")); } catch { return null; }
}

export function savedCombatSync(obr) {
  try { return read(cacheKey(obr, "combat-sync")); } catch { return null; }
}

export function saveCombatSync(obr, snapshot) {
  localStorage.setItem(cacheKey(obr, "combat-sync"), JSON.stringify(snapshot));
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
