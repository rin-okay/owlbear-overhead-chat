import { skillConnections } from "./skills.js?v=3.2.15";

export const PROJECTILE_PLAYBACK = "chat.overhead.projectile-playback.v1";

const ASSETS = "https://jb2a-free.s3.eu-west-3.amazonaws.com";
const ASSET_DPI = 200;
const CLIP_PADDING = 200; // JB2A measures travel between the inset launch and impact anchors.
const ELDRITCH_BEAM_DELAY = 150;
const MAX_PROJECTILES = 11;
const MAX_DELAY = 2500;
const spellVideos = {
  magic_missile: {
    path: "1st_Level/Magic_Missile/MagicMissile_01_Regular_Purple",
    suffix: "_01",
    durations: [1700, 1870, 1870, 2030, 2200],
  },
  eldritch_blast: {
    path: "Cantrip/Eldritch_Blast/EldritchBlast_01_Regular_Purple",
    suffix: "",
    durations: [4370, 4370, 4370, 4370, 4370],
  },
};
const distances = [200, 600, 1200, 2400, 3600];
const point = (value) => Number.isFinite(value?.x) && Number.isFinite(value?.y);
const wait = (milliseconds) => new Promise((resolve) => setTimeout(resolve, milliseconds));

export function projectileFlight(instructions, dpi) {
  const effect = instructions[0]?.id;
  if (!Object.hasOwn(spellVideos, effect)) return;
  const paths = new Map();
  const shots = instructions.flatMap(({ effectProperties, delay = 0 }) => {
    const { source, destination, copies = 1 } = effectProperties;
    if (effect === "magic_missile") return [{ source, destination, delay }];
    const path = [source.x, source.y, destination.x, destination.y].join(",");
    const used = paths.get(path) ?? 0;
    paths.set(path, used + copies);
    return Array.from({ length: copies }, (_, index) =>
      ({ source, destination, delay: delay + (used + index) * ELDRITCH_BEAM_DELAY }));
  });
  return { effect, dpi, shots };
}

function geometry(effect, { source, destination }, dpi) {
  const dx = destination.x - source.x;
  const dy = destination.y - source.y;
  const distance = Math.hypot(dx, dy) * ASSET_DPI / dpi;
  if (!Number.isFinite(distance) || distance <= 0) return;
  const variant = distances.reduce((closest, candidate, index) =>
    Math.abs(distance - candidate) < Math.abs(distance - distances[closest]) ? index : closest, 0);
  const length = distances[variant];
  const width = length + CLIP_PADDING * 2;
  const feet = String(length / 40).padStart(2, "0");
  const { path, suffix, durations } = spellVideos[effect];
  const url = `${ASSETS}/${path}_${feet}ft${suffix}_${width}x400.webm`;
  return {
    url, width, duration: durations[variant], scale: distance / length,
    angle: Math.atan2(dy, dx) * 180 / Math.PI,
  };
}

export function setupProjectilePlayback(obr, buildImage) {
  const videoSlots = new Map();
  let scene = 0;
  obr.scene.onReadyChange(() => {
    scene++;
    videoSlots.clear();
  });

  async function play(effect, shot, dpi, current) {
    if (shot.delay) await wait(shot.delay);
    if (!current()) return;
    const clip = geometry(effect, shot, dpi);
    if (!clip) return;
    const { url, width, duration, scale, angle } = clip;
    const slots = videoSlots.get(url) ?? new Set();
    videoSlots.set(url, slots);
    let slot = 0;
    while (slots.has(slot)) slot++;
    slots.add(slot);
    let id;
    try {
      const item = buildImage({
        url: url + "?overhead-projectile=" + slot,
        mime: "video/webm", width, height: CLIP_PADDING * 2,
      }, { dpi: ASSET_DPI, offset: { x: CLIP_PADDING, y: CLIP_PADDING } })
        .position(shot.source).rotation(angle).scale({ x: scale, y: scale })
        .layer("ATTACHMENT").disableHit(true).locked(true).build();
      id = item.id;
      await obr.scene.local.addItems([item]);
      if (current()) await wait(duration);
    } finally {
      // Owlbear uses the URL as the video resource key. Keep it leased until
      // its item is gone, including if adding the item failed partway through.
      if (id) await obr.scene.local.deleteItems([id]).catch((error) => {
        if (current()) throw error;
      });
      slots.delete(slot);
      if (!slots.size && videoSlots.get(url) === slots) videoSlots.delete(url);
    }
  }

  obr.broadcast.onMessage(PROJECTILE_PLAYBACK, async ({ connectionId, data }) => {
    const version = scene;
    const current = () => version === scene;
    const { effect, dpi, shots } = data ?? {};
    if (!Object.hasOwn(spellVideos, effect) || !Number.isFinite(dpi) || dpi <= 0 ||
        !Array.isArray(shots) || !shots.length || shots.length > MAX_PROJECTILES ||
        !shots.every((shot) => point(shot?.source) && point(shot?.destination) &&
          Number.isInteger(shot.delay) && shot.delay >= 0 && shot.delay <= MAX_DELAY)) return;
    try {
      const [{ gm }, ready] = await Promise.all([skillConnections(obr), obr.scene.isReady()]);
      if (!ready || !current() || connectionId !== gm?.connectionId) return;
      await Promise.all(shots.map((shot) => play(effect, shot, dpi, current).catch((error) => {
        console.error("Overhead Chat projectile playback", error);
      })));
    } catch (error) {
      console.error("Overhead Chat projectile playback", error);
    }
  });
}
