import { activeConditions, CONDITION_ANIMATION, CONDITION_MARKERS, TOKEN_CONDITIONS } from "./conditions.js?v=3.6.16";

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
            visuals.set(effect.instance, { art, token, marker: effect.definition.marker });
          }
        }
        clearTimeout(timer);
        if (Number.isFinite(next)) timer = setTimeout(() => void sync(), next - now);
        const remove = [];
        for (const item of markers) {
          const marker = item.metadata[CONDITION_ANIMATION];
          if (!marker) continue;
          const visual = visuals.get(marker);
          if (visual?.token.id === item.attachedTo && item.visible === (visual.token.visible !== false)) visuals.delete(marker);
          else remove.push(item.id);
        }
        if (!visuals.size && !remove.length) continue;
        const dpi = await obr.scene.grid.getDpi();
        if (version !== scene) continue;
        if (!Number.isFinite(dpi) || dpi <= 0) continue;
        const add = (await Promise.all([...visuals].map(async ([id, { art, token, marker }]) => {
          const bounds = await obr.scene.items.getItemBounds([token.id]).catch(() => null);
          if (![bounds?.center?.x, bounds?.center?.y].every(Number.isFinite)) return;
          const width = Math.max(bounds.max.x - bounds.min.x, bounds.max.y - bounds.min.y);
          const scale = (Number.isFinite(width) && width > 0 ? width / dpi : 1) * (marker === "bless" ? 0.5 : 1);
          const built = buildImage({ url: ASSETS + art.path, mime: "video/webm", width: art.size, height: art.size },
            { dpi: 200, offset: { x: art.size / 2, y: art.size / 2 } })
            .position(bounds.center).scale({ x: scale, y: scale }).layer("ATTACHMENT")
            .attachedTo(token.id).locked(true).disableHit(true).visible(token.visible !== false)
            .metadata({ [CONDITION_ANIMATION]: id }).build();
          built.disableAttachmentBehavior = ["COPY", "ROTATION"];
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
