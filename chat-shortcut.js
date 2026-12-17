const SHORTCUT_TTL = 15_000;

function shortcutKey(obr) {
  return JSON.stringify(["chat.overhead.open-shortcut.v1", obr.room.id, obr.player.id]);
}

export function requestChatShortcut(obr, mode) {
  sessionStorage.setItem(shortcutKey(obr), JSON.stringify({ mode, time: Date.now() }));
}

export function listenForChatShortcut(obr, openChat) {
  const key = shortcutKey(obr);
  function readRequest() {
    let request;
    try {
      const stored = sessionStorage.getItem(key);
      if (!stored) return;
      sessionStorage.removeItem(key);
      request = JSON.parse(stored);
    } catch {
      return;
    }
    if (["chat", "chat-command", "gm-speech", "move", "toggle-move", "resume-move", "talk-next", "talk-prev"].includes(request?.mode) &&
        Date.now() - request.time >= 0 && Date.now() - request.time < SHORTCUT_TTL) openChat(request.mode);
  }
  window.addEventListener("storage", (event) => {
    if (event.key === key && event.storageArea === sessionStorage && event.newValue) readRequest();
  });
  readRequest();
}

function closeFocusKey(obr) {
  return JSON.stringify(["chat.overhead.move-after-close", obr.room.id, obr.player.id]);
}

export function resumeMoveWhenClosed(obr) {
  const key = closeFocusKey(obr);
  window.addEventListener("pagehide", () => {
    try { sessionStorage.setItem(key, crypto.randomUUID()); } catch {}
  }, { once: true });
}

export function listenForMoveAfterClose(obr, focus) {
  const key = closeFocusKey(obr);
  window.addEventListener("storage", event => {
    if (event.key === key && event.storageArea === sessionStorage && event.newValue) {
      void focus("move").catch(console.error);
    }
  });
}

const hudKey = (obr, name) => JSON.stringify(["chat.overhead.hud-focus", obr.room.id, obr.player.id, name]);

export function markHudInteraction(obr) {
  try { sessionStorage.setItem(hudKey(obr, "interaction"), String(Date.now())); } catch {}
}

export function recentHudInteraction(obr) {
  try {
    const age = Date.now() - Number(sessionStorage.getItem(hudKey(obr, "interaction")));
    return age >= 0 && age <= 1200;
  } catch { return false; }
}

export function clearHudInteraction(obr) {
  try { sessionStorage.removeItem(hudKey(obr, "interaction")); } catch {}
}

export function hudMoveActive(obr) {
  try { return sessionStorage.getItem(hudKey(obr, "move-active")) === "1"; }
  catch { return false; }
}

export function setHudMoveActive(obr, active) {
  try {
    const key = hudKey(obr, "move-active");
    if (active) sessionStorage.setItem(key, "1");
    else sessionStorage.removeItem(key);
  } catch {}
}

export async function restoreHudMoveFocus(obr) {
  if (!hudMoveActive(obr)) return;
  await obr.action.open();
  requestChatShortcut(obr, "resume-move");
}
