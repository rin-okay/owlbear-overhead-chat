import { BATTLE } from "./encounter.js?v=4.7.6";
import { cleanHotbarPlacement } from "./hotbar.js?v=4.7.6";
import { openHotbarOutline } from "./hotbar-outline.js?v=4.7.6";

const panel = "chat.overhead.initiative-panel";
const topic = panel + "/command";
export const INITIATIVE_PLACEMENT = {
  placementChannel: panel + "/placement",
  outlineChannel: panel + "/outline",
  errorChannel: panel + "/placement-error",
};
const positionKey = obr => JSON.stringify([panel, obr.room.id, obr.player.id]);
export const sendInitiativeCommand = (obr, command, instance, data) =>
  obr.broadcast.sendMessage(topic, { command, instance, data }, { destination: "LOCAL" });

export function initiativeGeometry(viewport, height, position) {
  const size = {
    width: Math.max(1, Math.min(156, viewport.width)),
    height: Math.max(1, Math.min(height, 250, viewport.height)),
  };
  const travelX = viewport.width - size.width;
  const travelY = viewport.height - size.height;
  return {
    size, travelX, travelY,
    left: position ? travelX * position.x : Math.min(8, travelX),
    top: position ? travelY * position.y : Math.min(72, travelY),
  };
}

export function setupInitiativeWindow(obr, buildOutline) {
  const connection = obr.player.getConnectionId();
  let open, placement, pending = Promise.resolve();
  let height = 110;
  const notify = (channel, data) => obr.broadcast.sendMessage(channel, data, { destination: "LOCAL" });
  const actualId = instance => panel + "/" + instance;

  const run = operation => {
    const result = pending.then(operation);
    pending = result.catch(error => console.warn("Initiative window", error));
    return result;
  };

  async function viewport() {
    const [width, height] = await Promise.all([obr.viewport.getWidth(), obr.viewport.getHeight()]);
    return { width, height };
  }

  function clearPlacement() {
    placement?.dispose();
    placement = undefined;
  }

  async function close() {
    clearPlacement();
    if (!open) return;
    const { instance } = open;
    open = undefined;
    await obr.popover.close(actualId(instance));
  }

  async function show(position) {
    const geometry = initiativeGeometry(await viewport(), height, position);
    const instance = crypto.randomUUID();
    const previous = open;
    const id = actualId(instance);
    const url = new URL("./initiative.html?v=4.7.6", import.meta.url);
    url.searchParams.set("window", instance);
    open = { instance, geometry, position };
    try {
      await obr.popover.open({ id, url: url.href, ...geometry.size, hidePaper: true, disableClickAway: true,
        anchorReference: "POSITION", anchorPosition: { left: geometry.left, top: geometry.top },
        anchorOrigin: { horizontal: "LEFT", vertical: "TOP" }, transformOrigin: { horizontal: "LEFT", vertical: "TOP" },
        marginThreshold: 0 });
    } catch (error) {
      open = previous;
      throw error;
    }
    if (previous) await obr.popover.close(actualId(previous.instance)).catch(console.error);
  }

  async function handle({ command, instance, data }) {
    if (command === "open" || command === "toggle" || command === "close") {
      if (command === "close" || command === "toggle" && open) return close();
      if (open || !await obr.scene.isReady() || !(await obr.scene.getMetadata())[BATTLE]?.active) return;
      let position;
      try { position = cleanHotbarPlacement(JSON.parse(localStorage.getItem(positionKey(obr)))); } catch {}
      return show(position);
    }
    if (!open || instance !== open.instance) return;
    if (command === "closed") { open = undefined; clearPlacement(); return; }
    if (command === "dismiss") return close();
    if (command === "resize" && !placement && Number.isFinite(data)) {
      height = Math.max(32, Math.min(250, Math.ceil(data)));
      const area = await viewport();
      const size = initiativeGeometry(area, height, open.position).size;
      size.height = Math.max(1, Math.min(size.height, area.height - open.geometry.top));
      if (size.height !== open.geometry.size.height) {
        await obr.popover.setHeight(actualId(instance), size.height);
        open.geometry.size.height = size.height;
        open.geometry.travelY = area.height - size.height;
      }
      return;
    }
    if (command === "place" && !placement) {
      const { size, ...frame } = open.geometry;
      frame.id = crypto.randomUUID();
      placement = { id: frame.id, dispose: openHotbarOutline(obr, INITIATIVE_PLACEMENT.outlineChannel + "/" + frame.id, size, buildOutline) };
      try { await notify(INITIATIVE_PLACEMENT.placementChannel, frame); }
      catch (error) { clearPlacement(); throw error; }
    } else if (placement && data?.id === placement.id) {
      if (command === "cancel-placement") {
        clearPlacement();
        await notify(INITIATIVE_PLACEMENT.placementChannel, { id: data.id, cancel: true });
      } else if (command === "move") {
        const position = cleanHotbarPlacement(data);
        if (!position) return;
        try { await show(position); }
        catch (error) {
          await notify(INITIATIVE_PLACEMENT.errorChannel, data.id);
          throw error;
        }
        clearPlacement();
        localStorage.setItem(positionKey(obr), JSON.stringify(position));
      }
    }
  }

  obr.broadcast.onMessage(topic, async ({ connectionId, data }) => {
    if (connectionId === await connection && data) await run(() => handle(data)).catch(console.error);
  });
  let combatActive = false;
  obr.scene.onReadyChange(ready => {
    if (!ready) {
      combatActive = false;
      void run(close).catch(console.error);
    }
  });
  obr.scene.onMetadataChange(metadata => {
    const wasActive = combatActive;
    combatActive = Boolean(metadata[BATTLE]?.active);
    if (!combatActive && open) void run(close).catch(console.error);
    else if (combatActive && !wasActive) void run(() => handle({ command: "open" })).catch(console.error);
  });
  // An already-running encounter opens when the chat action is opened.
  void obr.scene.isReady().then(async ready => {
    if (ready) combatActive ||= Boolean((await obr.scene.getMetadata())[BATTLE]?.active);
  }).catch(console.error);
}
