import { genericAnimationSources } from "./generic-animation.js?v=4.8.18";
import { gameplayConnections, gameplayEnvelope, skillExecutor } from "./gameplay.js?v=4.8.18";
import { activeConditions, attackBlockingCondition, applyConditionDamage, applySpellCondition, clearSpellConditions, conditionAdjustment, conditionCatalog, resolveHitDamageConditions, startConcentration } from "./conditions.js?v=4.8.18";
import { squareSpellArea } from "./spell-area.js?v=4.8.18";
import { sendConditionOffer } from "./roll-offers.js?v=4.8.18";
import { PROJECTILE_PLAYBACK, projectileFlight } from "./projectile-playback.js?v=4.8.18";
import { tokenProfile, withTokenGrants } from "./token-profile.js?v=4.8.18";
import { GENERIC_ID, genericActions } from "./generic-actions.js?v=4.8.18";
import { reachableTargets, resolveGenericDestination, targetGeometry } from "./target-cycle.js?v=4.8.18";
import { addHeartEffects } from "./heart-spells.js?v=4.8.18";
import { setupBless } from "./bless.js?v=4.8.18";
import { combatDamage, damageNotation, resolveAutomaticCombat } from "./combat-log.js?v=4.8.18";
import { isShieldGraphic, readShieldGraphics, setupShield, shieldArmorBonus } from "./shield.js?v=4.8.18";
import { setupSleep } from "./sleep.js?v=4.8.18";
import { canSpeak, hitConfirmMode, ROLL_DAMAGE_FROM_COMBAT_LOG, roomToggle } from "./rules.js?v=4.8.18";
import {
  areaHits, clearSpellPath, coneHits, isProjectileToken, isProjectileWall, openMeleeDoor, projectileImpact, projectileTokenContainsPoint, teleportLandingClear,
  toggleNearbySmokeDoor,
} from "./projectile-collision.js?v=4.8.18";
import { HIT_MARKERS, MELEE_HIT_CUE } from "./hit-markers.js?v=4.8.18";
import { attackDamageFormula, definitionFormulas, weaponDefinition } from "./melee-damage.js?v=4.8.18";
import { CUSTOM_ID, diceGroups, evaluateDamageRows, evaluateToHit, formulaAbility, rollAttackDamage, scaleDamage, validCombatFormulas } from "./combat-catalog.js?v=4.8.18";
import { areaSound, hitSoundCues, playCombatSounds, soundDelayMs, updateSpellLoop } from "./motif-cues.js?v=4.8.18";
import { weaponAnimationDuration, weaponDelay } from "./weapon-timing.js?v=4.8.18";
import { cloneSkillAnimation } from "./skill-animation.js?v=4.8.18";
import { BLANK_ROLL_DURATION, hideMonsterRoll, publicDamage } from "./monster-rolls.js?v=4.8.18";
import { readTokenStats } from "./stats.js?v=4.8.18";
import {
  BLOCKED_MAGIC_MISSILE, eldritchBeamCount, MAGIC_MISSILE_INTERVAL, rollAdjustedMagicMissile, rollMagicMissileDart, spellDamageFormula,
} from "./spell-damage.js?v=4.8.18";
import {
  DEFAULT_WEAPON, EMBERS_EFFECTS, MAX_CAST_LEVEL, SKILLS, SKILL_REQUEST, SKILL_RESULT,
  artworkFacingAngle, availableRangedWeapons, availableSkills, availableWeapons, configuredSkill, friendlyFireMode,
  readSkills, skillEffect, spellParameter, tokenTeams, turnToHeading,
} from "./skills.js?v=4.8.18";

function aimAtTarget(source, target, maxRange = Infinity) {
  if (![target?.center?.x, target?.center?.y].every(Number.isFinite)) return;
  const dx = target.center.x - source.x;
  const dy = target.center.y - source.y;
  const distance = Math.hypot(dx, dy);
  if (!Number.isFinite(distance) || distance <= 1e-7) return;
  const reach = Math.min(maxRange, distance);
  return {
    heading: Math.atan2(dy, dx) * 180 / Math.PI,
    destination: { x: source.x + dx / distance * reach, y: source.y + dy / distance * reach },
  };
}

function automaticLogResult(resolution, target, { attackRoll, damage, defense, save, concentration }) {
  return {
    resolution, attackRoll, damage, defense,
    ...(save !== undefined ? { saves: { [target.id]: save } } : {}),
    ...(concentration !== undefined ? { concentrationSaves: { [target.id]: concentration } } : {}),
  };
}

async function spellDestination(obr, data, items, canSelectToken) {
  if (data.targetLocation !== undefined) {
    const target = data.targetLocation;
    if ([target?.x, target?.y].every(Number.isFinite)) return { x: target.x, y: target.y };
    return;
  }
  if (!canSelectToken || typeof data.targetId !== "string" ||
      !items.some((item) => item.id === data.targetId && isProjectileToken(item))) return;
  const bounds = await obr.scene.items.getItemBounds([data.targetId]).catch(() => null);
  return bounds?.center;
}

async function teleportCaster(obr, token, source, destination, sender, permissions, current) {
  let moved = false;
  await obr.scene.items.updateItems([token.id], ([item]) => {
    if (!current() || !canSpeak(sender, item, permissions) || item.locked ||
        item.position.x !== token.position.x || item.position.y !== token.position.y) return;
    item.position = {
      x: item.position.x + destination.x - source.x,
      y: item.position.y + destination.y - source.y,
    };
    moved = true;
  });
  return moved;
}

export function setupSkillHost(obr, buildImage, recordCombat) {
  const castBless = setupBless(obr, buildImage);
  const toggleShield = setupShield(obr, buildImage);
  const toggleSleep = setupSleep(obr, buildImage);
  const lastCast = new Map();
  const seenCasts = new Map();
  let doorWork = Promise.resolve();
  let sceneVersion = 0;
  obr.scene.onReadyChange(() => {
    sceneVersion++;
    lastCast.clear();
    seenCasts.clear();
  });
  obr.party.onChange((players) => {
    for (const id of lastCast.keys()) {
      if (id !== obr.player.id && !players.some((player) => player.id === id)) lastCast.delete(id);
    }
  });
  obr.broadcast.onMessage(SKILL_REQUEST, async ({ connectionId, data }) => {
    if (typeof data?.requestId !== "string" || !/^[a-f0-9-]{36}$/i.test(data.requestId) ||
        typeof data.tokenId !== "string" || !data.tokenId || data.tokenId.length > 128 ||
        (data.type !== "list" && data.type !== "interact" && (typeof data.skill !== "string" ||
          !(data.type === "generic" ? GENERIC_ID.test(data.skill) :
            ["cast", "targets"].includes(data.type) && (Object.hasOwn(SKILLS, data.skill) || CUSTOM_ID.test(data.skill)))))) return;
    const version = sceneVersion;
    const answer = (result) => obr.broadcast.sendMessage(SKILL_RESULT, {
      ...result, connectionId, requestId: data.requestId, tokenId: data.tokenId,
    }, { destination: "ALL" });
    async function sendVisual(channel, packet) {
      try { await obr.broadcast.sendMessage(channel, packet, { destination: "ALL" }); }
      catch (error) { console.error("Overhead Chat cast visuals", error); }
    }
    let canReply = false;
    try {
      const authority = await gameplayConnections(obr);
      const { gm, self, players, rules, metadata: roomSettings } = authority;
      const sender = players.find((p) => p.connectionId === connectionId);
      const executor = data.type === "interact" ? gm : skillExecutor(authority, sender, data.type);
      const fallback = !gm;
      if (version !== sceneVersion || !sender || self.connectionId !== executor?.connectionId ||
          (data.executor && data.executor !== self.connectionId) ||
          (fallback && (data.executor !== self.connectionId || data.gameplayRevision !== authority.state.revision)) ||
          !await obr.scene.isReady()) return;
      if (fallback && data.type !== "list" && self.connectionId !== sender.connectionId) return;
      canReply = true;
      const sharedConfig = () => fallback ? rules.config : readSkills(obr, "gm");
      const envelope = gameplayEnvelope(authority, data.tokenId);
      const [[token], permissions] = await Promise.all([
        obr.scene.items.getItems([data.tokenId]), obr.room.getPermissions(),
      ]);
      if (version !== sceneVersion) return;
      if (!canSpeak(sender, token, permissions) || token.locked) {
        await answer(data.type === "interact" ? { error: "You can’t interact using that token." }
          : { enabled: false, skills: [], error: "You can’t use skills with that token." });
        return;
      }
      if (data.type === "interact") {
        const request = "interact:" + connectionId + ":" + data.requestId;
        const now = Date.now();
        for (const [id, expires] of seenCasts) if (now >= expires) seenCasts.delete(id);
        if (seenCasts.has(request)) return;
        seenCasts.set(request, now + 60_000);
        const current = () => version === sceneVersion;
        const work = doorWork.then(async () => {
          if (!current()) return;
          const message = await toggleNearbySmokeDoor(obr, token, sender, permissions, current);
          if (current()) await answer({ message });
        });
        doorWork = work.catch(() => {});
        await work;
        return;
      }
      const hiddenRoll = hideMonsterRoll(roomSettings, token);
      const compareArmor = hitConfirmMode(roomSettings) === "automatic";
      const resolution = roomToggle(roomSettings, ROLL_DAMAGE_FROM_COMBAT_LOG) ? undefined :
        compareArmor ? "automatic" : "summary";
      if (data.type === "generic") {
        const definition = genericActions(tokenProfile(token).genericActions)[data.skill];
        if (!definition || definition.output !== "combat" && !definition.animationFrom) {
          await answer({ error: "That action is unavailable." });
          return;
        }
        const blocked = definition.output === "combat" && (definition.toHit || definition.damageRows?.length)
          ? attackBlockingCondition(token) : undefined;
        if (blocked) {
          await answer({ error: blocked + " prevents this token from attacking." });
          return;
        }
        const destination = await resolveGenericDestination(obr, token, definition.targetMode, data, sender.role);
        if (!destination || version !== sceneVersion) {
          await answer({ error: "That target is no longer available." });
          return;
        }
        const { source, dpi, point, target } = destination;
        const now = Date.now();
        for (const [id, expires] of seenCasts) if (now >= expires) seenCasts.delete(id);
        if (seenCasts.has(data.requestId)) return;
        seenCasts.set(data.requestId, now + 60_000);
        if (definition.animationFrom) {
          const { kind, id } = definition.animationFrom;
          const available = genericAnimationSources(withTokenGrants(sharedConfig(), [token]), token);
          const inherited = available.find(entry => entry.kind === kind && entry.id === id);
          if (inherited) {
            const dx = point.x - source.x;
            const dy = point.y - source.y;
            const rotation = dx || dy ? Math.atan2(dy, dx) * 180 / Math.PI
              : (token.rotation ?? 0) + artworkFacingAngle(token, tokenProfile(token).equipment?.facing ?? 0);
            const visual = cloneSkillAnimation(inherited.animation, {
              source, destination: point, rotation, radius: inherited.radius, dpi, casterId: token.id,
            });
            if (visual) {
              const flight = projectileFlight(visual.instructions, dpi);
              if (flight) void sendVisual(PROJECTILE_PLAYBACK, { ...flight, ...envelope });
              else void sendVisual(EMBERS_EFFECTS, {
                instructions: visual.instructions, spellData: { name: definition.name, caster: sender.id },
              });
            }
          }
        }
        if (version !== sceneVersion) return;
        if (definition.output !== "combat") {
          await answer({});
          return;
        }
        const formula = evaluateDamageRows(definition.damageRows, token);
        const dice = formula ? diceGroups(formula) : [];
        const manual = roomToggle(roomSettings, ROLL_DAMAGE_FROM_COMBAT_LOG) && dice.length &&
          dice.reduce((total, group) => total + group.count, 0) <= 100 && damageNotation(formula).length <= 80;
        const effect = definition.appliedEffect;
        const effectName = effect && conditionCatalog(roomSettings, [token])[effect.id]?.name;
        const hitBonus = definition.toHit ? evaluateToHit(definition.toHit, token) : undefined;
        const attackAbility = formulaAbility(definition.toHit, token);
        const resolved = resolution && await resolveAutomaticCombat(obr, {
          caster: token, target, hitBonus, attackAbility, compareArmor,
          saveAbility: definition.saveAbility, damageFormula: () => formula,
          isAttack: Boolean(definition.toHit || formula),
        });
        if (version !== sceneVersion) return;
        if (target && (resolved?.damage || resolved && resolved.defense !== "hit")) {
          const defense = resolved.defense === "hit" ? undefined : resolved.defense;
          const damage = hiddenRoll ? publicDamage(resolved.damage) : resolved.damage;
          void sendVisual(HIT_MARKERS, {
            requestId: data.requestId, tokenIds: [target.id], delay: 0, hiddenRoll, ...envelope,
            ...(defense ? { defense } : { damage }),
          });
        }
        await recordCombat?.({
          requestId: data.requestId, caster: token, skill: data.skill, definition, selected: target, hits: target ? [target] : [],
          untargeted: !target,
          ...(effectName && target ? { appliedEffect: { ...effect, name: effectName } } : {}),
          hitBonus, attackAbility,
          ...(resolved ? automaticLogResult(target ? resolution : "automatic", target, resolved) :
            formula ? manual ? { damageFormula: formula } : { damage: rollAttackDamage(formula) } : {}),
          hiddenRoll, roomSettings, ...envelope,
        });
        await answer({});
        return;
      }
      const getLoadout = (config) => {
        const enabled = config.enabled !== false;
        const skills = availableSkills({ ...config, enabled }, token.id);
        const weapons = enabled ? availableWeapons(config.weaponsByToken?.[token.id], config) : [];
        const rangedWeapons = enabled ? availableRangedWeapons(config.rangedWeaponsByToken?.[token.id], config) : [];
        const weaponLabels = Object.fromEntries([
          ...weapons.map((id) => [id, weaponDefinition(config, "weapon", id).name]),
          ...rangedWeapons.map((id) => [id, weaponDefinition(config, "ranged-weapon", id).name]),
        ]);
        return {
          enabled, skills, weapons, rangedWeapons, weaponLabels, friendlyFire: friendlyFireMode(config),
          customSkills: Object.fromEntries(skills.filter((id) => CUSTOM_ID.test(id)).map((id) => [id, config.catalog[id]])),
        };
      };
      const config = withTokenGrants(sharedConfig(), [token]);
      const result = getLoadout(config);
      if (data.type === "list") {
        const genericAnimations = data.genericAnimations === true
          ? genericAnimationSources(config, token).map(({ kind, id, name }) => ({ kind, id, name })) : undefined;
        await answer(genericAnimations ? { ...result, genericAnimations } : result);
        return;
      }
      const skill = configuredSkill(config, data.skill);
      if (!skill) {
        await answer({ ...result, error: "That skill is unavailable." });
        return;
      }
      const nativeSpell = skill.custom ? skill.nativeSpell : data.skill;
      const checksHit = Boolean(skill.range || skill.meleeReach || skill.cone);
      const granted = result.skills.includes(data.skill);
      if (data.type === "targets") {
        const level = skill.upcast ? data.spellLevel ?? skill.spellLevel : skill.spellLevel;
        if (!granted || !checksHit || (!Number.isInteger(level) && level !== undefined) ||
            level < skill.spellLevel || level > Math.min(skill.maxCastLevel ?? MAX_CAST_LEVEL, readTokenStats(token).details.spellLevel)) {
          await answer({ reachableIds: [] });
          return;
        }
        const geometry = await targetGeometry(obr, token.id);
        if (version === sceneVersion) {
          await answer({ reachableIds: reachableTargets(geometry, token.id, data.skill, config, skill).map(({ id }) => id) });
        }
        return;
      }
      const maxSpellLevel = readTokenStats(token).details.spellLevel;
      const canActivateShield = granted && maxSpellLevel >= skill.spellLevel;
      // A shield can still be removed after the grant is revoked or the cap is lowered.
      const removingShield = nativeSpell === "shield" && !canActivateShield &&
        (await readShieldGraphics(obr, token.id, data.skill)).length > 0;
      if (version !== sceneVersion) return;
      if (!granted && !removingShield) {
        await answer({ ...result, error: result.enabled ? "This avatar hasn’t been granted that skill." : "The GM hasn’t enabled skill hotkeys." });
        return;
      }
      const melee = data.skill === "spear" || skill.uses === "weapon";
      const ranged = data.skill === "ranged" || skill.uses === "ranged-weapon";
      const blocked = melee || ranged || skill.damage || skill.damageRows?.length || nativeSpell === "missile"
        ? attackBlockingCondition(token) : undefined;
      if (blocked) {
        await answer({ ...result, error: blocked + " prevents this token from attacking." });
        return;
      }
      const weapon = typeof data.weapon === "string" ? data.weapon : ranged ? undefined : DEFAULT_WEAPON;
      const weaponGranted = (loadout) => ranged ? loadout.rangedWeapons.includes(weapon)
        : !melee || loadout.weapons.includes(weapon);
      if (!weaponGranted(result)) {
        await answer({ ...result, error: "This avatar hasn’t been granted that weapon." });
        return;
      }
      const missile = nativeSpell === "missile";
      const spellLevel = skill.upcast && data.spellLevel !== undefined ? data.spellLevel : skill.spellLevel;
      const castLimit = skill.maxCastLevel ?? MAX_CAST_LEVEL;
      if (skill.upcast && (!Number.isInteger(spellLevel) || spellLevel < skill.spellLevel || spellLevel > castLimit)) {
        await answer({ ...result, error: `Choose a ${skill.name} spell level from ${skill.spellLevel} to ${castLimit}.` });
        return;
      }
      if (spellLevel > maxSpellLevel && !removingShield) {
        await answer({
          ...result,
          errorCode: "spell-level",
          error: `You can’t cast ${skill.name} at level ${spellLevel}. This token’s spell level is ${maxSpellLevel}.`,
        });
        return;
      }
      const cloneEffect = skill.spellBase ? skill.autoApplyEffect ? skill.appliedEffect : null : undefined;
      let appliedEffect;
      if (skill.appliedEffect && !skill.autoApplyEffect) {
        const name = conditionCatalog(roomSettings, [token])[skill.appliedEffect.id]?.name;
        if (name) appliedEffect = { ...skill.appliedEffect, name };
      }
      async function logCast(details) {
        if (version !== sceneVersion) return;
        if (missile && details.resolution === "automatic" && details.damage && !details.damage.blocked) {
          const concentrationSaves = {};
          for (const target of details.hits) {
            const count = details.dartCount ?? 1;
            const rolls = await Promise.all(Array.from({ length: count }, () =>
              resolveAutomaticCombat(obr, { caster: token, target, compareArmor: true })));
            if (rolls[0].concentration !== undefined) {
              concentrationSaves[target.id] = count === 1 ? rolls[0].concentration : rolls.map(roll => roll.concentration);
            }
          }
          details = { ...details, concentrationSaves };
        }
        if (version === sceneVersion) await recordCombat?.({
          requestId: data.requestId, caster: token, skill: data.skill, level: spellLevel,
          definition: skill, appliedEffect, hiddenRoll, roomSettings, ...details, ...envelope,
        });
      }
      const linkEffect = (hits) => !Number.isInteger(skill.spellLevel) ? undefined :
        applySpellCondition(obr, data.skill, token.id, fallback ? hits.filter(id => id === token.id) : hits,
          0, () => version === sceneVersion, undefined, fallback ? self : undefined, permissions, cloneEffect)
          .catch(error => console.error("Couldn’t apply the spell’s linked effect", error));
      const now = Date.now();
      for (const [id, expires] of seenCasts) if (now >= expires) seenCasts.delete(id);
      if (seenCasts.has(data.requestId)) return;
      if (now - (lastCast.get(sender.id) ?? -Infinity) < 650) {
        await answer({ ...result, error: "Wait a moment before casting again." });
        return;
      }
      lastCast.set(sender.id, now);
      seenCasts.set(data.requestId, now + 60_000);
      async function finishToggle(state, current) {
        if (!current()) return;
        if (state && typeof state === "object") {
          const settings = sharedConfig();
          const sounds = skill.custom ? settings.catalog?.[data.skill] : settings.spellSounds?.[data.skill];
          const loopKey = data.skill + ":" + encodeURIComponent(token.id);
          if (!state.active || sounds?.loopSound) updateSpellLoop(obr, loopKey, state.active ? sounds.loopSound : undefined, undefined, envelope, token.position, token.id);
          if (state.active) playCombatSounds(obr, [{ id: sounds?.castSound, delay: soundDelayMs(sounds?.castDelay), source: token.position }], skill.name, sender.id, envelope);
          if (nativeSpell !== "bless") {
            if (state.active) await linkEffect([]);
            else {
              const ids = activeConditions(token).filter(entry => entry.spell === data.skill && entry.source === token.id)
                .map(entry => entry.instance);
              if (ids.length) await clearSpellConditions(obr, [token.id], token.id, ids, current).catch(console.error);
            }
          }
          await logCast({ hits: state.targets, appliedEffect: state.active ? appliedEffect : undefined });
        }
        if (current()) await answer({ ...result, error: typeof state === "string" ? state : undefined });
      }
      if (data.skill === "sleep") {
        const current = () => version === sceneVersion;
        const state = await toggleSleep(token, current).catch((cause) => {
          console.error("Overhead Chat could not update Sleep (AFK)", cause);
          return "Couldn’t update Sleep (AFK).";
        });
        await finishToggle(state, current);
        return;
      }
      if (nativeSpell === "shield") {
        const current = () => version === sceneVersion;
        const state = await toggleShield(token, canActivateShield, current, data.skill).catch((cause) => {
          console.error("Overhead Chat could not update Shield", cause);
          return "Couldn’t update Shield.";
        });
        await finishToggle(state, current);
        return;
      }
      if (nativeSpell === "bless") {
        if (fallback) {
          const current = () => version === sceneVersion;
          const instances = activeConditions(token).filter(entry => entry.spell === data.skill && entry.source === token.id)
            .map(entry => entry.instance);
          if (instances.length) await clearSpellConditions(obr, [token.id], token.id, instances, current);
          else {
            await startConcentration(obr, token.id, data.skill, data.requestId, current);
            await applySpellCondition(obr, data.skill, token.id, [token.id], 0, current, undefined, self, permissions, cloneEffect, data.requestId);
          }
          await finishToggle({ active: !instances.length, targets: [token] }, current);
          await answer({ ...result, error: "With the GM away, Bless only changes your own token." });
          return;
        }
        const targets = data.targetIds ?? [];
        if (!Array.isArray(targets) || targets.length > 100 ||
            !targets.every((id) => typeof id === "string" && id.length > 0 && id.length <= 128)) {
          await answer({ ...result, error: "Couldn’t read the selection for Bless." });
          return;
        }
        const current = () => version === sceneVersion;
        const state = await castBless(token, targets, config, spellLevel - skill.spellLevel, current,
          { spellId: data.skill, area: skill.spellArea, targetLimit: skill.spellTargets, effect: cloneEffect }).catch((cause) => {
          console.error("Overhead Chat could not update Bless", cause);
          return "Couldn’t update Bless.";
        });
        await finishToggle(state, current);
        return;
      }
      const projectile = Boolean(skill.range);
      const geometry = checksHit ? Promise.all([
        obr.scene.items.getItems((item) => isProjectileWall(item) ||
          (nativeSpell === "entangle" && isProjectileToken({ ...item, visible: true })) ||
          (skill.location !== "teleport" && isProjectileToken(item)) ||
          (missile && isShieldGraphic(item))),
        obr.scene.local.getItems(isProjectileWall),
      ]).catch(() => null) : [];
      const [dpi, bounds, currentRole, obstacles] = await Promise.all([
        obr.scene.grid.getDpi(), obr.scene.items.getItemBounds([token.id]), obr.player.getRole(),
        geometry,
      ]);
      if (version !== sceneVersion || currentRole !== self.role) return;
      if (fallback) {
        const latestAuthority = await gameplayConnections(obr);
        if (latestAuthority.gm || latestAuthority.state?.revision !== authority.state.revision) {
          await answer({ ...result, error: "The gameplay host changed. Try the cast again." });
          return;
        }
      }
      const [latestToken] = await obr.scene.items.getItems([token.id]);
      if (version !== sceneVersion || !canSpeak(sender, latestToken, permissions) || latestToken.locked) return;
      const latest = withTokenGrants(sharedConfig(), [...((obstacles ?? []).flat()), latestToken]);
      const latestLoadout = getLoadout(latest);
      if (!latestLoadout.skills.includes(data.skill)) {
        await answer({ ...latestLoadout, error: "This avatar no longer has that skill." });
        return;
      }
      if (!weaponGranted(latestLoadout)) {
        await answer({ ...latestLoadout, error: "This avatar no longer has that weapon." });
        return;
      }
      if (skill.custom && JSON.stringify(config.catalog[data.skill]) !== JSON.stringify(latest.catalog?.[data.skill])) {
        await answer({ ...latestLoadout, error: "This skill changed. Try again." });
        return;
      }
      if (nativeSpell === "entangle") {
        if (fallback) {
          await answer({ ...latestLoadout, error: "Entangle needs a connected GM to offer saves." });
          return;
        }
        const current = () => version === sceneVersion;
        const items = obstacles?.flat();
        const source = bounds?.center;
        if (!items || ![source?.x, source?.y, dpi].every(Number.isFinite) || dpi <= 0) {
          await answer({ ...latestLoadout, error: "Couldn’t read the scene for Entangle." });
          return;
        }
        const point = await spellDestination(obr, data, items, true);
        if (!current()) return;
        if (!point) {
          lastCast.delete(sender.id);
          await answer({ ...latestLoadout, errorCode: "target-required", error: "Choose where to place Entangle." });
          return;
        }
        const area = squareSpellArea({ source, dpi, items }, skill, point, true);
        if (area.error) {
          await answer({ ...latestLoadout, error: area.error });
          return;
        }
        const targets = area.tokens.map(({ id }) => id);
        const dc = readTokenStats(latestToken).details.spellDC;
        await startConcentration(obr, token.id, data.skill, data.requestId, current, {
          dc, spellName: skill.name, level: spellLevel,
          zone: { center: area.center, width: area.width, dpi, difficultTerrain: true, targets },
        });
        if (!current()) return;
        const effect = { purpose: "entangle-save", casterId: token.id, castId: data.requestId, dc };
        const affected = new Set(targets);
        await Promise.all(items.filter(item => affected.has(item.id))
          .map(item => sendConditionOffer(obr, item, "save", "str", effect).catch(console.error)));
        await logCast({ action: skill.name, hits: [] });
        if (current()) await answer(latestLoadout);
        return;
      }
      const equipped = ranged || melee ? weaponDefinition(latest, ranged ? "ranged-weapon" : "weapon", weapon) : undefined;
      if (!appliedEffect && !skill.autoApplyEffect && equipped?.appliedEffect) {
        const effect = equipped.appliedEffect;
        const name = conditionCatalog(roomSettings, [latestToken])[effect.id]?.name;
        if (name) appliedEffect = { ...effect, name };
      }
      const parameter = skill.radius ?? skill.spellArea ?? spellParameter(latest, token.id, data.skill);
      const tokenFormulas = spellParameter(latest, token.id, data.skill, "combat");
      const tokenDamage = (tokenFormulas?.damageRows.length ? evaluateDamageRows(tokenFormulas.damageRows, latestToken) : undefined) ??
        spellParameter(latest, token.id, data.skill, "damage");
      const spellFormulas = skill.spellBase ? skill : latest.spellSounds?.[data.skill]?.combat;
      const stats = readTokenStats(latestToken);
      const weaponFormulas = equipped && definitionFormulas(equipped);
      if (weaponFormulas && !validCombatFormulas(weaponFormulas, { required: true })) {
        await answer({ ...latestLoadout, error: `Fix the damage and to-hit formulas for ${equipped.name} in GM Assign.` });
        return;
      }
      const weaponHitFormula = skill.toHit?.trim() || weaponFormulas?.toHit;
      const weaponDamageExpression = weaponFormulas?.damageRows[0]?.expression;
      const ability = formulaAbility(weaponHitFormula, latestToken) ?? equipped?.attackAbility ??
        formulaAbility(weaponDamageExpression, latestToken, true);
      const attackAbility = formulaAbility(tokenFormulas?.toHit ||
        (equipped ? weaponHitFormula : skill.toHit || spellFormulas?.toHit), latestToken) ?? ability;
      const attackContext = { weapon: equipped?.kind ?? skill.attackKind, finesse: /\bFINESSE\b/i.test(weaponHitFormula + " " + weaponDamageExpression), ability };
      const spellHit = spellFormulas ? evaluateToHit(spellFormulas.toHit, latestToken) :
        skill.damage && !skill.saveAbility ? 0 : undefined;
      const hitBonus = evaluateToHit(tokenFormulas?.toHit, latestToken) ??
        spellParameter(latest, token.id, data.skill, "hitBonus") ??
        (equipped ? evaluateToHit(weaponHitFormula, latestToken) : evaluateToHit(skill.toHit, latestToken) ?? spellHit);
      const cantripDice = Number(stats.details.level >= 5) + Number(stats.details.level >= 11) + Number(stats.details.level >= 17);
      const eldritch = nativeSpell === "eldritch-blast";
      const spellDamage = tokenDamage ?? (spellFormulas && evaluateDamageRows(spellFormulas.damageRows, latestToken, {
        extraDice: missile || eldritch ? 0 : skill.spellLevel === 0 ? cantripDice : spellLevel - skill.spellLevel,
      }));
      const dartFormula = missile && (spellDamage || { count: 1, sides: 4, type: "force", modifier: 1 });
      const beamFormula = missile ? { count: spellLevel + 2 } : eldritch ? { count: eldritchBeamCount(latestToken) } : undefined;
      const perProjectile = missile ? dartFormula : eldritch && (spellDamage || { ...spellDamageFormula(skill, latestToken, skill.spellLevel), count: 1 });
      const current = () => version === sceneVersion;
      const nextDamageEffect = () => resolveHitDamageConditions(obr, token.id, attackContext, current).catch(error => {
        console.error("Couldn’t resolve damage effects", error);
        return conditionAdjustment(undefined, "damage", attackContext);
      });
      const missileRolls = (count, blocked, effect) => Array.from({ length: count }, (_, index) =>
        blocked ? BLOCKED_MAGIC_MISSILE : spellDamage
          ? { ...rollAttackDamage(!index && effect ? applyConditionDamage(dartFormula, effect) : dartFormula), conditionAdjusted: true }
          : !index && effect ? rollAdjustedMagicMissile(effect) : rollMagicMissileDart());
      const instruction = skillEffect(nativeSpell ?? data.skill, token, bounds?.center, dpi, data.facing, equipped?.animation ?? null, parameter, skill);
      if (!instruction) {
        await answer({ ...result, error: "Couldn’t determine avatar facing. Check the scene grid and facing setting." });
        return;
      }
      const instructions = [instruction];
      const visualSource = instruction.effectProperties.source;
      let visualDestination;
      let hitTokenIds = [];
      let hitTokens = [];
      let logSelected;
      let beamOutcomes;
      let missileBlocked = false;
      let doorId;
      const missedProjectiles = [];
      if (checksHit) {
        if (!obstacles) {
          await answer({ ...result, error: "Couldn’t check the scene for walls and tokens. Try again." });
          return;
        }
        const mode = friendlyFireMode(latest);
        const casterTeams = tokenTeams(latest, token.id);
        const isAlly = (item) => casterTeams.length > 0 && isProjectileToken(item) &&
          tokenTeams(latest, item.id).some((team) => casterTeams.includes(team));
        const items = obstacles.flat();
        const hitsAllies = mode === "enabled" || (mode === "aoe" && (skill.impact || skill.cone || skill.location === "area"));
        const targets = hitsAllies ? items : items.filter((item) => !isAlly(item));
        const { source, size } = instruction.effectProperties;
        let { destination, rotation } = instruction.effectProperties;
        const selectedBeams = [];
        if (beamFormula && data.targetLocation === undefined && data.targetIds !== undefined) {
          if (!Array.isArray(data.targetIds) || data.targetIds.length > 100 ||
              !data.targetIds.every((id) => typeof id === "string" && id.length > 0 && id.length <= 128)) {
            await answer({ ...result, error: "Couldn’t read the selected targets." });
            return;
          }
          const candidates = new Map(items.filter(isProjectileToken).map((item) => [item.id, item]));
          for (const id of new Set(data.targetIds)) {
            if (id !== token.id && candidates.has(id)) selectedBeams.push(candidates.get(id));
          }
          if (selectedBeams.length > beamFormula.count) {
            const unit = missile ? "missiles" : beamFormula.count === 1 ? "beam" : "beams";
            await answer({ ...result, errorCode: "too-many-targets",
              error: `Too many targets for ${skill.name}. You have ${beamFormula.count} ${unit}.` });
            return;
          }
        }
        const face = async (aimed) => {
          let applied = false;
          await obr.scene.items.updateItems([token.id], ([item]) => {
            if (version !== sceneVersion || !canSpeak(sender, item, permissions) || item.locked) return;
            turnToHeading(item, data.facing, aimed.heading);
            applied = true;
          });
          if (version === sceneVersion && !applied) {
            await answer({ ...result, error: "Couldn’t turn the avatar toward the target." });
          }
          return version === sceneVersion && applied;
        };

        const counts = data.projectileCounts;
        if (counts !== undefined && beamFormula && data.targetLocation === undefined &&
            (!Array.isArray(counts) || counts.length !== selectedBeams.length || counts.length < 2 ||
              !counts.every((count) => Number.isInteger(count) && count >= 1 && count <= beamFormula.count) ||
              counts.reduce((sum, count) => sum + count, 0) !== beamFormula.count ||
              selectedBeams.some((target, index) => target.id !== data.targetIds[index]))) {
          await answer({ ...result, error: "The projectile allocation or selected targets changed. Choose the targets again." });
          return;
        }
        if (selectedBeams.length > 1) {
          if (!counts && selectedBeams.length !== beamFormula.count) {
            await answer({ ...result, error: "Choose how many projectiles to send to each target before casting." });
            return;
          }
          const aims = await Promise.all(selectedBeams.map(async (selected) => {
            const bounds = await obr.scene.items.getItemBounds([selected.id]).catch(() => null);
            return aimAtTarget(source, bounds, (skill.targetRange ?? skill.range) * dpi);
          }));
          if (version !== sceneVersion) return;
          if (aims.some((aimed) => !aimed)) {
            await answer({ ...result, error: "Couldn’t aim at one of the selected targets." });
            return;
          }
          if (!await face(aims[0])) return;
          const outcomes = new Map();
          instructions.length = 0;
          for (const [index, aimed] of aims.entries()) {
            const selected = selectedBeams[index];
            const count = counts?.[index] ?? 1;
            const impact = projectileImpact(source, aimed.destination, targets, token.id, dpi, 0,
              (item) => item.id === selected.id);
            const firstDart = missile ? instructions.length : 0;
            const effectProperties = { ...instruction.effectProperties, destination: impact.destination, copies: missile ? 1 : count };
            if (missile) {
              for (let i = 0; i < count; i++) {
                instructions.push({ ...instruction, effectProperties, delay: instructions.length * MAGIC_MISSILE_INTERVAL });
              }
            } else instructions.push({ ...instruction, effectProperties });
            const hitId = impact.hitTokenIds[0];
            if (!hitId) missedProjectiles.push(...Array.from({ length: count }, (_, i) =>
              missile ? (firstDart + i) * MAGIC_MISSILE_INTERVAL : i % 8 * 5));
            const key = !eldritch && hitId ? `hit:${hitId}` : `target:${selected.id}`;
            const previous = outcomes.get(key);
            if (previous) {
              previous.count += count;
              previous.selected = undefined;
            } else {
              outcomes.set(key, {
                requestId: index === 0 ? data.requestId : crypto.randomUUID(),
                selected, hitId, firstDart, count,
                blocked: missile && Boolean(hitId) &&
                  items.some((item) => item.attachedTo === hitId && isShieldGraphic(item)),
              });
            }
          }
          beamOutcomes = [...outcomes.values()];
          hitTokenIds = beamOutcomes.map(({ hitId }) => hitId).filter(Boolean);
        } else if (skill.location) {
          const isArea = skill.location === "area";
          if (isArea && data.targetLocation === undefined) {
            logSelected = items.find((item) => item.id === data.targetId && isProjectileToken(item));
          }
          const target = skill.areaOrigin === "caster" ? source : await spellDestination(obr, data, items, isArea);
          if (version !== sceneVersion) return;
          if (![target?.x, target?.y].every(Number.isFinite)) {
            if (lastCast.get(sender.id) === now) lastCast.delete(sender.id);
            await answer({ ...result, errorCode: "target-required", error: "Set a map target with Z, WASD, and Space first." });
            return;
          }
          const distance = Math.hypot(target.x - source.x, target.y - source.y);
          if (distance > skill.range * dpi + 1e-7) {
            await answer({ ...result, error: `That target is beyond ${skill.range} cells.` });
            return;
          }
          if (isArea) {
            if (!clearSpellPath(source, target, items)) {
              await answer({ ...result, error: "A wall blocks the target point." });
              return;
            }
            instruction.effectProperties.source = target;
            visualDestination = target;
            const areaTargets = hitsAllies && skill.areaOrigin !== "caster" ? targets : targets.filter((item) => item.id !== token.id);
            hitTokenIds = areaHits(target, parameter * dpi, areaTargets, dpi);
          } else {
            if (distance <= 1e-7 || !teleportLandingClear(source, target, token, items, dpi)) {
              await answer({ ...result, error: "Choose a different, clear space for Misty Step." });
              return;
            }
            const current = () => version === sceneVersion;
            const moved = await teleportCaster(obr, token, source, target, sender, permissions, current);
            if (!current()) return;
            if (!moved) {
              await answer({ ...result, error: "The avatar moved or became unavailable. Try again." });
              return;
            }
            instruction.loops = 1;
            instructions.push({
              ...instruction, id: "misty_step.in",
              effectProperties: { ...instruction.effectProperties, source: target },
            });
          }
        } else {
          const maxRange = eldritch || ranged || skill.heartMarker || skill.custom
            ? (skill.meleeReach ?? skill.range ?? (skill.cone ? parameter : Infinity)) * dpi : Infinity;
          const targetId = selectedBeams[0]?.id ?? data.targetId;
          const hasSelectedTarget = typeof targetId === "string" && targetId !== token.id;
          const pointAim = aimAtTarget(source, { center: data.targetLocation }, maxRange);
          let aimed = pointAim;
          if (hasSelectedTarget) {
            const selected = items.find((item) => item.id === targetId && isProjectileToken(item));
            logSelected = selected;
            if (selected && !aimed) {
              const target = await obr.scene.items.getItemBounds([selected.id]).catch(() => null);
              if (version !== sceneVersion) return;
              aimed = aimAtTarget(source, target, maxRange);
            }
          }
          if (aimed) {
            if (!await face(aimed)) return;
            if (projectile) destination = aimed.destination;
            else {
              rotation = aimed.heading;
              instruction.effectProperties.rotation = rotation;
            }
          }
          if (skill.cone) {
            hitTokenIds = coneHits(source, rotation, size * dpi, targets, token.id, dpi);
          } else if (projectile) {
            const blastRadius = skill.impact ? parameter * dpi : 0;
            let canIntercept;
            if (hasSelectedTarget || data.targetLocation !== undefined) {
              if (skill.impact) canIntercept = () => false;
              else if (hasSelectedTarget) canIntercept = item => item.id === targetId;
              else canIntercept = item => Boolean(pointAim) && projectileTokenContainsPoint(item, data.targetLocation, dpi);
            } else if (mode === "aoe" && skill.impact) {
              // In AoE mode an ally can be caught in the blast without stopping its projectile.
              canIntercept = (item) => !isAlly(item);
            }
            const impact = projectileImpact(source, destination, targets, token.id, dpi, blastRadius, canIntercept);
            instruction.effectProperties.destination = impact.destination;
            if (eldritch) instruction.effectProperties.copies = beamFormula.count;
            hitTokenIds = impact.hitTokenIds;
            missileBlocked = missile && Boolean(hitTokenIds.length) &&
              items.some((item) => item.attachedTo === hitTokenIds[0] && isShieldGraphic(item));
            if (skill.impact) {
              const { effect, delay, visibleRadiusFraction } = skill.impact;
              instructions.push({
                type: "effect", id: effect, delay, layer: instruction.layer,
                effectProperties: { source: impact.destination, size: parameter / visibleRadiusFraction, disableHit: true },
              });
            }
          } else {
            const angle = rotation * Math.PI / 180;
            const reach = skill.meleeReach * dpi;
            const end = { x: source.x + reach * Math.cos(angle), y: source.y + reach * Math.sin(angle) };
            const impact = projectileImpact(source, end, targets, token.id, dpi);
            visualDestination = impact.destination;
            hitTokenIds = impact.hitTokenIds;
            doorId = impact.doorId;
            if (instruction.id === "generic.creature.bite") {
              // The bite clip is centered on the target square. Collision starts at the caster.
              instruction.effectProperties.source = {
                x: source.x + dpi * Math.cos(angle), y: source.y + dpi * Math.sin(angle),
              };
            }
          }
        }
        hitTokens = items.filter((item) => hitTokenIds.includes(item.id) && isProjectileToken(item));
      }
      if (missile && !beamOutcomes) {
        const dartCount = spellLevel + 2;
        for (let index = 1; index < dartCount; index++) {
          instructions.push({ ...instruction, delay: index * MAGIC_MISSILE_INTERVAL });
        }
      }
      let heartImpact;
      if (skill.heartMarker) {
        heartImpact = await addHeartEffects(obr, instructions, skill, spellLevel, hitTokens, dpi);
        if (version !== sceneVersion) return;
      }
      let damageRolls;
      let damageFormula;
      const weaponHit = Boolean(!eldritch && equipped && hitTokenIds.length);
      const sounds = skill.custom ? latest.catalog?.[data.skill] : latest.spellSounds?.[data.skill];
      const hitSound = sounds?.hitSound || equipped?.hitSound;
      const { destination, rotation } = instruction.effectProperties;
      const end = visualDestination ?? destination ?? visualSource;
      const castSource = bounds?.center ?? latestToken.position;
      const areaOrigin = skill.impact || skill.location === "area" ? end : skill.cone ? castSource : undefined;
      let areaHitCue = false;
      const geometryOverride = equipped && (skill.location || melee && !skill.meleeReach || ranged && !skill.range);
      const animation = skill.animationClone ?? (geometryOverride && { kind: equipped.kind, id: equipped.animation }) ??
        (skill.spellBase && !nativeSpell && SKILLS[skill.spellBase].effect ? { kind: "spell", id: skill.spellBase } : undefined);
      const dx = end.x - visualSource.x;
      const dy = end.y - visualSource.y;
      const heading = rotation ?? (dx || dy ? Math.atan2(dy, dx) * 180 / Math.PI : token.rotation + artworkFacingAngle(token, data.facing));
      const visual = animation && cloneSkillAnimation(animation, {
        source: visualSource, destination: end, rotation: heading, radius: skill.radius, dpi, casterId: token.id,
      }, equipped?.hitDelay);
      if (visual) {
        const replacement = beamFormula ? instructions.flatMap(({ effectProperties, delay = 0 }) => {
          const shots = missile ? 1 : effectProperties.copies ?? 1;
          const clone = cloneSkillAnimation(animation, { source: visualSource, destination: effectProperties.destination,
            rotation: heading, radius: skill.radius, dpi, casterId: token.id }, equipped?.hitDelay);
          return Array.from({ length: shots }, (_, index) => clone.instructions.map(frame => ({
            ...frame, delay: (frame.delay ?? 0) + delay + index * 150,
          }))).flat();
        }) : visual.instructions;
        instructions.splice(0, instructions.length, ...replacement);
      }
      const flight = projectileFlight(instructions, dpi);
      const animationDuration = equipped && (visual?.duration ??
        weaponAnimationDuration(equipped, { source: visualSource, destination: end }, dpi));
      if (version !== sceneVersion) return;
      const manual = !resolution && !(hiddenRoll && fallback);
      const rollManually = formula => Boolean(manual && formula && diceGroups(formula).length &&
        diceGroups(formula).reduce((total, group) => total + group.count, 0) <= 100 && damageNotation(formula).length <= 80);
      const sendMarkers = (delay, damage, {
        useAnimationCue = false, missileFollowUps, dartCount, tokenIds = hitTokenIds, requestId = data.requestId, defense,
      } = {}) => {
        const sound = !defense && tokenIds.length && (!areaOrigin || !areaHitCue) ? hitSound : undefined;
        if (sound && areaOrigin) areaHitCue = true;
        if (fallback && sound) {
          const origins = areaOrigin ? [areaOrigin] : tokenIds.map(id => hitTokens.find(item => item.id === id)?.position ?? end);
          playCombatSounds(obr, hitSoundCues(sound, origins, delay), skill.name, sender.id, envelope);
        }
        const shown = hiddenRoll && damage ? publicDamage(missileFollowUps ? combatDamage([damage, ...missileFollowUps]) : damage) : damage;
        const hideCue = hiddenRoll && Boolean(damage) && !resolution;
        void sendVisual(HIT_MARKERS, {
          requestId, tokenIds, delay: hideCue ? Math.max(delay, BLANK_ROLL_DURATION) : delay,
          useAnimationCue: useAnimationCue && !hideCue, hitSound: fallback ? undefined : sound, ...(sound && areaOrigin ? { soundOrigin: areaOrigin } : {}), ...envelope,
          splat: manual && !missileBlocked && !damage && !defense,
          ...(shown ? { damage: shown } : {}),
          ...(hiddenRoll ? { hiddenRoll: true } : {}),
          ...(!hiddenRoll && missileFollowUps ? { missileFollowUps } : {}),
          ...(dartCount ? { dartCount } : {}),
          ...(defense ? { defense } : {}),
        });
      };
      if (weaponHit) {
        const cueDelay = visual?.delay ?? weaponDelay(animationDuration, equipped.hitDelay);
        const cue = { type: "action", id: "message", arguments: [MELEE_HIT_CUE, data.requestId, "LOCAL"] };
        if (!flight && cueDelay === (visual ? visual.duration : animationDuration)) {
          // Embers runs nested actions after it removes the finished effect.
          instructions[0].instructions = [cue];
        } else if (!flight) {
          instructions.push({ ...cue, delay: cueDelay });
        }
        if (!resolution) {
          const formula = applyConditionDamage(attackDamageFormula(equipped, skill, latestToken), await nextDamageEffect());
          if (!current()) return;
          if (rollManually(formula)) damageFormula = formula;
          else damageRolls = [rollAttackDamage(formula)];
          sendMarkers(cueDelay + (flight ? 0 : 750), damageRolls?.[0], { useAnimationCue: !flight });
          if (!current()) return;
        }
      }
      if (equipped) {
        playCombatSounds(obr, [
          { id: equipped.swingSound ?? equipped.sound, delay: weaponDelay(animationDuration, equipped.swingDelay ?? equipped.soundDelay), source: castSource },
          { id: sounds?.castSound, delay: soundDelayMs(sounds?.castDelay), source: castSource },
          ...(!weaponHit ? [{
            id: sounds?.missSound || equipped.missSound, source: areaOrigin ?? end,
            delay: sounds?.missSound
              ? (visual?.delay ?? weaponDelay(animationDuration, equipped.hitDelay)) + soundDelayMs(sounds.missDelay)
              : weaponDelay(animationDuration, equipped.missDelay),
          }] : []),
        ], equipped.name, sender.id, envelope);
      } else {
        const baseImpact = visual?.delay ?? heartImpact?.duration ?? skill.impact?.delay ?? skill.hitDelay ?? 0;
        const misses = (!skill.custom || skill.nativeSpell) && areaSound(skill) ? [0] : beamOutcomes ? missedProjectiles :
          checksHit && skill.location !== "teleport" && !hitTokens.length
            ? Array.from({ length: missile ? spellLevel + 2 : 1 }, (_, i) => i * MAGIC_MISSILE_INTERVAL)
            : [];
        playCombatSounds(obr, [
          { id: sounds?.castSound, delay: soundDelayMs(sounds?.castDelay), source: castSource },
          ...misses.map(offset => ({ id: sounds?.missSound, delay: baseImpact + offset + soundDelayMs(sounds?.missDelay), source: areaOrigin ?? end })),
          ...hitSoundCues(hitSound, Array.from({ length: heartImpact?.markerCount ?? 0 },
            (_, index) => hitTokens[index % hitTokens.length]?.position ?? end), baseImpact),
        ], skill.name, sender.id, envelope);
        if (sounds?.loopSound) {
          const tail = missile ? (spellLevel + 1) * MAGIC_MISSILE_INTERVAL : 0;
          updateSpellLoop(obr, "cast:" + data.requestId, sounds.loopSound, Math.max(1000, baseImpact + tail + 900), envelope, areaOrigin ?? castSource, areaOrigin ? undefined : token.id);
        }
      }
      if (instructions[0].id) {
        if (flight) void sendVisual(PROJECTILE_PLAYBACK, { ...flight, ...envelope });
        else void sendVisual(EMBERS_EFFECTS, {
          instructions, spellData: { name: skill.name, caster: sender.id },
        });
      }
      if (doorId && version === sceneVersion) {
        await openMeleeDoor(obr, doorId, sender.role, () => version === sceneVersion)
          .catch((error) => console.error("Overhead Chat could not open the door", error));
      }
      const baseline = weaponHit ? attackDamageFormula(equipped, skill, latestToken) :
        eldritch ? perProjectile : spellDamage ?? (skill.custom
          ? attackDamageFormula(undefined, skill, latestToken) : spellDamageFormula(skill, latestToken, spellLevel));
      const automaticAttack = resolution && !missile && !skill.heartMarker && skill.location !== "teleport" &&
        (weaponHit || eldritch || baseline || skill.saveAbility || Number.isSafeInteger(hitBonus));
      const action = !skill.custom && equipped && (ranged || weapon !== DEFAULT_WEAPON || latest.catalog?.[weapon]) ? equipped.name : skill.name;
      if (automaticAttack && hitTokens.length) {
        const byId = new Map(hitTokens.map(hit => [hit.id, hit]));
        const shields = compareArmor && Number.isSafeInteger(hitBonus)
          ? await obr.scene.items.getItems(item => byId.has(item.attachedTo) && isShieldGraphic(item)) : [];
        const shots = eldritch
          ? (beamOutcomes ?? [{ hitId: hitTokenIds[0], count: beamFormula.count }]).flatMap(({ hitId, count }) =>
            Array.from({ length: count }, () => byId.get(hitId)))
          : hitTokens;
        const affected = new Set();
        const sharedDamage = shots.length > 1 && !eldritch && !Number.isSafeInteger(hitBonus) ? {} : undefined;
        const cueDelay = weaponHit ? visual?.delay ?? weaponDelay(animationDuration, equipped.hitDelay)
          : visual?.delay ?? skill.impact?.delay ?? skill.hitDelay ?? 0;
        for (const [index, target] of shots.entries()) {
          if (!current()) return;
          if (!target) continue;
          const requestId = index ? crypto.randomUUID() : data.requestId;
          const resolved = await resolveAutomaticCombat(obr, {
            caster: latestToken, target, hitBonus, attackAbility, compareArmor, saveAbility: skill.saveAbility,
            shieldBonus: shieldArmorBonus(shields, target.id),
            sharedDamage, damageFormula: baseline && (async () => applyConditionDamage(baseline, await nextDamageEffect())),
          });
          if (!current()) return;
          const defense = resolved.defense === "hit" ? undefined : resolved.defense;
          if (!defense) affected.add(target.id);
          if (defense || resolved.damage) sendMarkers(cueDelay + (weaponHit && !flight && !index ? 750 : 0),
            resolved.damage, { requestId, tokenIds: [target.id], useAnimationCue: weaponHit && !flight && !index, defense });
          const label = eldritch && beamFormula.count > 1 ? " (beam " + (index + 1) + ")" : "";
          await logCast({
            requestId, action: action.slice(0, 80 - label.length) + label, selected: target, hits: [target], attack: true,
            hitBonus, attackAbility,
            ...automaticLogResult(resolution, target, resolved),
          });
        }
        await linkEffect([...affected]);
        if (current()) await answer(latestLoadout);
        return;
      }
      if (eldritch) {
        const hitsById = new Map(hitTokens.map(item => [item.id, item]));
        const outcomes = beamOutcomes ?? [{ hitId: hitTokenIds[0], selected: logSelected, count: beamFormula.count }];
        let beam = 0;
        for (const { hitId, selected, count } of outcomes) {
          const hit = hitsById.get(hitId);
          const records = [];
          const rolls = [];
          for (let index = 0; index < count; index++) {
            if (!current()) return;
            const requestId = beam === 0 ? data.requestId : crypto.randomUUID();
            beam++;
            const beamLabel = beamFormula.count > 1 ? " (beam " + beam + ")" : "";
            const action = skill.name.slice(0, 80 - beamLabel.length) + beamLabel;
            const formula = hit ? applyConditionDamage(perProjectile, await nextDamageEffect()) : undefined;
            if (!current()) return;
            const pending = rollManually(formula);
            const damage = formula && !pending ? rollAttackDamage(formula) : undefined;
            if (damage) rolls.push(damage);
            records.push({ requestId, action, selected, attack: true, hitBonus, attackAbility, hits: hit ? [hit] : [],
              damage, damageFormula: pending ? formula : undefined });
          }
          if (hit) sendMarkers(visual?.delay ?? skill.hitDelay, combatDamage(rolls), {
            requestId: records[0].requestId, tokenIds: [hit.id],
          });
          for (const record of records) await logCast(record);
        }
        await linkEffect(hitTokenIds);
        if (current()) await answer(latestLoadout);
        return;
      }
      if (beamOutcomes) {
        const hitsById = new Map(hitTokens.map((item) => [item.id, item]));
        for (const { requestId, hitId, selected, count, blocked, firstDart } of beamOutcomes) {
          if (version !== sceneVersion) return;
          const hit = hitsById.get(hitId);
          const marker = { requestId, tokenIds: hit ? [hit.id] : [] };
          let rolls;
          const effect = hit && !blocked ? await nextDamageEffect() : undefined;
          if (!current()) return;
          const formula = scaleDamage(perProjectile, count);
          const adjusted = effect ? applyConditionDamage(formula, effect) : formula;
          const pending = hit && !blocked && rollManually(adjusted);
          if (hit) {
            const delay = skill.hitDelay + firstDart * MAGIC_MISSILE_INTERVAL;
            if (pending) sendMarkers(delay, undefined, { ...marker, dartCount: count });
            else {
              rolls = missileRolls(count, blocked, effect);
              const [damage, ...followUps] = rolls;
              sendMarkers(delay, damage, { ...marker, missileFollowUps: followUps.length ? followUps : undefined });
            }
          }
          await logCast({
            requestId, selected, attack: true, hitBonus, attackAbility, hits: hit ? [hit] : [],
            damage: combatDamage(rolls), resolution,
            dartCount: hit && !blocked ? count : undefined,
            damageFormula: pending ? adjusted : undefined,
          });
        }
        await linkEffect(beamOutcomes.filter(outcome => outcome.hitId && !outcome.blocked).map(outcome => outcome.hitId));
        if (version === sceneVersion) await answer(latestLoadout);
        return;
      }
      if (version === sceneVersion && hitTokenIds.length && missile) {
        const effect = missileBlocked ? undefined : await nextDamageEffect();
        if (!current()) return;
        const count = spellLevel + 2;
        const formula = scaleDamage(dartFormula, count);
        const adjusted = effect ? applyConditionDamage(formula, effect) : formula;
        if (!missileBlocked && rollManually(adjusted)) {
          damageFormula = adjusted;
          sendMarkers(skill.hitDelay, undefined, { dartCount: count });
        } else {
          damageRolls = missileRolls(count, missileBlocked, effect);
          const [damage, ...missileFollowUps] = damageRolls;
          sendMarkers(skill.hitDelay, damage, { missileFollowUps });
        }
      } else if (version === sceneVersion && hitTokenIds.length && !weaponHit && !skill.heartMarker) {
        const effect = baseline ? await nextDamageEffect() : undefined;
        if (!current()) return;
        const formula = effect ? applyConditionDamage(baseline, effect) : baseline;
        if (rollManually(formula)) damageFormula = formula;
        else if (formula) damageRolls = [rollAttackDamage(formula)];
        if (formula || !skill.custom) sendMarkers(visual?.delay ?? skill.impact?.delay ?? skill.hitDelay, damageRolls?.[0]);
      }
      await linkEffect(missileBlocked ? [] : hitTokenIds);
      await logCast({
        action,
        attack: checksHit && skill.location !== "teleport", hitBonus, attackAbility,
        selected: logSelected, hits: hitTokens, damage: combatDamage(damageRolls), damageFormula,
        dartCount: missile && hitTokenIds.length && !missileBlocked ? spellLevel + 2 : undefined,
        resolution: missile || automaticAttack ? resolution : undefined,
      });
      if (version === sceneVersion) await answer(latestLoadout);
    } catch (error) {
      console.error("Overhead Chat skills", error);
      if (canReply && version === sceneVersion) {
        const message = data.type === "list" ? "The gameplay host couldn’t load this token’s skills."
          : data.type === "interact" ? "Couldn’t toggle the nearby door."
          : "The gameplay host couldn’t finish this action. Check the combat log before retrying.";
        await answer({ error: message }).catch(console.error);
      }
    }
  });
}
