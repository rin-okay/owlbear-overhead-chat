import { markHudInteraction } from "./chat-shortcut.js?v=4.8.15";
import { aimsAtLocation, SKILLS } from "./skills.js?v=4.8.15";

const TTL = 15_000;
const queueKey = obr => JSON.stringify(["chat.overhead.bar-actions.v1", obr.room.id, obr.player.id]);

export function barAlternateCasts(skill) {
  const definition = Object.hasOwn(SKILLS, skill) ? SKILLS[skill] : undefined;
  if (!definition) return [];
  const aim = (Number.isInteger(definition.spellLevel) || definition.custom) && aimsAtLocation(skill);
  const upcast = definition.upcast;
  return [
    ...(aim ? [{ id: "aim", label: "Aim" }] : []),
    ...(upcast ? [{ id: "upcast", label: "Upcast" }] : []),
    ...(aim && upcast ? [{ id: "aim-upcast", label: "Aim and upcast" }] : []),
  ];
}

function pendingBarActions(key) {
  try {
    const items = JSON.parse(sessionStorage.getItem(key));
    if (!Array.isArray(items)) return [];
    const now = Date.now();
    return items.filter(request => request && typeof request.tokenId === "string" &&
      typeof request.actionId === "string" && /^[a-z0-9:-]{1,128}$/i.test(request.actionId) &&
      ["default", "aim", "upcast", "aim-upcast"].includes(request.variant) &&
      Number.isFinite(request.time) && now - request.time >= 0 && now - request.time < TTL);
  } catch { return []; }
}

export async function requestBarAction(obr, tokenId, actionId, variant = "default") {
  markHudInteraction(obr);
  await obr.action.open();
  const key = queueKey(obr);
  const queued = pendingBarActions(key);
  sessionStorage.setItem(key, JSON.stringify([...queued.slice(-15), { tokenId, actionId, variant, time: Date.now() }]));
}

export function listenForBarActions(obr, receive) {
  const key = queueKey(obr);
  function drain() {
    const requests = pendingBarActions(key);
    if (!requests.length) return;
    sessionStorage.removeItem(key);
    for (const request of requests) receive(request);
  }
  window.addEventListener("storage", (event) => {
    if (event.key === key && event.storageArea === sessionStorage && event.newValue) drain();
  });
  drain();
}
