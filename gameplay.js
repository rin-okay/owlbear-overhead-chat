import { canSpeak, isPublicToken } from "./rules.js?v=4.8.33";
import { SKILL_CHANGED, readSkills, skillConnections, skillsStorageKey } from "./skills.js?v=4.8.33";
import { decodeGameplay, electPlayer, encodeGameplay, GAMEPLAY, GAMEPLAY_MEMBER, MOTIF_LIBRARY_KEY, MOTIF_SOUND_PREFIX } from "./gameplay-format.js?v=4.8.33";

const cache = new Map();
const packageData = state => {
  if (!state?.enabled || state.version !== 1 || !/^[a-f0-9-]{36}$/.test(state.revision ?? "") || typeof state.data !== "string") return undefined;
  const key = state.data;
  if (!cache.has(key)) {
    if (cache.size >= 4) cache.delete(cache.keys().next().value);
    const rules = Promise.all([decodeGameplay(key), import("./hosting-data.js?v=4.8.33")])
      .then(([data, { validatedCombat }]) => ({ config: validatedCombat(data.combat), sounds: data.motifSounds ?? {} }));
    cache.set(key, rules.catch(() => undefined));
  }
  return cache.get(key);
};

async function authority(obr) {
  const room = obr.room?.getMetadata?.() ?? {};
  const [status, metadata, own] = await Promise.all([
    skillConnections(obr, room), room, obr.player.getMetadata?.(),
  ]);
  status.self.metadata = own;
  return { ...status, metadata };
}

export async function gameplayConnections(obr) {
  return gameplayStatus(await authority(obr));
}

export function gameplayStatus(status) {
  const { gm, hosting, metadata, players } = status;
  const state = metadata?.[GAMEPLAY];
  if (gm || !state?.enabled || hosting && !hosting.ready && hosting.expires > Date.now()) {
    return { ...status, gameHost: gm };
  }
  return Promise.resolve(packageData(state)).then(rules => {
    const gameHost = rules && electPlayer(players.map(player =>
      player.connectionId === status.self.connectionId ? { ...player, ...status.self } : player));
    return { ...status, gameHost, rules, state };
  });
}

export function skillExecutor(status, actor, type) {
  if (status.gm) return status.gm;
  if (!status.gameHost || actor?.role !== "PLAYER" || actor.metadata?.[GAMEPLAY_MEMBER] !== actor.connectionId) return undefined;
  return type === "list" ? status.gameHost : actor;
}

export async function acceptGameplayCast(obr, sender, envelope, status) {
  status ??= await gameplayConnections(obr);
  if (status.gm) return status.gm.connectionId === sender;
  if (!status.gameHost || envelope?.gameplayRevision !== status.state?.revision ||
      typeof envelope.casterId !== "string" || envelope.casterId.length > 128) return false;
  const actor = status.players.find(p => p.connectionId === sender);
  if (actor?.role !== "PLAYER" || actor.metadata?.[GAMEPLAY_MEMBER] !== sender) return false;
  const [tokens, permissions] = await Promise.all([
    obr.scene.items.getItems([envelope.casterId]), obr.room.getPermissions(),
  ]);
  return isPublicToken(tokens[0]) && canSpeak(actor, tokens[0], permissions);
}

export function gameplayEnvelope(status, casterId) {
  return !status.gm && status.gameHost ? { casterId, gameplayRevision: status.state.revision } : {};
}

export async function publishGameplay(obr, settings, { refreshOnly = false } = {}) {
  const original = await authority(obr);
  if (original.self.role !== "GM" || original.gm?.connectionId !== original.self.connectionId) {
    throw Error("Only the active GM can publish gameplay hosting settings.");
  }
  const { enabled, relay } = settings;
  let data;
  if (enabled) {
    const [{ catalogSnapshot }, { readHostedSounds }] = await Promise.all([
      import("./assignment-backup.js?v=4.8.33"), import("./hosting-data.js?v=4.8.33"),
    ]);
    data = await encodeGameplay({ combat: catalogSnapshot(readSkills(obr, "gm")), motifSounds: readHostedSounds() });
  }
  const latest = await authority(obr);
  if (latest.gm?.connectionId !== original.self.connectionId || latest.hosting?.term !== original.hosting?.term) {
    throw Error("The GM host changed. Save again from the active host.");
  }
  const previous = latest.metadata[GAMEPLAY];
  if (refreshOnly && (previous?.enabled !== enabled || JSON.stringify(previous.relay) !== JSON.stringify(relay))) return;
  if (previous?.enabled === enabled && previous.data === data && JSON.stringify(previous.relay) === JSON.stringify(relay)) return;
  const value = { version: 1, enabled, ...(data ? { data, revision: crypto.randomUUID() } : {}), ...(relay ? { relay } : {}) };
  if (new TextEncoder().encode(JSON.stringify({ ...latest.metadata, [GAMEPLAY]: value })).length >= 16_000) {
    throw Error("The compressed package would exceed Owlbear’s shared room metadata limit.");
  }
  await obr.room.setMetadata({ [GAMEPLAY]: value });
}

export function setupGameplayHosting(obr, activity) {
  let pending = false;
  let queued = false;
  let failed = "";
  let registered;
  let stopped = false;
  let retry;
  let retryDelay = 10_000;
  async function update() {
    const status = activity.read();
    const settings = status?.metadata?.[GAMEPLAY];
    if (stopped || !settings?.enabled) return;
    if (pending) { queued = true; return; }
    pending = true;
    try {
      if (status.self.role === "PLAYER" && registered !== status.self.connectionId &&
          status.self.metadata?.[GAMEPLAY_MEMBER] !== status.self.connectionId) {
        await obr.player.setMetadata({ [GAMEPLAY_MEMBER]: status.self.connectionId });
        registered = status.self.connectionId;
      }
      if (status.gm?.connectionId === status.self.connectionId) {
        await publishGameplay(obr, settings, { refreshOnly: true });
      }
      failed = "";
      retryDelay = 10_000;
      clearTimeout(retry);
    } catch (error) {
      if (error.message !== failed) {
        failed = error.message;
        console.warn("Overhead Chat gameplay hosting", error);
      }
      if (!stopped) {
        clearTimeout(retry);
        retry = setTimeout(schedule, retryDelay);
        retryDelay = Math.min(300_000, retryDelay * 2);
      }
    } finally {
      pending = false;
      if (queued) { queued = false; void update(); }
    }
  }
  let scheduled;
  const schedule = () => {
    if (stopped || scheduled !== undefined) return;
    scheduled = setTimeout(() => {
      scheduled = undefined;
      void update();
    }, 0);
  };
  let signature;
  const catalogKey = skillsStorageKey(obr, "gm");
  function storage(event) {
    if (event.key === null || event.key === catalogKey || event.key === MOTIF_LIBRARY_KEY ||
        event.key.startsWith(MOTIF_SOUND_PREFIX)) schedule();
  }
  const unsubscribers = [
    activity.subscribe(({ metadata, self, gm, hosting }) => {
      const value = metadata[GAMEPLAY];
      const next = JSON.stringify([value?.enabled, self.role, self.connectionId, gm?.connectionId, hosting?.term]);
      if (next !== signature) {
        if (!value?.enabled) { registered = undefined; clearTimeout(retry); }
        signature = next;
        if (value?.enabled) schedule();
      }
    }),
    obr.broadcast.onMessage(SKILL_CHANGED, schedule),
    obr.broadcast.onMessage("io.github.rin-okay.motif-v2/library-changed", schedule),
  ];
  window.addEventListener("storage", storage);
  window.addEventListener("pagehide", () => {
    stopped = true;
    clearTimeout(scheduled);
    clearTimeout(retry);
    window.removeEventListener("storage", storage);
    unsubscribers.forEach(stop => stop?.());
  }, { once: true });
}
