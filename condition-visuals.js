import { activeConditions, CONDITION_ANIMATION, CONDITION_MARKERS, CONDITION_TEXT_MARKER, TOKEN_CONDITIONS } from "./conditions.js?v=4.1.16";

// The artwork is padded. The visible ring occupies about half of the video canvas.
const LOOP_CELLS = 2;
const TEXT_LAYOUT = CONDITION_ANIMATION + "/text-layout";
const TEXT_HEIGHT = 16;
const labelGeometry = token => [token.rotation, token.scale, token.grid, token.image?.width, token.image?.height];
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

export function setupConditionVisuals(obr, buildImage, buildLabel) {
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
          let row = 0;
          for (const effect of activeConditions(token)) {
            const textMarker = effect.definition.marker === CONDITION_TEXT_MARKER;
            const art = appearance(effect.definition.marker);
            if (!art && !textMarker) continue;
            if (effect.visualAt > now) { next = Math.min(next, effect.visualAt); continue; }
            if (textMarker) {
              const text = effect.id === "prone" ? "prone" : effect.definition.name;
              const layout = JSON.stringify([text, row, labelGeometry(token)]);
              visuals.set(effect.instance, { text, row: row++, layout, token });
            } else visuals.set(effect.instance, { art, token });
          }
        }
        clearTimeout(timer);
        if (Number.isFinite(next)) timer = setTimeout(() => void sync(), next - now);
        const remove = [];
        for (const item of markers) {
          const marker = item.metadata[CONDITION_ANIMATION];
          if (!marker) continue;
          const visual = visuals.get(marker);
          const matches = visual?.layout ? item.metadata[TEXT_LAYOUT] === visual.layout
            : visual?.art && item.grid?.dpi === visual.art.size / LOOP_CELLS && item.scale?.x === 1 && item.scale?.y === 1;
          if (matches && visual.token.id === item.attachedTo && item.visible === (visual.token.visible !== false) &&
              item.disableAttachmentBehavior?.includes("SCALE")) visuals.delete(marker);
          else remove.push(item.id);
        }
        if (!visuals.size && !remove.length) continue;
        const boundsByToken = new Map();
        const add = (await Promise.all([...visuals].map(async ([id, { art, text, row, layout, token }]) => {
          if (!boundsByToken.has(token.id)) {
            boundsByToken.set(token.id, obr.scene.items.getItemBounds([token.id]).catch(() => null));
          }
          const bounds = await boundsByToken.get(token.id);
          let builder;
          let position;
          if (text && buildLabel) {
            if (![bounds?.max?.x, bounds?.min?.y].every(Number.isFinite)) return;
            position = { x: bounds.max.x, y: bounds.min.y - 7 - row * TEXT_HEIGHT };
            builder = buildLabel().plainText(text).fontSize(12).fontWeight(650).textAlign("RIGHT")
              .padding(0).backgroundOpacity(0).pointerWidth(0).pointerHeight(0)
              .fillColor("#fff1ed").strokeColor("#331419").strokeWidth(1).strokeOpacity(1);
          } else if (art) {
            if (![bounds?.center?.x, bounds?.center?.y].every(Number.isFinite)) return;
            position = bounds.center;
            builder = buildImage({ url: ASSETS + art.path, mime: "video/webm", width: art.size, height: art.size },
              { dpi: art.size / LOOP_CELLS, offset: { x: art.size / 2, y: art.size / 2 } }).scale({ x: 1, y: 1 });
          } else return;
          const built = builder.position(position).layer("ATTACHMENT")
            .attachedTo(token.id).locked(true).visible(token.visible !== false)
            .metadata({ [CONDITION_ANIMATION]: id, ...(layout ? { [TEXT_LAYOUT]: layout } : {}) }).build();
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
      const active = item.metadata[TOKEN_CONDITIONS]?.active;
      if (!active?.length) return [];
      const geometry = active.some(effect => effect.definition?.marker === CONDITION_TEXT_MARKER) ? labelGeometry(item) : undefined;
      return [[item.id, item.visible, active, geometry]];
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
