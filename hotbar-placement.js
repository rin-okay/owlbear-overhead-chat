import OBR from "./obr.js";
import { HOTBAR_PLACEMENT, sendHotbarCommand } from "./hotbar.js?v=4.0.6";

const params = new URLSearchParams(location.search);
const preview = document.querySelector("#preview");
const cancel = document.querySelector("#cancel");
const status = document.querySelector("#placement-status");
const width = Number(params.get("width"));
const height = Number(params.get("height"));
const start = { x: Number(params.get("x")), y: Number(params.get("y")) };
let drag;
let ready = false;
let committing = false;

document.body.dataset.position = params.get("position");

const clamp = (value, max) => Math.min(max, Math.max(0, value));

function bounds() {
  return { x: Math.max(0, innerWidth - width), y: Math.max(0, innerHeight - height) };
}

function show(left, top) {
  preview.style.left = left + "px";
  preview.style.top = top + "px";
}

function resetPreview() {
  const limit = bounds();
  show(clamp(start.x * limit.x, limit.x), clamp(start.y * limit.y, limit.y));
}

function pointAt(event) {
  const limit = bounds();
  return {
    left: clamp(event.clientX - drag.gripX, limit.x),
    top: clamp(event.clientY - drag.gripY, limit.y),
  };
}

function stopDrag() {
  drag = undefined;
  preview.classList.remove("dragging");
}

function close() {
  if (!ready || committing) return;
  void OBR.modal.close(HOTBAR_PLACEMENT).catch(console.error);
}

preview.style.width = width + "px";
preview.style.height = height + "px";
resetPreview();
OBR.onReady(() => {
  ready = true;
  cancel.disabled = false;
  cancel.focus({ preventScroll: true });
});

cancel.addEventListener("click", close);
document.addEventListener("keydown", (event) => {
  if (event.key === "Escape") close();
});
window.addEventListener("resize", () => {
  if (!drag && !committing) resetPreview();
});

preview.addEventListener("pointerdown", (event) => {
  if (!ready || committing || drag || !event.isPrimary || event.button !== 0) return;
  const { left, top } = preview.getBoundingClientRect();
  preview.setPointerCapture(event.pointerId);
  drag = { id: event.pointerId, left, top, gripX: event.clientX - left, gripY: event.clientY - top };
  preview.classList.add("dragging");
  event.preventDefault();
});
preview.addEventListener("pointermove", (event) => {
  if (event.pointerId !== drag?.id) return;
  const { left, top } = pointAt(event);
  show(left, top);
});
for (const type of ["pointercancel", "lostpointercapture"]) {
  preview.addEventListener(type, (event) => {
    if (event.pointerId !== drag?.id) return;
    stopDrag();
    resetPreview();
  });
}
preview.addEventListener("pointerup", async (event) => {
  if (event.pointerId !== drag?.id) return;
  const { left, top } = pointAt(event);
  const moved = left !== drag.left || top !== drag.top;
  stopDrag();
  if (!moved) return;

  const limit = bounds();
  show(left, top);
  committing = true;
  cancel.disabled = true;
  try {
    await sendHotbarCommand(OBR, "move", {
      id: params.get("id"),
      x: limit.x ? left / limit.x : start.x,
      y: limit.y ? top / limit.y : start.y,
    });
  } catch (error) {
    console.error("Overhead Chat hotbar placement", error);
    committing = false;
    cancel.disabled = false;
    status.textContent = "Couldn’t place the bar. Drag it again to retry.";
  }
});
