export const GENERIC_EDITOR = "chat.overhead.generic-actions";
export const GENERIC_PANEL = "chat.overhead.generic-action-buttons";
const PANEL_STATE_CHANGED = GENERIC_PANEL + "/state";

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

async function openGenericWindow(obr, id, url, options) {
  const previous = windowInstance(obr, id);
  const instance = crypto.randomUUID();
  url.searchParams.set("window", instance);
  setWindowInstance(obr, id, instance);
  try { return await windowApi(obr, id).open({ id, url: url.href, ...options }); }
  catch (error) {
    if (windowInstance(obr, id) === instance) setWindowInstance(obr, id, previous);
    throw error;
  }
}

export async function closeGenericActionWindow(obr, id) {
  const instance = windowInstance(obr, id);
  await windowApi(obr, id).close(id);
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

export async function openGenericActionEditor(obr, tokenId, actionId, { fromTokenMenu = false } = {}) {
  const url = new URL("./generic-actions.html?v=4.3.19", import.meta.url);
  url.searchParams.set("token", tokenId);
  if (actionId) url.searchParams.set("action", actionId);
  if (fromTokenMenu) url.searchParams.set("target", "token");
  const [width, height] = await Promise.all([obr.viewport.getWidth(), obr.viewport.getHeight()]);
  return openGenericWindow(obr, GENERIC_EDITOR, url, {
    width: Math.min(940, width), height: Math.min(740, height), hidePaper: true,
    fullScreen: width < 620 || height < 500,
  });
}

export async function openGenericActionPanel(obr) {
  const [width, height] = await Promise.all([obr.viewport.getWidth(), obr.viewport.getHeight()]);
  const url = new URL("./generic-buttons.html?v=4.3.19", import.meta.url);
  return openGenericWindow(obr, GENERIC_PANEL, url, {
    width: Math.max(1, Math.min(322, width - 24)),
    height: Math.max(1, Math.min(390, height - 24)),
    anchorPosition: { left: 12, top: height / 2 },
    anchorReference: "POSITION",
    anchorOrigin: { horizontal: "LEFT", vertical: "TOP" },
    transformOrigin: { horizontal: "LEFT", vertical: "CENTER" },
    disableClickAway: true,
  });
}
