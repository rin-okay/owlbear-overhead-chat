import OBR from "./obr.js";
import { HOTBAR_PLACEMENT_ERROR, HOTBAR_PLACEMENT_OUTLINE, sendHotbarCommand } from "./hotbar.js?v=4.0.9";

const params = new URLSearchParams(location.search);
const preview = document.querySelector("#preview");
const cancel = document.querySelector("#cancel");
const id = params.get("id");
const channel = new BroadcastChannel(HOTBAR_PLACEMENT_OUTLINE + "/" + id);
const origin = { left: Number(params.get("left")), top: Number(params.get("top")) };
const width = Number(params.get("width"));
const height = Number(params.get("height"));
const travel = {
  x: Math.max(0, Number(params.get("viewportWidth")) - width),
  y: Math.max(0, Number(params.get("viewportHeight")) - height),
};
const clamp = (value, max) => Math.min(max, Math.max(0, value));
let drag;
let pending = false;
let ready = false;
let confirmation;

preview.style.width = width + "px";
preview.style.height = height + "px";

function pointAt(event) {
  return {
    left: clamp(origin.left + event.clientX - drag.gripX, travel.x),
    top: clamp(origin.top + event.clientY - drag.gripY, travel.y),
  };
}

function stopDrag() {
  drag = undefined;
  preview.classList.remove("dragging");
  channel.postMessage("clear");
}

function close() {
  if (ready && !pending) void sendHotbarCommand(OBR, "cancel-placement", { id }).catch(console.error);
}

function placementFailed() {
  clearTimeout(confirmation);
  pending = false;
  cancel.disabled = false;
  void OBR.notification.show("Couldn’t place the bar. Drag again to retry.").catch(console.error);
}

OBR.onReady(() => {
  ready = true;
  preview.hidden = false;
  cancel.disabled = false;
  const ownConnection = OBR.player.getConnectionId();
  OBR.broadcast.onMessage(HOTBAR_PLACEMENT_ERROR, async ({ connectionId, data }) => {
    if (pending && data === id && connectionId === await ownConnection) placementFailed();
  });
});

cancel.addEventListener("click", close);
document.addEventListener("keydown", (event) => {
  if (event.key === "Escape") close();
});

preview.addEventListener("pointerdown", (event) => {
  if (!ready || pending || drag || !event.isPrimary || event.button !== 0 || event.target.closest("button")) return;
  preview.setPointerCapture(event.pointerId);
  drag = { id: event.pointerId, gripX: event.clientX, gripY: event.clientY };
  preview.classList.add("dragging");
  event.preventDefault();
});
preview.addEventListener("pointermove", (event) => {
  if (event.pointerId === drag?.id) channel.postMessage(pointAt(event));
});
for (const type of ["pointercancel", "lostpointercapture"]) {
  preview.addEventListener(type, (event) => {
    if (event.pointerId === drag?.id) stopDrag();
  });
}

preview.addEventListener("pointerup", async (event) => {
  if (event.pointerId !== drag?.id) return;
  const point = pointAt(event);
  stopDrag();
  if (point.left === origin.left && point.top === origin.top) return;

  pending = true;
  cancel.disabled = true;
  confirmation = setTimeout(placementFailed, 8000);
  try {
    await sendHotbarCommand(OBR, "move", {
      id,
      x: travel.x ? point.left / travel.x : 0,
      y: travel.y ? point.top / travel.y : 0,
    });
  } catch (error) {
    console.error("Overhead Chat hotbar placement", error);
    placementFailed();
  }
});
window.addEventListener("pagehide", () => {
  channel.postMessage("clear");
  channel.close();
}, { once: true });
