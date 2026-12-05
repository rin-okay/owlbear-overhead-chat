import { restoreHudMoveFocus } from "./chat-shortcut.js?v=4.4.20";
import { openHotbarOutline } from "./hotbar-outline.js?v=4.0.9";
import { DEFAULT_BAR_SLOTS, MAX_HOTBAR_SLOTS, MIN_HOTBAR_SLOTS, savedHotbarSize } from "./hotbar-slot-layout.js?v=4.4.12";

const HOTBAR_ID = "chat.overhead.hotbar.v1";
const HOTBAR_COMMAND = HOTBAR_ID + "/command";
export const HOTBAR_PLACEMENT = HOTBAR_ID + "/placement";
export const HOTBAR_PLACEMENT_ERROR = HOTBAR_PLACEMENT + "/error";
export const HOTBAR_PLACEMENT_OUTLINE = HOTBAR_PLACEMENT + "/outline";
export const HOTBAR_PLACEMENT_FIELDS = ["bottom-placement", "top-placement", "left-placement"];
const VIEWPORT_MARGIN = 8;
const VERTICAL_BAR_CONTROLS = 2 * 26;
const VERTICAL_BAR_INSET = 2 + 2 * 4;
const SLOT_GAP = 3;

function hotbarLength(left, viewport, slots, compact, quickbar = false) {
  const slotSize = left ? (compact ? 36 : 45) : (compact ? 46 : 76);
  const length = slots * slotSize + (left && quickbar ? VERTICAL_BAR_CONTROLS + VERTICAL_BAR_INSET + (slots - 1) * SLOT_GAP : 0);
  return Math.max(1, Math.min(length, viewport - (left ? 32 : 24)));
}

const key = (obr, field) => JSON.stringify([HOTBAR_ID, obr.room.id, obr.player.id, field]);
const positionName = value => value === "top" ? "top" : value === "left" || value === true ? "left" : "bottom";
const placementKey = (obr, position) => key(obr, positionName(position) + "-placement");

export function cleanHotbarPlacement(value) {
  if (value && [value.x, value.y].every(axis => Number.isFinite(axis) && axis >= 0 && axis <= 1)) {
    return { x: value.x, y: value.y };
  }
}

function readPlacement(obr, position) {
  try { return cleanHotbarPlacement(JSON.parse(localStorage.getItem(placementKey(obr, position)))); } catch {}
}

export const hotbarVerticalRange = position => positionName(position) === "left" ? 100 : 30;
const clampValue = (position, value) => Math.min(hotbarVerticalRange(position), Math.max(0, Math.round(value)));
const verticalKey = (obr, position) => key(obr, positionName(position) + "-height");

export function hotbarVerticalPosition(obr, position) {
  try {
    const saved = localStorage.getItem(verticalKey(obr, position));
    if (saved !== null && Number.isFinite(Number(saved))) return clampValue(position, Number(saved));
  } catch {}
  return positionName(position) === "left" ? 50 : 0;
}

export function setHotbarVerticalPosition(obr, position, value) {
  if (!Number.isFinite(value)) return;
  try {
    localStorage.setItem(verticalKey(obr, position), String(clampValue(position, value)));
    localStorage.removeItem(placementKey(obr, position));
  } catch {}
}

const horizontalKey = (obr, position) => key(obr, positionName(position) + "-horizontal");
const clampHorizontal = (value) => Math.min(100, Math.max(0, Math.round(value)));

export function hotbarHorizontalPosition(obr, position) {
  try {
    const saved = localStorage.getItem(horizontalKey(obr, position));
    if (saved !== null && Number.isFinite(Number(saved))) return clampHorizontal(Number(saved));
  } catch {}
  return positionName(position) === "left" ? 0 : 50;
}

export function setHotbarHorizontalPosition(obr, position, value) {
  if (!Number.isFinite(value)) return;
  try {
    localStorage.setItem(horizontalKey(obr, position), String(clampHorizontal(value)));
    localStorage.removeItem(placementKey(obr, position));
  } catch {}
}

function dimensions(left, compact, slots, viewport, quickbar) {
  return {
    width: left ? Math.min(compact ? 62 : 146, viewport.width) : hotbarLength(false, viewport.width, slots, compact),
    height: left ? hotbarLength(true, viewport.height, slots, compact, quickbar) : Math.min(compact ? 42 : 57, viewport.height),
  };
}

function anchorPosition(obr, position, viewport, size) {
  const value = hotbarVerticalPosition(obr, position);
  const horizontal = (viewport.width - size.width) * hotbarHorizontalPosition(obr, position) / 100;
  if (position !== "left") {
    const margin = Math.min(12, Math.max(0, viewport.height - size.height));
    const offset = margin + viewport.height * value / 100;
    const top = position === "top" ? Math.min(viewport.height - size.height, offset)
      : Math.max(size.height, viewport.height - offset);
    return { left: horizontal + size.width / 2, top };
  }
  const available = Math.max(0, viewport.height - size.height);
  const margin = Math.min(VIEWPORT_MARGIN, available / 2);
  return {
    left: horizontal,
    top: Math.round(size.height / 2 + margin + (available - margin * 2) * (100 - value) / 100),
  };
}

export function hotbarOrientation(obr) {
  try {
    return positionName(localStorage.getItem(key(obr, "position")) ?? "left");
  } catch {}
  return "left";
}

export function setHotbarOrientation(obr, value) {
  try { localStorage.setItem(key(obr, "position"), positionName(value)); } catch {}
}

export function hotbarShowsLabels(obr) {
  try { return localStorage.getItem(key(obr, "labels")) !== "off"; } catch { return true; }
}

export function setHotbarLabels(obr, visible) {
  try { localStorage.setItem(key(obr, "labels"), visible ? "on" : "off"); } catch {}
}

export function hotbarMode(obr) {
  try {
    if (sessionStorage.getItem(key(obr, "mode")) === "quickbar") return "quickbar";
  } catch {}
  return "skills";
}

export function sendHotbarCommand(obr, command, movement) {
  return obr.broadcast.sendMessage(HOTBAR_COMMAND, { command, movement }, { destination: "LOCAL" });
}

export function setupHotbar(obr, buildOutline) {
  let openedId;
  let pending = Promise.resolve();
  let openedSlots = DEFAULT_BAR_SLOTS;
  let automaticHotbarSize = DEFAULT_BAR_SLOTS;
  let placement;

  async function geometry(slots = openedSlots) {
    const [width, height] = await Promise.all([obr.viewport.getWidth(), obr.viewport.getHeight()]);
    const viewport = { width: Math.max(1, width), height: Math.max(1, height) };
    const position = hotbarOrientation(obr);
    const compact = !hotbarShowsLabels(obr);
    const size = dimensions(position === "left", compact, slots, viewport, hotbarMode(obr) === "quickbar");
    return { viewport, position, compact, size };
  }

  function preferredSize() {
    return hotbarMode(obr) === "quickbar" ? DEFAULT_BAR_SLOTS : savedHotbarSize(obr) ?? automaticHotbarSize;
  }

  async function open(slots = preferredSize(), id = HOTBAR_ID, placementFrame) {
    const { viewport, position, compact, size } = await geometry(slots);
    const left = position === "left";
    const free = readPlacement(obr, position);
    const url = new URL("./hotbar.html?v=4.4.20", import.meta.url);
    if (position !== "bottom") url.searchParams.set("position", position);
    if (compact) url.searchParams.set("labels", "off");
    if (slots !== DEFAULT_BAR_SLOTS) url.searchParams.set("slots", String(slots));
    if (placementFrame) url.searchParams.set("placement", JSON.stringify(placementFrame));
    await obr.popover.open({
      id, url: url.href, ...size,
      anchorReference: "POSITION",
      anchorPosition: free ? { left: free.x * (viewport.width - size.width), top: free.y * (viewport.height - size.height) }
        : anchorPosition(obr, position, viewport, size),
      anchorOrigin: { horizontal: "LEFT", vertical: "TOP" },
      transformOrigin: free ? { horizontal: "LEFT", vertical: "TOP" } : left ? { horizontal: "LEFT", vertical: "CENTER" } :
        { horizontal: "CENTER", vertical: position === "top" ? "TOP" : "BOTTOM" },
      ...(free && { marginThreshold: 0 }),
      disableClickAway: true, hidePaper: true,
    });
    openedId = id;
    openedSlots = slots;
  }

  async function close() {
    await obr.popover.close(openedId);
    openedId = undefined;
  }

  async function startPlacement() {
    if (placement) return;
    const displaySlots = openedId ? openedSlots : preferredSize();
    const { viewport, position, size } = await geometry(displaySlots);
    const free = readPlacement(obr, position);
    const anchor = anchorPosition(obr, position, viewport, size);
    const distanceX = viewport.width - size.width;
    const distanceY = viewport.height - size.height;
    const left = free ? free.x * distanceX : anchor.left - (position === "left" ? 0 : size.width / 2);
    const top = free ? free.y * distanceY : anchor.top - (position === "top" ? 0 : position === "left" ? size.height / 2 : size.height);
    const id = crypto.randomUUID();
    const frame = { id, left, top, travelX: distanceX, travelY: distanceY };
    const dispose = buildOutline && openHotbarOutline(obr, HOTBAR_PLACEMENT_OUTLINE + "/" + id, size, buildOutline);
    const openedForPlacement = !openedId;
    placement = { id, position, openedForPlacement, dispose };
    try {
      if (openedId) await reportPlacement(frame);
      else await open(displaySlots, HOTBAR_ID, frame);
    } catch (error) {
      clearPlacement();
      throw error;
    }
  }

  function reportPlacement(frame) {
    return obr.broadcast.sendMessage(HOTBAR_PLACEMENT, frame, { destination: "LOCAL" });
  }

  function clearPlacement() {
    placement.dispose?.();
    placement = undefined;
  }

  async function cancelPlacement() {
    const { id, openedForPlacement } = placement;
    clearPlacement();
    if (openedForPlacement) await close();
    else await reportPlacement({ id, cancel: true });
  }

  async function finishPlacement(position, movement) {
    const point = cleanHotbarPlacement(movement);
    if (!point || !placement || movement.id !== placement.id) return;
    if (position !== placement.position) throw new Error("Bar orientation changed during placement");
    const storageKey = placementKey(obr, position);
    const previous = localStorage.getItem(storageKey);
    const originalId = openedId;
    const nextId = HOTBAR_ID + "/" + placement.id;
    localStorage.setItem(storageKey, JSON.stringify(point));
    try {
      await open(openedSlots, nextId);
      await obr.popover.close(originalId);
    } catch (error) {
      if (openedId === nextId) await obr.popover.close(nextId).catch(console.error);
      openedId = originalId;
      if (previous === null) localStorage.removeItem(storageKey);
      else localStorage.setItem(storageKey, previous);
      throw error;
    }
    clearPlacement();
  }

  async function showMode(mode) {
    if (openedId && hotbarOrientation(obr) === "left") await close();
    sessionStorage.setItem(key(obr, "mode"), mode);
    if (!openedId) await open();
  }

  function change(command, movement) {
    const result = pending.then(async () => {
      const position = hotbarOrientation(obr);
      if (command === "place") {
        await startPlacement();
      } else if (command === "cancel-placement" && placement && movement?.id === placement.id) {
        await cancelPlacement();
      } else if (command === "move") {
        await finishPlacement(position, movement);
      } else if (command === "switch" && openedId) {
        if (placement) await cancelPlacement();
        await showMode(hotbarMode(obr) === "quickbar" ? "skills" : "quickbar");
      } else if (command === "rotate" && openedId) {
        if (placement) await cancelPlacement();
        setHotbarOrientation(obr, position === "left" ? "bottom" : "left");
        if (openedId) {
          await close();
          await open();
        }
      } else if (command === "toggle" || command === "mode" || command === "open-quickbar") {
        if (placement) await cancelPlacement();
        const mode = command === "toggle" ? "skills" : "quickbar";
        if (openedId && hotbarMode(obr) === mode) {
          if (command !== "open-quickbar") await close();
        } else {
          await showMode(mode);
        }
      } else if (command === "layout") {
        if (placement) await cancelPlacement();
        if (openedId) {
          await close();
          await open();
        }
      } else if (command === "resize" && !placement && openedId && Number.isInteger(movement?.slots) &&
          movement.slots >= MIN_HOTBAR_SLOTS && movement.slots <= MAX_HOTBAR_SLOTS &&
          (movement.mode === undefined || movement.mode === hotbarMode(obr)) &&
          (movement.position ?? positionName(movement.left)) === position && movement.compact === !hotbarShowsLabels(obr)) {
        const mode = hotbarMode(obr);
        const fixed = savedHotbarSize(obr);
        if (movement.mode && (mode === "quickbar" ? movement.slots !== DEFAULT_BAR_SLOTS : fixed && fixed !== movement.slots)) return;
        if (mode === "skills" && !fixed) automaticHotbarSize = movement.slots;
        if (movement.slots === openedSlots) return;
        if (position === "left" || readPlacement(obr, position) || hotbarHorizontalPosition(obr, position) !== 50) {
          await close();
          await open(movement.slots);
        } else {
          const width = await obr.viewport.getWidth();
          await obr.popover.setWidth(openedId, hotbarLength(false, width, movement.slots, movement.compact));
          openedSlots = movement.slots;
        }
      }
    });
    pending = result.catch(() => {});
    return result;
  }

  const ownConnection = obr.player.getConnectionId();
  obr.broadcast.onMessage(HOTBAR_COMMAND, async ({ connectionId, data }) => {
    try {
      if (connectionId !== await ownConnection) return;
      await change(data?.command, data?.movement);
      if (["rotate", "switch", "move", "cancel-placement"].includes(data?.command)) {
        await restoreHudMoveFocus(obr).catch(console.error);
      }
    } catch (error) {
      console.error("Overhead Chat hotbar", error);
      if (data?.command === "move") {
        await obr.broadcast.sendMessage(HOTBAR_PLACEMENT_ERROR, data.movement?.id, { destination: "LOCAL" }).catch(console.error);
      } else if (data?.command === "place") {
        await obr.notification.show("Couldn’t open bar placement. Try again.").catch(console.error);
      }
    }
  });
  return change;
}
