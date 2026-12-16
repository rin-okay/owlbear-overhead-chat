import { restoreHudMoveFocus } from "./chat-shortcut.js?v=4.8.32";
import { openHotbarOutline } from "./hotbar-outline.js?v=4.8.32";
import { cleanHotbarPlacement } from "./hotbar.js?v=4.8.32";

export const GENERIC_EDITOR = "chat.overhead.generic-actions";
export const GENERIC_PANEL = "chat.overhead.generic-action-buttons";
const PANEL_STATE_CHANGED = GENERIC_PANEL + "/state";
const PANEL_COMMAND = GENERIC_PANEL + "/command";
export const ACTION_PANEL_PLACEMENT = {
  placementChannel: GENERIC_PANEL + "/placement",
  errorChannel: GENERIC_PANEL + "/placement/error",
  outlineChannel: GENERIC_PANEL + "/placement/outline",
};

const windowKey = (obr, id) => JSON.stringify([id, obr.room?.id, obr.player?.id, "open"]);

function windowInstance(obr, id) {
  try { return sessionStorage.getItem(windowKey(obr, id)); }
  catch { return null; }
}

function setWindowInstance(obr, id, instance) {
  try {
    const key = windowKey(obr, id);
    if (instance) sessionStorage.setItem(key, instance);
    else sessionStorage.removeItem(key);
  } catch {}
  if (id === GENERIC_PANEL) globalThis.window?.dispatchEvent?.(new Event(PANEL_STATE_CHANGED));
}

function forgetWindow(obr, id, instance) {
  if (windowInstance(obr, id) === instance) setWindowInstance(obr, id, null);
}

export function resetGenericActionWindows(obr) {
  for (const id of [GENERIC_EDITOR, GENERIC_PANEL]) setWindowInstance(obr, id, null);
}

export function watchGenericActionWindow(obr, id, instance) {
  if (instance) window.addEventListener("pagehide", () => forgetWindow(obr, id, instance), { once: true });
}

function windowApi(obr, id) {
  return id === GENERIC_EDITOR ? obr.modal : obr.popover;
}

const popupId = (id, instance) => instance?.startsWith("moved-") ? id + "/" + instance : id;

async function openGenericWindow(obr, id, url, options, replace = false) {
  const previous = windowInstance(obr, id);
  const instance = (replace ? "moved-" : "") + crypto.randomUUID();
  url.searchParams.set("window", instance);
  setWindowInstance(obr, id, instance);
  try { return await windowApi(obr, id).open({ id: popupId(id, instance), url: url.href, ...options }); }
  catch (error) {
    if (windowInstance(obr, id) === instance) setWindowInstance(obr, id, previous);
    throw error;
  }
}

export async function closeGenericActionWindow(obr, id, instance = windowInstance(obr, id)) {
  await windowApi(obr, id).close(popupId(id, instance));
  forgetWindow(obr, id, instance);
}

export function observeGenericActionPanel(obr, onChange) {
  const key = windowKey(obr, GENERIC_PANEL);
  const refresh = () => onChange(Boolean(windowInstance(obr, GENERIC_PANEL)));
  window.addEventListener(PANEL_STATE_CHANGED, refresh);
  window.addEventListener("storage", event => {
    if (event.storageArea === sessionStorage && (event.key === key || event.key === null)) refresh();
  });
  refresh();
}

export function toggleGenericActionPanel(obr, open = () => openGenericActionPanel(obr)) {
  return windowInstance(obr, GENERIC_PANEL) ? closeGenericActionWindow(obr, GENERIC_PANEL) : open();
}

export async function toggleGenericActions(obr, tokenId, avatar) {
  const open = [GENERIC_EDITOR, GENERIC_PANEL].filter(id => windowInstance(obr, id));
  if (open.length) {
    await Promise.all(open.map(id => closeGenericActionWindow(obr, id)));
    return;
  }
  return avatar ? openGenericActionPanel(obr) : openGenericActionEditor(obr, tokenId, undefined, { fromTokenMenu: true });
}

export async function openGenericActionEditor(obr, tokenId, actionId, { fromTokenMenu = false, resumeMove = false } = {}) {
  const url = new URL("./generic-actions.html?v=4.8.32", import.meta.url);
  url.searchParams.set("token", tokenId);
  if (actionId) url.searchParams.set("action", actionId);
  if (fromTokenMenu) url.searchParams.set("target", "token");
  if (resumeMove) url.searchParams.set("move", "1");
  const [width, height] = await Promise.all([obr.viewport.getWidth(), obr.viewport.getHeight()]);
  return openGenericWindow(obr, GENERIC_EDITOR, url, {
    width: Math.min(940, width), height: Math.min(740, height), hidePaper: true,
    fullScreen: width < 620 || height < 500,
  });
}

const panelPreferenceKey = (obr, name) => JSON.stringify([GENERIC_PANEL, obr.room?.id, obr.player?.id, name]);

function panelPreference(obr, name) {
  try { return JSON.parse(localStorage.getItem(panelPreferenceKey(obr, name))); } catch {}
}

function savePanelPreference(obr, name, value) {
  try { localStorage.setItem(panelPreferenceKey(obr, name), JSON.stringify(value)); } catch {}
}

const wideActionPanel = obr => panelPreference(obr, "wide") === true;
const positionKey = wide => wide ? "wide-position" : "position";
const savedPosition = (obr, wide) => cleanHotbarPlacement(panelPreference(obr, positionKey(wide)));

async function panelGeometry(obr, wide, position = savedPosition(obr, wide)) {
  const [width, height] = await Promise.all([obr.viewport.getWidth(), obr.viewport.getHeight()]);
  const size = {
    width: Math.max(1, Math.min(wide ? 966 : 322, width - 24)),
    height: Math.max(1, Math.min(wide ? 124 : 390, height - 24)),
  };
  const travelX = Math.max(0, width - size.width);
  const travelY = Math.max(0, height - size.height);
  return {
    size, travelX, travelY,
    left: position ? position.x * travelX : Math.min(12, travelX),
    top: position ? position.y * travelY : travelY / 2,
  };
}

async function openPanelAt(obr, wide, geometry, replace = false) {
  const url = new URL("./generic-buttons.html?v=4.8.32", import.meta.url);
  if (wide) url.searchParams.set("wide", "1");
  return openGenericWindow(obr, GENERIC_PANEL, url, {
    ...geometry.size,
    anchorPosition: { left: geometry.left, top: geometry.top },
    anchorReference: "POSITION",
    anchorOrigin: { horizontal: "LEFT", vertical: "TOP" },
    transformOrigin: { horizontal: "LEFT", vertical: "TOP" },
    marginThreshold: 0,
    disableClickAway: true, hidePaper: true,
  }, replace);
}

export async function openGenericActionPanel(obr) {
  if (windowInstance(obr, GENERIC_PANEL)) return;
  const wide = wideActionPanel(obr);
  const geometry = await panelGeometry(obr, wide);
  if (!windowInstance(obr, GENERIC_PANEL)) return openPanelAt(obr, wide, geometry);
}

export function sendActionPanelCommand(obr, instance, command, movement) {
  return obr.broadcast.sendMessage(PANEL_COMMAND, { instance, command, movement }, { destination: "LOCAL" });
}

export function setupActionPanelPlacement(obr, buildOutline) {
  const ownConnection = obr.player.getConnectionId();
  const { placementChannel, errorChannel, outlineChannel } = ACTION_PANEL_PLACEMENT;
  let pending = Promise.resolve();
  let placement;

  function clearPlacement() {
    const previous = placement;
    placement = undefined;
    previous?.dispose?.();
    return previous;
  }

  observeGenericActionPanel(obr, open => { if (!open) clearPlacement(); });

  const report = data => obr.broadcast.sendMessage(placementChannel, data, { destination: "LOCAL" });

  async function replacePanel(instance, wide, position) {
    const geometry = await panelGeometry(obr, wide, position);
    if (windowInstance(obr, GENERIC_PANEL) !== instance) return false;
    await openPanelAt(obr, wide, geometry, true);
    const replacement = windowInstance(obr, GENERIC_PANEL);
    try {
      await obr.popover.close(popupId(GENERIC_PANEL, instance));
    } catch (error) {
      if (windowInstance(obr, GENERIC_PANEL) === replacement && replacement) {
        setWindowInstance(obr, GENERIC_PANEL, instance);
        await obr.popover.close(popupId(GENERIC_PANEL, replacement)).catch(console.error);
      }
      throw error;
    }
    return Boolean(replacement && windowInstance(obr, GENERIC_PANEL) === replacement);
  }

  async function change({ instance, command, movement }) {
    if (typeof instance !== "string" || instance !== windowInstance(obr, GENERIC_PANEL)) return;
    const wide = wideActionPanel(obr);
    if (command === "place" && !placement) {
      const { size, ...frame } = await panelGeometry(obr, wide);
      if (instance !== windowInstance(obr, GENERIC_PANEL)) return;
      frame.id = crypto.randomUUID();
      placement = { id: frame.id, dispose: buildOutline && openHotbarOutline(obr, outlineChannel + "/" + frame.id, size, buildOutline) };
      try { await report(frame); }
      catch (error) { clearPlacement(); throw error; }
    } else if (command === "cancel-placement" && placement && movement?.id === placement.id) {
      const { id } = clearPlacement();
      await report({ id, cancel: true });
    } else if (command === "move" && placement && movement?.id === placement.id) {
      const position = cleanHotbarPlacement(movement);
      if (position && await replacePanel(instance, wide, position)) {
        savePanelPreference(obr, positionKey(wide), position);
        clearPlacement();
      }
    } else if (command === "rotate") {
      if (placement) await report({ id: clearPlacement().id, cancel: true });
      if (await replacePanel(instance, !wide)) savePanelPreference(obr, "wide", !wide);
    }
  }

  obr.broadcast.onMessage(PANEL_COMMAND, async ({ data, connectionId }) => {
    if (!data || connectionId !== await ownConnection) return;
    const next = pending.then(() => change(data));
    pending = next.catch(() => {});
    try {
      await next;
      if (["rotate", "move", "cancel-placement"].includes(data.command)) {
        await restoreHudMoveFocus(obr).catch(console.error);
      }
    } catch (error) {
      console.error("Overhead Chat action panel", error);
      if (data.command === "move") {
        await obr.broadcast.sendMessage(errorChannel, data.movement?.id, { destination: "LOCAL" }).catch(console.error);
      } else {
        await obr.notification.show("Couldn’t " + (data.command === "rotate" ? "rotate" : "move") + " the action panel.").catch(console.error);
      }
    }
  });
}
