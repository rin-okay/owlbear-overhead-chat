import { acceptGameplayCast, gameplayConnections } from "./gameplay.js?v=4.4.16";
import { MOTIF_EFFECTS } from "./motif-cues.js?v=4.0.0";
import { GAMEPLAY, GAMEPLAY_CUES } from "./gameplay-format.js?v=3.6.8";

const motifKey = "io.github.rin-okay.motif-v2";
const mixKey = motifKey + "/audio-settings";
const music = new Set(["stillwater", "lantern-lane", "iron-pulse", "lantern-mist"]);
const level = (value, fallback = 1) => Number.isFinite(value) ? Math.max(0, Math.min(value, 1)) : fallback;

function readPersonalMix() {
  let mix;
  try { mix = JSON.parse(localStorage.getItem(mixKey) ?? "{}"); } catch {}
  return { music: level(mix?.music, 0.7), effect: level(mix?.effect, 0.85) };
}

function readRoomMix(metadata) {
  return { music: level(metadata[motifKey + "/gm-volume/music"]), effect: level(metadata[motifKey + "/gm-volume/effect"]) };
}
const bundled = new Set(["silver-bell", "low-knock", "soft-sweep", "stillwater", "lantern-lane", "iron-pulse"]);
const hosted = { "fireball-explosion": "sfx/fireball-explosion.mp3", "lantern-mist": "music/lantern-mist.mp3" };

function clipFor(id, sounds) {
  if (typeof id !== "string" || !/^(?:\$\.)?[\w-]{1,80}$/.test(id)) return;
  if (id.startsWith("$.")) return sounds?.[id.slice(2)]?.audio;
  const url = bundled.has(id) ? new URL("./motif/audio/" + id + ".mp3", import.meta.url).href :
    Object.hasOwn(hosted, id) ? "https://rin-okay.github.io/motif-audio/" + hosted[id] : undefined;
  if (url) return { url, volume: 0.65, start: 0, category: music.has(id) ? "music" : "effect" };
}

export function setupFallbackAudio(obr) {
  const sounds = new Map();
  const timers = new Set();
  let scene = 0;
  let personalMix = readPersonalMix();
  let roomMix = { music: 1, effect: 1 };
  const stop = key => sounds.get(key)?.dispose();
  const refreshVolume = () => { for (const voice of sounds.values()) voice.updateVolume(); };
  function updateRoomMix(metadata) {
    const next = readRoomMix(metadata);
    if (next.music === roomMix.music && next.effect === roomMix.effect) return;
    roomMix = next;
    refreshVolume();
  }
  function clear() {
    scene++;
    for (const timer of timers) clearTimeout(timer);
    timers.clear();
    for (const voice of sounds.values()) voice.dispose();
  }

  function play(clip, { loop = false, key = crypto.randomUUID(), stopAfter } = {}) {
    if (!clip || sounds.size >= 32) return;
    let url;
    try { url = new URL(clip.url); } catch { return; }
    if (url.protocol !== "https:" || url.username || url.password) return;
    const audio = new Audio(url.href);
    const category = clip.category === "music" ? "music" : "effect";
    const updateVolume = () => {
      audio.volume = level(clip.volume, 0.65) * roomMix[category] * personalMix[category];
    };
    updateVolume();
    const start = Number.isFinite(clip.start) && clip.start >= 0 ? clip.start : 0;
    const end = Number.isFinite(clip.end) && clip.end > start ? clip.end : null;
    let expiry;
    const dispose = () => {
      clearTimeout(expiry);
      audio.pause();
      audio.removeAttribute("src");
      audio.load();
      if (sounds.get(key)?.dispose === dispose) sounds.delete(key);
    };
    stop(key);
    sounds.set(key, { dispose, updateVolume });
    audio.loop = loop && !end;
    audio.addEventListener("loadedmetadata", () => { if (start < audio.duration) audio.currentTime = start; }, { once: true });
    audio.addEventListener("timeupdate", () => {
      if (end && audio.currentTime >= end) {
        if (loop) audio.currentTime = start;
        else dispose();
      }
    });
    audio.addEventListener("ended", dispose, { once: true });
    expiry = setTimeout(dispose, stopAfter ?? (loop ? 600_000 : 120_000));
    void audio.play().catch(dispose);
  }

  obr.broadcast.onMessage(GAMEPLAY_CUES, async ({ connectionId, data }) => {
    const version = scene;
    const status = await gameplayConnections(obr);
    if (status.gm || !await acceptGameplayCast(obr, connectionId, data, status) || version !== scene) return;
    if (Array.isArray(data.cues) && data.cues.length <= 16) {
      for (const cue of data.cues) {
        if (!Number.isInteger(cue?.delay) || cue.delay < 0 || cue.delay > 30_000) continue;
        const clip = clipFor(cue.id, status.rules.sounds);
        const timer = setTimeout(() => {
          timers.delete(timer);
          if (version === scene) play(clip);
        }, cue.delay);
        timers.add(timer);
      }
    } else if (typeof data.key === "string" && /^[\w:%.~-]{1,180}$/.test(data.key)) {
      const key = connectionId + "/" + data.key;
      if (!data.sound) stop(key);
      else if (data.stopAfter === undefined || Number.isInteger(data.stopAfter) && data.stopAfter >= 100 && data.stopAfter <= 30_000) {
        play(clipFor(data.sound, status.rules.sounds), { key, loop: true, stopAfter: data.stopAfter });
      }
    }
  });
  obr.broadcast.onMessage(MOTIF_EFFECTS, async ({ connectionId, data }) => {
    const version = scene;
    if (!Array.isArray(data?.instructions) || data.instructions.length > 16 || !await obr.scene.isReady()) return;
    const [status, metadata] = await Promise.all([gameplayConnections(obr), obr.scene.getMetadata()]);
    const actor = status.players.find(player => player.connectionId === connectionId);
    if (status.gm || !status.gameHost || version !== scene || actor?.role !== "PLAYER" ||
        actor.id !== data.spellData?.caster || metadata["io.github.rin-okay.motif-v2/settings/players-cast-spells"] !== true) return;
    for (const effect of data.instructions) {
      if (effect?.type !== "effect" || effect.listenerTokenIds || effect.force) continue;
      const clip = clipFor(effect.id, status.rules.sounds);
      if (clip) play(clip, { loop: clip.loop === true, ...(clip.category === "music" ? { key: "motif:music" } : {}) });
    }
  });
  obr.scene.onReadyChange(clear);
  let revision;
  let receivedMetadata = false;
  obr.room.onMetadataChange(metadata => {
    receivedMetadata = true;
    updateRoomMix(metadata);
    const current = metadata[GAMEPLAY]?.revision + "/" + metadata["chat.overhead.hosting.v1"]?.term;
    if (revision && revision !== current) clear();
    revision = current;
  });
  void obr.room.getMetadata().then(metadata => {
    if (!receivedMetadata) updateRoomMix(metadata);
  }).catch(console.error);
  obr.broadcast.onMessage(mixKey, () => {
    personalMix = readPersonalMix();
    refreshVolume();
  });
  window.addEventListener("pagehide", clear, { once: true });
}
