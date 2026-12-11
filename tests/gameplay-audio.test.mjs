import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import test from "node:test";
import { GAMEPLAY_CUES } from "../gameplay-format.js";

test("fallback music and effects apply live room volume and the listener's personal mix", async context => {
  const hook = registerHooks({
    resolve(specifier, options, next) {
      if (options.parentURL?.endsWith("/gameplay-audio.js") && specifier.startsWith("./gameplay.js?")) {
        return { url: "data:text/javascript,export const gameplayConnections = obr => obr.authority; export const acceptGameplayCast = () => true;",
          shortCircuit: true };
      }
      return next(specifier, options);
    },
  });
  const { setupFallbackAudio } = await import("../gameplay-audio.js").finally(() => hook.deregister());

  const motif = "io.github.rin-okay.motif-v2";
  const packets = new Map();
  const voices = [];
  let changeRoom, dispose;
  let mix = { music: 0.5, effect: 0.25 };
  let metadata = { [motif + "/gm-volume/music"]: 0.6, [motif + "/gm-volume/effect"]: 0.8 };
  const globals = {
    Audio: class {
      constructor() { voices.push(this); }
      play() { return Promise.resolve(); }
      addEventListener() {}
      pause() {}
      removeAttribute() {}
      load() {}
    },
    window: { addEventListener(name, callback) { if (name === "pagehide") { const previous = dispose; dispose = () => { previous?.(); callback(); }; } } },
    localStorage: { getItem: () => JSON.stringify(mix) },
  };
  const original = Object.fromEntries(Object.keys(globals).map(key => [key, Object.getOwnPropertyDescriptor(globalThis, key)]));
  for (const [key, value] of Object.entries(globals)) Object.defineProperty(globalThis, key, { configurable: true, value });
  context.after(() => {
    dispose?.();
    for (const [key, descriptor] of Object.entries(original)) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor);
      else delete globalThis[key];
    }
  });

  const sdk = {
    player: { id: "player" },
    scene: { onReadyChange() {}, onMetadataChange() {}, isReady: async () => true, getMetadata: async () => ({}),
      items: { onChange() {}, getItems: async () => [{ id: "avatar", position: { x: 0, y: 0 } }] },
      grid: { onChange() {}, getDpi: async () => 100 } },
    room: { onMetadataChange(fn) { changeRoom = fn; }, async getMetadata() { return metadata; } },
    broadcast: { onMessage(topic, callback) { packets.set(topic, callback); } },
    authority: { rules: { sounds: {
      song: { audio: { url: "https://example.com/song.mp3", category: "music", volume: 1 } },
      cue: { audio: { url: "https://example.com/cue.mp3", category: "effect", volume: 0.5 } },
    } } },
  };
  let updateAvatar;
  setupFallbackAudio(sdk, async () => ({
    watchAudioAvatar(callback) { updateAvatar = callback; return () => {}; },
    readActionAudio: () => ({}), getAuto: () => ({ triggers: [] }), soundproofSegments: () => [],
    actionWallGeometry: () => ({}), actionSpatialGain: () => 0.25, readListenerMovement: () => ({}), directionalAudioDisabled: () => true,
    proximityDirection: () => ({ pan: 0, rear: 0 }),
  }));
  await new Promise(resolve => setImmediate(resolve));
  const play = (key, sound) => packets.get(GAMEPLAY_CUES)({ connectionId: "host", data: { key, sound } });
  await play("song", "$.song");
  assert.equal(voices.length, 0);
  updateAvatar("avatar");
  await play("song", "$.song");
  await play("cue", "$.cue");
  assert.deepEqual(voices.map(voice => voice.volume), [0.3, 0.1]);
  metadata = { ...metadata, [motif + "/gm-volume/music"]: 0 };
  changeRoom(metadata);
  assert.deepEqual(voices.map(voice => voice.volume), [0, 0.1]);
  mix = { ...mix, effect: 0.5 };
  packets.get(motif + "/audio-settings")();
  assert.deepEqual(voices.map(voice => voice.volume), [0, 0.2]);
  await packets.get(GAMEPLAY_CUES)({ connectionId: "host", data: { key: "positional", sound: "$.cue", source: { x: 100, y: 0 } } });
  assert.equal(voices.at(-1).volume, 0.05);
});
