import { GAMEPLAY_CUES } from "./gameplay-format.js?v=4.8.35";
// Motif and Overhead Chat share the published site origin, including access to the GM's library.
const ROOT = "io.github.rin-okay.motif-v2";
export const MOTIF_EFFECTS = ROOT + "/effects";
const BUILTIN = [
  ["silver-bell", "Silver Bell"], ["low-knock", "Low Knock"], ["soft-sweep", "Soft Sweep"],
  ["fireball-explosion", "Fireball Explosion"],
];

export function motifSoundEffects(storage = globalThis.localStorage) {
  const cues = new Map(BUILTIN);
  try {
    const ids = JSON.parse(storage.getItem(ROOT + "/spell-list") ?? "[]");
    for (const id of Array.isArray(ids) ? ids : []) {
      if (typeof id !== "string" || !/^[\w-]{1,80}$/.test(id)) continue;
      try {
        const cue = JSON.parse(storage.getItem(ROOT + "/spells/" + id));
        if (cue?.audio?.category === "effect" && typeof cue.name === "string") cues.set("$." + id, cue.name);
      } catch { /* Ignore damaged library entries. */ }
    }
  } catch { /* Built-in effects remain available. */ }
  return cues;
}

export function validSoundOrigin(value) {
  return Number.isFinite(value?.x) && Number.isFinite(value?.y);
}

export function playCombatSounds(obr, cues, name, caster, envelope) {
  const instructions = cues.filter(({ id }) => id).map(({ id, delay, source }) => ({
    type: "effect", id, loops: 1, delay,
    effectProperties: validSoundOrigin(source) ? { source, actionSound: true } : {},
  }));
  for (let offset = 0; offset < instructions.length; offset += 16) {
    const chunk = instructions.slice(offset, offset + 16);
    const fallback = envelope?.gameplayRevision;
    void obr.broadcast.sendMessage(fallback ? GAMEPLAY_CUES : MOTIF_EFFECTS, fallback
      ? { ...envelope, cues: chunk.map(({ id, delay, effectProperties }) => ({ id, delay: delay ?? 0,
          ...(effectProperties.source ? { source: effectProperties.source } : {}) })) }
      : { instructions: chunk, spellData: { name, caster } }, { destination: "ALL" }).catch(console.warn);
  }
}

export function updateSpellLoop(obr, key, sound, stopAfter, envelope, source, sourceId) {
  void obr.broadcast.sendMessage(envelope?.gameplayRevision ? GAMEPLAY_CUES : ROOT + "/overhead-loop", {
    key, sound, stopAfter, ...(validSoundOrigin(source) ? { source, sourceId } : {}), ...envelope,
  },
    { destination: "ALL" }).catch(console.warn);
}

export const areaSound = (skill) => Boolean(skill?.impact || skill?.cone || skill?.location === "area");
export const soundDelayMs = (value) => Number.isInteger(value) && value >= 0 && value <= 10000 ? value : 0;

export function hitSoundCues(id, origins, delay = 0) {
  return id ? origins.map((source, index) => ({ id, source, delay: delay + index % 8 * 5 })) : [];
}
