import { catalogSnapshot } from "./assignment-backup.js?v=3.6.25";
import { validatedCombat, readHostedSounds } from "./hosting-data.js?v=3.6.26";
import { canSpeak, isPublicToken } from "./rules.js?v=3.6.25";
import { SKILL_CHANGED, readSkills, skillConnections } from "./skills.js?v=3.6.25";
import { decodeGameplay, electPlayer, encodeGameplay, GAMEPLAY, GAMEPLAY_MEMBER } from "./gameplay-format.js?v=3.6.8";

const cache = new Map();
const packageData = state => {
  if (!state?.enabled || state.version !== 1 || !/^[a-f0-9-]{36}$/.test(state.revision ?? "") || typeof state.data !== "string") return undefined;
  const key = state.data;
  if (!cache.has(key)) {
    if (cache.size >= 4) cache.delete(cache.keys().next().value);
    cache.set(key, decodeGameplay(key).then(data => ({
      config: validatedCombat(data.combat),
      sounds: data.motifSounds ?? {},
    })).catch(() => undefined));
  }
  return cache.get(key);
};

async function authority(obr) {
  const [status, metadata, own] = await Promise.all([
    skillConnections(obr), obr.room?.getMetadata?.(), obr.player.getMetadata?.(),
  ]);
  status.self.metadata = own;
  return { ...status, metadata };
}

export async function gameplayConnections(obr) {
  const status = await authority(obr);
  const { gm, hosting, metadata, players } = status;
  const state = metadata?.[GAMEPLAY];
  if (gm || !state?.enabled || hosting && !hosting.ready && hosting.expires > Date.now()) {
    return { ...status, gameHost: gm };
  }
  const rules = await packageData(state);
  const gameHost = rules && electPlayer(players.map(player =>
    player.connectionId === status.self.connectionId ? { ...player, ...status.self } : player));
  return { ...status, gameHost, rules, state };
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
  const data = enabled ? await encodeGameplay({
    combat: catalogSnapshot(readSkills(obr, "gm")), motifSounds: readHostedSounds(),
  }) : undefined;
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

export function setupGameplayHosting(obr) {
  let pending = false;
  let queued = false;
  let failed = "";
  async function update() {
    if (pending) { queued = true; return; }
    pending = true;
    try {
      const status = await authority(obr);
      const settings = status.metadata?.[GAMEPLAY];
      if (settings?.enabled && status.self.role === "PLAYER" &&
          status.self.metadata?.[GAMEPLAY_MEMBER] !== status.self.connectionId) {
        await obr.player.setMetadata({ [GAMEPLAY_MEMBER]: status.self.connectionId });
      }
      if (settings?.enabled && status.gm?.connectionId === status.self.connectionId) {
        await publishGameplay(obr, settings, { refreshOnly: true });
      }
      failed = "";
    } catch (error) {
      if (error.message !== failed) {
        failed = error.message;
        console.warn("Overhead Chat gameplay hosting", error);
      }
    } finally {
      pending = false;
      if (queued) { queued = false; void update(); }
    }
  }
  const schedule = () => void update();
  let signature;
  const unsubscribers = [
    obr.room.onMetadataChange(metadata => {
      const value = metadata[GAMEPLAY];
      const next = JSON.stringify([value?.enabled, value?.revision, metadata["chat.overhead.hosting.v1"]?.term]);
      if (next !== signature) { signature = next; schedule(); }
    }),
    obr.party.onChange(schedule),
    obr.broadcast.onMessage(SKILL_CHANGED, schedule),
    obr.broadcast.onMessage("io.github.rin-okay.motif-v2/library-changed", schedule),
  ];
  const timer = setInterval(schedule, 10_000);
  window.addEventListener("pagehide", () => {
    clearInterval(timer);
    unsubscribers.forEach(stop => stop?.());
  }, { once: true });
  schedule();
}
