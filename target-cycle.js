import { gameplayConnections, skillExecutor } from "./gameplay.js?v=4.7.17";
import { withTokenGrants } from "./token-profile.js?v=4.7.17";
import {
  areaHits, clearSpellPath, coneHits, isProjectileToken, isProjectileWall, projectileImpact, projectileTokenContainsPoint, tokenCircle,
} from "./projectile-collision.js?v=4.7.17";
import { SKILLS, SKILL_REQUEST, SKILL_RESULT, friendlyFireMode, spellParameter, tokenTeams } from "./skills.js?v=4.7.17";

export async function targetGeometry(obr, tokenId) {
  const [bounds, dpi, shared, local] = await Promise.all([
    obr.scene.items.getItemBounds([tokenId]),
    obr.scene.grid.getDpi(),
    obr.scene.items.getItems((item) => isProjectileToken(item) || isProjectileWall(item)),
    obr.scene.local.getItems(isProjectileWall),
  ]);
  return { source: bounds?.center, dpi, items: [...shared, ...local] };
}

export function reachableTargets({ source, dpi, items }, tokenId, skillId, config = {}, skill = SKILLS[skillId]) {
  if (![source?.x, source?.y, dpi].every(Number.isFinite) || dpi <= 0 || skill?.location === "teleport") return [];

  const grants = withTokenGrants(config, items);
  const mode = friendlyFireMode(config);
  const teams = tokenTeams(grants, tokenId);
  const affectedByArea = skill?.impact || skill?.cone || skill?.location === "area";
  const targets = items.filter((item) => !skill || mode === "enabled" || mode === "aoe" && affectedByArea ||
    !isProjectileToken(item) || !tokenTeams(grants, item.id).some((team) => teams.includes(team)));
  const range = skill?.targetRange ?? skill?.range ?? skill?.meleeReach ?? (skill?.cone ? skill.spellArea ?? spellParameter(config, tokenId, skillId) : Infinity);
  const centeredHits = skill?.areaOrigin === "caster" ? new Set(areaHits(source, skill.radius * dpi, targets, dpi)) : undefined;

  return targets.flatMap((item) => {
    if (item.id === tokenId || !isProjectileToken(item)) return [];
    const center = tokenCircle(item, dpi)?.center;
    if (!center) return [];
    if (centeredHits) return centeredHits.has(item.id) ? [{ id: item.id, center }] : [];
    const dx = center.x - source.x;
    const dy = center.y - source.y;
    if (Math.hypot(dx, dy) > range * dpi + 1e-7 || !clearSpellPath(source, center, items)) return [];

    if (skill?.cone) {
      const heading = Math.atan2(dy, dx) * 180 / Math.PI;
      if (!coneHits(source, heading, range * dpi, targets, tokenId, dpi).includes(item.id)) return [];
    } else if (skill?.meleeReach || (skill?.range && !skill.impact && !skill.location)) {
      const reachesPoint = skill.meleeReach ? undefined : (other) => projectileTokenContainsPoint(other, center, dpi);
      const angle = Math.atan2(dy, dx);
      const destination = skill.meleeReach
        ? { x: source.x + Math.cos(angle) * range * dpi, y: source.y + Math.sin(angle) * range * dpi }
        : center;
      if (!projectileImpact(source, destination, targets, tokenId, dpi, 0, reachesPoint).hitTokenIds.includes(item.id)) return [];
    }
    return [{ id: item.id, center }];
  });
}

export async function fetchSpellTargets(obr, tokenId, { skill, spellLevel }) {
  const authority = await gameplayConnections(obr);
  const { self } = authority;
  const gm = skillExecutor(authority, self, "targets");
  if (!gm) throw Error("A gameplay host is needed to cycle spell targets.");
  const requestId = crypto.randomUUID();
  return new Promise((resolve, reject) => {
    const unsubscribe = obr.broadcast.onMessage(SKILL_RESULT, ({ connectionId, data }) => {
      if (connectionId !== gm.connectionId || data?.connectionId !== self.connectionId ||
          data.requestId !== requestId || data.tokenId !== tokenId) return;
      if (Array.isArray(data.reachableIds)) finish(null, new Set(data.reachableIds));
      else finish(Error(data.error || "Couldn’t check spell targets."));
    });
    const timeout = setTimeout(() => finish(Error("The gameplay host did not reply.")), 2500);
    function finish(error, targets) {
      clearTimeout(timeout);
      unsubscribe();
      if (error) reject(error);
      else resolve(targets);
    }
    void obr.broadcast.sendMessage(SKILL_REQUEST, {
      type: "targets", requestId, tokenId, skill, executor: gm.connectionId,
      ...(!authority.gm ? { gameplayRevision: authority.state.revision } : {}),
      ...(spellLevel !== undefined ? { spellLevel } : {}),
    }, { destination: "ALL" })
      .catch(finish);
  });
}

export function nextTarget(candidates, origin, previous, direction, lastId) {
  if (!candidates.length) return;
  const distance = ({ center }) => Math.hypot(center.x - origin.x, center.y - origin.y);
  const ordered = [...candidates].sort((a, b) => Number(a.id === lastId) - Number(b.id === lastId) ||
    distance(a) - distance(b) || a.id.localeCompare(b.id));
  const index = ordered.findIndex(({ id }) => id === previous);
  return ordered[index < 0 ? 0 : (index + direction + ordered.length) % ordered.length];
}

export function genericTargetAt({ targets, dpi }, point, snappedId) {
  if (!point || ![point.x, point.y, dpi].every(Number.isFinite) || dpi <= 0) return;
  const hits = targets.filter(({ id, token }) => (!snappedId || id === snappedId) &&
    projectileTokenContainsPoint(token, point, dpi));
  return nextTarget(hits, point, undefined, 1);
}

export async function genericTargets(obr, tokenId, { role, selection } = {}) {
  const [geometry, actorRole, fogFilled, fogItems] = await Promise.all([
    targetGeometry(obr, tokenId), role ?? obr.player.getRole(),
    obr.scene.fog?.getFilled?.() ?? false,
    obr.scene.items.getItems(item => item.layer === "FOG" && item.visible !== false),
  ]);
  const { source, dpi, items } = geometry;
  if (![source?.x, source?.y, dpi].every(Number.isFinite) || dpi <= 0) return { source, targets: [] };
  const selectedOnly = actorRole !== "GM" && (fogFilled || fogItems.length);
  const selected = new Set(selectedOnly ? selection ?? await obr.player.getSelection() : []);
  return { source, dpi, targets: items.flatMap(item => {
    if (!isProjectileToken(item) || selectedOnly && !selected.has(item.id)) return [];
    const center = tokenCircle(item, dpi)?.center;
    if (!center || actorRole !== "GM" && !clearSpellPath(source, center, items)) return [];
    return [{ id: item.id, center, token: item }];
  }) };
}

export async function resolveGenericDestination(obr, caster, mode, { targetId, targetLocation, selectedInScene }, role) {
  if (mode === "self" || (mode === "any" && targetId === undefined)) {
    if (mode === "self" && (targetLocation !== undefined || targetId !== undefined && targetId !== caster.id)) return;
    if (mode === "any" && ![targetLocation?.x, targetLocation?.y].every(Number.isFinite)) return;
    const [bounds, dpi] = await Promise.all([obr.scene.items.getItemBounds([caster.id]), obr.scene.grid.getDpi()]);
    const source = bounds?.center;
    if (![source?.x, source?.y, dpi].every(Number.isFinite) || dpi <= 0) return;
    if (mode === "self") return { source, dpi, point: source, target: caster };
    return { source, dpi, point: { x: targetLocation.x, y: targetLocation.y } };
  }
  if (typeof targetId !== "string" || !targetId || targetLocation !== undefined) return;
  const { source, dpi, targets } = await genericTargets(obr, caster.id, {
    role, selection: selectedInScene === true ? [targetId] : [],
  });
  const found = targets.find(({ id }) => id === targetId);
  if (found) return { source, dpi, point: found.center, target: found.token };
}
