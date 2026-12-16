import { activeConditions, clearEndedConcentration, removeActiveCondition, TOKEN_CONDITIONS } from "./conditions.js?v=4.8.37";
import { health } from "./combat-health.js?v=4.8.37";
import { skillConnections } from "./skills.js?v=4.8.37";

const vineLoop = {
  // entangle.opaque.loop in the Embers effect catalog (JB2A, CC BY-NC-SA 4.0).
  url: "https://raw.githubusercontent.com/Jules-Bens-Aa/JB2A_DnD5e/391a98cd5a8edd51da806c75b6a59775154577fb/Library/1st_Level/Entangle/EntangleLoop02_02_Regular_Green_500x500.webm",
  width: 500, height: 500, mime: "video/webm",
};

export function setupConcentration(obr, buildImage, buildPath, command) {
  let epoch = 0, revision = 0, signature, work = Promise.resolve();
  const drawings = new Map();

  function sync(items) {
    const casters = new Map(), linked = new Set();
    for (const token of items) {
      if (!token.metadata?.[TOKEN_CONDITIONS]?.active?.some(entry => entry.castId)) continue;
      const effects = activeConditions(token);
      for (const effect of effects) {
        if (!effect.castId) continue;
        if (effect.id !== "concentrating") linked.add(effect.castId);
        else casters.set(effect.castId, { token, effect, broken: health(token).hp === 0 ||
          effects.some(entry => ["incapacitated", "paralyzed", "unconscious"].includes(entry.id)) });
      }
    }
    const orphaned = [...linked].filter(id => !casters.has(id));
    const next = JSON.stringify([[...casters].map(([id, { token, effect, broken }]) => [id, token.visible, effect.zone?.center, effect.zone?.width, broken]), orphaned]);
    if (signature === next) return;
    signature = next;
    const queued = ++revision, scene = epoch;
    const current = () => scene === epoch && queued === revision;
    work = work.then(async () => {
      if (!current()) return;
      for (const [id, ids] of drawings) {
        if (casters.get(id)?.effect.zone) continue;
        await obr.scene.local.deleteItems(ids);
        drawings.delete(id);
      }
      if (!current()) return;
      for (const [id, { effect }] of casters) {
        const zone = effect.zone;
        if (!zone || drawings.has(id) || ![zone.center?.x, zone.center?.y, zone.width].every(Number.isFinite) || zone.width <= 0) continue;
        const { center, width } = zone;
        const corner = { x: center.x - width / 2, y: center.y - width / 2 };
        const ground = buildPath().commands([
          [command.MOVE, 0, 0], [command.LINE, width, 0], [command.LINE, width, width],
          [command.LINE, 0, width], [command.CLOSE],
        ]).name("Entangle · Difficult terrain").position(corner).layer("DRAWING").disableHit(true).locked(true)
          .fillColor("#57954a").fillOpacity(0.1).strokeColor("#72ab55").strokeOpacity(0.45).strokeWidth(2).build();
        const art = buildImage(vineLoop, { dpi: 500, offset: { x: 250, y: 250 } })
          .name("Entangle vines").position(zone.center).layer("DRAWING").disableHit(true).locked(true)
          .scale({ x: zone.width / zone.dpi, y: zone.width / zone.dpi }).build();
        await obr.scene.local.addItems([ground, art]);
        drawings.set(id, [ground.id, art.id]);
        if (!current()) return;
      }
      const broken = [...casters.values()].filter(entry => entry.broken);
      if (!orphaned.length && !broken.length || await obr.player.getRole() !== "GM") return;
      const { self, gm } = await skillConnections(obr);
      if (!current() || self.connectionId !== gm?.connectionId) return;
      for (const { token, effect } of broken) {
        if (current()) await removeActiveCondition(obr, token.id, effect.instance, current);
      }
      if (current()) await clearEndedConcentration(obr, orphaned, current);
    }).catch(error => {
      if (current()) signature = undefined;
      console.warn("Overhead Chat concentration", error);
    });
  }

  function load(ready) {
    const scene = ++epoch;
    signature = undefined;
    drawings.clear();
    if (ready) void obr.scene.items.getItems().then(items => { if (scene === epoch && signature === undefined) sync(items); }).catch(console.warn);
  }
  obr.scene.items.onChange(sync);
  obr.scene.onReadyChange(load);
  void obr.scene.isReady().then(load).catch(console.warn);
}
