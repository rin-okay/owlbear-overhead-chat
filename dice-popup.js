import OBR from "./obr.js";
import { normalizeAppearance } from "./appearance.js?v=3.2.15";
import { BLANK_ROLL_DURATION } from "./monster-rolls.js?v=4.2.18";

const POPOVER_ID = "chat.overhead.dice-tray";
const queue = [];
let active;

export function queueDicePopup(entry, tray, { border, fill, color } = normalizeAppearance()) {
  const payload = tray.hidden ? { hidden: true, duration: BLANK_ROLL_DURATION, totals: tray.totals, diceSizes: tray.diceSizes } : {
    ...tray,
    rolls: entry.parts.filter((part) => typeof part === "object")
      .map(({ notation, total, breakdown }) => ({ notation, total, breakdown })),
  };
  return new Promise(resolve => {
    if (queue.length >= 8) queue.shift().reveal();
    queue.push({
      reveal: resolve,
      payload: {
        ...payload,
        name: entry.name,
        colors: { edge: border, fill, ink: color },
      },
    });
    if (active) playNext(active);
    else openNext();
  });
}

function playNext(popup) {
  if (!popup.ready || popup.current || popup.closing || !queue.length) return;
  const next = queue.shift();
  const id = ++popup.sequence;
  popup.current = next;
  clearTimeout(popup.timer);
  popup.timer = setTimeout(() => closePopup(popup), 8500);
  popup.channel.postMessage({ ...next.payload, id });
}

function openNext() {
  if (active || !queue.length) return;
  const nonce = crypto.randomUUID();
  const channel = new BroadcastChannel(`${POPOVER_ID}:${nonce}`);
  const popup = { channel, id: `${POPOVER_ID}:${nonce}`, sequence: 0 };
  active = popup;

  popup.done = Promise.all([OBR.viewport.getWidth(), OBR.viewport.getHeight()])
    .then(([width, height]) => {
      if (popup.closing) return;
      const url = new URL("./dice-tray.html?v=4.2.18", import.meta.url);
      url.hash = nonce;
      return OBR.popover.open({
        id: popup.id,
        url: url.href,
        width: Math.min(480, Math.max(180, width - 24)),
        height: Math.min(310, Math.max(150, height - 24)),
        anchorReference: "POSITION",
        anchorPosition: { top: height - 12, left: width / 2 },
        anchorOrigin: { vertical: "BOTTOM", horizontal: "CENTER" },
        transformOrigin: { vertical: "BOTTOM", horizontal: "CENTER" },
        disableClickAway: true,
        hidePaper: true,
      });
    }).catch((error) => {
      console.warn("Overhead Chat dice popup couldn’t open", error);
      closePopup(popup);
    });

  popup.timer = setTimeout(() => closePopup(popup), 8500);
  channel.onmessage = ({ data }) => {
    if (popup.closing) return;
    if (data === "ready") {
      popup.ready = true;
      playNext(popup);
    } else if (data?.type === "settled" && data.id === popup.sequence && popup.current) {
      popup.current.reveal();
      popup.current = undefined;
      clearTimeout(popup.timer);
      if (queue.length) playNext(popup);
      else popup.timer = setTimeout(() => closePopup(popup), 1900);
    } else if (data === "close") {
      closePopup(popup);
    }
  };
}

function closePopup(popup) {
  if (popup.closing) return;
  popup.closing = true;
  if (popup.current) popup.current.reveal();
  else if (!popup.ready) queue.shift()?.reveal();
  clearTimeout(popup.timer);
  popup.channel.close();
  void popup.done.then(() => OBR.popover.close(popup.id)).catch(() => {});
  active = undefined;
  openNext();
}

export function resetDicePopups() {
  for (const { reveal } of queue.splice(0)) reveal();
  if (active) closePopup(active);
}
