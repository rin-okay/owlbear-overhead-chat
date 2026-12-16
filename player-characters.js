import { notifyCampaignContents } from "./planner-storage.js?v=4.8.33";
import { importToken, restoredConditions, tokenSnapshot } from "./assignment-backup.js?v=4.8.33";
import { TOKEN_CONDITIONS } from "./conditions.js?v=4.8.33";
import { canSpeak, PLAYER_CHARACTER_MARKER } from "./rules.js?v=4.8.33";
import { readSkills, skillConnections, skillsStorageKey, SKILL_CHANGED, writeSkills } from "./skills.js?v=4.8.33";
import { TOKEN_STATS } from "./stats.js?v=4.8.33";
import { isCharacter, roomCombatSettings, TOKEN_PROFILE, tokenGrants } from "./token-profile.js?v=4.8.33";
import { ARRIVAL, CONFIG, linkKey } from "./discord-arrivals/model.mjs";
import { observeRoomActivity } from "./room-activity.js?v=4.8.33";

export const DEFAULT_LIBRARY_FOLDERS = ["monsters", "player characters", "npcs"];

export const CHARACTER_ID = PLAYER_CHARACTER_MARKER;
export const LIBRARY_LINK = "chat.overhead.token-library/link";
export const CHARACTER_ENTRY = CHARACTER_ID + "/entry";
export const CHARACTER_CHANNEL = CHARACTER_ID + "/placement";

const signedIn = (id) => typeof id === "string" && id.length > 0 && id.length <= 128;
const uuid = (id) => typeof id === "string" && /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(id);
const point = (value) => Number.isFinite(value?.x) && Number.isFinite(value?.y);
const positive = (n) => Number.isFinite(n) && n > 0;
const equal = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const emptyLibrary = () => ({ version: 1, characters: [], excludedArrivals: [] });
export const characterLibraryKey = (obr) => JSON.stringify([CHARACTER_ID, obr.room.id, obr.player.id]);

export function characterEntry(metadata) {
  if (Object.hasOwn(metadata, CHARACTER_ENTRY)) {
    const saved = metadata[CHARACTER_ENTRY];
    return point(saved) ? saved : null;
  }
  const arrival = metadata["chat.overhead.discord-arrivals/config"]?.spawn;
  return point(arrival) ? arrival : { x: 0, y: 0 };
}

function imageSetup(item) {
  const { image, grid, scale } = item ?? {};
  if (typeof image?.url !== "string" || image.url.length > 4096 || !/^https:\/\//i.test(image.url) ||
      typeof image.mime !== "string" || !/^(image|video)\//.test(image.mime) ||
      !positive(image.width) || !positive(image.height) || !positive(grid?.dpi) || !point(grid.offset)) {
    throw Error("Choose a character token with usable image and grid settings.");
  }
  return {
    image: { url: image.url, mime: image.mime, width: image.width, height: image.height },
    grid: { dpi: grid.dpi, offset: { x: grid.offset.x, y: grid.offset.y } },
    scale: { x: Number.isFinite(scale?.x) && scale.x ? Math.abs(scale.x) : 1,
      y: Number.isFinite(scale?.y) && scale.y ? Math.abs(scale.y) : 1 },
  };
}

const MOTIF_AUDIO = "io.github.rin-okay.motif-v2/audio-token";
const SMOKE_PREFIX = "com.battle-system.smoke/";
const SMOKE_VISION = [
  "hasVision", "visionRange", "visionSourceRange", "visionFallOff", "visionInAngle",
  "visionOutAngle", "visionDark", "visionBlind",
];

export function placementMetadata(metadata) {
  const settings = {};
  const listener = metadata?.[MOTIF_AUDIO]?.userId;
  if (signedIn(listener)) settings[MOTIF_AUDIO] = { userId: listener };
  for (const field of SMOKE_VISION) {
    const key = SMOKE_PREFIX + field;
    const value = metadata?.[key];
    if (typeof value === "boolean" || Number.isFinite(value) ||
        typeof value === "string" && value.length <= 64) settings[key] = value;
  }
  return settings;
}

function savedPlacement(art) {
  return art.placement === undefined ? {} : { placement: placementMetadata(art.placement) };
}

export function capture(obr, item, config = readSkills(obr, "gm")) {
  return { ...imageSetup(item), token: tokenSnapshot(config, item), placement: placementMetadata(item.metadata) };
}

export function readCharacterLibrary(obr) {
  const raw = localStorage.getItem(characterLibraryKey(obr));
  if (raw === null) return emptyLibrary();
  const data = JSON.parse(raw);
  if (data?.version !== 1 || !Array.isArray(data.characters) || !Array.isArray(data.excludedArrivals)) {
    throw Error("The saved player-character library couldn’t be read.");
  }
  return data;
}

export function writeLibrary(obr, data) {
  const key = characterLibraryKey(obr);
  const value = JSON.stringify(data);
  if (localStorage.getItem(key) === value) return;
  localStorage.setItem(key, value);
  notifyCampaignContents();
}

export function validLibraryPath(path) {
  return Array.isArray(path) && path.length <= 12 && path.every(part =>
    typeof part === "string" && part.length > 0 && part.length <= 64 && part === part.trim() && !part.includes("/"));
}

function mergedTokenLibrary(incoming, current) {
  const hidden = incoming.hiddenDefaultFolders ?? current.hiddenDefaultFolders;
  if (hidden !== undefined && (!Array.isArray(hidden) || hidden.length > 3 ||
      hidden.some(name => !DEFAULT_LIBRARY_FOLDERS.includes(name)))) {
    throw Error("The token library's hidden folders are invalid.");
  }
  const visibility = hidden === undefined ? {} : { hiddenDefaultFolders: [...new Set(hidden)] };
  if (incoming.tokens === undefined && incoming.folders === undefined) {
    return { ...(current.tokens ? { tokens: current.tokens } : {}), ...(current.folders ? { folders: current.folders } : {}), ...visibility };
  }
  const tokens = new Map((current.tokens ?? []).map(entry => [entry.id, entry]));
  const folders = new Map((current.folders ?? []).map(path => [JSON.stringify(path), path]));
  if (!Array.isArray(incoming.tokens) || incoming.tokens.length > 1000 ||
      !Array.isArray(incoming.folders) || incoming.folders.length > 1000 || !incoming.folders.every(validLibraryPath)) {
    throw Error("The token library is invalid.");
  }
  const seen = new Set();
  for (const entry of incoming.tokens) {
    if (!uuid(entry?.id) || seen.has(entry.id) || !uuid(entry.revision) ||
        !Number.isFinite(entry.updatedAt) || !validLibraryPath(entry.path) || typeof entry.art?.token?.name !== "string") {
      throw Error("A token library entry is invalid.");
    }
    seen.add(entry.id);
    importToken({}, entry.id, entry.art.token);
    const effectGrants = entry.art.effectGrants;
    if (effectGrants !== undefined && (!effectGrants || typeof effectGrants !== "object" || Array.isArray(effectGrants) ||
        Object.entries(effectGrants).length > 100 || Object.entries(effectGrants).some(([id, settings]) =>
          !/^[a-z0-9._-]{1,128}$/i.test(id) || !settings || typeof settings !== "object" || Array.isArray(settings)))) {
      throw Error("A token library effect grant is invalid.");
    }
    if ((tokens.get(entry.id)?.updatedAt ?? -1) < entry.updatedAt) {
      tokens.set(entry.id, { id: entry.id, revision: entry.revision, updatedAt: entry.updatedAt,
        path: entry.path, art: { ...imageSetup(entry.art), token: entry.art.token, ...savedPlacement(entry.art), ...(effectGrants ? { effectGrants } : {}) } });
    }
  }
  for (const path of incoming.folders) folders.set(JSON.stringify(path), path);
  if (tokens.size > 1000 || folders.size > 1000) throw Error("The token library is full.");
  return { tokens: [...tokens.values()], folders: [...folders.values()], ...visibility };
}

export function planCharacterLibrary(incoming, current, sameRoom) {
  if (incoming?.version !== 1 || !Array.isArray(incoming.characters) || incoming.characters.length > 1000 ||
      !Array.isArray(incoming.excludedArrivals) || incoming.excludedArrivals.length > 1000 ||
      !incoming.excludedArrivals.every(uuid)) throw Error("The player-character library is invalid.");
  const characters = new Map(current.characters.map((entry) => [entry.id, entry]));
  const seen = new Set();
  const names = { add: [], replace: [], skipped: [] };
  for (const entry of incoming.characters) {
    if (!uuid(entry?.id) || seen.has(entry.id) || (entry.owner !== "" && !signedIn(entry.owner)) ||
        (entry.kind !== undefined && entry.kind !== "npc") ||
        (entry.templateId !== undefined && !uuid(entry.templateId)) ||
        !uuid(entry.revision) || !Number.isFinite(entry.updatedAt) ||
        typeof entry.art?.token?.name !== "string" || !entry.art.token.setup) throw Error("A saved character is invalid.");
    seen.add(entry.id);
    importToken({}, entry.id, entry.art.token);
    const old = characters.get(entry.id);
    if (old && old.updatedAt >= entry.updatedAt) {
      names.skipped.push(old.art.token.name);
      continue;
    }
    const npc = entry.kind === "npc";
    const owner = npc ? "" : sameRoom ? entry.owner : old?.owner ?? "";
    const ownerTaken = owner && [...characters.values()].some((other) => other.id !== entry.id && other.owner === owner);
    const next = {
      id: entry.id, owner: ownerTaken ? "" : owner, revision: entry.revision, updatedAt: entry.updatedAt,
      ...(npc ? { kind: "npc" } : {}),
      ...(entry.templateId ? { templateId: entry.templateId } : {}),
      discord: !npc && sameRoom && entry.discord === true,
      ...(!npc && sameRoom && signedIn(entry.arrivalProfile) ? { arrivalProfile: entry.arrivalProfile } : {}),
      art: { ...imageSetup(entry.art), token: entry.art.token, ...savedPlacement(entry.art) },
    };
    characters.set(entry.id, next);
    names[old ? "replace" : "add"].push(next.art.token.name + (ownerTaken ? " (owner already assigned)" : ""));
  }
  const excluded = sameRoom ? [...new Set([...current.excludedArrivals, ...incoming.excludedArrivals])] : current.excludedArrivals;
  return { library: { version: 1, characters: [...characters.values()], excludedArrivals: excluded, ...mergedTokenLibrary(incoming, current) }, names };
}

export function characterForItem(library, item) {
  const id = item?.metadata?.[CHARACTER_ID]?.id;
  return library.characters.find((entry) => entry.id === id);
}

export function playerCharacterForTemplate(library, templateId) {
  const direct = library.characters.find(entry => entry.id === templateId);
  if (direct) return direct.kind !== "npc" ? direct : undefined;
  const linked = library.characters.filter(entry => entry.kind !== "npc" && entry.templateId === templateId);
  return linked.length === 1 ? linked[0] : undefined;
}

function linkedTemplate(library, item, characterId) {
  const id = item.metadata?.[LIBRARY_LINK]?.id;
  if (!uuid(id) || id === characterId || !library.tokens?.some(entry => entry.id === id) ||
      library.characters.some(entry => entry.id !== characterId && (entry.id === id || entry.templateId === id))) return;
  return id;
}

function ownerAvailable(library, id, owner) {
  return !owner || !library.characters.some((entry) => entry.id !== id && entry.owner === owner);
}

function replaceCharacter(obr, previous, next) {
  const library = readCharacterLibrary(obr);
  const id = next?.id ?? previous.id;
  if (!equal(library.characters.find((entry) => entry.id === id), previous)) {
    throw Error("The player character changed. Review the latest settings and try again.");
  }
  if (next && !ownerAvailable(library, id, next.owner)) throw Error("This player already has a registered character.");
  if (next && !previous && library.characters.length >= 1000) throw Error("The player-character library is full.");
  library.characters = library.characters.filter((entry) => entry.id !== id);
  if (next) library.characters.push(next);
  writeLibrary(obr, library);
}

function matches(item, id) {
  return isCharacter(item) && item.metadata?.[CHARACTER_ID]?.id === id;
}

function currentToken(items, character) {
  const matchesInScene = items.filter((item) => matches(item, character.id));
  if (matchesInScene.length > 1) throw Error("More than one copy of this character is in the scene. Ask the GM to resolve the copies.");
  return matchesInScene[0];
}

function tag(entry) {
  return { id: entry.id, revision: entry.revision, ...(entry.kind === "npc" ? { kind: "npc" } : {}) };
}

export function captureRegisteredCharacter(obr, library, item, templateId) {
  const mark = item.metadata?.[CHARACTER_ID];
  if (mark?.kind === "npc" || !uuid(mark?.id)) return;
  const previous = characterForItem(library, item);
  if (previous?.kind === "npc") return;
  const owner = previous?.owner || (signedIn(item.createdUserId) ? item.createdUserId : obr.player.id);
  if (!ownerAvailable(library, mark.id, owner)) throw Error("This player already has a different registered character.");
  if (!previous && library.characters.length >= 1000) throw Error("The player-character library is full.");
  const entry = {
    ...previous, id: mark.id, owner, templateId, art: capture(obr, item), revision: crypto.randomUUID(),
    updatedAt: Math.max(Date.now(), (previous?.updatedAt ?? 0) + 1),
  };
  return { previous, entry, marker: tag(entry) };
}

export async function setPlayerCharacter(obr, itemId, { registered, owner, kind = "pc", current }) {
  const { self, gm } = await skillConnections(obr);
  if (self.role !== "GM" || self.connectionId !== gm?.connectionId || !current()) {
    throw Error("Only the active GM can change the character library.");
  }
  const items = await obr.scene.items.getItems();
  const item = items.find(({ id }) => id === itemId);
  if (!current() || !isCharacter(item)) throw Error("Choose a character token in the open scene.");
  const library = readCharacterLibrary(obr);
  const previous = characterForItem(library, item);
  const arrivalId = item.metadata?.[ARRIVAL] && uuid(item.id) ? item.id : undefined;
  if (!registered) {
    const mark = item.metadata?.[CHARACTER_ID];
    if (mark?.id) {
      const marked = items.filter(candidate => matches(candidate, mark.id));
      await obr.scene.items.updateItems(marked.map(({ id }) => id), (latest) => {
        if (!current() || latest.length !== marked.length || latest.some(candidate => !matches(candidate, mark.id))) {
          throw Error("The selected token changed. Try again.");
        }
        for (const candidate of latest) delete candidate.metadata[CHARACTER_ID];
      });
    }
    if (previous) {
      library.characters = library.characters.filter(({ id }) => id !== previous.id);
      if (previous.discord || arrivalId) library.excludedArrivals = [...new Set([...library.excludedArrivals, arrivalId ?? previous.id])];
      writeLibrary(obr, library);
    }
    return;
  }
  if (!["pc", "npc"].includes(kind)) throw Error("Choose a valid character type.");
  const npc = kind === "npc";
  if (npc) owner = "";
  if (owner && !signedIn(owner)) throw Error("Choose a valid player owner.");
  const id = previous?.id ?? (uuid(item.metadata?.[CHARACTER_ID]?.id) ? item.metadata[CHARACTER_ID].id : arrivalId ?? crypto.randomUUID());
  if (previous) currentToken(items, previous);
  if (!ownerAvailable(library, id, owner)) throw Error("This player already has a registered character.");
  const templateId = previous?.templateId ?? linkedTemplate(library, item, id);
  const next = {
    id, owner, ...(templateId ? { templateId } : {}), ...(npc ? { kind: "npc" } : {}), discord: !npc && !!previous?.discord && owner === previous.owner,
    ...(!npc && previous?.arrivalProfile ? { arrivalProfile: previous.arrivalProfile } : {}),
    revision: previous && (previous.kind === "npc") === npc ? previous.revision : crypto.randomUUID(), updatedAt: Date.now(),
    art: previous?.art ?? capture(obr, item),
  };
  const before = item.metadata?.[CHARACTER_ID];
  const beforeOwner = item.createdUserId;
  const mark = tag(next);
  await obr.scene.items.updateItems([item.id], ([latest]) => {
    if (!current() || !isCharacter(latest) || !equal(latest.metadata?.[CHARACTER_ID], before)) {
      throw Error("The selected token changed. Try again.");
    }
    latest.metadata[CHARACTER_ID] = mark;
    if (owner) latest.createdUserId = owner;
  });
  try { replaceCharacter(obr, previous, next); }
  catch (error) {
    await obr.scene.items.updateItems([item.id], ([latest]) => {
      if (!isCharacter(latest) || !equal(latest.metadata[CHARACTER_ID], mark)) return;
      if (before) latest.metadata[CHARACTER_ID] = before;
      else delete latest.metadata[CHARACTER_ID];
      if (owner && latest.createdUserId === owner) latest.createdUserId = beforeOwner;
    }).catch(console.error);
    throw error;
  }
  if (owner) {
    const [saved] = await obr.scene.items.getItems([item.id]);
    if (current() && saved?.createdUserId !== owner) throw Error("Character saved. Use Owlbear’s Owner menu to grant control, then retry.");
  }
}

export async function setSavedCharacterOwner(obr, id, owner, current) {
  const { self, gm } = await skillConnections(obr);
  if (self.role !== "GM" || self.connectionId !== gm?.connectionId || !current()) {
    throw Error("Only the active GM can change character ownership.");
  }
  if (owner && !signedIn(owner)) throw Error("Choose a valid player owner.");
  const entry = readCharacterLibrary(obr).characters.find((character) => character.id === id);
  if (!entry) throw Error("This saved character is unavailable.");
  if (entry.kind === "npc") throw Error("Only player characters can be linked to a player account.");
  const item = currentToken(await obr.scene.items.getItems(), entry);
  if (!current()) throw Error("The scene changed. Try again.");
  if (item) return setPlayerCharacter(obr, item.id, { registered: true, owner, current });
  replaceCharacter(obr, entry, { ...entry, owner, discord: entry.discord && entry.owner === owner, updatedAt: Date.now() });
}

async function adoptArrivals(obr, items, room, current) {
  for (const item of items) {
    const arrival = item.metadata?.[ARRIVAL];
    const owner = item.createdUserId;
    if (!isCharacter(item) || !arrival?.profile || !uuid(item.id) || !signedIn(owner)) continue;
    const link = room[linkKey(owner)];
    if (link?.tokenId !== item.id || link.profile !== arrival.profile) continue;
    const library = readCharacterLibrary(obr);
    const old = characterForItem(library, item) ?? library.characters.find(({ id }) => id === item.id);
    if (old && (!old.discord || old.owner === owner && matches(item, old.id)) ||
        library.excludedArrivals.includes(item.id) || !ownerAvailable(library, old?.id ?? item.id, owner)) continue;
    if (!current()) return;
    const entry = old
      ? { ...old, owner, arrivalProfile: arrival.profile, updatedAt: Date.now() }
      : { id: item.id, owner, discord: true, arrivalProfile: arrival.profile, revision: crypto.randomUUID(),
        updatedAt: Date.now(), art: capture(obr, item) };
    await obr.scene.items.updateItems([item.id], ([latest]) => {
      if (!current() || latest?.createdUserId !== owner || latest.metadata?.[ARRIVAL]?.profile !== arrival.profile) {
        throw Error("The Discord arrival changed during registration.");
      }
      latest.metadata[CHARACTER_ID] = tag(entry);
    });
    replaceCharacter(obr, old, entry);
  }
}

function restoredState(obr, entry, itemId, token) {
  const room = roomCombatSettings(readSkills(obr, "gm"));
  const next = { ...room };
  const { stats, setup, conditionGrants } = importToken(next, itemId, entry.art.token);
  const conditions = restoredConditions(token, conditionGrants);
  return {
    room, next: roomCombatSettings(next),
    metadata: { [CHARACTER_ID]: tag(entry), [TOKEN_STATS]: stats, [TOKEN_PROFILE]: { grants: tokenGrants(next, itemId), ...setup },
      ...(conditions ? { [TOKEN_CONDITIONS]: conditions } : {}) },
  };
}

let placementQueue = Promise.resolve();

function applySavedCharacter(obr, buildImage, character, token, spawn, current, sceneSettings) {
  const task = placementQueue.then(async () => {
    if (!current()) throw Error("The scene changed. Try again.");
    const existing = currentToken(await obr.scene.items.getItems(), character);
    return applyCharacter(obr, buildImage, character, existing ?? token, spawn, current, sceneSettings);
  });
  placementQueue = task.catch(() => {});
  return task;
}

async function applyCharacter(obr, buildImage, character, token, spawn, current, sceneSettings) {
  const id = token?.id ?? character.id;
  const restore = !token || token.metadata[CHARACTER_ID].revision !== character.revision;
  const state = restore ? restoredState(obr, character, id, token) : null;
  const placement = state ? placementMetadata(character.art.placement) : {};
  const visionKey = SMOKE_PREFIX + "hasVision";
  if (sceneSettings && character.kind !== "npc" && character.owner) {
    if ((placement[MOTIF_AUDIO] ?? token?.metadata?.[MOTIF_AUDIO])?.userId !== character.owner) {
      placement[MOTIF_AUDIO] = { userId: character.owner };
    }
    const vision = sceneSettings[CONFIG];
    if (placement[visionKey] === undefined && token?.metadata?.[visionKey] === undefined &&
        vision?.vision === "smoke-template" && typeof vision.templateId === "string" && vision.templateId) {
      const [template] = await obr.scene.items.getItems([vision.templateId]);
      const settings = placementMetadata(template?.metadata);
      if (settings[visionKey] === true) {
        delete settings[MOTIF_AUDIO];
        Object.assign(placement, settings);
      }
    }
  }
  if (state) Object.assign(state.metadata, placement);
  const catalogChanged = state && !equal(state.room.catalog ?? {}, state.next.catalog ?? {});
  if (!current()) throw Error("The scene changed. Try again.");
  if (catalogChanged) writeSkills(obr, "gm", state.next);
  try {
    if (!token) {
      const { image, grid, scale } = character.art;
      if (character.arrivalProfile) state.metadata[ARRIVAL] = {
        profile: character.arrivalProfile, needsVision: placement[SMOKE_PREFIX + "hasVision"] !== true,
      };
      const item = buildImage(image, grid).id(id).name(character.art.token.name).layer("CHARACTER")
        .position(spawn).scale(scale).createdUserId(character.owner).metadata(state.metadata).build();
      await obr.scene.items.addItems([item]);
    } else if (restore || token.createdUserId !== character.owner || Object.keys(placement).length) {
      await obr.scene.items.updateItems([id], ([latest]) => {
        if (!current() || !matches(latest, character.id) || !equal(latest.metadata[CHARACTER_ID], token.metadata[CHARACTER_ID])) {
          throw Error("The token changed. Try again.");
        }
        latest.createdUserId = character.owner;
        Object.assign(latest.metadata, placement);
        if (state) {
          Object.assign(latest.metadata, state.metadata);
          latest.name = character.art.token.name;
          latest.image = character.art.image;
          latest.grid = character.art.grid;
          latest.scale = {
            x: character.art.scale.x * (latest.scale.x < 0 ? -1 : 1),
            y: character.art.scale.y * (latest.scale.y < 0 ? -1 : 1),
          };
        }
      });
    }
  } catch (error) {
    if (catalogChanged && equal(roomCombatSettings(readSkills(obr, "gm")), state.next)) writeSkills(obr, "gm", state.room);
    throw error;
  }
  if (catalogChanged) await obr.broadcast.sendMessage(SKILL_CHANGED, {}, { destination: "ALL" }).catch(console.error);
  if (!current()) throw Error("The scene changed. Try again.");
  const [saved] = await obr.scene.items.getItems([id]);
  if (!current() || !matches(saved, character.id) || saved.createdUserId !== character.owner) {
    throw Error("Owlbear didn’t confirm ownership. Ask the GM to use the token’s Owner menu.");
  }
  return saved;
}

export async function placeSavedCharacter(obr, buildImage, id, current, position) {
  const { self, gm } = await skillConnections(obr);
  if (self.role !== "GM" || self.connectionId !== gm?.connectionId || !current()) {
    throw Error("Only the active GM can place a saved character.");
  }
  if (position !== undefined && !point(position)) throw Error("Drop the token on the open scene.");
  if (!await obr.scene.isReady() || !current()) throw Error("Open a scene to place this character.");
  const [items, scene] = await Promise.all([
    obr.scene.items.getItems(), obr.scene.getMetadata(),
  ]);
  if (!current()) throw Error("The scene changed. Try again.");
  const entry = readCharacterLibrary(obr).characters.find(entry => entry.id === id);
  if (!entry) throw Error("This saved character is unavailable.");
  const existing = currentToken(items, entry);
  const spawn = position ?? (existing ? undefined : characterEntry(scene));
  if (!existing && !spawn) throw Error("Set a map entry before placing a saved character in this scene.");
  if (!existing && items.some(({ id }) => id === entry.id)) throw Error("A token ID conflicts with this saved character.");
  const active = await skillConnections(obr);
  if (!current() || active.self.role !== "GM" || active.gm?.connectionId !== self.connectionId) {
    throw Error("The scene or active GM changed. Try again.");
  }
  const token = await applySavedCharacter(obr, buildImage, { ...entry, owner: entry.owner || self.id }, existing, spawn, current, scene);
  return { name: token.name, tokenId: token.id, existing: Boolean(existing) };
}

export async function requestGMCharacterPlacement(obr, id) {
  const connection = await obr.player.getConnectionId();
  const request = crypto.randomUUID();
  return new Promise((resolve, reject) => {
    let settled = false;
    function finish(result, error) {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      unsubscribe();
      if (error) reject(Error(error));
      else resolve(result);
    }
    const unsubscribe = obr.broadcast.onMessage(CHARACTER_CHANNEL, ({ connectionId, data }) => {
      if (connectionId !== connection || data?.kind !== "gm-placed" || data.request !== request) return;
      finish(data, data.error);
    });
    const timer = setTimeout(() => finish(undefined,
      "The character placement service didn’t respond. Reload your Owlbear room and try again."), 8000);
    void obr.broadcast.sendMessage(CHARACTER_CHANNEL, { kind: "gm-place", id, request }, { destination: "LOCAL" })
      .catch((error) => finish(undefined, error.message || "Couldn’t request token placement."));
  });
}

export function setupCharacterPlacement(obr, buildImage, selectAvatar, activity = observeRoomActivity(obr)) {
  let epoch = 0;
  let connected = false;
  let pending;
  let watched;
  let requestTimer;
  let work = Promise.resolve();
  let syncTimer;
  let itemSignature;
  const isHost = () => {
    const state = activity.read();
    return state && state.gm?.connectionId === state.self.connectionId;
  };
  const send = (data, destination = "ALL") => obr.broadcast.sendMessage(CHARACTER_CHANNEL, data, { destination });
  const queue = (task) => { work = work.then(task).catch(console.error); };
  const publish = (view) => send({ kind: "view", ...view }, "LOCAL");

  async function probe(place = false, notify = false) {
    const version = epoch;
    const { self, gm } = await skillConnections(obr);
    if (version !== epoch || !await obr.scene.isReady() || version !== epoch) return;
    if (pending?.place && pending.host === gm?.connectionId) return;
    clearTimeout(requestTimer);
    pending = undefined;
    if (!gm) return publish({ error: notify ? "The GM needs to be connected to place your character." : "" });
    const request = crypto.randomUUID();
    pending = { request, version, place, host: gm.connectionId };
    requestTimer = setTimeout(() => {
      if (pending?.request !== request) return;
      pending = undefined;
      if (place) void publish({ place: true, error: "The GM didn’t respond. Try placing your character again." }).catch(console.error);
    }, 5000);
    try {
      await send({ kind: "request", to: gm.connectionId, request, place }, gm.connectionId === self.connectionId ? "LOCAL" : "ALL");
    } catch (error) {
      clearTimeout(requestTimer);
      pending = undefined;
      if (place) await publish({ place: true, error: "Couldn’t request your character. Try again." });
      else throw error;
    }
  }

  async function synchronize(version) {
    if (!isHost()) return;
    const current = () => version === epoch;
    const { self, gm } = await skillConnections(obr);
    if (!current() || self.connectionId !== gm?.connectionId || !await obr.scene.isReady()) return;
    const [items, room] = await Promise.all([obr.scene.items.getItems(), obr.room.getMetadata()]);
    if (!current()) return;
    await adoptArrivals(obr, items, room, current);
    const byCharacter = new Map();
    for (const item of items) {
      const id = item.metadata?.[CHARACTER_ID]?.id;
      if (!id || !matches(item, id)) continue;
      byCharacter.set(id, byCharacter.has(id) ? null : item);
    }
    const config = readSkills(obr, "gm");
    const library = readCharacterLibrary(obr);
    for (const entry of library.characters) {
      if (!current()) return;
      const item = byCharacter.get(entry.id);
      if (!item) continue;
      const mark = item.metadata[CHARACTER_ID];
      if (mark.kind !== entry.kind) {
        await obr.scene.items.updateItems([item.id], ([latest]) => {
          if (!current() || !matches(latest, entry.id) || !equal(latest.metadata[CHARACTER_ID], mark)) return;
          latest.metadata[CHARACTER_ID] = tag({ ...entry, revision: mark.revision });
        });
      }
      if (item.metadata[CHARACTER_ID].revision !== entry.revision) continue;
      const art = capture(obr, item, config);
      const templateId = entry.templateId ?? linkedTemplate(library, item, entry.id);
      if (equal(art, entry.art) && templateId === entry.templateId) continue;
      const next = { ...entry, ...(templateId ? { templateId } : {}), art, revision: crypto.randomUUID(), updatedAt: Date.now() };
      await obr.scene.items.updateItems([item.id], ([latest]) => {
        if (!current() || !matches(latest, entry.id) || latest.metadata[CHARACTER_ID].revision !== entry.revision ||
            !equal(capture(obr, latest), art)) throw Error("The player character changed while saving.");
        latest.metadata[CHARACTER_ID] = tag(next);
      });
      replaceCharacter(obr, entry, next);
    }
  }

  function scheduleSync() {
    if (syncTimer || !isHost()) return;
    const version = epoch;
    syncTimer = setTimeout(() => {
      syncTimer = undefined;
      queue(() => synchronize(version));
    }, 120);
  }

  async function handleRequest(message, version) {
    const { connectionId, data } = message;
    const current = () => version === epoch;
    const { self, gm, players } = await skillConnections(obr);
    const actor = players.find((player) => player.connectionId === connectionId);
    if (!current() || self.connectionId !== gm?.connectionId || data.to !== self.connectionId ||
        !actor || !uuid(data.request) || !await obr.scene.isReady()) return;
    let name, characterId;
    const answer = (view) => current() && send({ kind: "result", to: connectionId, request: data.request, characterId, ...view },
      connectionId === self.connectionId ? "LOCAL" : "ALL");
    try {
      const [items, scene, room, permissions] = await Promise.all([
        obr.scene.items.getItems(), obr.scene.getMetadata(), obr.room.getMetadata(), obr.room.getPermissions(),
      ]);
      if (!current()) return;
      await adoptArrivals(obr, items, room, current);
      if (!current()) return;
      const entry = readCharacterLibrary(obr).characters.find(({ owner, kind }) => kind !== "npc" && owner === actor.id);
      if (!entry) return answer({});
      name = entry.art.token.name;
      characterId = entry.id;
      const activeItems = await obr.scene.items.getItems();
      if (!current()) return;
      const token = currentToken(activeItems, entry);
      const spawn = characterEntry(scene);
      if (!token && !spawn) return answer({ name, error: "Character placement is disabled in this scene. Ask the GM to set a map entry." });
      if (!token && !data.place) return answer({ name, place: true });
      if (!token && activeItems.some(({ id }) => id === entry.id)) throw Error("A token ID conflicts with this saved character.");
      if (actor.role !== "GM" && (!permissions.includes("CHARACTER_UPDATE") || token && (token.locked || token.visible !== true))) {
        throw Error("The GM needs to make your token visible, unlocked, and editable.");
      }
      const saved = await applySavedCharacter(obr, buildImage, entry, token, spawn, current);
      if (!canSpeak(actor, saved, permissions)) throw Error("Owlbear hasn’t granted access to this character yet.");
      return answer({ name, tokenId: saved.id });
    } catch (error) {
      return answer({ name, place: data.place === true, error: error.message || "Couldn’t connect your character." });
    }
  }

  async function handleGMPlacement(connectionId, data, version) {
    const current = () => version === epoch;
    const { self, gm } = await skillConnections(obr);
    if (connectionId !== self.connectionId || !uuid(data.id) || !uuid(data.request)) return;
    const answer = (result) => send({ kind: "gm-placed", request: data.request, ...result }, "LOCAL");
    try {
      if (self.role !== "GM" || gm?.connectionId !== self.connectionId) throw Error("Only the active GM can place a saved character.");
      if (!current() || !await obr.scene.isReady()) throw Error("Open the destination scene and try again.");
      return answer(await placeSavedCharacter(obr, buildImage, data.id, current));
    } catch (error) {
      return answer({ error: error.message || "Couldn’t place the saved character." });
    }
  }

  async function receive({ connectionId, data }) {
    const version = epoch;
    if (!data) return;
    if (data.kind === "gm-place") {
      queue(() => handleGMPlacement(connectionId, data, version));
      return;
    }
    if (data.kind === "request") {
      queue(() => handleRequest({ connectionId, data }, version));
      return;
    }
    if (!["place", "probe", "result", "library"].includes(data.kind)) return;
    const { self, gm } = await skillConnections(obr);
    if (version !== epoch) return;
    if (data.kind === "library" && connectionId === gm?.connectionId) return probe();
    if (connectionId === self.connectionId && (data.kind === "place" || data.kind === "probe")) return probe(data.kind === "place", data.kind === "place");
    if (data.kind !== "result" || connectionId !== gm?.connectionId || data.to !== self.connectionId ||
        pending?.request !== data.request || pending.version !== version) return;
    const { place } = pending;
    clearTimeout(requestTimer);
    pending = undefined;
    watched = data.characterId ? { id: data.characterId, tokenId: data.tokenId } : undefined;
    if (data.tokenId && (!connected || place)) {
      const [[item], permissions] = await Promise.all([obr.scene.items.getItems([data.tokenId]), obr.room.getPermissions()]);
      if (version !== epoch) return;
      if (canSpeak(self, item, permissions) && item.createdUserId === self.id) {
        await selectAvatar(item.id);
        if (version !== epoch) return;
        connected = true;
      }
    }
    await publish({ name: data.name, place: data.place === true, error: data.error });
    // Placement can land between the host's read and this response.
    if (data.place && !data.error && watched?.id === data.characterId && !watched.tokenId) {
      const waiting = watched;
      const copies = await obr.scene.items.getItems(item => matches(item, waiting.id));
      if (version === epoch && watched === waiting && !waiting.tokenId && copies.length === 1) {
        waiting.tokenId = copies[0].id;
        await probe();
      }
    }
  }

  obr.broadcast.onMessage(CHARACTER_CHANNEL, (message) => void receive(message).catch(console.error));
  obr.scene.onReadyChange((ready) => {
    epoch++;
    clearTimeout(requestTimer);
    clearTimeout(syncTimer);
    syncTimer = undefined;
    connected = false;
    pending = undefined;
    watched = undefined;
    itemSignature = undefined;
    if (ready) {
      scheduleSync();
      void probe().catch(console.error);
    } else void publish({}).catch(console.error);
  });
  obr.scene.items.onChange((items) => {
    if (isHost()) {
      const next = JSON.stringify(items.flatMap(item => {
        const meta = item.metadata ?? {};
        if (!meta[CHARACTER_ID] && !meta[ARRIVAL]) return [];
        return [[item.id, item.name, item.createdUserId, item.type, item.layer, item.image, item.grid,
          Math.abs(item.scale?.x ?? 1), Math.abs(item.scale?.y ?? 1),
          meta[CHARACTER_ID], meta[ARRIVAL], meta[TOKEN_PROFILE], meta[TOKEN_STATS], meta[TOKEN_CONDITIONS]?.grants, placementMetadata(meta)]];
      }));
      if (next !== itemSignature) { itemSignature = next; scheduleSync(); }
    }
    if (!watched) return;
    const copies = items.filter((item) => matches(item, watched.id));
    const tokenId = copies.length === 1 ? copies[0].id : undefined;
    if (watched.tokenId === tokenId) return;
    watched.tokenId = tokenId;
    if (!tokenId) connected = false;
    void probe().catch(console.error);
  });
  obr.scene.onMetadataChange(() => void probe().catch(console.error));
  let hostSignature, lastLinks;
  const stop = activity.subscribe(({ metadata, gm, hosting }) => {
    const signature = JSON.stringify([hosting?.term, hosting?.ready, gm?.connectionId]);
    if (signature !== hostSignature) {
      hostSignature = signature;
      itemSignature = undefined;
      void probe().catch(console.error);
      scheduleSync();
    }
    if (!isHost()) return;
    const links = JSON.stringify(Object.entries(metadata).filter(([key]) => key.startsWith(linkKey(""))));
    if (links !== lastLinks) { lastLinks = links; scheduleSync(); }
  });
  window.addEventListener("storage", (event) => {
    if (event.key === skillsStorageKey(obr, "gm")) scheduleSync();
    if (event.key !== characterLibraryKey(obr)) return;
    if (isHost()) void send({ kind: "library" }).catch(console.error);
  });
  window.addEventListener("pagehide", stop, { once: true });
}
