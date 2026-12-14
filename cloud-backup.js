import { CAMPAIGN_CONTENT_CHANGED, plannerStorageKey, readPlannerCampaign } from "./planner-storage.js?v=4.7.29";
import { catalogSnapshot } from "./assignment-backup.js?v=4.7.29";
import { hostedSoundStorageKeys, readHostedSounds } from "./hosting-data.js?v=4.7.29";
import { observeRoomActivity } from "./room-activity.js?v=4.7.29";
import { characterLibraryKey, readCharacterLibrary } from "./player-characters.js?v=4.7.29";
import { playerRosterBackup, playerRosterKey } from "./player-profiles.js?v=4.7.29";
import { readSkills, skillConnections, skillsStorageKey } from "./skills.js?v=4.7.29";
import { BACKUP_PARTS, backupDecision, CLOUD_INTERVAL, fingerprint, sectionCounts } from "./cloud-backup-format.js?v=4.7.29";

export const CLOUD_CONFIG = "chat.overhead.cloud-backup.v1";
const checkpointKey = part => CLOUD_CONFIG + "/" + part;
export const cloudKey = (obr, key) => JSON.stringify([CLOUD_CONFIG, obr.room.id, obr.player.id, key]);
export function readCloudLocal(obr, key) {
  try { return JSON.parse(localStorage.getItem(cloudKey(obr, key)) ?? "null"); }
  catch { return null; }
}
export const writeCloudLocal = (obr, key, value) => localStorage.setItem(cloudKey(obr, key), JSON.stringify(value));

const readers = {
  catalog: obr => catalogSnapshot(readSkills(obr, "gm")),
  roster: playerRosterBackup,
  characters: obr => {
    const library = readCharacterLibrary(obr);
    const planner = readPlannerCampaign(obr);
    return Object.keys(planner).length ? { ...library, planner } : library;
  },
  sounds: () => ({ sounds: readHostedSounds() }),
};
const sortId = (a, b) => a.id.localeCompare(b.id);
const keyPattern = /^[A-Za-z0-9_-]{43,128}$/;

function readPart(obr, part) {
  const data = readers[part](obr);
  if (part === "roster") return { ...data, profiles: [...data.profiles].sort(sortId) };
  if (part === "characters") return { ...data, characters: [...data.characters].sort(sortId),
    excludedArrivals: [...data.excludedArrivals].sort(),
    ...(data.tokens ? { tokens: [...data.tokens].sort(sortId), folders: [...(data.folders ?? [])].sort() } : {}) };
  return data;
}

export function workerUrl(input) {
  let url;
  try { url = new URL(input); } catch { throw Error("Enter the full HTTPS Cloudflare Worker URL."); }
  if (url.protocol !== "https:" || url.username || url.password || url.search || url.hash ||
      url.port || url.pathname !== "/" || !url.hostname.endsWith(".workers.dev")) {
    throw Error("Enter the Worker’s HTTPS workers.dev URL without a path.");
  }
  return url.origin;
}

export function cloudConfig(metadata) {
  const value = metadata?.[CLOUD_CONFIG];
  if (!value || !Array.isArray(value.parts) || !value.parts.every(part => Object.hasOwn(BACKUP_PARTS, part))) return null;
  try { return { url: workerUrl(value.url), parts: [...new Set(value.parts)] }; } catch { return null; }
}

export async function cloudRequest(config, token, room, path = "", options = {}) {
  if (!keyPattern.test(token ?? "")) throw Error("Enter the cloud backup access key in the Data tab.");
  const response = await fetch(workerUrl(config.url) + "/v1/" + encodeURIComponent(room) + path, {
    ...options, redirect: "error", credentials: "omit", cache: "no-store",
    headers: { ...options.headers, Authorization: "Bearer " + token },
    signal: AbortSignal.timeout(20_000),
  });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = Error(body.error || "The cloud backup request failed.");
    error.status = response.status;
    throw error;
  }
  return body;
}

export function cloudCredential(obr, config) {
  const saved = readCloudLocal(obr, "credentials");
  return saved?.url === config?.url ? saved.token : undefined;
}

export async function requireCloudHost(obr) {
  const { self, gm, hosting } = await skillConnections(obr);
  if (self.role !== "GM" || self.connectionId !== gm?.connectionId || !hosting?.ready) {
    throw Error("Only the active host can manage cloud backups.");
  }
  return hosting;
}

export function requestCloudCheck(obr, resolution) {
  writeCloudLocal(obr, "request", { id: crypto.randomUUID(), resolution });
}

export function acceptRestoredCloudRevisions(obr, snapshots) {
  if (!snapshots.length) return;
  const { url } = snapshots[0];
  const baseline = readCloudLocal(obr, "baseline");
  const revisions = baseline?.url === url ? { ...baseline.revisions } : {};
  for (const { part, revision } of snapshots) revisions[part] = revision;
  writeCloudLocal(obr, "baseline", { url, revisions });
}

const sourceKeys = {
  catalog: obr => [skillsStorageKey(obr, "gm")],
  roster: obr => [playerRosterKey(obr)],
  characters: obr => [characterLibraryKey(obr), plannerStorageKey(obr)],
  sounds: hostedSoundStorageKeys,
};

function hintsFor(metadata, config) {
  return Object.fromEntries(config.parts.map(part => {
    const hint = metadata[checkpointKey(part)];
    return [part, hint?.url === config.url ? hint.revision : null];
  }));
}

export function setupCloudBackup(obr, activity = observeRoomActivity(obr)) {
  let metadata;
  let stopped = false;
  let running = false;
  let queued;
  let last;
  let announced;
  let term;
  let timer;
  let contentTimer;
  const fingerprints = new Map();

  async function localPart(part, includeData = false) {
    const sources = sourceKeys[part](obr).map(key => localStorage.getItem(key));
    const previous = fingerprints.get(part);
    if (previous && sources.length === previous.sources.length &&
        sources.every((value, index) => value === previous.sources[index])) {
      return includeData ? { ...previous.summary, data: readPart(obr, part) } : previous.summary;
    }
    const data = readPart(obr, part);
    const summary = { counts: sectionCounts(part, data), hash: await fingerprint(data) };
    fingerprints.set(part, { sources, summary });
    return includeData ? { ...summary, data } : summary;
  }

  function publish(value) {
    writeCloudLocal(obr, "status", { ...value, checkedAt: new Date().toISOString() });
  }

  async function check({ force = false, resolution } = {}) {
    if (stopped || !term) return;
    if (running) {
      queued = { force: force || queued?.force, resolution: resolution ?? queued?.resolution };
      return;
    }
    const config = cloudConfig(metadata);
    if (!config?.parts.length) return;
    running = true;
    const room = obr.room.id;
    const token = cloudCredential(obr, config);
    let activeTerm;
    const active = () => !stopped && obr.room.id === room && term === activeTerm &&
      JSON.stringify(cloudConfig(metadata)) === JSON.stringify(config) && token === cloudCredential(obr, config);
    try {
      const authority = await requireCloudHost(obr).catch(() => null);
      if (!authority) return;
      activeTerm = authority.term;
      if (!active()) return;
      if (!token) {
        publish({ url: config.url, message: "Cloud backup is configured. Enter the access key to check or restore it." });
        return;
      }
      const local = {};
      const failures = {};
      await Promise.all(config.parts.map(async part => {
        try { local[part] = await localPart(part); }
        catch { failures[part] = "Local data couldn’t be read. Cloud backup was preserved."; }
      }));
      if (!active()) return;
      const hints = hintsFor(metadata, config);
      const signature = JSON.stringify([room, activeTerm, config, hints,
        config.parts.map(part => local[part]?.hash)]);
      if (!force && !resolution && !Object.keys(failures).length && last?.signature === signature) {
        publish(last.status);
        return;
      }
      const { latest } = await cloudRequest(config, token, room);
      const saved = readCloudLocal(obr, "baseline");
      const baseline = saved?.url === config.url ? { ...saved.revisions } : {};
      const recovery = {};
      const changed = [];
      if (!active()) return;
      for (const part of config.parts) {
        const remote = latest[part];
        if (!remote && hints[part]) {
          failures[part] = "The Worker couldn’t find a backup recorded in this room. Check the Worker URL and storage.";
          continue;
        }
        if (!local[part]) {
          if (remote) recovery[part] = { ...remote, reason: "unreadable" };
          continue;
        }
        const payload = local[part];
        // A browser with no confirmed copy must review shared campaign contents
        // before replacing a revision. Older Workers only count registered PCs.
        const confirmedRevision = baseline[part];
        const unconfirmedLibrary = part === "characters" && remote && remote.hash !== payload.hash &&
          confirmedRevision !== remote.revision;
        const decision = unconfirmedLibrary ? "conflict" : backupDecision(payload, remote, confirmedRevision);
        if (decision === "loss" || decision === "conflict") {
          const approved = resolution?.[part];
          if (approved?.revision !== remote.revision || approved.hash !== payload.hash) {
            recovery[part] = { ...remote, reason: decision, localHash: payload.hash, localCounts: payload.counts };
            continue;
          }
        }
        let commit = remote;
        try {
          if (decision !== "unchanged") {
            if (!active() || (await requireCloudHost(obr)).term !== activeTerm || !active()) return;
            const confirmed = await localPart(part, true);
            if (confirmed.hash !== payload.hash) {
              failures[part] = "Local data changed during the check. It will be checked again.";
              continue;
            }
            if (!active()) return;
            commit = await cloudRequest(config, token, room, "/" + part, {
              method: "PUT",
              headers: { "Content-Type": "application/json", ...(remote
                ? { "If-Match": '"' + remote.revision + '"' } : { "If-None-Match": "*" }) },
              body: JSON.stringify({ version: 1, roomId: room, part, data: confirmed.data }),
            });
            latest[part] = commit;
            changed.push(part);
          }
          if (!active()) return;
          if (baseline[part] !== commit.revision) {
            baseline[part] = commit.revision;
            writeCloudLocal(obr, "baseline", { url: config.url, revisions: baseline });
          }
          if (hints[part] !== commit.revision && (await requireCloudHost(obr)).term === activeTerm && active()) {
            await obr.room.setMetadata({ [checkpointKey(part)]: {
              url: config.url, revision: commit.revision, savedAt: commit.savedAt,
            } });
          }
        } catch (error) { failures[part] = error.message; }
      }
      if (!active()) return;
      const status = { url: config.url, recovery, failures,
        savedAt: config.parts.map(part => latest[part]?.savedAt).filter(Boolean).sort().at(-1),
        message: changed.length ? "Cloud backup saved." : Object.keys(recovery).length
          ? "Review the affected sections before updating the cloud backup."
          : Object.keys(failures).length ? "Some cloud backup checks couldn’t finish." : "No upload was needed." };
      publish(status);
      // Cache only successful checks. A failed or incomplete run always checks the Worker again.
      const finalHints = Object.fromEntries(config.parts.map(part => [part,
        recovery[part] ? hints[part] : latest[part]?.revision ?? null]));
      last = Object.keys(failures).length || config.parts.some(part => !latest[part]) ? null : {
        status, signature: JSON.stringify([room, activeTerm, config, finalHints, config.parts.map(part => local[part]?.hash)]),
      };
      const alert = Object.values(recovery).map(part => part.revision).join(":");
      if (alert && alert !== announced) {
        await obr.notification.show("Cloud backup needs review. Open GM Assign → Data to compare your browser and cloud copies.")
          .catch(console.error);
      }
      announced = alert;
    } catch (error) {
      if (activeTerm && active()) publish({ url: config.url, message: error.message || "Cloud backup failed." });
    } finally {
      running = false;
      if (queued) {
        const next = queued;
        queued = undefined;
        void check(next);
      }
    }
  }

  function observe({ metadata: value, hosting, self, gm }) {
    const previous = cloudConfig(metadata);
    metadata = value;
    const config = cloudConfig(value);
    const nextTerm = hosting?.ready && self.role === "GM" && gm?.connectionId === self.connectionId
      ? hosting.term : null;
    if (term !== nextTerm || JSON.stringify(previous) !== JSON.stringify(config)) {
      term = nextTerm;
      last = null;
      fingerprints.clear();
      queued = undefined;
      clearInterval(timer);
      if (term && config?.parts.length) {
        timer = setInterval(() => void check(), CLOUD_INTERVAL);
        void check({ force: true });
      }
    }
  }

  function contentChanged() {
    if (!term || !cloudConfig(metadata)?.parts.includes("characters")) return;
    clearTimeout(contentTimer);
    contentTimer = setTimeout(() => void check(), 1000);
  }

  function storage(event) {
    if (event.key === characterLibraryKey(obr) || event.key === plannerStorageKey(obr)) contentChanged();
    if (event.key === cloudKey(obr, "request") && event.newValue) {
      void check({ force: true, resolution: JSON.parse(event.newValue).resolution });
    }
    if (event.key === cloudKey(obr, "credentials")) {
      last = null;
      if (event.newValue) void check({ force: true });
    }
  }

  const unsubscribe = activity.subscribe(observe);
  window.addEventListener("storage", storage);
  window.addEventListener(CAMPAIGN_CONTENT_CHANGED, contentChanged);
  window.addEventListener("pagehide", () => {
    stopped = true;
    clearInterval(timer);
    clearTimeout(contentTimer);
    unsubscribe();
    window.removeEventListener(CAMPAIGN_CONTENT_CHANGED, contentChanged);
    window.removeEventListener("storage", storage);
  }, { once: true });
}
