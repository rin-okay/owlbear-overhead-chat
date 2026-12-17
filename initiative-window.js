import { markHudInteraction, requestChatShortcut, restoreHudMoveFocus } from "./chat-shortcut.js?v=4.9.11";
import { BATTLE } from "./encounter.js?v=4.9.11";
import { cleanHotbarPlacement } from "./hotbar.js?v=4.9.11";
import { openHotbarOutline } from "./hotbar-outline.js?v=4.9.11";

const panel = "chat.overhead.initiative-panel";
const topic = panel + "/command";
const listWidth = 230;
const maxListHeight = 320;
const editorSize = { width: 340, height: 390 };
export const INITIATIVE_PLACEMENT = {
  placementChannel: panel + "/placement",
  outlineChannel: panel + "/outline",
  errorChannel: panel + "/placement-error",
};
const positionKey = obr => JSON.stringify([panel, obr.room.id, obr.player.id]);
export const talkListKey = obr => JSON.stringify([panel, obr.room.id, obr.player.id, "talk-list-open"]);
export function talkListOpen(obr) {
  try { return sessionStorage.getItem(talkListKey(obr)) === "1"; }
  catch { return false; }
}
export const talkSpeakerKey = obr => JSON.stringify([panel, obr.room.id, obr.player.id, "talk-speaker"]);
export const sendInitiativeCommand = (obr, command, instance, data) =>
  obr.broadcast.sendMessage(topic, { command, instance, data }, { destination: "LOCAL" });

export function initiativeGeometry(viewport, height, position) {
  const size = {
    width: Math.max(1, Math.min(listWidth, viewport.width)),
    height: Math.max(1, Math.min(height, maxListHeight, viewport.height)),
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
  let height = 146;
  const setTalkListOpen = active => {
    try {
      if (active) sessionStorage.setItem(talkListKey(obr), "1");
      else sessionStorage.removeItem(talkListKey(obr));
    } catch {}
  };
  setTalkListOpen(false);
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
    setTalkListOpen(false);
    await obr.popover.close(actualId(instance));
  }

  async function show(position, placementFrame, fixedGeometry, talkList = false) {
    const geometry = fixedGeometry ?? initiativeGeometry(await viewport(), height, position);
    const instance = crypto.randomUUID();
    const previous = open;
    const id = actualId(instance);
    const url = new URL("./initiative.html?v=4.9.11", import.meta.url);
    url.searchParams.set("window", instance);
    if (talkList) url.searchParams.set("talklist", "1");
    if (placementFrame) url.searchParams.set("placement", JSON.stringify(placementFrame));
    markHudInteraction(obr);
    open = { instance, geometry, position, editing: false, talkList };
    try {
      await obr.popover.open({ id, url: url.href, ...geometry.size, hidePaper: true, disableClickAway: true,
        anchorReference: "POSITION", anchorPosition: { left: geometry.left, top: geometry.top },
        anchorOrigin: { horizontal: "LEFT", vertical: "TOP" }, transformOrigin: { horizontal: "LEFT", vertical: "TOP" },
        marginThreshold: 0 });
    } catch (error) {
      open = previous;
      throw error;
    }
    setTalkListOpen(talkList);
    if (previous) await obr.popover.close(actualId(previous.instance)).catch(console.error);
  }

  async function handle({ command, instance, data }) {
    if (["open", "toggle", "close", "talklist"].includes(command)) {
      if (command === "close" || command === "toggle" && open && !open.talkList) return close();
      const talkList = command === "talklist";
      if (talkList && await obr.player.getRole() !== "GM") return;
      if (open?.talkList === talkList || !await obr.scene.isReady() || !talkList && !(await obr.scene.getMetadata())[BATTLE]?.active) return;
      let position;
      try { position = cleanHotbarPlacement(JSON.parse(localStorage.getItem(positionKey(obr)))); } catch {}
      clearPlacement();
      await show(position, undefined, undefined, talkList);
      if (talkList) {
        await obr.action.open();
        requestChatShortcut(obr, "chat");
      }
      return;
    }
    if (!open || instance !== open.instance) return;
    if (["move-token", "talk-next", "talk-prev"].includes(command) && open.talkList && await obr.player.getRole() === "GM") {
      await obr.action.open();
      requestChatShortcut(obr, command === "move-token" ? "move" : command);
      return;
    }
    if (command === "closed") { open = undefined; setTalkListOpen(false); clearPlacement(); return; }
    if (command === "dismiss") {
      const { talkList } = open;
      await close();
      return talkList ? undefined : restoreHudMoveFocus(obr);
    }
    if (command === "edit" && !placement && typeof data === "boolean" && data !== open.editing) {
      const area = await viewport();
      const size = data ? {
        width: Math.min(editorSize.width, area.width),
        height: Math.min(editorSize.height, area.height),
      } : open.geometry.size;
      await obr.popover.setWidth(actualId(instance), size.width);
      await obr.popover.setHeight(actualId(instance), size.height);
      open.editing = data;
      return;
    }
    if (command === "resize" && !placement && !open.editing && Number.isFinite(data)) {
      height = Math.max(60, Math.min(maxListHeight, Math.ceil(data)));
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
    if (command === "place" && !placement && !open.editing && !open.talkList) {
      const { size, ...frame } = open.geometry;
      frame.id = crypto.randomUUID();
      placement = { id: frame.id, dispose: openHotbarOutline(obr, INITIATIVE_PLACEMENT.outlineChannel + "/" + frame.id, size, buildOutline) };
      // Bootstrap the frame with its drag coordinates as Quickbar does when opened for placement.
      try { await show(open.position, frame, open.geometry); }
      catch (error) { clearPlacement(); throw error; }
    } else if (placement && data?.id === placement.id) {
      if (command === "cancel-placement") {
        await show(open.position, undefined, open.geometry);
        clearPlacement();
        await restoreHudMoveFocus(obr);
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
        await restoreHudMoveFocus(obr);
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
    if (!combatActive && open && !open.talkList) void run(close).catch(console.error);
    else if (combatActive && !wasActive) void run(() => handle({ command: "open" })).catch(console.error);
  });
  obr.player.onChange?.(player => {
    if (player.role !== "GM" && open?.talkList) void run(() => { if (open?.talkList) return close(); }).catch(console.error);
  });
  // An already-running encounter opens when the chat action is opened.
  void obr.scene.isReady().then(async ready => {
    if (ready) combatActive ||= Boolean((await obr.scene.getMetadata())[BATTLE]?.active);
  }).catch(console.error);
}
