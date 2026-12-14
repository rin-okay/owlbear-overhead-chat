const dimensions = {
  width: { min: 380, max: 600, initial: 400, margin: 24 },
  height: { min: 320, max: 800, initial: 500, margin: 64 },
};
const axes = Object.keys(dimensions);
const step = 10;

export function normalizeChatWindowSize(size) {
  return Object.fromEntries(axes.map(axis => {
    const { min, max, initial } = dimensions[axis];
    const value = size?.[axis];
    const preferred = Number.isFinite(value) ? Math.round(value / step) * step : initial;
    return [axis, Math.max(min, Math.min(max, preferred))];
  }));
}

export function fitChatWindowSize(preferred, viewport) {
  const normalized = normalizeChatWindowSize(preferred);
  return Object.fromEntries(axes.map(axis => {
    const available = viewport?.[axis];
    const limit = Number.isFinite(available) && available > 0
      ? Math.max(1, Math.floor(available - dimensions[axis].margin)) : normalized[axis];
    return [axis, Math.min(normalized[axis], limit)];
  }));
}

const initiativeWidth = 156;

export function setupChatWindowSize(obr, section, key) {
  const controls = Object.fromEntries(axes.map(axis => {
    const input = section.querySelector("#chat-window-" + axis);
    const output = section.querySelector('output[for="' + input.id + '"]');
    const { min, max } = dimensions[axis];
    Object.assign(input, { min, max, step });
    return [axis, { input, output }];
  }));
  const status = section.querySelector("[role=status]");
  const chatDocument = section.ownerDocument;
  let pending = Promise.resolve();
  let applied;
  let preferred;
  let sceneReady = false;
  let sceneRevision = 0;
  let retryTimer;
  let saveFailed = false;

  function showValue(axis) {
    const { input, output } = controls[axis];
    output.value = input.value + " px";
    input.setAttribute("aria-valuetext", output.value);
  }

  function resize(retry = true) {
    clearTimeout(retryTimer);
    if (!sceneReady || !preferred) return;
    const requested = preferred;
    const revision = sceneRevision;
    const sameScene = () => sceneReady && revision === sceneRevision;
    const current = () => sameScene() && requested === preferred;

    pending = pending.then(async () => {
      if (!current()) return;
      const [width, height] = await Promise.all([obr.viewport.getWidth(), obr.viewport.getHeight()]);
      const size = fitChatWindowSize(requested, { width, height });
      if (!current()) return;
      const drawerOpen = chatDocument?.body.hasAttribute("data-initiative-open");
      const attached = drawerOpen && size.width + initiativeWidth <= width - dimensions.width.margin;
      chatDocument?.body.toggleAttribute("data-initiative-docked", attached);
      const targetWidth = size.width + (attached ? initiativeWidth : 0);
      if (!applied) {
        const [currentWidth, currentHeight] = await Promise.all([obr.action.getWidth(), obr.action.getHeight()]);
        if (!sameScene()) return;
        applied = { width: currentWidth, height: currentHeight };
      }
      for (const axis of axes) {
        if (!current()) return;
        const target = axis === "width" ? targetWidth : size.height;
        if (applied[axis] === target) continue;
        if (axis === "width") await obr.action.setWidth(target);
        else await obr.action.setHeight(target);
        if (!sameScene()) return;
        applied[axis] = target;
      }
      if (!current()) return;
      status.textContent = saveFailed ? "Window resized. This browser couldn’t save the preference."
        : size.width < requested.width || size.height < requested.height
          ? "Using " + size.width + " × " + size.height + " px to fit the viewport." : "";
    }).catch(error => {
      if (!current()) return;
      const cause = error?.error ?? error;
      if (cause?.name === "MissingDataError" && cause.message === "No scene found") {
        status.textContent = "Waiting for Owlbear to finish opening the scene.";
        if (retry) retryTimer = setTimeout(() => { if (current()) resize(false); }, 200);
        return;
      }
      console.error("Overhead Chat could not resize", error);
      status.textContent = "Couldn’t resize the chat window.";
    });
  }

  function updateScene(ready) {
    sceneRevision++;
    sceneReady = ready;
    applied = undefined;
    resize();
  }

  function load() {
    let stored;
    try { stored = JSON.parse(localStorage.getItem(key)); } catch {}
    preferred = normalizeChatWindowSize(stored);
    saveFailed = false;
    for (const axis of axes) {
      controls[axis].input.value = preferred[axis];
      showValue(axis);
    }
    resize();
  }

  for (const axis of axes) {
    controls[axis].input.addEventListener("input", () => showValue(axis));
    controls[axis].input.addEventListener("change", () => {
      preferred = normalizeChatWindowSize({
        width: controls.width.input.valueAsNumber, height: controls.height.input.valueAsNumber,
      });
      saveFailed = false;
      try { localStorage.setItem(key, JSON.stringify(preferred)); }
      catch {
        saveFailed = true;
        status.textContent = "This browser couldn’t save the window size.";
      }
      resize();
    });
  }
  window.addEventListener("storage", event => {
    if (event.storageArea === localStorage && (event.key === key || event.key === null)) load();
  });
  chatDocument?.addEventListener("initiative-resize", () => resize());
  obr.scene.onReadyChange(updateScene);
  const initialRevision = sceneRevision;
  void obr.scene.isReady().then(ready => {
    if (sceneRevision === initialRevision) updateScene(ready);
  }).catch(error => {
    if (sceneRevision === initialRevision) console.error("Overhead Chat could not check scene readiness", error);
  });
  load();
}
