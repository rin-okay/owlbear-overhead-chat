import { notifyCampaignContents, PLANNER_SAVED_AT, PLANNER_SCENE, plannerStorageKey, readPlannerCampaign, saveScenePlanner,
  validatePlannerCampaign } from "./planner-storage.js?v=4.8.32";
import { PLANS, SETTINGS } from "./encounter.js?v=4.8.32";
import { characterLibraryKey, planCharacterLibrary, readCharacterLibrary } from "./player-characters.js?v=4.8.32";
import { catalogSnapshot, importCatalog, importToken, restoredConditions, tokenSnapshot } from "./assignment-backup.js?v=4.8.32";
import { TOKEN_CONDITIONS } from "./conditions.js?v=4.8.32";
import { mergePlayerRoster, parseProfileBackup, planPlayerRosterMerge, playerRosterBackup, playerRosterKey } from "./player-profiles.js?v=4.8.32";
import { readSkills, skillConnections, skillsStorageKey, SKILL_CHANGED, writeSkills } from "./skills.js?v=4.8.32";
import { TOKEN_STATS } from "./stats.js?v=4.8.32";
import { isCharacter, roomCombatSettings, TOKEN_PROFILE, tokenGrants, tokenProfile } from "./token-profile.js?v=4.8.32";

const TYPE = "owlbear-campaign-backup";
export const MAX_BACKUP_BYTES = 16 * 1024 * 1024;
export const SECTIONS = { chat: "Overhead Chat", motif: "Motif" };
export const RESTORE_PARTS = {
  chat: { catalog: "Combat catalog and settings", tokens: "Character tokens and quickbars", encounters: "Open scene’s combat planner", planner: "Campaign combat planner and display settings", roster: "Saved player profiles", characters: "Token library" },
  motif: { sounds: "Custom sound library", mix: "Audio settings", scene: "Scene automations and token listeners" },
};
const record = (value) => value && typeof value === "object" && !Array.isArray(value);
const text = (value, max) => typeof value === "string" && value.length > 0 && value.length <= max;
const byId = (items) => new Map(items.map((item) => [item.id, item]));
const index = (items) => Object.fromEntries(items.map((item) => [item.id, item]));
const sortedKeys = (value) => Object.keys(value).sort();

function canonical(value) {
  if (Array.isArray(value)) return value.map(canonical);
  if (record(value)) return Object.fromEntries(sortedKeys(value).filter(key => value[key] !== undefined)
    .map(key => [key, canonical(value[key])]));
  return value;
}

const equal = (left, right) => JSON.stringify(canonical(left)) === JSON.stringify(canonical(right));
const fail = (valid, message) => { if (!valid) throw Error(message); };

export async function requireBackupGM(obr) {
  fail(await obr.player.getRole() === "GM" && await obr.scene.isReady(), "Open a scene with GM access.");
  const { self, gm } = await skillConnections(obr);
  fail(self.role === "GM" && self.connectionId === gm?.connectionId, "Only the active host can back up or restore this campaign.");
}

export function availableRestoreParts(section, data) {
  return Object.keys(RESTORE_PARTS[section]).filter(part => data?.[part] !== undefined && data[part] !== null);
}

export async function readCampaignBackup(file) {
  fail(file.size <= MAX_BACKUP_BYTES, "Choose a backup smaller than 16 MB.");
  let backup;
  try { backup = JSON.parse(await file.text()); } catch { throw Error("Choose a valid JSON backup."); }
  fail(backup?.type === TYPE && backup.version === 1 && text(backup.roomId, 128) &&
    typeof backup.createdAt === "string" && Number.isFinite(Date.parse(backup.createdAt)) &&
    record(backup.sections), "Choose a Stage 1 campaign backup.");
  const sections = Object.keys(backup.sections);
  fail(sections.length && sections.every(key => Object.hasOwn(SECTIONS, key)),
    "The backup contains an unknown or invalid section.");
  return backup;
}

export async function captureCampaign(obr, sections, motif, current, { preview = false } = {}) {
  await requireBackupGM(obr);
  const roomId = obr.room.id;
  const items = await obr.scene.items.getItems(isCharacter);
  const room = sections.includes("chat") ? roomCombatSettings(readSkills(obr, "gm")) : undefined;
  const data = {};
  const errors = {};
  for (const key of sections) {
    try {
      if (key === "motif") {
        fail(motif, "Couldn’t load Motif’s backup module.");
        data.motif = await motif.snapshotMotifConfiguration(items);
      } else {
        const scene = await obr.scene.getMetadata();
        const planner = readPlannerCampaign(obr);
        data.chat = {
          ...(Object.keys(planner).length ? { planner } : {}),
          ...(scene[PLANS]?.length || scene[SETTINGS] ? { encounters: {
            profiles: scene[PLANS] ?? [], settings: scene[SETTINGS] ?? {},
            tokens: items.map(({ id, name }) => ({ id, name })),
          } } : {}),
          catalog: catalogSnapshot(room),
          roster: playerRosterBackup(obr),
          characters: readCharacterLibrary(obr),
          tokens: items.map((item) => ({ id: item.id, ...tokenSnapshot(room, item) })),
        };
      }
    } catch (error) {
      if (!preview) throw error;
      errors[key] = error.message;
    }
  }
  fail(current() && roomId === obr.room.id, "The room or scene changed. Try again in the destination scene.");
  return { backup: { type: TYPE, version: 1, createdAt: new Date().toISOString(), roomId, sections: data }, items, room, errors };
}

function groupNames(items) {
  const names = new Map();
  for (const item of items) {
    if (!names.has(item.name)) names.set(item.name, []);
    names.get(item.name).push(item.id);
  }
  return names;
}

function tokenMatches(tokens, items, sameRoom) {
  const current = byId(items);
  const incomingNames = groupNames(tokens);
  const currentNames = groupNames(items);
  const used = new Set();
  const matches = new Map();
  if (sameRoom) {
    for (const { id } of tokens) if (current.has(id)) {
      matches.set(id, id);
      used.add(id);
    }
  }
  for (const { id, name } of tokens) {
    if (matches.has(id) || incomingNames.get(name).length !== 1) continue;
    const candidates = currentNames.get(name);
    if (candidates?.length !== 1 || used.has(candidates[0])) continue;
    matches.set(id, candidates[0]);
    used.add(candidates[0]);
  }
  return matches;
}

function compareRecords(label, incoming, live, display = (id, item) => item?.name || id) {
  const add = [], replace = [];
  let unchanged = 0;
  for (const [id, value] of Object.entries(incoming)) {
    if (!Object.hasOwn(live, id)) add.push(display(id, value));
    else if (!equal(value, live[id])) replace.push(display(id, value));
    else unchanged++;
  }
  return { label, incoming: Object.keys(incoming).length, live: Object.keys(live).length,
    add, replace, unchanged, keep: Object.keys(live).filter(id => !Object.hasOwn(incoming, id)).length };
}

const setting = (label, incoming, live, changed = incoming !== live) =>
  ({ label, incoming, live, effect: changed ? "Overwrite" : "Unchanged" });
const tokenFields = {
  stats: "stats and player edit access", grants: "grants and teams", spellParameters: "spell options",
};
const setupFields = { equipment: "equipment and facing", movement: "token movement settings", quickbar: "quickbar", genericActions: "generic actions", genericActionOrder: "generic action order",
  combatDefinitions: "token combat definitions", conditionDefinitions: "token effect definitions" };

function chatPlan(obr, incoming, snapshot, sourceRoom, parts) {
  const take = part => parts.includes(part);
  const tokens = take("tokens") ? incoming.tokens : [];
  fail(Array.isArray(tokens) &&
    tokens.length <= 10000 && tokens.every(token => record(token) && text(token.id, 128) &&
      text(token.name, 1024) && record(token.setup)), "The Overhead Chat section is invalid.");
  fail(byId(tokens).size === tokens.length, "The backup contains duplicate character IDs.");
  const current = snapshot.backup.sections.chat;
  let roster, rosterPlan;
  const characters = take("characters") ? planCharacterLibrary(incoming.characters, current.characters,
    sourceRoom === snapshot.backup.roomId) : undefined;
  if (take("roster")) {
    fail(incoming.roster?.roomId === sourceRoom, "The player roster belongs to a different source room.");
    roster = parseProfileBackup(incoming.roster);
    rosterPlan = planPlayerRosterMerge(obr, roster, parseProfileBackup(current.roster).profiles);
  }
  const next = { ...snapshot.room };
  if (take("catalog")) {
    fail(record(incoming.catalog), "The combat catalog is invalid.");
    importCatalog(next, incoming.catalog);
  }
  const validation = { ...next };
  const matches = tokenMatches(tokens, snapshot.items, sourceRoom === snapshot.backup.roomId);
  const live = byId(current.tokens);
  const itemById = byId(snapshot.items);
  const updates = new Map();
  const skipped = [];
  const replaced = [];
  let unchanged = 0;

  for (const token of tokens) {
    const id = matches.get(token.id);
    if (!id) {
      importToken({ ...validation }, token.id, token);
      skipped.push(token.name);
      continue;
    }
    const currentToken = live.get(id);
    const item = itemById.get(id);
    const { stats, setup, conditionGrants } = importToken(next, id, token);
    const before = tokenProfile(item);
    const candidate = { grants: tokenGrants(next, id), ...setup };
    const conditions = restoredConditions(item, conditionGrants);
    const projected = tokenSnapshot(next, { ...item, metadata: {
      ...item.metadata, [TOKEN_PROFILE]: candidate, [TOKEN_STATS]: stats,
      ...(conditions ? { [TOKEN_CONDITIONS]: conditions } : {}),
    } });
    const changed = (key) => !equal(projected[key], currentToken[key]);
    const changedSetup = (key) => !equal(projected.setup[key], currentToken.setup[key]);
    const fields = [
      ...Object.entries(tokenFields).filter(([key]) => changed(key)).map(([, label]) => label),
      ...Object.entries(setupFields).filter(([key]) => changedSetup(key)).map(([, label]) => label),
      ...(conditions && changedSetup("conditionGrants") ? ["token effect grants"] : []),
    ];
    if (!fields.length) {
      unchanged++;
      continue;
    }
    const profile = {};
    if (changed("grants") || changed("spellParameters")) profile.grants = candidate.grants;
    for (const key of Object.keys(setupFields)) if (changedSetup(key) && candidate[key] !== undefined) profile[key] = candidate[key];
    updates.set(id, { stats: changed("stats") ? stats : undefined, profile, before, beforeStats: item.metadata[TOKEN_STATS],
      conditions: conditions && changedSetup("conditionGrants") ? conditions : undefined, beforeConditions: item.metadata[TOKEN_CONDITIONS] });
    const target = item.name && item.name !== token.name ? token.name + " → " + item.name : token.name;
    replaced.push(target + (token.id === id ? "" : " (matched by name)") + " — " + fields.join(", "));
  }
  const rows = [];
  const planner = take("planner") ? validatePlannerCampaign(incoming.planner) : undefined;
  if (planner) rows.push(compareRecords("Campaign combat scenes", planner, current.planner ?? {},
    (id, scene) => scene.profiles.map(profile => profile.name).join(", ") || "Display settings (" + id.slice(0, 8) + ")"));
  let encounters;
  if (take("encounters")) {
    const { profiles, settings, tokens } = incoming.encounters;
    fail(Array.isArray(tokens) && Array.isArray(profiles) && record(settings), "Invalid combat planner data.");
    const links = tokenMatches(tokens, snapshot.items, sourceRoom === snapshot.backup.roomId);
    const restored = profiles.map(profile => {
      fail(text(profile?.name, 60) && record(profile.members) && Array.isArray(profile.tracks) &&
        profile.tracks.every(track => text(track, 100)), "Invalid combat profile.");
      const members = Object.entries(profile.members).map(([id, member]) => {
        fail(record(member) && (member.fixed == null || Number.isSafeInteger(member.fixed)), "Invalid combatant.");
        return [links.get(id) ?? id, member];
      });
      return { ...profile, members: Object.fromEntries(members) };
    });
    const indexPlans = list => Object.fromEntries(list.map(p => [p.name.toLowerCase(),p]));
    const before = current.encounters ?? { profiles: [], settings: {} };
    const live = indexPlans(before.profiles), additions = indexPlans(restored);
    rows.push(compareRecords("Combat profiles", additions, live));
    rows.push(setting("Combat display settings", "Backup", "Scene", !equal(before.settings,settings)));
    encounters = { before, profiles: Object.values({ ...live, ...additions }), settings };
  }
  if (take("catalog")) rows.push(
    compareRecords("Room combat definitions", incoming.catalog.catalog, current.catalog.catalog),
    compareRecords("Spell settings", incoming.catalog.spellSounds, current.catalog.spellSounds),
    setting("Skill hotkeys", incoming.catalog.enabled ? "Enabled" : "Disabled", current.catalog.enabled ? "Enabled" : "Disabled"),
    setting("Friendly fire", incoming.catalog.friendlyFire, current.catalog.friendlyFire),
  );
  if (take("tokens")) {
    const namesToAdd = Object.entries(next.catalog ?? {}).filter(([id]) =>
      !Object.hasOwn(take("catalog") ? incoming.catalog.catalog : {}, id) && !Object.hasOwn(current.catalog.catalog, id))
      .map(([, definition]) => definition.name);
    if (namesToAdd.length) rows.push({ label: "Token definitions added", incoming: namesToAdd.length, live: 0, add: namesToAdd });
    rows.push({ label: "Character tokens", incoming: tokens.length, live: current.tokens.length,
      replace: replaced, unchanged, skipped, keep: current.tokens.length - matches.size });
  }
  if (roster) {
    const names = (action) => rosterPlan.changes.filter(change => change.action === action)
      .map(({ profile }) => action === "keep" ? profile.name + " (current is as recent or newer)" : profile.name);
    const keep = names("keep"), replace = names("replace");
    rows.push({ label: "Saved player profiles", incoming: roster.profiles.length, live: current.roster.profiles.length,
      add: names("add"), replace, skipped: keep, keep: current.roster.profiles.length - keep.length - replace.length });
  }
  if (characters) rows.push({
    label: "Player character library", incoming: incoming.characters.characters.length, live: current.characters.characters.length,
    ...characters.names, keep: current.characters.characters.length - characters.names.replace.length,
  });
  if (characters && (incoming.characters.tokens || current.characters.tokens)) {
    const records = library => Object.fromEntries((library.tokens ?? []).map(entry => [entry.id,
      { ...entry, name: entry.art.token.name }]));
    rows.push(compareRecords("Token library", records(incoming.characters), records(current.characters)));
  }
  return { encounters, planner, beforePlanner: current.planner ?? {}, next: roomCombatSettings(next), beforeRoom: snapshot.room, beforeRoster: current.roster, roster, updates,
    characters: characters?.library, beforeCharacters: current.characters,
    writeRoom: take("catalog") || take("tokens") && !equal(next.catalog ?? {}, snapshot.room.catalog ?? {}), rows };
}

function motifPlan(incoming, snapshot, motif, parts) {
  const live = snapshot.backup.sections.motif;
  const take = part => parts.includes(part);
  const { backup, matches, skipped } = motif.planMotifConfiguration({
    ...incoming, sounds: take("sounds") ? incoming.sounds : {}, mix: take("mix") ? incoming.mix : live.mix,
    roomAudio: take("mix") ? incoming.roomAudio : undefined,
    directionalAudioDisabled: take("mix") ? incoming.directionalAudioDisabled : undefined,
    scene: take("scene") ? incoming.scene : null,
  }, snapshot.items);
  const rows = [
    ...(take("sounds") ? [compareRecords("Custom sounds", backup.sounds, live.sounds)] : []),
    ...(take("mix") ? ["music", "effect"] : []).map(field => {
      const percent = (mix) => new Intl.NumberFormat(undefined, { style: "percent", maximumFractionDigits: 6 }).format(mix[field]);
      return setting(field === "music" ? "Music volume" : "Effects volume", percent(backup.mix), percent(live.mix),
        backup.mix[field] !== live.mix[field]);
    }),
  ];
  if (backup.roomAudio) {
    const percent = new Intl.NumberFormat(undefined, { style: "percent", maximumFractionDigits: 6 });
    rows.push(
      ...["music", "effect"].map(key => setting(key === "music" ? "GM music volume" : "GM effects volume",
        percent.format(backup.roomAudio.mix[key]), live.roomAudio ? percent.format(live.roomAudio.mix[key]) : "Unavailable")),
      ...[
        ["range", "Sound effect hearing range", " squares"],
        ["fullDistance", "Sound effect full-volume distance", " squares"],
        ["falloff", "Sound effect falloff", "%"],
        ["wallLoss", "Sound effect volume lost per wall", "%"],
      ].map(([key, label, unit]) => setting(label, backup.roomAudio.action[key] + unit,
        live.roomAudio ? live.roomAudio.action[key] + unit : "Unavailable")),
    );
  }
  if (typeof backup.directionalAudioDisabled === "boolean") {
    rows.push(setting("Personal directional audio", backup.directionalAudioDisabled ? "Disabled" : "Enabled",
      live.directionalAudioDisabled ? "Disabled" : "Enabled"));
  }
  if (backup.scene) {
    fail(live.scene, "Open the destination scene to preview this Motif backup.");
    const target = byId(snapshot.items);
    const listeners = Object.fromEntries([...matches].map(([id, userId]) => [id, { userId }]));
    const existing = Object.fromEntries(live.scene.listeners.map(({ tokenId, userId }) => [tokenId, { userId }]));
    const listenerRow = compareRecords("Token listeners", listeners, existing, id => target.get(id)?.name || id);
    listenerRow.incoming = backup.scene.listeners.length;
    listenerRow.skipped = skipped;
    rows.push(
      compareRecords("Triggers and regions", index(backup.scene.triggers), index(live.scene.triggers)),
      compareRecords("Automation rules", index(backup.scene.rules), index(live.scene.rules)),
      setting("Players can cast sounds", backup.scene.playersCanCast ? "Yes" : "No", live.scene.playersCanCast ? "Yes" : "No"),
      listenerRow,
    );
  }
  return { backup, current: live, rows, parts };
}

export function makeRestorePlan(obr, file, snapshot, motif, sections, selection = {}) {
  const plans = {};
  for (const key of sections) {
    try {
      fail(!snapshot.errors[key], snapshot.errors[key]);
      fail(record(file.sections[key]), SECTIONS[key] + " data is invalid.");
      const available = availableRestoreParts(key, file.sections[key]);
      const parts = selection[key] ?? available;
      fail(parts.length && parts.every(part => available.includes(part)), "Select content available in this backup.");
      plans[key] = key === "chat" ? chatPlan(obr, file.sections.chat, snapshot, file.roomId, parts)
        : motifPlan(file.sections.motif, snapshot, motif, parts);
    } catch (error) { plans[key] = { error: error.message }; }
  }
  return plans;
}

export function samePreview(reviewed, latest) {
  return equal(reviewed.errors, latest.errors) && equal(reviewed.backup.sections, latest.backup.sections) &&
    equal(reviewed.items.map(({ id, name }) => [id, name]).sort(),
      latest.items.map(({ id, name }) => [id, name]).sort());
}

export async function applyChatPlan(obr, plan, current) {
  await requireBackupGM(obr);
  fail(current(), "The room or scene changed. Preview the backup again.");
  fail((!plan.writeRoom && !plan.updates.size || equal(roomCombatSettings(readSkills(obr, "gm")), plan.beforeRoom)) &&
    (!plan.roster || equal(playerRosterBackup(obr), plan.beforeRoster)) &&
    (!plan.characters || equal(readCharacterLibrary(obr), plan.beforeCharacters)), "Overhead Chat data changed. Preview the backup again.");
  const roomKey = skillsStorageKey(obr, "gm");
  const rosterKey = playerRosterKey(obr);
  const libraryKey = characterLibraryKey(obr);
  const plannerKey = plannerStorageKey(obr);
  const originals = new Map([roomKey, rosterKey, libraryKey, plannerKey].map(key => [key, localStorage.getItem(key)]));
  const written = new Map();
  let prior;
  if (plan.encounters || plan.planner) prior = await obr.scene.getMetadata();
  if (plan.encounters) {
    fail(current() && equal(prior[PLANS] ?? [],plan.encounters.before.profiles) &&
      equal(prior[SETTINGS] ?? {},plan.encounters.before.settings), "Combat plans changed. Preview the backup again.");
  }
  if (plan.planner) fail(current() && equal(readPlannerCampaign(obr), plan.beforePlanner),
    "The campaign planner changed. Preview the backup again.");
  try {
    if (plan.writeRoom) {
      writeSkills(obr, "gm", plan.next);
      written.set(roomKey, localStorage.getItem(roomKey));
    }
    if (plan.roster) {
      mergePlayerRoster(obr, plan.roster);
      written.set(rosterKey, localStorage.getItem(rosterKey));
    }
    if (plan.characters) {
      localStorage.setItem(libraryKey, JSON.stringify(plan.characters));
      written.set(libraryKey, localStorage.getItem(libraryKey));
    }
    if (plan.planner) {
      localStorage.setItem(plannerKey, JSON.stringify({ ...plan.beforePlanner, ...plan.planner }));
      written.set(plannerKey, localStorage.getItem(plannerKey));
    }
    const currentPlanner = plan.encounters ?? plan.planner?.[prior?.[PLANNER_SCENE]];
    if (currentPlanner) {
      const items = await obr.scene.items.getItems(isCharacter);
      await saveScenePlanner(obr, prior, items, currentPlanner, current, { synchronize: !plan.encounters });
      written.set(plannerKey, localStorage.getItem(plannerKey));
    }
    if (plan.updates.size) {
      await obr.scene.items.updateItems([...plan.updates.keys()], (items) => {
        fail(current() && items.length === plan.updates.size, "The scene or a target token changed. Preview the backup again.");
        for (const item of items) {
          const entry = plan.updates.get(item.id);
          fail(entry && isCharacter(item) && (!entry.stats || equal(item.metadata[TOKEN_STATS], entry.beforeStats)) &&
            (!entry.conditions || equal(item.metadata[TOKEN_CONDITIONS], entry.beforeConditions)) &&
            Object.keys(entry.profile).every(key => equal(tokenProfile(item)[key], entry.before[key])),
          "A target token changed. Preview the backup again.");
          if (Object.keys(entry.profile).length) item.metadata[TOKEN_PROFILE] = { ...tokenProfile(item), ...entry.profile };
          if (entry.stats) item.metadata[TOKEN_STATS] = entry.stats;
          if (entry.conditions) item.metadata[TOKEN_CONDITIONS] = entry.conditions;
        }
      });
    }
  } catch (error) {
    if (prior && current()) await obr.scene.setMetadata({[PLANNER_SCENE]:prior[PLANNER_SCENE],[PLANNER_SAVED_AT]:prior[PLANNER_SAVED_AT],[PLANS]:prior[PLANS],[SETTINGS]:prior[SETTINGS]}).catch(console.error);
    for (const [key, value] of written) {
      if (localStorage.getItem(key) !== value) continue;
      const original = originals.get(key);
      if (original === null) localStorage.removeItem(key);
      else localStorage.setItem(key, original);
    }
    throw error;
  }
  if (plan.characters || plan.encounters || plan.planner) notifyCampaignContents();
  if (plan.writeRoom || plan.updates.size) await obr.broadcast.sendMessage(SKILL_CHANGED, {}, { destination: "ALL" }).catch(console.error);
  if (plan.updates.size) {
    fail(current(), "The scene changed after writing. Verify the restore in the original destination scene.");
    const confirmed = byId(await obr.scene.items.getItems([...plan.updates.keys()]));
    for (const [id, entry] of plan.updates) {
      const item = confirmed.get(id);
      fail(item && (!entry.stats || equal(item.metadata[TOKEN_STATS], entry.stats)) &&
        Object.entries(entry.profile).every(([key, value]) => equal(tokenProfile(item)[key], value)),
      "Owlbear did not confirm all token writes. Some changes may have been applied.");
    }
  }
}
