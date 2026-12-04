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
    if (["chat", "move", "toggle-move"].includes(request?.mode) &&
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
