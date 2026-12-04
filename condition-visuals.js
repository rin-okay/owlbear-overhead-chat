import { activeConditions, CONDITION_ANIMATION, CONDITION_MARKERS, TOKEN_CONDITIONS } from "./conditions.js?v=4.3.16";

// The artwork is padded. The visible ring occupies about half of the video canvas.
const LOOP_CELLS = 2;
const ORB_LAYOUT = CONDITION_ANIMATION + "/orb-layout";
const ORB_LAYER = "TEXT";
const squareCellSize = ({ type, dpi }) => type === "SQUARE" && Number.isFinite(dpi) && dpi > 0 ? dpi : 0;
const tokenGeometry = token => [token.rotation, token.scale, token.grid, token.image?.width, token.image?.height];
const orbColors = {
  concentrating: "#58b5ff",
  prone: "#ff974f",
  blinded: "#c697ff",
  restrained: "#47cfe1",
  paralyzed: "#709cff",
  unconscious: "#cbd1df",
  incapacitated: "#f68eba",
  reckless: "#88dd76",
  bless: "#f8dc66",
  rage: "#fc626d",
  "sneak-attack": "#55c997",
};

export function conditionOrbColor(id) {
  if (Object.hasOwn(orbColors, id)) return orbColors[id];
  let hash = 2166136261;
  for (const character of id) hash = Math.imul(hash ^ character.codePointAt(0), 16777619);
  const channels = [16, 8, 0].map(shift => Math.round(80 + ((hash >>> shift) & 255) * 0.64).toString(16));
  return "#" + channels.join("");
}
const ASSETS = "https://jb2a-free.s3.eu-west-3.amazonaws.com/";

function appearance(marker) {
  if (marker === "bless") return {
    size: 400, path: "1st_Level/Bless/Bless_01_Regular_Yellow_Loop_400x400.webm",
  };
  const color = CONDITION_MARKERS[marker];
  if (color) return {
    size: 600,
    path: "Generic/Marker/Simple/MarkerSimpleLoop001_001_" + color[0].toUpperCase() + color.slice(1) + "_600x600.webm",
  };
}

export function setupConditionVisuals(obr, buildImage, buildShape) {
  let scene = 0;
  let timer;
  let pending = false;
  let syncing = false;
  let signature;
  let cellSizeRequest;

  async function sync() {
    pending = true;
    if (syncing) return;
    syncing = true;
    try {
      while (pending) {
        pending = false;
        const version = scene;
        if (!await obr.scene.isReady() || version !== scene) continue;
        const [items, markers] = await Promise.all([
          obr.scene.items.getItems(item => item.metadata[TOKEN_CONDITIONS]),
          obr.scene.local.getItems(item => item.metadata[CONDITION_ANIMATION]),
        ]);
        if (version !== scene) continue;
        let cellSize = 0;
        if (buildShape && items.some(item => item.metadata[TOKEN_CONDITIONS]?.active?.length)) {
          const grid = obr.scene.grid;
          cellSizeRequest ??= Promise.all([grid.getType(), grid.getDpi()])
            .then(([type, dpi]) => squareCellSize({ type, dpi })).catch(() => 0);
          cellSize = await cellSizeRequest;
          if (version !== scene) continue;
        }
        const now = Date.now();
        const visuals = new Map();
        let next = Infinity;
        for (const token of items) {
          if (token.type !== "IMAGE" || token.layer !== "CHARACTER") continue;
          const effects = activeConditions(token).filter(effect => {
            if (effect.visualAt > now) {
              next = Math.min(next, effect.visualAt);
              return false;
            }
            return true;
          });
          const geometry = tokenGeometry(token);
          for (const [row, effect] of effects.entries()) {
            const art = appearance(effect.definition.marker);
            if (art && buildImage) visuals.set(effect.instance, { art, token });
            if (buildShape) {
              const color = conditionOrbColor(effect.id);
              const count = effects.length;
              const layout = JSON.stringify([color, row, count, cellSize, geometry]);
              visuals.set(effect.instance + "/orb", { color, row, count, layout, token });
            }
          }
        }
        clearTimeout(timer);
        if (Number.isFinite(next)) timer = setTimeout(() => void sync(), next - now);
        const remove = [];
        for (const item of markers) {
          const marker = item.metadata[CONDITION_ANIMATION];
          if (!marker) continue;
          const visual = visuals.get(marker);
          const matches = visual?.layout ? item.layer === ORB_LAYER && item.metadata[ORB_LAYOUT] === visual.layout
            : visual?.art && item.grid?.dpi === visual.art.size / LOOP_CELLS && item.scale?.x === 1 && item.scale?.y === 1;
          if (matches && visual.token.id === item.attachedTo && item.visible === (visual.token.visible !== false) &&
              item.disableHit === true && item.disableAttachmentBehavior?.includes("SCALE")) visuals.delete(marker);
          else remove.push(item.id);
        }
        if (!visuals.size && !remove.length) continue;
        const boundsByToken = new Map();
        const add = (await Promise.all([...visuals].map(async ([id, { art, color, row, count, layout, token }]) => {
          if (!boundsByToken.has(token.id)) {
            boundsByToken.set(token.id, obr.scene.items.getItemBounds([token.id]).catch(() => null));
          }
          const bounds = await boundsByToken.get(token.id);
          let builder;
          let position;
          if (color) {
            if (![bounds?.min?.x, bounds?.min?.y, bounds?.max?.x, bounds?.max?.y].every(Number.isFinite)) return;
            const width = bounds.max.x - bounds.min.x;
            const height = bounds.max.y - bounds.min.y;
            const diameter = 1.5 * Math.min(14, Math.min(width, height) * 0.1);
            if (diameter <= 0) return;
            let leftEdge = bounds.min.x;
            if (cellSize) {
              const imageColumns = token.image?.width / token.grid?.dpi * Math.abs(token.scale?.x ?? 1);
              const footprint = Number.isFinite(imageColumns) && imageColumns > 0 ? imageColumns : width / cellSize;
              const columns = Math.max(1, Math.round(footprint));
              leftEdge = (bounds.min.x + bounds.max.x - columns * cellSize) / 2;
            }
            position = {
              x: leftEdge + diameter / 2,
              y: (bounds.min.y + bounds.max.y) / 2 + (row - (count - 1) / 2) * diameter * 1.4,
            };
            builder = buildShape().shapeType("CIRCLE").width(diameter).height(diameter)
              .fillColor(color).fillOpacity(1).strokeColor("#000000").strokeOpacity(1).strokeWidth(2.5);
          } else if (art) {
            if (![bounds?.center?.x, bounds?.center?.y].every(Number.isFinite)) return;
            position = bounds.center;
            builder = buildImage({ url: ASSETS + art.path, mime: "video/webm", width: art.size, height: art.size },
              { dpi: art.size / LOOP_CELLS, offset: { x: art.size / 2, y: art.size / 2 } }).scale({ x: 1, y: 1 });
          } else return;
          const built = builder.position(position).layer(color ? ORB_LAYER : "ATTACHMENT")
            .attachedTo(token.id).locked(true).visible(token.visible !== false)
            .metadata({ [CONDITION_ANIMATION]: id, ...(layout ? { [ORB_LAYOUT]: layout } : {}) }).build();
          built.disableHit = true;
          built.disableAttachmentBehavior = ["COPY", "ROTATION", "SCALE"];
          return built;
        }))).filter(Boolean);
        if (version !== scene) continue;
        if (remove.length) await obr.scene.local.deleteItems(remove);
        if (version === scene && add.length) await obr.scene.local.addItems(add);
      }
    } catch (error) {
      console.error("Couldn’t sync buff and debuff animations", error);
    } finally {
      syncing = false;
      if (pending) void sync();
    }
  }

  obr.scene.items.onChange(items => {
    const current = JSON.stringify(items.flatMap(item => {
      if (item.type !== "IMAGE" || item.layer !== "CHARACTER") return [];
      const effects = item.metadata[TOKEN_CONDITIONS]?.active;
      if (!Array.isArray(effects) || !effects.length) return [];
      return [[item.id, item.visible, effects, tokenGeometry(item)]];
    }));
    if (signature !== current) { signature = current; void sync(); }
  });
  obr.scene.grid?.onChange(grid => {
    cellSizeRequest = Promise.resolve(squareCellSize(grid));
    void sync();
  });
  obr.scene.onReadyChange(ready => {
    scene++;
    signature = undefined;
    cellSizeRequest = undefined;
    clearTimeout(timer);
    if (ready) void sync();
  });
  void sync();
}
