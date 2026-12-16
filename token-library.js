import { importToken, restoredConditions } from "./assignment-backup.js?v=4.8.17";
import { CHARACTER_ID, LIBRARY_LINK, DEFAULT_LIBRARY_FOLDERS, capture, captureRegisteredCharacter, characterForItem, characterLibraryKey, placeSavedCharacter, placementMetadata, playerCharacterForTemplate, readCharacterLibrary, validLibraryPath, writeLibrary } from "./player-characters.js?v=4.8.17";
import { TOKEN_STATS } from "./stats.js?v=4.8.17";
import { TOKEN_CONDITIONS } from "./conditions.js?v=4.8.17";
import { isCharacter, roomCombatSettings, TOKEN_PROFILE, tokenGrants } from "./token-profile.js?v=4.8.17";
import { readSkills, skillConnections, skillsStorageKey, SKILL_CHANGED, writeSkills } from "./skills.js?v=4.8.17";

export const TOKEN_LIBRARY = "chat.overhead.token-library";
export { LIBRARY_LINK };
const DEFAULT_FOLDERS = DEFAULT_LIBRARY_FOLDERS.map(name => [name]);

const equal = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const keyFor = obr => JSON.stringify([TOKEN_LIBRARY, obr.room.id, obr.player.id]);

export async function toggleTokenLibrary(obr, tab) {
  if (await obr.player.getRole() !== "GM") throw Error("The token library is for GMs.");
  const key = keyFor(obr);
  if (sessionStorage.getItem(key)) {
    await obr.popover.close(TOKEN_LIBRARY);
    sessionStorage.removeItem(key);
    if (!tab) return;
  }
  const [w, h] = await Promise.all([obr.viewport.getWidth(), obr.viewport.getHeight()]);
  const width = Math.max(1, Math.min(483, w - 24));
  const left = 12;
  const top = h >= 390 ? 84 : 12;
  const height = Math.max(1, h - top - 12);
  const url = new URL("./token-library.html?v=4.8.17", import.meta.url);
  if (tab) url.searchParams.set("tab", tab);
  url.searchParams.set("left", left);
  url.searchParams.set("top", top);
  const instance = crypto.randomUUID();
  url.searchParams.set("window", instance);
  sessionStorage.setItem(key, instance);
  try {
    await obr.popover.open({ id: TOKEN_LIBRARY, url: url.href, width, height,
      anchorPosition: { left, top }, anchorReference: "POSITION",
      anchorOrigin: { horizontal: "LEFT", vertical: "TOP" }, transformOrigin: { horizontal: "LEFT", vertical: "TOP" },
      marginThreshold: 0, disableClickAway: true, hidePaper: true });
  } catch (error) {
    if (sessionStorage.getItem(key) === instance) sessionStorage.removeItem(key);
    throw error;
  }
}

export function watchTokenLibrary(obr, instance) {
  window.addEventListener("pagehide", () => {
    if (sessionStorage.getItem(keyFor(obr)) === instance) sessionStorage.removeItem(keyFor(obr));
  }, { once: true });
}

const withinFolder = (candidate, folder) => folder.every((part, index) => candidate[index] === part);

export function libraryFolders(library) {
  const defaults = DEFAULT_FOLDERS.filter(([name]) => !library.hiddenDefaultFolders?.includes(name));
  const folders = new Map([["[]", []]]);
  for (const path of [...defaults, ...(library.folders ?? []), ...(library.tokens ?? []).map(entry => entry.path)]) {
    for (let depth = 1; depth <= path.length; depth++) {
      const prefix = path.slice(0, depth);
      folders.set(JSON.stringify(prefix), prefix);
    }
  }
  return [...folders.values()].sort((a, b) => a.join(" › ").localeCompare(b.join(" › ")));
}

export function libraryView(library, path, query, filter) {
  const tokens = library.tokens ?? [];
  const descends = candidate => withinFolder(candidate, path);
  const children = libraryFolders(library).filter(folder => folder.length === path.length + 1 && descends(folder))
    .map(folder => folder.at(-1));
  const needle = query.trim().toLowerCase();
  const entries = tokens.filter(entry => descends(entry.path) &&
    (needle ? (entry.art.token.name + " " + entry.path.join(" ")).toLowerCase().includes(needle) : entry.path.length === path.length) &&
    (!filter || entry.path[0] === filter)).sort((a, b) => a.art.token.name.localeCompare(b.art.token.name));
  return { children: needle ? [] : children, entries };
}

async function assertHost(obr, current) {
  const { self, gm } = await skillConnections(obr);
  if (!current() || self.role !== "GM" || self.connectionId !== gm?.connectionId) {
    throw Error("Only the active GM can change the token library.");
  }
  return self;
}

function templateArt(obr, item, config) {
  const art = capture(obr, item, config);
  delete art.token.stats.details.currentHP;
  delete art.token.stats.details.tempHP;
  const grants = item.metadata[TOKEN_CONDITIONS]?.grants;
  if (grants && Object.keys(grants).length) art.effectGrants = grants;
  return art;
}

function fingerprint({ placement, ...setup }) {
  const serialized = JSON.stringify(setup, (_, value) => {
    if (!value || typeof value !== "object" || Array.isArray(value)) return value;
    return Object.fromEntries(Object.keys(value).sort().map(key => [key, value[key]]));
  });
  let hash = 2166136261;
  for (let i = 0; i < serialized.length; i++) hash = Math.imul(hash ^ serialized.charCodeAt(i), 16777619);
  return serialized.length + ":" + (hash >>> 0);
}

function updateEntry(obr, entry, previous, registered) {
  const library = readCharacterLibrary(obr);
  const tokens = library.tokens ?? [];
  if (!equal(tokens.find(candidate => candidate.id === entry.id), previous)) throw Error("The library entry changed. Try again.");
  if (!previous && tokens.length >= 1000) throw Error("The token library is full.");
  if (registered) {
    const { entry: character, previous: saved } = registered;
    if (!equal(library.characters.find(candidate => candidate.id === character.id), saved) ||
        library.characters.some(candidate => candidate.id !== character.id && candidate.owner === character.owner)) {
      throw Error("The registered character changed. Try again.");
    }
    library.characters = [...library.characters.filter(candidate => candidate.id !== character.id), character];
  }
  writeLibrary(obr, { ...library, tokens: [...tokens.filter(candidate => candidate.id !== entry.id), entry],
    folders: library.folders ?? [] });
}

export async function addLibraryFolder(obr, path, current) {
  await assertHost(obr, current);
  if (!path.length || !validLibraryPath(path)) throw Error("Enter a folder name without a slash.");
  const library = readCharacterLibrary(obr);
  const folders = library.folders ?? [];
  if (folders.some(candidate => equal(candidate, path))) return;
  if (folders.length >= 1000) throw Error("The folder list is full.");
  const hidden = (library.hiddenDefaultFolders ?? []).filter(name => path.length !== 1 || name !== path[0]);
  writeLibrary(obr, { ...library, folders: [...folders, path], tokens: library.tokens ?? [],
    ...(library.hiddenDefaultFolders ? { hiddenDefaultFolders: hidden } : {}) });
}

export async function moveLibraryEntry(obr, id, path, current) {
  await assertHost(obr, current);
  const library = readCharacterLibrary(obr);
  if (!validLibraryPath(path) || !libraryFolders(library).some(folder => equal(folder, path))) {
    throw Error("Choose a folder that still exists.");
  }
  const previous = library.tokens?.find(entry => entry.id === id);
  if (!previous) throw Error("This token is unavailable.");
  if (!equal(previous.path, path)) updateEntry(obr, { ...previous, path, updatedAt: Math.max(Date.now(), previous.updatedAt + 1) }, previous);
}

export async function removeLibraryEntry(obr, id, current) {
  await assertHost(obr, current);
  const library = readCharacterLibrary(obr);
  const tokens = (library.tokens ?? []).filter(entry => entry.id !== id);
  if (tokens.length === (library.tokens ?? []).length) throw Error("This token is no longer in the library.");
  writeLibrary(obr, { ...library, tokens });
}

export async function deleteLibraryFolder(obr, path, current) {
  await assertHost(obr, current);
  const library = readCharacterLibrary(obr);
  const activeFolders = libraryFolders(library);
  if (!path.length || !activeFolders.some(folder => equal(folder, path))) throw Error("This folder is unavailable.");
  const parent = path.slice(0, -1);
  const moveUp = folder => [...parent, ...folder.slice(path.length)];
  const stored = new Map();
  for (const folder of [...(library.folders ?? []), ...(parent.length ? [parent] : [])]) {
    if (equal(folder, path)) continue;
    const next = withinFolder(folder, path) ? moveUp(folder) : folder;
    stored.set(JSON.stringify(next), next);
  }
  const tokens = (library.tokens ?? []).map(entry => withinFolder(entry.path, path)
    ? { ...entry, path: moveUp(entry.path), updatedAt: Math.max(Date.now(), entry.updatedAt + 1) } : entry);
  const hidden = new Set(library.hiddenDefaultFolders ?? []);
  if (DEFAULT_FOLDERS.some(folder => equal(folder, path))) hidden.add(path[0]);
  writeLibrary(obr, { ...library, tokens, folders: [...stored.values()],
    ...(hidden.size ? { hiddenDefaultFolders: [...hidden] } : {}) });
}

export async function importSavedLibraryCharacters(obr, current) {
  await assertHost(obr, current);
  const library = readCharacterLibrary(obr);
  const tokens = library.tokens ?? [];
  const existing = new Set(tokens.map(entry => entry.id));
  const imported = library.characters.filter(entry => !existing.has(entry.id) && !existing.has(entry.templateId)).map(entry => {
    const art = structuredClone(entry.art);
    delete art.token.stats.details.currentHP;
    delete art.token.stats.details.tempHP;
    return { id: entry.id, path: [entry.kind === "npc" ? "npcs" : "player characters"],
      revision: crypto.randomUUID(), updatedAt: Date.now(), art };
  });
  if (tokens.length + imported.length > 1000) throw Error("The token library is full.");
  if (imported.length) writeLibrary(obr, { ...library, tokens: [...tokens, ...imported], folders: library.folders ?? [] });
  return imported.length;
}

export async function saveLibrarySelection(obr, path, current) {
  await assertHost(obr, current);
  if (!validLibraryPath(path)) throw Error("Choose a valid folder.");
  const selected = await obr.player.getSelection();
  if (selected?.length !== 1) throw Error("Select one character token on the map.");
  const [item] = await obr.scene.items.getItems(selected);
  if (!current() || !isCharacter(item)) throw Error("Select one character token on the map.");
  const prior = item.metadata[LIBRARY_LINK];
  const library = readCharacterLibrary(obr);
  const character = characterForItem(library, item);
  const previous = library.tokens?.find(entry => entry.id === (prior?.id ?? character?.templateId ?? character?.id));
  if (previous && prior && prior.revision !== previous.revision) throw Error("This copy is syncing. Try again in a moment.");
  const marker = item.metadata[CHARACTER_ID];
  const art = templateArt(obr, item);
  const entry = { id: previous?.id ?? marker?.id ?? crypto.randomUUID(), path, art,
    revision: crypto.randomUUID(), updatedAt: Math.max(Date.now(), (previous?.updatedAt ?? 0) + 1) };
  const registered = captureRegisteredCharacter(obr, library, item, entry.id);
  const baseline = fingerprint(art);
  const registeredChanged = registered && (!registered.previous ||
    registered.entry.templateId !== registered.previous.templateId || registered.entry.owner !== registered.previous.owner ||
    !equal(registered.entry.art, registered.previous.art));
  if (previous && prior?.id === previous.id && prior.baseline === baseline &&
      equal(path, previous.path) && equal(art, previous.art) && !registeredChanged) return previous;
  await obr.scene.items.updateItems(selected, ([latest]) => {
    if (!current() || !isCharacter(latest) || !equal(latest.metadata[LIBRARY_LINK], prior) ||
        !equal(latest.metadata[CHARACTER_ID], marker) || latest.createdUserId !== item.createdUserId ||
        (!equal(placementMetadata(latest.metadata), art.placement) ||
          fingerprint(templateArt(obr, latest)) !== fingerprint(art))) throw Error("The scene or token changed. Try again.");
    latest.metadata[LIBRARY_LINK] = { id: entry.id, revision: entry.revision, baseline };
    if (registered) latest.metadata[CHARACTER_ID] = registered.marker;
  });
  try { updateEntry(obr, entry, previous, registered); }
  catch (error) {
    await obr.scene.items.updateItems(selected, ([latest]) => {
      if (latest?.metadata[LIBRARY_LINK]?.revision !== entry.revision) return;
      if (prior) latest.metadata[LIBRARY_LINK] = prior;
      else delete latest.metadata[LIBRARY_LINK];
      if (registered && equal(latest.metadata[CHARACTER_ID], registered.marker)) latest.metadata[CHARACTER_ID] = marker;
    }).catch(console.error);
    throw error;
  }
  return entry;
}

function restoreFields(obr, entry, id) {
  const previous = roomCombatSettings(readSkills(obr, "gm"));
  const next = { ...previous };
  const { stats, setup, conditionGrants } = importToken(next, id, entry.art.token);
  const metadata = { [TOKEN_STATS]: stats, [TOKEN_PROFILE]: { grants: tokenGrants(next, id), ...setup } };
  return { previous, next: roomCombatSettings(next), metadata, conditionGrants };
}

async function applyEntry(obr, entry, { item, buildImage, position, linked, owner, current }) {
  const id = item?.id ?? crypto.randomUUID();
  const state = restoreFields(obr, entry, id);
  const before = item?.metadata[LIBRARY_LINK];
  const beforeFingerprint = item && fingerprint(templateArt(obr, item));
  const { image, grid, scale, token } = entry.art;
  const decorate = (target) => {
    const currentHP = item ? target.metadata[TOKEN_STATS]?.details?.currentHP : state.metadata[TOKEN_STATS].details.maxHP;
    const temp = item && target.metadata[TOKEN_STATS]?.details?.tempHP;
    if (temp !== undefined) state.metadata[TOKEN_STATS].details.tempHP = temp;
    if (currentHP !== undefined) state.metadata[TOKEN_STATS].details.currentHP = currentHP;
    const conditions = restoredConditions(target, state.conditionGrants) ?? target.metadata[TOKEN_CONDITIONS];
    const grants = { ...entry.art.effectGrants, ...state.conditionGrants };
    Object.assign(target.metadata, state.metadata);
    if (conditions || Object.keys(grants).length) target.metadata[TOKEN_CONDITIONS] = { ...conditions, grants };
    if (linked) target.metadata[LIBRARY_LINK] = {
      id: entry.id, revision: entry.revision, baseline: fingerprint(templateArt(obr, target, state.next)),
    };
  };
  const catalogChanged = !equal(state.previous.catalog ?? {}, state.next.catalog ?? {});
  if (!current()) throw Error("The scene changed.");
  if (catalogChanged) writeSkills(obr, "gm", state.next);
  try {
    if (!item) {
      const created = buildImage(image, grid).id(id).name(token.name).layer("CHARACTER").position(position).scale(scale)
        .createdUserId(owner).metadata(placementMetadata(entry.art.placement)).build();
      decorate(created);
      await obr.scene.items.addItems([created]);
    } else {
      await obr.scene.items.updateItems([id], ([latest]) => {
        if (!current() || !isCharacter(latest) || !equal(latest.metadata[LIBRARY_LINK], before) ||
            fingerprint(templateArt(obr, latest, state.previous)) !== beforeFingerprint) throw Error("The linked copy changed. Try again.");
        latest.name = token.name;
        latest.image = image;
        latest.grid = grid;
        latest.scale = { x: Math.sign(latest.scale.x) * scale.x, y: Math.sign(latest.scale.y) * scale.y };
        decorate(latest);
      });
    }
  } catch (error) {
    if (catalogChanged && equal(roomCombatSettings(readSkills(obr, "gm")), state.next)) writeSkills(obr, "gm", state.previous);
    throw error;
  }
  if (catalogChanged) await obr.broadcast.sendMessage(SKILL_CHANGED, {}, { destination: "ALL" }).catch(console.error);
  return id;
}

export async function placeLibraryToken(obr, buildImage, id, position, linked, current) {
  if (!Number.isFinite(position?.x) || !Number.isFinite(position?.y) || !await obr.scene.isReady() || !current()) {
    throw Error("Drop the token on the open scene.");
  }
  const library = readCharacterLibrary(obr);
  const entry = library.tokens?.find(item => item.id === id);
  if (!entry) throw Error("This token is unavailable.");
  const character = linked && playerCharacterForTemplate(library, id);
  if (character) {
    const placed = await placeSavedCharacter(obr, buildImage, character.id, current, position);
    return placed.tokenId;
  }
  const self = await assertHost(obr, current);
  return applyEntry(obr, entry, { buildImage, position, linked, owner: self.id, current });
}

export function setupTokenLibrarySync(obr, activity) {
  let epoch = 0;
  let timer;
  let busy = false;
  let queued = false;
  let signature;
  const isHost = () => {
    const state = activity.read();
    return state?.self?.role === "GM" && state.self.connectionId === state.gm?.connectionId;
  };
  async function sync() {
    const at = epoch;
    const current = () => at === epoch && isHost();
    if (!current() || !await obr.scene.isReady() || !current() || !readCharacterLibrary(obr).tokens?.length) return;
    const items = await obr.scene.items.getItems(item => isCharacter(item) && !!item.metadata[LIBRARY_LINK]);
    if (!current()) return;
    const byId = new Map();
    for (const item of items) {
      const id = item.metadata[LIBRARY_LINK].id;
      if (!byId.has(id)) byId.set(id, []);
      byId.get(id).push(item);
    }
    const config = readSkills(obr, "gm");
    for (let entry of readCharacterLibrary(obr).tokens ?? []) {
      if (!current()) return;
      const copies = byId.get(entry.id);
      if (!copies) continue;
      const changed = copies.flatMap(item => {
        const mark = item.metadata[LIBRARY_LINK];
        if (mark.revision !== entry.revision) return [];
        const art = templateArt(obr, item, config);
        const stamp = fingerprint(art);
        return stamp === mark.baseline ? [] : [{ item, art, stamp }];
      });
      if (new Set(changed.map(({ stamp }) => stamp)).size > 1) continue;
      let placement = entry.art.placement;
      if (placement === undefined) {
        const sources = copies.map(item => placementMetadata(item.metadata)).filter(settings => Object.keys(settings).length);
        if (sources.length && sources.every(source => equal(source, sources[0]))) placement = sources[0];
      }
      if (changed.length || placement !== entry.art.placement) {
        const previous = entry;
        const art = changed.length ? { ...changed[0].art } : { ...entry.art };
        if (placement === undefined) delete art.placement;
        else art.placement = placement;
        entry = { ...entry, art, updatedAt: Math.max(Date.now(), entry.updatedAt + 1),
          revision: changed.length ? crypto.randomUUID() : entry.revision };
        updateEntry(obr, entry, previous);
      }
      for (const item of copies) {
        if (!current()) return;
        if (item.metadata[LIBRARY_LINK].revision !== entry.revision) {
          await applyEntry(obr, entry, { item, linked: true, current }).catch(console.error);
        }
      }
    }
  }
  function schedule() {
    if (!isHost()) return;
    if (busy) { queued = true; return; }
    if (timer) return;
    timer = setTimeout(async () => {
      timer = undefined;
      busy = true;
      try { await sync(); } catch (error) { console.error(error); }
      finally {
        busy = false;
        if (queued) { queued = false; schedule(); }
      }
    }, 150);
  }
  obr.scene.onReadyChange(ready => {
    epoch++;
    signature = undefined;
    if (ready) schedule();
  });
  obr.scene.items.onChange(items => {
    if (!isHost()) return;
    const next = JSON.stringify(items.flatMap(item => item.metadata[LIBRARY_LINK] ? [[item.id, item.name, item.image, item.grid,
      Math.abs(item.scale.x), Math.abs(item.scale.y), item.metadata[LIBRARY_LINK], item.metadata[TOKEN_PROFILE],
      item.metadata[TOKEN_STATS], item.metadata[TOKEN_CONDITIONS]?.grants, placementMetadata(item.metadata)]] : []));
    if (next !== signature) { signature = next; schedule(); }
  });
  activity.subscribe(() => schedule());
  window.addEventListener("storage", event => {
    if (event.key === characterLibraryKey(obr) || event.key === skillsStorageKey(obr, "gm")) schedule();
  });
}
