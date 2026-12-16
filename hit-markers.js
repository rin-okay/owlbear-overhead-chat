import { acceptGameplayCast, gameplayConnections } from "./gameplay.js?v=4.8.21";
import { hitSoundCues, playCombatSounds, validSoundOrigin } from "./motif-cues.js?v=4.8.21";
import { isProjectileToken } from "./projectile-collision.js?v=4.8.21";
import { validMeleeDamage } from "./melee-damage.js?v=4.8.21";
import { DAMAGE_TYPES } from "./combat-catalog.js?v=4.8.21";
import { MAGIC_MISSILE_INTERVAL, MAGIC_MISSILE_MAX_LEVEL, validMagicMissileDamage, validSpellDamage } from "./spell-damage.js?v=4.8.21";

export const HIT_MARKERS = "chat.overhead.skills/hits.v1";
export const MELEE_HIT_CUE = "chat.overhead.skills/melee-hit-cue.v1";
const defenses = new Set(["miss", "blocked", "dodged"]);

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export function setupHitMarkers(obr, buildLabel, buildPath, command) {
  const corners = [
    [-13, -3], [-6, -5], [-9, -12], [-2, -8], [2, -14], [5, -6], [12, -9],
    [8, -2], [15, 1], [7, 4], [9, 11], [2, 7], [-4, 12], [-5, 5], [-13, 7], [-9, 1],
  ];
  const splatPath = corners.map(([x, y], index) => [index ? command.LINE : command.MOVE, x, y]);
  splatPath.push([command.CLOSE]);
  let sceneVersion = 0;
  const recent = new Map();
  const animationCues = new Map();
  const earlyCues = new Map();
  obr.scene.onReadyChange(() => {
    sceneVersion++;
    recent.clear();
    earlyCues.clear();
    for (const { finish } of animationCues.values()) finish();
  });

  obr.broadcast.onMessage(MELEE_HIT_CUE, ({ connectionId, data }) => {
    const pending = animationCues.get(data);
    if (pending) {
      if (pending.connectionId === connectionId) pending.finish();
      return;
    }
    // At the start of a swing the cue can beat the GM authorization lookup.
    if (typeof data !== "string" || !/^[a-f0-9-]{36}$/i.test(data) || recent.has(data)) return;
    if (earlyCues.size >= 64) earlyCues.delete(earlyCues.keys().next().value);
    earlyCues.set(JSON.stringify([connectionId, data]), Date.now() + 5000);
  });

  function waitForAnimationCue(requestId, connectionId, fallbackDelay) {
    const key = JSON.stringify([connectionId, requestId]);
    const expires = earlyCues.get(key);
    earlyCues.delete(key);
    if (expires > Date.now()) return Promise.resolve();

    return new Promise((resolve) => {
      const timeout = setTimeout(finish, fallbackDelay);
      animationCues.set(requestId, { connectionId, finish });

      function finish() {
        clearTimeout(timeout);
        animationCues.delete(requestId);
        resolve();
      }
    });
  }

  async function show(tokenIds, current, damage, { x = 0, y = 0, splat = false, sound, soundOrigin, defense } = {}) {
    const targets = (await obr.scene.items.getItems(tokenIds)).filter(isProjectileToken);
    if (!targets.length || !current()) return;
    // The sound is a gameplay cue. Floating markers can be unavailable on this client.
    const scaleRequest = obr.viewport.getScale().catch(() => undefined);
    const impacts = await Promise.all(targets.map(async (target) => ({
      target, bounds: await obr.scene.items.getItemBounds([target.id]).catch(() => null),
    })));
    if (!current()) return;
    if (sound) {
      const origins = soundOrigin ? [soundOrigin] : impacts.map(({ target, bounds }) =>
        validSoundOrigin(bounds?.center) ? bounds.center : target.position).filter(validSoundOrigin);
      playCombatSounds(obr, hitSoundCues(sound, origins), "Hit", obr.player.id);
    }
    const scale = await scaleRequest;
    if (!Number.isFinite(scale) || scale <= 0 || !current()) return;
    const critical = damage?.critical === true;
    const maxRoll = critical || damage?.maxRoll === true;
    const amount = damage?.amount ?? 1;
    const defended = defense || (damage?.blocked === true ? "blocked" : undefined);
    const text = defended ?? (amount > 0 ? `-${amount}` : "0");
    const step = (maxRoll ? 6 : 4) / scale;
    const markers = impacts.flatMap(({ target, bounds }) => {
      if (!validSoundOrigin(bounds?.center) || !Number.isFinite(bounds?.min?.y)) return [];
      const graphic = splat
        ? buildPath().commands(splatPath).fillColor("#f02f49").strokeColor("#78142b").strokeWidth(1.5)
          .scale({ x: 0.5 / scale, y: 0.5 / scale })
        : buildLabel().plainText(text).padding(0).backgroundOpacity(0)
        .pointerWidth(0).pointerHeight(0).textAlign("CENTER")
        .fontSize(defended ? 15 : maxRoll ? 32 : 21).fontWeight(maxRoll ? 900 : 700)
        .fillColor(defended ? "#b3e7ff" : critical ? "#ffe35c" : maxRoll ? "#ffc278" : "#ff4d61")
        .strokeColor(defended ? "#183149" : maxRoll ? "#78142b" : "#26070d").strokeWidth(maxRoll ? 2 : 1).strokeOpacity(1);
      const label = graphic
        .position({ x: bounds.center.x + x / scale, y: bounds.min.y - (12 + y) / scale })
        .layer("ATTACHMENT").locked(true).attachedTo(target.id).build();
      label.disableHit = true;
      label.disableAttachmentBehavior = ["COPY", "LOCKED", "ROTATION", "SCALE"];
      return [label];
    });
    if (!markers.length || !current()) return;
    const ids = markers.map((label) => label.id);
    try {
      await obr.scene.local.addItems(markers);
      for (let frame = 1; frame <= 6; frame++) {
        await wait(maxRoll && frame === 1 ? 65 : 130);
        if (!current()) return;
        const opacity = (6 - frame) / 6;
        await obr.scene.local.updateItems(ids, (items) => {
          for (const item of items) {
            item.position.y -= maxRoll && frame === 1 ? step * 2 : step;
            const style = splat ? item.style : item.text.style;
            style.fillOpacity = opacity;
            style.strokeOpacity = opacity;
          }
        }, true);
      }
    } finally {
      if (current()) await obr.scene.local.deleteItems(ids);
    }
  }

  obr.broadcast.onMessage(HIT_MARKERS, async ({ connectionId, data }) => {
    if (typeof data?.requestId !== "string" || !/^[a-f0-9-]{36}$/i.test(data.requestId) ||
        !Array.isArray(data.tokenIds) || !data.tokenIds.length ||
        !data.tokenIds.every((id) => typeof id === "string" && id.length && id.length <= 128) ||
        !Number.isFinite(data.delay) || data.delay < 0 || data.delay > 6000) return;
    const followUps = data.missileFollowUps;
    const { dartCount, splat } = data;
    const { defense } = data;
    if (defense !== undefined && (!defenses.has(defense) || splat || data.damage || followUps || dartCount)) return;
    if ((splat === true && (data.damage !== undefined || followUps !== undefined)) ||
        (dartCount !== undefined && (splat !== true || data.useAnimationCue === true ||
          !Number.isInteger(dartCount) || dartCount < 1 || dartCount > MAGIC_MISSILE_MAX_LEVEL + 2 ||
          data.delay + (dartCount - 1) * MAGIC_MISSILE_INTERVAL > 6000))) return;
    if (followUps !== undefined &&
        (!Array.isArray(followUps) || followUps.length < 1 || followUps.length > MAGIC_MISSILE_MAX_LEVEL + 1 ||
          data.useAnimationCue === true || data.delay + followUps.length * MAGIC_MISSILE_INTERVAL > 6000 ||
          !validMagicMissileDamage(data.damage) || !followUps.every(validMagicMissileDamage))) return;
    if (followUps === undefined && data.damage !== undefined) {
      const { damage } = data;
      const valid = data.hiddenRoll === true ? Number.isSafeInteger(damage?.amount) && damage.amount >= 0 &&
        DAMAGE_TYPES.includes(damage.type) : damage?.blocked === true ? validMagicMissileDamage(damage)
        : validMeleeDamage(damage) || validSpellDamage(damage);
      if (!valid) return;
    }
    const version = sceneVersion;
    const current = () => version === sceneVersion;
    try {
      const [authority, ready] = await Promise.all([gameplayConnections(obr), obr.scene.isReady()]);
      const { gm, self } = authority;
      if (!ready || !await acceptGameplayCast(obr, connectionId, data, authority) || !current()) return;
      const now = Date.now();
      for (const [id, expiry] of recent) if (expiry <= now) recent.delete(id);
      if (recent.has(data.requestId)) return;
      recent.set(data.requestId, now + 10000);
      const tokenIds = [...new Set(data.tokenIds)];
      const sound = !defense && self.connectionId === (gm?.connectionId ?? connectionId) && typeof data.hitSound === "string" &&
        /^(?:\$\.)?[\w-]{1,80}$/.test(data.hitSound) ? data.hitSound : undefined;
      const soundOrigin = validSoundOrigin(data.soundOrigin) ? data.soundOrigin : undefined;
      if (followUps || dartCount) {
        // Separate splats that are still on screen when the next dart hits.
        const lanes = [0, -1, 1, -2, 2];
        // A blocked splat fades before its row is reused by the fourth following dart.
        const blockedJitter = [0, -4, 5, -3];
        const darts = dartCount ? Array(dartCount).fill(undefined) : [data.damage, ...followUps];
        await Promise.all(darts.map(async (damage, index) => {
          await wait(data.delay + index * MAGIC_MISSILE_INTERVAL);
          if (!current()) return;
          const row = index % blockedJitter.length;
          const offset = damage?.blocked
            ? { x: blockedJitter[row], y: row * 23 }
            : { x: lanes[index % lanes.length] * 22 };
          await show(tokenIds, current, damage, { ...offset, splat, sound: soundOrigin && index ? undefined : sound, soundOrigin });
        }));
        return;
      }
      if (data.useAnimationCue === true) {
        await waitForAnimationCue(data.requestId, self.connectionId, data.delay);
      } else {
        await wait(data.delay);
      }
      if (current()) await show(tokenIds, current, data.damage, { splat, sound, soundOrigin, defense });
    } catch (error) {
      console.error("Overhead Chat could not draw a hit marker", error);
    }
  });
}
