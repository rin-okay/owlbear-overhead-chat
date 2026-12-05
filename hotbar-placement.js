import { HOTBAR_PLACEMENT, HOTBAR_PLACEMENT_ERROR, HOTBAR_PLACEMENT_OUTLINE, sendHotbarCommand } from "./hotbar.js?v=4.4.21";

export function setupHotbarPlacement(obr, button, initialFrame, {
  placementChannel = HOTBAR_PLACEMENT, errorChannel = HOTBAR_PLACEMENT_ERROR,
  outlineChannel = HOTBAR_PLACEMENT_OUTLINE, send = (command, data) => sendHotbarCommand(obr, command, data),
  moveLabel = "Move bar",
} = {}) {
  const bar = document.body;
  const ownConnection = obr.player.getConnectionId();
  const clamp = (value, max) => Math.min(max, Math.max(0, value));
  let frame;
  let channel;
  let drag;
  let pending = false;
  let confirmation;

  function arm(next) {
    if (frame) return;
    frame = next;
    channel = new BroadcastChannel(outlineChannel + "/" + frame.id);
    bar.classList.add("placing-bar");
    button.setAttribute("aria-pressed", "true");
    button.title = "Cancel placement";
  }

  function stopDrag() {
    const captured = drag?.id;
    drag = undefined;
    if (captured !== undefined && bar.hasPointerCapture(captured)) bar.releasePointerCapture(captured);
    bar.classList.remove("dragging-bar");
    channel?.postMessage("clear");
  }

  function disarm() {
    clearTimeout(confirmation);
    stopDrag();
    channel?.close();
    channel = undefined;
    frame = undefined;
    pending = false;
    button.disabled = false;
    button.setAttribute("aria-pressed", "false");
    button.title = moveLabel;
    bar.classList.remove("placing-bar");
  }

  function pointAt(event) {
    return {
      left: clamp(frame.left + event.clientX - drag.gripX, frame.travelX),
      top: clamp(frame.top + event.clientY - drag.gripY, frame.travelY),
    };
  }

  function cancel() {
    if (frame && !pending) void send("cancel-placement", { id: frame.id }).catch(console.error);
  }

  function placementFailed() {
    clearTimeout(confirmation);
    pending = false;
    button.disabled = false;
    void obr.notification.show("Couldn’t place the bar. Drag again to retry.").catch(console.error);
  }

  obr.broadcast.onMessage(placementChannel, async ({ connectionId, data }) => {
    if (connectionId !== await ownConnection || typeof data?.id !== "string") return;
    if (data.cancel) {
      if (frame?.id === data.id) disarm();
    } else arm(data);
  });
  obr.broadcast.onMessage(errorChannel, async ({ connectionId, data }) => {
    if (pending && data === frame?.id && connectionId === await ownConnection) placementFailed();
  });
  if (initialFrame) arm(initialFrame);

  button.disabled = false;
  button.addEventListener("click", () => {
    if (frame) cancel();
    else void send("place").catch(console.error);
  });
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && frame) {
      event.preventDefault();
      cancel();
    }
  });

  bar.addEventListener("pointerdown", (event) => {
    if (!frame || pending || drag || !event.isPrimary || event.button !== 0 || event.target.closest("button")) return;
    bar.setPointerCapture(event.pointerId);
    drag = { id: event.pointerId, gripX: event.clientX, gripY: event.clientY };
    bar.classList.add("dragging-bar");
    event.preventDefault();
  });
  bar.addEventListener("pointermove", (event) => {
    if (event.pointerId === drag?.id) channel.postMessage(pointAt(event));
  });
  for (const type of ["pointercancel", "lostpointercapture"]) {
    bar.addEventListener(type, (event) => {
      if (event.pointerId === drag?.id) stopDrag();
    });
  }
  bar.addEventListener("pointerup", async (event) => {
    if (event.pointerId !== drag?.id) return;
    const point = pointAt(event);
    stopDrag();
    if (point.left === frame.left && point.top === frame.top) return;

    pending = true;
    button.disabled = true;
    confirmation = setTimeout(placementFailed, 8000);
    try {
      await send("move", {
        id: frame.id,
        x: frame.travelX ? point.left / frame.travelX : 0,
        y: frame.travelY ? point.top / frame.travelY : 0,
      });
    } catch (error) {
      console.error("Overhead Chat hotbar placement", error);
      placementFailed();
    }
  });
  window.addEventListener("pagehide", disarm, { once: true });
}
