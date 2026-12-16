import { areaHits, clearSpellPath, coneHits, isProjectileToken, projectileImpact, tokenCircle } from "./projectile-collision.js?v=4.8.26";
import { SKILLS, spellParameter, tokenTeams } from "./skills.js?v=4.8.26";
import { withTokenGrants } from "./token-profile.js?v=4.8.26";

export function areaSpell(skillId) {
  const skill = SKILLS[skillId];
  return skill?.cone || skill?.impact || skill?.location === "area" ? skill : undefined;
}

function circlePoints(center, radius) {
  return Array.from({ length: 40 }, (_, index) => {
    const angle = index * Math.PI / 20;
    return { x: center.x + Math.cos(angle) * radius, y: center.y + Math.sin(angle) * radius };
  });
}

export function squareSpellArea({ source, dpi, items }, skill, point, includeHidden = false) {
  const corner = { x: point.x - dpi / 2, y: point.y - dpi / 2 };
  if (Math.hypot(corner.x - source.x, corner.y - source.y) > skill.range * dpi + 1e-7) {
    return { error: `Target is beyond ${skill.range} cells.` };
  }
  if (!clearSpellPath(source, corner, items)) return { error: "A wall blocks the target point." };
  const width = skill.square * dpi;
  const east = corner.x + width, south = corner.y + width;
  const area = [corner, { x: east, y: corner.y }, { x: east, y: south }, { x: corner.x, y: south }];
  const tokens = items.flatMap(item => {
    if (!isProjectileToken(includeHidden ? { ...item, visible: true } : item)) return [];
    const circle = tokenCircle(item, dpi);
    if (!circle) return [];
    const { center, radius } = circle;
    const x = Math.max(corner.x, Math.min(east, center.x));
    const y = Math.max(corner.y, Math.min(south, center.y));
    if (Math.hypot(x - center.x, y - center.y) >= radius || !clearSpellPath(corner, center, items)) return [];
    return [{ id: item.id, points: circlePoints(center, radius) }];
  });
  return { area, tokens, center: { x: corner.x + width / 2, y: corner.y + width / 2 }, width };
}

export function spellAreaAt({ source, dpi, items }, { skill: id, friendlyFire }, casterId, point) {
  const skill = areaSpell(id);
  if (!skill || ![source?.x, source?.y, point?.x, point?.y, dpi].every(Number.isFinite) || dpi <= 0) return;
  if (skill.square) return squareSpellArea({ source, dpi, items }, skill, point);
  const config = withTokenGrants({}, items);
  const size = (skill.radius ?? skill.spellArea ?? spellParameter(config, casterId, id)) * dpi;
  if (!Number.isFinite(size) || size <= 0) return;
  const teams = tokenTeams(config, casterId);
  const targets = friendlyFire === "disabled" && teams.length ? items.filter(item =>
    !isProjectileToken(item) || !tokenTeams(config, item.id).some(team => teams.includes(team))) : items;
  const dx = point.x - source.x, dy = point.y - source.y;
  const distance = Math.hypot(dx, dy);
  let area, hits;
  if (skill.cone) {
    if (distance <= 1e-7) return { error: "Aim away from the caster." };
    const angle = Math.atan2(dy, dx);
    const x = Math.cos(angle), y = Math.sin(angle);
    const tip = { x: source.x + x * size, y: source.y + y * size };
    area = [source, { x: tip.x - y * size / 2, y: tip.y + x * size / 2 },
      { x: tip.x + y * size / 2, y: tip.y - x * size / 2 }];
    hits = coneHits(source, angle * 180 / Math.PI, size, targets, casterId, dpi);
  } else if (skill.location === "area") {
    const centered = skill.areaOrigin === "caster";
    const center = centered ? source : point;
    if (!centered && distance > skill.range * dpi + 1e-7) return { error: `Target is beyond ${skill.range} cells.` };
    if (!clearSpellPath(source, center, items)) return { error: "A wall blocks the target point." };
    area = circlePoints(center, size);
    hits = areaHits(center, size, centered || friendlyFire === "disabled" ?
      targets.filter(item => item.id !== casterId) : targets, dpi);
  } else {
    if (distance <= 1e-7) return { error: "Aim away from the caster." };
    const fraction = skill.heartMarker || skill.custom ? Math.min(1, skill.range * dpi / distance) : 1;
    const destination = { x: source.x + dx * fraction, y: source.y + dy * fraction };
    const impact = projectileImpact(source, destination, targets, casterId, dpi, size, () => false);
    area = circlePoints(impact.destination, size);
    hits = impact.hitTokenIds;
  }
  const affected = new Set(hits);
  return { area, tokens: targets.flatMap(item => {
    if (!affected.has(item.id)) return [];
    const circle = tokenCircle(item, dpi);
    return circle ? [{ id: item.id, points: circlePoints(circle.center, circle.radius) }] : [];
  }) };
}
