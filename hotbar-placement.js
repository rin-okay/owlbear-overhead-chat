import OBR from "./obr.js";
import { HOTBAR_PLACEMENT_ERROR, HOTBAR_PLACEMENT_OUTLINE, sendHotbarCommand } from "./hotbar.js?v=4.0.7";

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
    if (Number.isFinite(data?.left) && Number.isFinite(data?.top)) {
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
  outlineUrl.searchParams.set("outline", "1");
  let outline;
  let outlineClosing = Promise.resolve();
  let drag;
  let drop;
  let ready = false;
  let confirmation;

  function showOutline() {
    const point = drag?.point ?? drop;
    if (point) channel.postMessage(point);
  }
  channel.addEventListener("message", ({ data }) => {
    if (data === "ready") showOutline();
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

  function closeOutline() {
    if (!outline) return;
    const opening = outline;
    outline = undefined;
    outlineClosing = opening.then(() => OBR.modal.close(outlineId)).catch(console.error);
  }

  function close() {
    if (ready && !drop) void sendHotbarCommand(OBR, "cancel-placement", { id }).catch(console.error);
  }

  function placementFailed() {
    clearTimeout(confirmation);
    drop = undefined;
    cancel.disabled = false;
    closeOutline();
    void OBR.notification.show("Couldn’t place the bar. Drag again to retry.").catch(console.error);
  }

  OBR.onReady(() => {
    ready = true;
    cancel.disabled = false;
    const ownConnection = OBR.player.getConnectionId();
    OBR.broadcast.onMessage(HOTBAR_PLACEMENT_ERROR, async ({ connectionId, data }) => {
      if (drop && data === id && connectionId === await ownConnection) placementFailed();
    });
  });

  preview.hidden = false;
  cancel.addEventListener("click", close);
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") close();
  });

  preview.addEventListener("pointerdown", (event) => {
    if (!ready || drop || drag || !event.isPrimary || event.button !== 0 || event.target.closest("button")) return;
    preview.setPointerCapture(event.pointerId);
    drag = { id: event.pointerId, gripX: event.clientX, gripY: event.clientY, point: origin };
    preview.classList.add("dragging");
    event.preventDefault();
  });

  function draw(event) {
    drag.point = pointAt(event);
    if (!outline) {
      const opening = outlineClosing.then(() => {
        if (!drag && !drop) return;
        return OBR.modal.open({
          id: outlineId, url: outlineUrl.href, ...viewport, fullScreen: true,
          hidePaper: true, hideBackdrop: true, disablePointerEvents: true,
        });
      });
      outline = opening;
      void opening.catch((error) => {
        console.error("Overhead Chat placement outline", error);
        if (outline !== opening || drop) return;
        stopDrag();
        placementFailed();
      });
    }
    showOutline();
  }

  preview.addEventListener("pointermove", (event) => {
    if (event.pointerId === drag?.id) draw(event);
  });

  for (const type of ["pointercancel", "lostpointercapture"]) {
    preview.addEventListener(type, (event) => {
      if (event.pointerId !== drag?.id) return;
      stopDrag();
      closeOutline();
    });
  }

  preview.addEventListener("pointerup", async (event) => {
    if (event.pointerId !== drag?.id) return;
    const point = pointAt(event);
    stopDrag();
    if (point.left === origin.left && point.top === origin.top) {
      closeOutline();
      return;
    }

    drop = point;
    cancel.disabled = true;
    showOutline();
    confirmation = setTimeout(placementFailed, 8000);
    try {
      await outline?.catch(() => {});
      if (!drop) return;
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
