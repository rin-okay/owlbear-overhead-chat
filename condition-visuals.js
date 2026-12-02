import { activeConditions, CONDITION_ANIMATION, CONDITION_MARKERS, TOKEN_CONDITIONS } from "./conditions.js?v=3.6.25";

// The artwork is padded. The visible ring occupies about half of the video canvas.
const LOOP_CELLS = 2;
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

export function setupConditionVisuals(obr, buildImage) {
  let scene = 0;
  let timer;
  let pending = false;
  let syncing = false;
  let signature;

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
        const now = Date.now();
        const visuals = new Map();
        let next = Infinity;
        for (const token of items) {
          if (token.type !== "IMAGE" || token.layer !== "CHARACTER") continue;
          for (const effect of activeConditions(token)) {
            const art = appearance(effect.definition.marker);
            if (!art) continue;
            if (effect.visualAt > now) { next = Math.min(next, effect.visualAt); continue; }
            visuals.set(effect.instance, { art, token });
          }
        }
        clearTimeout(timer);
        if (Number.isFinite(next)) timer = setTimeout(() => void sync(), next - now);
        const remove = [];
        for (const item of markers) {
          const marker = item.metadata[CONDITION_ANIMATION];
          if (!marker) continue;
          const visual = visuals.get(marker);
          if (visual?.token.id === item.attachedTo && item.visible === (visual.token.visible !== false) &&
              item.grid?.dpi === visual.art.size / LOOP_CELLS && item.scale?.x === 1 && item.scale?.y === 1 &&
              item.disableAttachmentBehavior?.includes("SCALE")) visuals.delete(marker);
          else remove.push(item.id);
        }
        if (!visuals.size && !remove.length) continue;
        const add = (await Promise.all([...visuals].map(async ([id, { art, token }]) => {
          const bounds = await obr.scene.items.getItemBounds([token.id]).catch(() => null);
          if (![bounds?.center?.x, bounds?.center?.y].every(Number.isFinite)) return;
          const built = buildImage({ url: ASSETS + art.path, mime: "video/webm", width: art.size, height: art.size },
            { dpi: art.size / LOOP_CELLS, offset: { x: art.size / 2, y: art.size / 2 } })
            .position(bounds.center).scale({ x: 1, y: 1 }).layer("ATTACHMENT")
            .attachedTo(token.id).locked(true).disableHit(true).visible(token.visible !== false)
            .metadata({ [CONDITION_ANIMATION]: id }).build();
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
      const active = item.metadata[TOKEN_CONDITIONS]?.active;
      return active?.length ? [[item.id, item.visible, active]] : [];
    }));
    if (signature !== current) { signature = current; void sync(); }
  });
  obr.scene.onReadyChange(ready => {
    scene++;
    signature = undefined;
    clearTimeout(timer);
    if (ready) void sync();
  });
  void sync();
}
