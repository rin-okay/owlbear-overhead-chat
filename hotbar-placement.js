import OBR from "./obr.js";
import { HOTBAR_PLACEMENT_ERROR, HOTBAR_PLACEMENT_OUTLINE, sendHotbarCommand } from "./hotbar.js?v=4.0.8";

const params = new URLSearchParams(location.search);
const preview = document.querySelector("#preview");
const id = params.get("id");
const outlineId = HOTBAR_PLACEMENT_OUTLINE + "/" + id;
const channel = new BroadcastChannel(outlineId);
const width = Number(params.get("width"));
const height = Number(params.get("height"));
preview.style.width = width + "px";
preview.style.height = height + "px";

if (params.has("outline")) {
  document.body.classList.add("outline");
  channel.addEventListener("message", ({ data }) => {
    if (data === "clear") {
      preview.hidden = true;
    } else if (Number.isFinite(data?.left) && Number.isFinite(data?.top)) {
      preview.style.left = data.left + "px";
      preview.style.top = data.top + "px";
      preview.hidden = false;
    }
  });
  channel.postMessage("ready");
} else {
  setupInput();
}
window.addEventListener("pagehide", () => channel.close(), { once: true });

function setupInput() {
  const cancel = document.querySelector("#cancel");
  const origin = { left: Number(params.get("left")), top: Number(params.get("top")) };
  const viewport = { width: Number(params.get("viewportWidth")), height: Number(params.get("viewportHeight")) };
  const travel = { x: Math.max(0, viewport.width - width), y: Math.max(0, viewport.height - height) };
  const clamp = (value, max) => Math.min(max, Math.max(0, value));
  const outlineUrl = new URL(location.href);
  outlineUrl.searchParams.delete("obrref");
  outlineUrl.searchParams.set("outline", "1");
  let drag;
  let drop;
  let ready = false;
  let confirmation;
  let outlineTimeout;

  function showInput() {
    clearTimeout(outlineTimeout);
    ready = true;
    preview.hidden = false;
  }
  channel.addEventListener("message", ({ data }) => {
    if (data === "ready") showInput();
  });

  function pointAt(event) {
    return {
      left: clamp(origin.left + event.clientX - drag.gripX, travel.x),
      top: clamp(origin.top + event.clientY - drag.gripY, travel.y),
    };
  }

  function stopDrag() {
    drag = undefined;
    preview.classList.remove("dragging");
  }

  function close() {
    if (ready && !drop) void sendHotbarCommand(OBR, "cancel-placement", { id }).catch(console.error);
  }

  function placementFailed() {
    clearTimeout(confirmation);
    drop = undefined;
    cancel.disabled = false;
    channel.postMessage("clear");
    void OBR.notification.show("Couldn’t place the bar. Drag again to retry.").catch(console.error);
  }

  OBR.onReady(() => {
    cancel.disabled = false;
    const ownConnection = OBR.player.getConnectionId();
    OBR.broadcast.onMessage(HOTBAR_PLACEMENT_ERROR, async ({ connectionId, data }) => {
      if (drop && data === id && connectionId === await ownConnection) placementFailed();
    });
    outlineTimeout = setTimeout(() => {
      void OBR.modal.close(outlineId).catch(console.error).finally(showInput);
    }, 2500);
    void OBR.modal.open({
      id: outlineId, url: outlineUrl.href, ...viewport, fullScreen: true,
      hidePaper: true, hideBackdrop: true, disablePointerEvents: true,
    }).catch((error) => {
      console.error("Overhead Chat placement outline", error);
      showInput();
    });
  });

  cancel.addEventListener("click", close);
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") close();
  });

  preview.addEventListener("pointerdown", (event) => {
    if (!ready || drop || drag || !event.isPrimary || event.button !== 0 || event.target.closest("button")) return;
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
      if (event.pointerId !== drag?.id) return;
      stopDrag();
      channel.postMessage("clear");
    });
  }

  preview.addEventListener("pointerup", async (event) => {
    if (event.pointerId !== drag?.id) return;
    const point = pointAt(event);
    stopDrag();
    if (point.left === origin.left && point.top === origin.top) {
      channel.postMessage("clear");
      return;
    }

    drop = point;
    cancel.disabled = true;
    channel.postMessage(point);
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
}
