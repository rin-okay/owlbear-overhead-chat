import { RANGED_WEAPONS, SKILLS, SPELLS, WEAPONS, weaponEffect } from "./skills.js?v=4.2.18";
import { weaponAnimationDuration, weaponDelay } from "./weapon-timing.js?v=4.2.18";

export function skillAnimationSource(kind, id) {
  if (kind === "spell") return SPELLS.includes(id) && SKILLS[id].effect ? SKILLS[id].name : undefined;
  if (!weaponEffect(kind, id)) return;
  return (kind === "weapon" ? WEAPONS : RANGED_WEAPONS)[id];
}

export function skillAnimationOptions() {
  return [
    ["Melee weapons", "weapon", Object.keys(WEAPONS)],
    ["Ranged weapons", "ranged-weapon", Object.keys(RANGED_WEAPONS)],
    ["Spells", "spell", SPELLS],
  ].map(([label, kind, ids]) => [label, ids.flatMap(id => {
    const name = skillAnimationSource(kind, id);
    return name ? [[JSON.stringify({ kind, id }), name]] : [];
  })]);
}

export function cloneSkillAnimation({ kind, id }, { source, destination, rotation, radius, dpi, casterId }, hitDelay) {
  if (!skillAnimationSource(kind, id)) return;
  const frame = (effect, properties, options) => ({
    type: "effect", id: effect, layer: "ATTACHMENT",
    effectProperties: { disableHit: true, ...properties }, ...options,
  });
  const angle = rotation * Math.PI / 180;
  const forward = { x: source.x + dpi * Math.cos(angle), y: source.y + dpi * Math.sin(angle) };
  const stationary = destination.x === source.x && destination.y === source.y;
  if (kind !== "spell") {
    const effect = weaponEffect(kind, id);
    const end = stationary ? forward : destination;
    const properties = kind === "ranged-weapon" ? { source, destination: end, copies: 1 } : {
      source: id === "bite" ? forward : source,
      rotation, size: 2,
    };
    const duration = weaponAnimationDuration({ kind, animation: id }, { source, destination: end }, dpi);
    return { instructions: [frame(effect, properties)], delay: weaponDelay(duration, hitDelay), duration };
  }
  const spell = SKILLS[id];
  const { effect, impact, cone, location, hitDelay: delay = 0 } = spell;
  const instructions = [];
  if (id === "heart") {
    instructions.push(frame(effect, { source, size: 2, attachedTo: casterId }, { loops: 1 }));
  } else if (location === "teleport") {
    instructions.push(frame(effect, { source, size: 2 }, { loops: 1 }),
      frame("misty_step.in", { source: destination, size: 2 }, { loops: 1 }));
  } else if (location === "area") {
    instructions.push(frame(effect, { source: destination, size: 2 * (radius ?? spell.parameter.defaultValue) }));
  } else if (cone) {
    instructions.push(frame(effect, { source, rotation, size: spell.parameter.defaultValue }));
  } else {
    if (!stationary || !impact) instructions.push(frame(effect, { source, destination: stationary ? forward : destination, copies: 1 }));
    if (impact) instructions.push(frame(impact.effect, {
      source: destination, size: (radius ?? spell.parameter.defaultValue) / impact.visibleRadiusFraction,
    }, { delay: stationary ? 0 : impact.delay }));
  }
  return { instructions, delay: impact && !stationary ? impact.delay : delay };
}
