import { PLANS, SETTINGS, defaults } from "./encounter.js?v=4.8.31";
import { isCharacter } from "./token-profile.js?v=4.8.31";
import { sameData } from "./same-data.js?v=4.8.31";

export const PLANNER_SCENE = "chat.overhead.encounter.v1/scene";
export const PLANNER_SAVED_AT = PLANNER_SCENE + "/saved-at";
export const CAMPAIGN_CONTENT_CHANGED = "overhead-chat-campaign-content-changed";
export const plannerStorageKey = obr => JSON.stringify([PLANNER_SCENE, obr.room.id, obr.player.id]);
const record = value => value && typeof value === "object" && !Array.isArray(value);
const sceneId = value => typeof value === "string" && /^[\da-f-]{36}$/i.test(value);

export function readPlannerCampaign(obr) {
  return JSON.parse(localStorage.getItem(plannerStorageKey(obr)) ?? "{}");
}

export function validatePlannerCampaign(value) {
  if (!record(value)) throw Error("Invalid campaign planner data.");
  for (const [id, scene] of Object.entries(value)) {
    if (!sceneId(id) || !record(scene) || !Array.isArray(scene.profiles) || !record(scene.settings) ||
        !Array.isArray(scene.tokens) || scene.tokens.some(token =>
          typeof token?.id !== "string" || typeof token.name !== "string") ||
        scene.profiles.some(profile => typeof profile?.name !== "string" || !record(profile.members) ||
          !Array.isArray(profile.tracks) || profile.tracks.some(track => typeof track !== "string") ||
          Object.values(profile.members).some(member => !record(member)))) {
      throw Error("Invalid combat scene in the planner backup.");
    }
  }
  return value;
}

export function notifyCampaignContents() {
  globalThis.window?.dispatchEvent?.(new Event(CAMPAIGN_CONTENT_CHANGED));
}

function saveLocal(obr, campaign) {
  const key = plannerStorageKey(obr);
  const next = JSON.stringify(campaign);
  if (localStorage.getItem(key) !== next) localStorage.setItem(key, next);
}

export function scenePlannerData(metadata, items) {
  const profiles = metadata[PLANS] ?? [];
  const members = new Set(profiles.flatMap(profile => Object.keys(profile.members)));
  const tokens = items.filter(item => members.has(item.id)).map(({ id, name }) => ({ id, name: name || "" }))
    .sort((a, b) => a.id.localeCompare(b.id));
  return { profiles, settings: metadata[SETTINGS] ?? {}, tokens };
}

export async function saveScenePlanner(obr, metadata, items, next, current, { synchronize = false } = {}) {
  const id = sceneId(metadata[PLANNER_SCENE]) ? metadata[PLANNER_SCENE] : crypto.randomUUID();
  const latest = await obr.scene.getMetadata();
  if (!current() || latest[PLANNER_SCENE] !== metadata[PLANNER_SCENE] ||
      latest[PLANNER_SAVED_AT] !== metadata[PLANNER_SAVED_AT] ||
      !sameData(latest[PLANS], metadata[PLANS]) || !sameData(latest[SETTINGS], metadata[SETTINGS])) {
    throw Error("The combat planner or scene changed. Try again.");
  }
  const campaign = readPlannerCampaign(obr);
  const snapshot = scenePlannerData({ [PLANS]: next.profiles, [SETTINGS]: next.settings }, items);
  const stored = campaign[id];
  if (!stored && !snapshot.profiles.length && !latest[PLANS]?.length &&
      !Object.keys(latest[SETTINGS] ?? {}).length && sameData({ ...defaults, ...snapshot.settings }, defaults)) return;
  // Preserve links to absent tokens so a later transfer can still resolve them by name.
  const names = new Map([...(stored?.tokens ?? []), ...(next.tokens ?? []), ...snapshot.tokens].map(token => [token.id, token]));
  const members = new Set(snapshot.profiles.flatMap(profile => Object.keys(profile.members)));
  snapshot.tokens = [...names.values()].filter(token => members.has(token.id)).sort((a, b) => a.id.localeCompare(b.id));
  const sameContent = stored && sameData(snapshot, { profiles: stored.profiles, settings: stored.settings, tokens: stored.tokens });
  const sameMirror = sameData(snapshot.profiles, latest[PLANS] ?? []) && sameData(snapshot.settings, latest[SETTINGS] ?? {});
  const savedAt = synchronize ? Math.max(next.savedAt ?? 0, latest[PLANNER_SAVED_AT] ?? 0)
    : sameContent && sameMirror ? stored.savedAt ?? 0 : Math.max(Date.now(), (latest[PLANNER_SAVED_AT] ?? 0) + 1);
  if (sameContent && sameMirror && (stored.savedAt ?? 0) === savedAt) return;
  if (savedAt) snapshot.savedAt = savedAt;
  const key = plannerStorageKey(obr);
  const before = localStorage.getItem(key);
  saveLocal(obr, { ...campaign, [id]: snapshot });
  const written = localStorage.getItem(key);
  try {
    if (latest[PLANNER_SCENE] !== id || !sameMirror || (latest[PLANNER_SAVED_AT] ?? 0) !== savedAt) {
      await obr.scene.setMetadata({ [PLANNER_SCENE]: id, [PLANS]: snapshot.profiles, [SETTINGS]: snapshot.settings,
        ...(savedAt ? { [PLANNER_SAVED_AT]: savedAt } : {}) });
    }
  } catch (error) {
    if (localStorage.getItem(key) === written) {
      if (before === null) localStorage.removeItem(key);
      else localStorage.setItem(key, before);
    }
    throw error;
  }
  if (current()) notifyCampaignContents();
}

export function setupPlannerStorage(obr, activity) {
  let epoch = 0;
  let authority;
  let pending = Promise.resolve();
  const sync = () => {
    const revision = ++epoch;
    if (!authority) return;
    const current = () => revision === epoch;
    pending = pending.then(async () => {
      if (!current() || !await obr.scene.isReady()) return;
      const metadata = await obr.scene.getMetadata();
      if (!current()) return;
      const saved = readPlannerCampaign(obr)[metadata[PLANNER_SCENE]];
      if (!saved && !metadata[PLANS]?.length && !Object.keys(metadata[SETTINGS] ?? {}).length) return;
      const preferSaved = saved && (saved.savedAt ?? 0) >= (metadata[PLANNER_SAVED_AT] ?? 0);
      if (saved && (saved.savedAt ?? 0) === (metadata[PLANNER_SAVED_AT] ?? 0) &&
          sameData(saved.profiles, metadata[PLANS] ?? []) && sameData(saved.settings, metadata[SETTINGS] ?? {})) return;
      const items = await obr.scene.items.getItems(isCharacter);
      if (current()) await saveScenePlanner(obr, metadata, items,
        preferSaved ? saved : scenePlannerData(metadata, items), current, { synchronize: true });
    }).catch(console.error);
  };
  activity.subscribe(({ self, gm, hosting }) => {
    const next = self.role === "GM" && gm?.connectionId === self.connectionId
      ? hosting?.term ?? self.connectionId : undefined;
    if (next !== authority) { authority = next; sync(); }
  });
  obr.scene.onReadyChange(ready => {
    if (ready) sync();
    else epoch++;
  });
}
