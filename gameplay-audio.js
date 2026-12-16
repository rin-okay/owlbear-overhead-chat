import { acceptGameplayCast, gameplayConnections } from "./gameplay.js?v=4.8.27";
import { MOTIF_EFFECTS, validSoundOrigin } from "./motif-cues.js?v=4.8.27";
import { GAMEPLAY, GAMEPLAY_CUES } from "./gameplay-format.js?v=4.8.27";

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

export function setupFallbackAudio(obr, loadSpatial = () => import("./motif/action-audio.js?v=0.5.8")) {
  const sounds = new Map();
  const timers = new Set();
  let scene = 0;
  let spatial;
  let settings;
  let avatarId;
  let items = [];
  let sceneReady = false;
  let dpi = 0;
  let solid = [];
  let walls;
  let audioContext;
  let refreshTimer;
  let roomMetadata = {};
  let itemsById;
  let geometryRevision = 0;
  let itemRevision = 0, gridRevision = 0, metadataRevision = 0;
  function setItems(next) {
    items = next;
    itemsById = undefined;
    walls = undefined;
  }
  const player = obr.player.id;
  function sceneGeometry(ready) {
    const version = ++geometryRevision;
    sceneReady = ready;
    setItems([]);
    dpi = 0;
    solid = [];
    walls = undefined;
    if (!ready || !spatial) return;
    // Scene events may arrive while the initial SDK reads are in flight.
    const initialItems = itemRevision, initialGrid = gridRevision, initialMetadata = metadataRevision;
    void Promise.all([obr.scene.items.getItems(), obr.scene.grid.getDpi(), obr.scene.getMetadata()]).then(([found, grid, metadata]) => {
      if (version !== geometryRevision) return;
      if (initialItems === itemRevision) setItems(found);
      if (initialGrid === gridRevision) dpi = grid;
      if (initialMetadata === metadataRevision) {
        solid = spatial.soundproofSegments(spatial.getAuto(metadata).triggers);
        walls = undefined;
      }
      refreshVolume();
    }).catch(console.warn);
  }

  function refreshSpatial() {
    if (!sounds.size || refreshTimer !== undefined) return;
    refreshTimer = setTimeout(() => {
      refreshTimer = undefined;
      refreshVolume();
    }, 50);
  }

  void loadSpatial().then(module => {
    spatial = module;
    settings = spatial.readActionAudio(roomMetadata);
    const stopAvatar = spatial.watchAudioAvatar(id => {
      if (id !== avatarId) {
        avatarId = id;
        if (!id) { clear(); sceneGeometry(sceneReady); }
        else refreshVolume();
      }
    }, obr);
    window.addEventListener("pagehide", stopAvatar, { once: true });
    const at = geometryRevision;
    void obr.scene.isReady().then(ready => {
      if (at === geometryRevision) sceneGeometry(ready);
    }).catch(console.warn);
  }).catch(console.warn);
  obr.scene.items.onChange(next => {
    if (!sceneReady) return;
    itemRevision++;
    setItems(next);
    refreshSpatial();
  });
  obr.scene.grid.onChange(grid => { gridRevision++; dpi = grid.dpi; refreshSpatial(); });
  obr.scene.onMetadataChange(metadata => {
    metadataRevision++;
    if (spatial) solid = spatial.soundproofSegments(spatial.getAuto(metadata).triggers);
    walls = undefined;
    refreshSpatial();
  });
  window.addEventListener("storage", event => {
    if (spatial && (spatial.listenerMovementChanged(event.key, obr.room.id, player) ||
        event.key === spatial.directionalAudioKey(player))) refreshSpatial();
  });
  let personalMix = readPersonalMix();
  let roomMix = { music: 1, effect: 1 };
  const stop = key => sounds.get(key)?.dispose();
  const refreshVolume = () => { for (const voice of sounds.values()) voice.updateVolume(); };
  function updateRoomMix(metadata) {
    const nextSettings = spatial?.readActionAudio(metadata);
    const changed = JSON.stringify(nextSettings) !== JSON.stringify(settings);
    settings = nextSettings;
    const next = readRoomMix(metadata);
    if (!changed && next.music === roomMix.music && next.effect === roomMix.effect) return;
    roomMix = next;
    refreshVolume();
  }
  function clear() {
    scene++;
    clearTimeout(refreshTimer);
    refreshTimer = undefined;
    for (const timer of timers) clearTimeout(timer);
    timers.clear();
    for (const voice of sounds.values()) voice.dispose();
  }

  function play(clip, { loop = false, key = crypto.randomUUID(), stopAfter, source, sourceId } = {}) {
    if (!avatarId || !clip || sounds.size >= 32) return;
    let url;
    try { url = new URL(clip.url); } catch { return; }
    if (url.protocol !== "https:" || url.username || url.password) return;
    const audio = new Audio();
    const category = clip.category === "music" ? "music" : "effect";
    let stereo, blobUrl;
    const direction = () => {
      if (!sourceId && !source) return { gain: 1, pan: 0, rear: 0 };
      itemsById ??= new Map(items.map(item => [item.id, item]));
      const listener = itemsById.get(avatarId);
      const origin = (sourceId && itemsById.get(sourceId)?.position) || source;
      if (!listener || !origin || !dpi || !spatial || !settings) return { gain: source ? 0 : 1, pan: 0, rear: 0 };
      const gain = spatial.actionSpatialGain(origin, listener.position, dpi, settings, walls ??= spatial.actionWallGeometry(items, solid));
      const movement = spatial.readListenerMovement(obr.room.id, player);
      return { gain, ...spatial.proximityDirection(origin, listener, dpi, movement, spatial.directionalAudioDisabled(player)) };
    };
    const updateVolume = () => {
      const { gain, pan, rear } = direction();
      audio.volume = level(clip.volume, 0.65) * roomMix[category] * personalMix[category] * gain;
      if (stereo) {
        stereo.panner.pan.value = pan;
        stereo.filter.frequency.value = spatial.rearCutoff(rear);
      }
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
      stereo?.source.disconnect();
      stereo?.panner.disconnect();
      stereo?.filter.disconnect();
      if (blobUrl) URL.revokeObjectURL(blobUrl);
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
    async function startAudio() {
      if (source && spatial && !spatial.directionalAudioDisabled(player) && typeof AudioContext === "function") {
        let timeout;
        const controller = new AbortController();
        try {
          timeout = setTimeout(() => controller.abort(), 250);
          const response = await fetch(url.href, { signal: controller.signal });
          if (response.ok) {
            const blob = await response.blob();
            if (sounds.get(key)?.dispose === dispose) {
              try {
                blobUrl = URL.createObjectURL(blob);
                audioContext ??= new AudioContext();
                await Promise.race([audioContext.resume().catch(() => {}), new Promise(resolve => setTimeout(resolve, 100))]);
                if (sounds.get(key)?.dispose === dispose) {
                  const { pan, rear } = direction();
                  stereo = spatial.connectStereoPanner(audioContext, audio, blobUrl, pan, rear);
                }
              } catch { /* Keep the media-element playback when Web Audio cannot start. */ }
            }
          }
        } catch { /* A direct HTTPS stream can still play when fetching the blob fails. */ }
        finally { clearTimeout(timeout); }
      }
      if (sounds.get(key)?.dispose !== dispose || !avatarId) return;
      audio.src = stereo ? blobUrl : url.href;
      updateVolume();
      await audio.play();
    }
    void startAudio().catch(dispose);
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
          if (version === scene) play(clip, { source: validSoundOrigin(cue.source) ? cue.source : undefined });
        }, cue.delay);
        timers.add(timer);
      }
    } else if (typeof data.key === "string" && /^[\w:%.~-]{1,180}$/.test(data.key)) {
      const key = connectionId + "/" + data.key;
      if (!data.sound) stop(key);
      else if (data.stopAfter === undefined || Number.isInteger(data.stopAfter) && data.stopAfter >= 100 && data.stopAfter <= 30_000) {
        const source = validSoundOrigin(data.source) ? data.source : undefined;
        play(clipFor(data.sound, status.rules.sounds), { key, loop: true, stopAfter: data.stopAfter,
          source, sourceId: source && typeof data.sourceId === "string" ? data.sourceId : undefined });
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
      const source = effect.effectProperties?.actionSound === true && validSoundOrigin(effect.effectProperties.source)
        ? effect.effectProperties.source : undefined;
      if (clip) play(clip, { loop: clip.loop === true, source, ...(clip.category === "music" ? { key: "motif:music" } : {}) });
    }
  });
  obr.scene.onReadyChange(ready => { clear(); sceneGeometry(ready); });
  let revision;
  let receivedMetadata = false;
  obr.room.onMetadataChange(metadata => {
    receivedMetadata = true;
    roomMetadata = metadata;
    updateRoomMix(metadata);
    const current = metadata[GAMEPLAY]?.revision + "/" + metadata["chat.overhead.hosting.v1"]?.term;
    if (revision && revision !== current) clear();
    revision = current;
  });
  void obr.room.getMetadata().then(metadata => {
    if (!receivedMetadata) { roomMetadata = metadata; updateRoomMix(metadata); }
  }).catch(console.error);
  obr.broadcast.onMessage(mixKey, () => {
    personalMix = readPersonalMix();
    refreshVolume();
  });
  window.addEventListener("pagehide", () => {
    geometryRevision++;
    clear();
    if (audioContext) void audioContext.close().catch(() => {});
  }, { once: true });
}
