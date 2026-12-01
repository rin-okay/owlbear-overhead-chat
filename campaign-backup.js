import { catalogSnapshot, importCatalog, importToken, tokenSnapshot } from "./assignment-backup.js?v=3.2.15";
import { mergePlayerRoster, parseProfileBackup, planPlayerRosterMerge, playerRosterBackup, playerRosterKey } from "./player-profiles.js?v=3.3.6";
import { readSkills, skillConnections, skillsStorageKey, SKILL_CHANGED, writeSkills } from "./skills.js?v=3.3.6";
import { TOKEN_STATS } from "./stats.js?v=3.1.0";
import { isCharacter, roomCombatSettings, TOKEN_PROFILE, tokenGrants, tokenProfile } from "./token-profile.js?v=3.2.15";

const TYPE = "owlbear-campaign-backup";
export const MAX_BACKUP_BYTES = 16 * 1024 * 1024;
export const SECTIONS = { chat: "Overhead Chat", motif: "Motif" };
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

export async function requireBackupGM(obr, sections) {
  fail(await obr.player.getRole() === "GM" && await obr.scene.isReady(), "Open a scene with GM access.");
  if (sections.includes("chat")) {
    const { self, gm } = await skillConnections(obr);
    fail(self.role === "GM" && self.connectionId === gm?.connectionId, "Only the active skills GM can back up or restore Overhead Chat.");
  }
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
  await requireBackupGM(obr, sections);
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
        data.chat = {
          catalog: catalogSnapshot(room),
          roster: playerRosterBackup(obr),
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
const setupFields = { equipment: "equipment and facing", quickbar: "quickbar" };

function chatPlan(obr, incoming, snapshot, sourceRoom) {
  fail(record(incoming.catalog) && incoming.roster?.roomId === sourceRoom && Array.isArray(incoming.tokens) &&
    incoming.tokens.length <= 10000 && incoming.tokens.every(token => record(token) && text(token.id, 128) &&
      text(token.name, 1024) && record(token.setup)), "The Overhead Chat section is invalid.");
  fail(byId(incoming.tokens).size === incoming.tokens.length, "The backup contains duplicate character IDs.");
  const current = snapshot.backup.sections.chat;
  const roster = parseProfileBackup(incoming.roster);
  const rosterPlan = planPlayerRosterMerge(obr, roster, parseProfileBackup(current.roster).profiles);
  const next = { ...snapshot.room };
  importCatalog(next, incoming.catalog);
  const validation = { ...next };
  const matches = tokenMatches(incoming.tokens, snapshot.items, sourceRoom === snapshot.backup.roomId);
  const live = byId(current.tokens);
  const itemById = byId(snapshot.items);
  const updates = new Map();
  const skipped = [];
  const replaced = [];
  let unchanged = 0;

  for (const token of incoming.tokens) {
    const id = matches.get(token.id);
    if (!id) {
      importToken({ ...validation }, token.id, token);
      skipped.push(token.name);
      continue;
    }
    const currentToken = live.get(id);
    const item = itemById.get(id);
    const { stats, setup } = importToken(next, id, token);
    const before = tokenProfile(item);
    const candidate = { grants: tokenGrants(next, id), ...setup };
    const projected = tokenSnapshot(next, { ...item, metadata: {
      ...item.metadata, [TOKEN_PROFILE]: candidate, [TOKEN_STATS]: stats,
    } });
    const changed = (key) => !equal(projected[key], currentToken[key]);
    const changedSetup = (key) => !equal(projected.setup[key], currentToken.setup[key]);
    const fields = [
      ...Object.entries(tokenFields).filter(([key]) => changed(key)).map(([, label]) => label),
      ...Object.entries(setupFields).filter(([key]) => changedSetup(key)).map(([, label]) => label),
    ];
    if (!fields.length) {
      unchanged++;
      continue;
    }
    const profile = {};
    if (changed("grants") || changed("spellParameters")) profile.grants = candidate.grants;
    for (const key of Object.keys(setupFields)) if (changedSetup(key)) profile[key] = candidate[key];
    updates.set(id, { stats: changed("stats") ? stats : undefined, profile, before, beforeStats: item.metadata[TOKEN_STATS] });
    const target = item.name && item.name !== token.name ? token.name + " → " + item.name : token.name;
    replaced.push(target + (token.id === id ? "" : " (matched by name)") + " — " + fields.join(", "));
  }
  const profileNames = (action) => rosterPlan.changes.filter(change => change.action === action)
    .map(({ profile, previous }) => previous && action === "keep" ? profile.name + " (current is as recent or newer)" : profile.name);
  const definitions = compareRecords("Room combat definitions", incoming.catalog.catalog, current.catalog.catalog);
  const carried = Object.fromEntries(Object.entries(next.catalog).filter(([id]) =>
    !Object.hasOwn(incoming.catalog.catalog, id) && !Object.hasOwn(current.catalog.catalog, id)));
  const namesToAdd = Object.values(carried).map(definition => definition.name);
  return {
    next: roomCombatSettings(next), beforeRoom: snapshot.room, beforeRoster: current.roster, roster, updates,
    rows: [
      definitions,
      ...(namesToAdd.length ? [{ label: "Token definitions added", incoming: namesToAdd.length, live: 0, add: namesToAdd }] : []),
      compareRecords("Spell sound settings", incoming.catalog.spellSounds, current.catalog.spellSounds),
      setting("Skill hotkeys", incoming.catalog.enabled ? "Enabled" : "Disabled", current.catalog.enabled ? "Enabled" : "Disabled"),
      setting("Friendly fire", incoming.catalog.friendlyFire, current.catalog.friendlyFire),
      { label: "Saved player profiles", incoming: roster.profiles.length, live: current.roster.profiles.length,
        add: profileNames("add"), replace: profileNames("replace"), skipped: profileNames("keep"),
        keep: current.roster.profiles.length - profileNames("keep").length - profileNames("replace").length },
      { label: "Character tokens", incoming: incoming.tokens.length, live: current.tokens.length,
        replace: replaced, unchanged, skipped, keep: current.tokens.length - matches.size },
    ],
  };
}

function motifPlan(incoming, snapshot, motif) {
  const { backup, matches, skipped } = motif.planMotifConfiguration(incoming, snapshot.items);
  const live = snapshot.backup.sections.motif;
  const rows = [
    compareRecords("Custom sounds", backup.sounds, live.sounds),
    ...["music", "effect"].map(field => {
      const percent = (mix) => new Intl.NumberFormat(undefined, { style: "percent", maximumFractionDigits: 6 }).format(mix[field]);
      return setting(field === "music" ? "Music volume" : "Effects volume", percent(backup.mix), percent(live.mix),
        backup.mix[field] !== live.mix[field]);
    }),
  ];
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
  } else {
    for (const [label, values] of [["Triggers and regions", live.scene?.triggers], ["Automation rules", live.scene?.rules],
      ["Token listeners", live.scene?.listeners]]) {
      if (values) rows.push({ label, incoming: "Absent", live: values.length, effect: "Keep current" });
    }
    if (live.scene) rows.push({ label: "Players can cast sounds", incoming: "Absent",
      live: live.scene.playersCanCast ? "Yes" : "No", effect: "Keep current" });
  }
  return { backup, current: live, rows };
}

export function makeRestorePlan(obr, file, snapshot, motif, sections) {
  const plans = {};
  for (const key of sections) {
    try {
      fail(!snapshot.errors[key], snapshot.errors[key]);
      fail(record(file.sections[key]), SECTIONS[key] + " data is invalid.");
      plans[key] = key === "chat" ? chatPlan(obr, file.sections.chat, snapshot, file.roomId)
        : motifPlan(file.sections.motif, snapshot, motif);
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
  await requireBackupGM(obr, ["chat"]);
  fail(current(), "The room or scene changed. Preview the backup again.");
  fail(equal(roomCombatSettings(readSkills(obr, "gm")), plan.beforeRoom) &&
    equal(playerRosterBackup(obr), plan.beforeRoster), "Overhead Chat data changed. Preview the backup again.");
  const roomKey = skillsStorageKey(obr, "gm");
  const rosterKey = playerRosterKey(obr);
  const originals = new Map([roomKey, rosterKey].map(key => [key, localStorage.getItem(key)]));
  const written = new Map();
  try {
    writeSkills(obr, "gm", plan.next);
    written.set(roomKey, localStorage.getItem(roomKey));
    mergePlayerRoster(obr, plan.roster);
    written.set(rosterKey, localStorage.getItem(rosterKey));
    if (plan.updates.size) {
      await obr.scene.items.updateItems([...plan.updates.keys()], (items) => {
        fail(current() && items.length === plan.updates.size, "The scene or a target token changed. Preview the backup again.");
        for (const item of items) {
          const entry = plan.updates.get(item.id);
          fail(entry && isCharacter(item) && (!entry.stats || equal(item.metadata[TOKEN_STATS], entry.beforeStats)) &&
            Object.keys(entry.profile).every(key => equal(tokenProfile(item)[key], entry.before[key])),
          "A target token changed. Preview the backup again.");
          if (Object.keys(entry.profile).length) item.metadata[TOKEN_PROFILE] = { ...tokenProfile(item), ...entry.profile };
          if (entry.stats) item.metadata[TOKEN_STATS] = entry.stats;
        }
      });
    }
  } catch (error) {
    for (const [key, value] of written) {
      if (localStorage.getItem(key) !== value) continue;
      const original = originals.get(key);
      if (original === null) localStorage.removeItem(key);
      else localStorage.setItem(key, original);
    }
    throw error;
  }
  await obr.broadcast.sendMessage(SKILL_CHANGED, {}, { destination: "ALL" }).catch(console.error);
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
