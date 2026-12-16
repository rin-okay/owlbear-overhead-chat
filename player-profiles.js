import { DEFAULT_TOKEN_STYLE, TOKEN_STYLES, previousTokenStyle, tokenStyleFromMirrors, tokenStyleKey } from "./token-style.js?v=4.8.34";
import { cleanHotbarPlacement, HOTBAR_PLACEMENT_FIELDS, sendHotbarCommand } from "./hotbar.js?v=4.8.34";
import { appearanceStorageKey, normalizeAppearance, readAppearanceStorage } from "./appearance.js?v=4.8.34";
import { skillConnections } from "./skills.js?v=4.8.34";
import { KEYBOARD_LAYOUTS } from "./key-bindings.js?v=4.8.34";
import { cleanHotbarSlotKeys, hotbarSlotKeysStorageKey } from "./hotbar-slot-layout.js?v=4.8.34";
import { normalizeChatWindowSize } from "./chat-window-size.js?v=4.8.34";

export const PROFILE_CHANNEL = "chat.overhead.player-profile.v1";
export const PROFILE_MODAL = PROFILE_CHANNEL + "/restore";
const roomKey = (obr, namespace, ...parts) => JSON.stringify([namespace, obr.room.id, obr.player.id, ...parts]);
export const playerRosterKey = (obr) => roomKey(obr, PROFILE_CHANNEL, "roster");
const record = (value) => value && typeof value === "object" && !Array.isArray(value);
const profileId = (value) => typeof value === "string" && /^[a-z0-9-]{1,80}$/i.test(value);
const userId = (value) => typeof value === "string" && value.length > 0 && value.length <= 128;
const cleanName = (name) => normalizeAppearance({ name }).name;
const flags = { camera: ["true", "false"], quickcast: ["on", "off"], areaPreview: ["on", "off"], tokenStyle: TOKEN_STYLES, labels: ["on", "off"],
  position: ["left", "bottom", "top"], movement: ["directional", "forward"], hideCombat: ["on", "off"], collapseCombat: ["on", "off", "old"] };

export function preferenceKeys(obr) {
  const hotbar = (field) => roomKey(obr, "chat.overhead.hotbar.v1", field);
  return {
    appearance: appearanceStorageKey(obr),
    keyboard: roomKey(obr, "chat.overhead.keyboard.v1"),
    camera: roomKey(obr, "chat.overhead.camera-follow.v1"),
    tokenStyle: tokenStyleKey(obr),
    movement: roomKey(obr, "chat.overhead.movement-mode"),
    areaPreview: roomKey(obr, "chat.overhead.area-preview"),
    quickcast: roomKey(obr, "chat.overhead.quickcast"),
    hideCombat: roomKey(obr, "chat.overhead.hide-combat"),
    collapseCombat: roomKey(obr, "chat.overhead.collapse-combat"),
    chatWindowSize: roomKey(obr, "chat.overhead.chat-window-size.v1"),
    motif: "io.github.rin-okay.motif-v2/audio-settings",
    position: hotbar("position"),
    labels: hotbar("labels"),
    hotbarSlotKeys: hotbarSlotKeysStorageKey(obr),
    ...Object.fromEntries(HOTBAR_PLACEMENT_FIELDS.map((field) => [field, hotbar(field)])),
  };
}

function cleanPreference(field, value) {
  if (field === "chatWindowSize" && record(value)) return normalizeChatWindowSize(value);
  if (field === "appearance" && record(value)) return normalizeAppearance(value);
  if (field === "keyboard" && record(value) && record(value.overrides)) {
    const overrides = Object.fromEntries(Object.entries(value.overrides).slice(0, 256).flatMap(([id, chord]) => {
      if (!/^[a-z0-9-]{1,96}$/i.test(id)) return [];
      if (chord === null) return [[id, null]];
      return chord?.modifiers === 0 && typeof chord.code === "string" && /^[a-z0-9]{1,32}$/i.test(chord.code)
        ? [[id, { code: chord.code, modifiers: 0 }]] : [];
    }));
    const layoutMode = Object.hasOwn(KEYBOARD_LAYOUTS, value.layoutMode) ? value.layoutMode : "auto";
    if (layoutMode !== "auto" || Object.keys(overrides).length) return { overrides, layoutMode };
  }
  if (field === "motif" && record(value) && [value.music, value.effect].every((n) => Number.isFinite(n) && n >= 0 && n <= 1)) {
    return { music: value.music, effect: value.effect };
  }
  if (Object.hasOwn(flags, field) && flags[field].includes(value)) return value;
  if (field === "hotbarSlotKeys" && record(value)) {
    const slots = cleanHotbarSlotKeys(value);
    if (Object.keys(slots).length) return slots;
  }
  if (HOTBAR_PLACEMENT_FIELDS.includes(field)) return cleanHotbarPlacement(value);

}

function cleanPreferences(values) {
  const settings = {};
  if (!record(values)) return settings;
  for (const [field, value] of Object.entries(values)) {
    const clean = cleanPreference(field, value);
    if (clean !== undefined) settings[field] = clean;
  }
  if (!settings.tokenStyle && [values.mirror, values.mirrorY].some(value => value === "on" || value === "off")) {
    settings.tokenStyle = tokenStyleFromMirrors(values.mirror !== "off", values.mirrorY === "on");
  }
  return settings;
}

function decode(field, raw) {
  if (["appearance", "keyboard", "motif", "hotbarSlotKeys", "chatWindowSize", ...HOTBAR_PLACEMENT_FIELDS].includes(field)) {
    try { return JSON.parse(raw); } catch { return undefined; }
  }
  return raw;
}

export function readPlayerPreferences(obr, storage = localStorage) {
  const settings = {};
  try {
    for (const [field, key] of Object.entries(preferenceKeys(obr))) {
      settings[field] = decode(field, field === "appearance" ? readAppearanceStorage(obr, storage) : storage.getItem(key));
    }
    if (settings.tokenStyle === null) settings.tokenStyle = previousTokenStyle(obr, storage);
  } catch { /* An unavailable device cache starts with defaults. */ }
  return cleanPreferences(settings);
}

export function applyPlayerPreferences(obr, settings, storage = localStorage) {
  const preferences = cleanPreferences(settings);
  const before = new Map();
  try {
    for (const [field, key] of Object.entries(preferenceKeys(obr))) {
      const raw = storage.getItem(key);
      before.set(key, raw);
      if (field === "keyboard") {
        const base = preferences.keyboard ?? { overrides: {}, layoutMode: "auto" };
        const detectedLayout = decode(field, raw)?.detectedLayout;
        storage.setItem(key, JSON.stringify({ ...base, detectedLayout }));
      } else if (!Object.hasOwn(preferences, field)) {
        if (field === "tokenStyle" && previousTokenStyle(obr, storage)) storage.setItem(key, DEFAULT_TOKEN_STYLE);
        else storage.removeItem(key);
      }
      else {
        const value = preferences[field];
        storage.setItem(key, typeof value === "string" ? value : JSON.stringify(value));
      }
    }
  } catch (error) {
    for (const [key, raw] of before) {
      try { if (raw === null) storage.removeItem(key); else storage.setItem(key, raw); } catch { /* Report the original failure. */ }
    }
    throw error;
  }
}

function cleanProfile(value) {
  if (!record(value) || !profileId(value.id) || !Array.isArray(value.users) || !Number.isFinite(value.updatedAt)) return;
  const name = cleanName(value.name);
  if (!name) return;
  const settings = cleanPreferences(value.settings);
  settings.appearance = normalizeAppearance({ ...settings.appearance, name });
  const source = value.source;
  const importedFrom = record(source) && (source.roomId === null || userId(source.roomId)) && profileId(source.id)
    ? { source: { roomId: source.roomId, id: source.id } } : {};
  return { id: value.id, name, users: [...new Set(value.users.filter(userId))].slice(0, 32), settings,
    updatedAt: value.updatedAt, ...importedFrom };
}

export function parseProfileBackup(value) {
  if (value?.type !== "overhead-chat-player-profiles" || value.version !== 2 ||
      !userId(value.roomId) || !Array.isArray(value.profiles) ||
      value.profiles.length > 250) throw Error("Choose an Overhead Chat player profiles backup.");
  const profiles = value.profiles.map(cleanProfile);
  if (profiles.some((profile) => !profile) || new Set(profiles.map((profile) => profile.id)).size !== profiles.length) {
    throw Error("The profile backup contains invalid or duplicate records.");
  }
  return { roomId: value.roomId, profiles };
}

function readRoster(obr) {
  let raw;
  try { raw = JSON.parse(localStorage.getItem(playerRosterKey(obr))); } catch {}
  if (raw?.type === "overhead-chat-player-profiles" && raw.version !== 2) {
    throw Error("This browser’s saved roster uses an unsupported format. Version 2 is required.");
  }
  try {
    const backup = parseProfileBackup(raw);
    if (backup.roomId === obr.room.id) {
      return {
        profiles: backup.profiles,
        ignoredUsers: new Set(Array.isArray(raw.ignoredUsers) ? raw.ignoredUsers.filter(userId) : []),
      };
    }
  } catch { /* An unavailable roster starts empty. */ }
  return { profiles: [], ignoredUsers: new Set() };
}

export function readPlayerRoster(obr) {
  return readRoster(obr).profiles;
}

function rosterBackup(obr, profiles) {
  return { type: "overhead-chat-player-profiles", version: 2, roomId: obr.room.id, profiles };
}

function writeRoster(obr, profiles, ignoredUsers = readRoster(obr).ignoredUsers) {
  if (profiles.length > 250) throw Error("The player roster is full.");
  // An explicit link (assignment or a same-room import) resumes automatic capture.
  const linkedUsers = new Set(profiles.flatMap(({ users }) => users));
  const ignored = [...ignoredUsers].filter((id) => !linkedUsers.has(id));
  const backup = rosterBackup(obr, profiles);
  if (ignored.length) backup.ignoredUsers = ignored;
  localStorage.setItem(playerRosterKey(obr), JSON.stringify(backup));
}

export function deletePlayerProfile(obr, id) {
  const { profiles, ignoredUsers } = readRoster(obr);
  const profile = profiles.find((entry) => entry.id === id);
  if (!profile) return false;
  for (const user of profile.users) ignoredUsers.add(user);
  writeRoster(obr, profiles.filter((entry) => entry !== profile), ignoredUsers);
  return true;
}

export function planPlayerRosterMerge(obr, backup, current = readPlayerRoster(obr)) {
  const merged = new Map(current.map((profile) => [profile.id, profile]));
  const converted = backup.roomId !== obr.room.id;
  const changes = [];
  for (const profile of backup.profiles) {
    let next = profile;
    if (converted) {
      const existing = [...merged.values()].find((entry) => entry.source?.roomId === backup.roomId && entry.source?.id === profile.id);
      const settings = { ...profile.settings };
      if (settings.keyboard) {
        settings.keyboard = { ...settings.keyboard, overrides: Object.fromEntries(
          Object.entries(settings.keyboard.overrides).filter(([action]) => !action.startsWith("skill-custom-") && !action.startsWith("effect-condition-")),
        ) };
      }
      next = { ...profile, id: existing?.id ?? crypto.randomUUID(), users: existing?.users ?? [], settings,
        source: { roomId: backup.roomId, id: profile.id } };
    }
    const previous = merged.get(next.id);
    const action = !previous ? "add" : previous.updatedAt < next.updatedAt ? "replace" : "keep";
    if (action !== "keep") merged.set(next.id, next);
    changes.push({ profile, previous, action });
  }
  if (merged.size > 250) throw Error("The player roster is full.");
  return { profiles: [...merged.values()].sort((a, b) => b.updatedAt - a.updatedAt), changes, converted };
}

export function mergePlayerRoster(obr, backup) {
  const { profiles, converted } = planPlayerRosterMerge(obr, backup);
  writeRoster(obr, profiles);
  return converted;
}

export function playerRosterBackup(obr) {
  return rosterBackup(obr, readPlayerRoster(obr));
}

function send(obr, message, destination = "ALL") {
  return obr.broadcast.sendMessage(PROFILE_CHANNEL, message, { destination });
}

export function assignPlayerProfile(obr, profile, connection) {
  return send(obr, { kind: "assign", profile, connection }, "LOCAL");
}

export function answerPlayerOffer(obr, offer, accepted) {
  return send(obr, { kind: "answer", offer, accepted }, "LOCAL");
}

export function setupPlayerProfiles(obr, activity) {
  const keys = Object.values(preferenceKeys(obr));
  const pending = new Map();
  const seenAuto = new Set();
  let hostConnection;
  let activeOffer;
  let waitingRestore;
  let previous = {};
  const changesKey = roomKey(obr, PROFILE_CHANNEL, "pending");
  let localChanges = {};
  try {
    const saved = JSON.parse(localStorage.getItem(changesKey));
    if (record(saved)) localChanges = saved;
  } catch { /* An unavailable cache cannot hold unsent changes. */ }
  let timer;
  let responding = false;
  const safely = (task) => void task.catch(console.warn);

  function cacheChanges() {
    try {
      if (Object.keys(localChanges).length) localStorage.setItem(changesKey, JSON.stringify(localChanges));
      else localStorage.removeItem(changesKey);
    } catch { /* Keep unsent changes in memory until they can be sent. */ }
  }

  async function announce({ self, gm }, force = false) {
    if (!force && gm?.connectionId === hostConnection) return;
    hostConnection = gm?.connectionId;
    if (!gm) return;
    const host = self.connectionId === hostConnection;
    const settings = readPlayerPreferences(obr);
    await send(obr, { kind: "hello", to: hostConnection, settings }, host ? "LOCAL" : "ALL");
    if (host) await send(obr, { kind: "ready" }, "REMOTE");
    await flush();
  }

  async function flush() {
    if (!Object.keys(localChanges).length || activeOffer || waitingRestore) return;
    const { self, gm } = await skillConnections(obr);
    if (!gm || activeOffer || waitingRestore) return;
    const changes = { ...localChanges };
    if (!Object.keys(changes).length) return;
    await send(obr, { kind: "save", to: gm.connectionId, settings: readPlayerPreferences(obr), changes },
      self.connectionId === gm.connectionId ? "LOCAL" : "ALL");
    for (const [field, value] of Object.entries(changes)) {
      if (localChanges[field] === value) delete localChanges[field];
    }
    cacheChanges();
  }

  async function offer(actor, profile, automatic, destination) {
    const id = crypto.randomUUID();
    for (const [key, existing] of pending) {
      if (existing.connection === actor.connectionId || existing.until < Date.now()) pending.delete(key);
    }
    pending.set(id, { profile: profile.id, user: actor.id, connection: actor.connectionId, until: Date.now() + 300000 });
    await send(obr, { kind: "offer", to: actor.connectionId, id, name: profile.name, automatic }, destination);
  }

  function save(actor, snapshot, delta, create) {
    const settings = cleanPreferences(snapshot);
    const { profiles, ignoredUsers } = readRoster(obr);
    const profile = profiles.find((entry) => entry.users.includes(actor.id));
    const name = settings.appearance?.name;
    if (!profile) {
      if (name && !ignoredUsers.has(actor.id)) {
        writeRoster(obr, [{ id: crypto.randomUUID(), users: [actor.id], name, settings, updatedAt: Date.now() }, ...profiles], ignoredUsers);
      }
      return;
    }
    if (create) return;
    const changes = cleanPreferences(delta);
    const next = { ...profile.settings, ...changes };
    if (record(delta)) {
      for (const field of Object.keys(profile.settings)) if (delta[field] === null && field !== "appearance") delete next[field];
    }
    const nextName = changes.appearance?.name || profile.name;
    if (next.appearance) next.appearance.name = nextName;
    if (JSON.stringify(next) !== JSON.stringify(profile.settings) || nextName !== profile.name) {
      writeRoster(obr, profiles.map((entry) => entry === profile
        ? { ...profile, name: nextName, settings: next, updatedAt: Date.now() } : entry));
    }
  }

  async function receive({ connectionId, data }) {
    if (!record(data) || typeof data.kind !== "string") return;
    const { self, gm, players } = await skillConnections(obr);
    if (!gm) return;
    const host = self.connectionId === gm.connectionId;
    const actor = players.find((player) => player.connectionId === connectionId);
    if (host && connectionId === self.connectionId && data.kind === "assign") {
      const target = players.find((player) => player.connectionId === data.connection);
      const profile = readPlayerRoster(obr).find(({ id }) => id === data.profile);
      if (!target || !profile) return obr.notification.show("The saved profile or connected player is unavailable.");
      await offer(target, profile, false, target.connectionId === self.connectionId ? "LOCAL" : "ALL");
      return;
    }
    if (host && actor && data.to === self.connectionId && ["hello", "save", "decision"].includes(data.kind)) {
      const destination = connectionId === self.connectionId ? "LOCAL" : "ALL";
      if (data.kind === "hello") {
        const profile = readPlayerRoster(obr).find((entry) => entry.users.includes(actor.id));
        if (profile && !Object.keys(cleanPreferences(data.settings)).length && !seenAuto.has(actor.connectionId)) {
          seenAuto.add(actor.connectionId);
          await offer(actor, profile, true, destination);
        } else save(actor, data.settings, null, true);
      } else if (data.kind === "save") save(actor, data.settings, data.changes, false);
      else if (data.kind === "decision") {
        const request = pending.get(data.offer);
        if (!request || request.until < Date.now() || request.user !== actor.id || request.connection !== connectionId) return;
        pending.delete(data.offer);
        if (data.accepted !== true) return;
        const profiles = readPlayerRoster(obr);
        const profile = profiles.find(({ id }) => id === request.profile);
        if (!profile) return;
        writeRoster(obr, profiles.map((entry) => {
          const users = entry === profile ? [...new Set([...entry.users, actor.id])].slice(-32) : entry.users.filter((id) => id !== actor.id);
          return users.length === entry.users.length && users.every((id, i) => id === entry.users[i])
            ? entry : { ...entry, users, updatedAt: Date.now() };
        }));
        await send(obr, { kind: "restore", to: connectionId, id: data.offer, settings: profile.settings }, destination);
      }
      return;
    }
    if (connectionId === self.connectionId && data.kind === "answer" && activeOffer?.id === data.offer && !responding) {
      if (gm.connectionId !== activeOffer.host) return;
      responding = true;
      if (data.accepted === true) waitingRestore = data.offer;
      try {
        await send(obr, { kind: "decision", to: gm.connectionId, offer: data.offer, accepted: data.accepted === true }, host ? "LOCAL" : "ALL");
      } catch (error) {
        waitingRestore = undefined;
        throw error;
      } finally {
        activeOffer = undefined;
        responding = false;
      }
      if (!waitingRestore && data.accepted !== true) await flush();
      if (waitingRestore) {
        const id = waitingRestore;
        setTimeout(() => {
          if (waitingRestore !== id) return;
          waitingRestore = undefined;
          safely(obr.notification.show("The saved profile did not arrive. Ask the GM to send it again."));
          safely(flush());
        }, 15000);
      }
      return;
    }
    if (connectionId !== gm.connectionId) return;
    if (data.kind === "ready") return announce({ self, gm }, true);
    if (data.to !== self.connectionId || !profileId(data.id)) return;
    if (data.kind === "restore" && data.id === waitingRestore) {
      waitingRestore = undefined;
      try {
        applyPlayerPreferences(obr, data.settings);
      } catch (error) {
        await obr.notification.show("This browser couldn’t save the restored player settings.");
        throw error;
      }
      previous = readPlayerPreferences(obr);
      localChanges = {};
      cacheChanges();
      void sendHotbarCommand(obr, "layout").catch(console.warn);
      await obr.broadcast.sendMessage(preferenceKeys(obr).motif, {}, { destination: "LOCAL" }).catch(console.warn);
      await obr.notification.show("Player settings restored.");
    } else if (data.kind === "offer" && cleanName(data.name) && (data.automatic !== true || !Object.keys(readPlayerPreferences(obr)).length)) {
      if (activeOffer?.id === data.id) return;
      activeOffer = { id: data.id, host: connectionId };
      const url = new URL("./profile-restore.html?v=4.8.34", import.meta.url);
      url.searchParams.set("id", data.id);
      url.searchParams.set("name", cleanName(data.name));
      if (data.automatic === true) url.searchParams.set("missing", "1");
      try {
        await obr.modal.open({ id: PROFILE_MODAL, url: url.href, width: 340, height: 205, hidePaper: true });
      } catch (error) {
        if (activeOffer?.id === data.id) activeOffer = undefined;
        throw error;
      }
      setTimeout(() => {
        if (activeOffer?.id !== data.id) return;
        activeOffer = undefined;
        safely(obr.modal.close(PROFILE_MODAL));
        safely(flush());
      }, 300000);
    }
  }

  previous = readPlayerPreferences(obr);
  let messages = Promise.resolve();
  obr.broadcast.onMessage(PROFILE_CHANNEL, (message) => {
    messages = messages.then(() => receive(message)).catch(console.warn);
  });
  activity.subscribe(status => safely(announce(status)));
  window.addEventListener("storage", (event) => {
    if (event.key !== null && !keys.includes(event.key)) return;
    const next = readPlayerPreferences(obr);
    for (const field of new Set([...Object.keys(previous), ...Object.keys(next)])) {
      if (JSON.stringify(previous[field]) !== JSON.stringify(next[field])) localChanges[field] = next[field] ?? null;
    }
    previous = next;
    cacheChanges();
    clearTimeout(timer);
    timer = setTimeout(() => safely(flush()), 600);
  });
}
