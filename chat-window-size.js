const dimensions = {
  width: { min: 380, max: 600, initial: 380, margin: 24 },
  height: { min: 320, max: 800, initial: 440, margin: 64 },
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

export function setupChatWindowSize(obr, section, key) {
  const controls = Object.fromEntries(axes.map(axis => {
    const input = section.querySelector("#chat-window-" + axis);
    const output = section.querySelector('output[for="' + input.id + '"]');
    const { min, max } = dimensions[axis];
    Object.assign(input, { min, max, step });
    return [axis, { input, output }];
  }));
  const status = section.querySelector("[role=status]");
  let pending = Promise.resolve();
  let applied;

  function showValue(axis) {
    const { input, output } = controls[axis];
    output.value = input.value + " px";
    input.setAttribute("aria-valuetext", output.value);
  }

  function resize(preferred, save = false) {
    pending = pending.then(async () => {
      const [width, height] = await Promise.all([obr.viewport.getWidth(), obr.viewport.getHeight()]);
      const size = fitChatWindowSize(preferred, { width, height });
      if (!applied) {
        const [currentWidth, currentHeight] = await Promise.all([obr.action.getWidth(), obr.action.getHeight()]);
        applied = { width: currentWidth, height: currentHeight };
      }
      if (applied.width !== size.width) {
        await obr.action.setWidth(size.width);
        applied.width = size.width;
      }
      if (applied.height !== size.height) {
        await obr.action.setHeight(size.height);
        applied.height = size.height;
      }
      if (save) {
        try { localStorage.setItem(key, JSON.stringify(preferred)); }
        catch { status.textContent = "Window resized. This browser couldn’t save the preference."; return; }
      }
      status.textContent = size.width < preferred.width || size.height < preferred.height
        ? "Using " + size.width + " × " + size.height + " px to fit the viewport." : "";
    }).catch(error => {
      console.error("Overhead Chat could not resize", error);
      status.textContent = "Couldn’t resize the chat window.";
    });
  }

  function load() {
    let stored;
    try { stored = JSON.parse(localStorage.getItem(key)); } catch {}
    const preferred = normalizeChatWindowSize(stored);
    for (const axis of axes) {
      controls[axis].input.value = preferred[axis];
      showValue(axis);
    }
    resize(preferred);
  }

  for (const axis of axes) {
    controls[axis].input.addEventListener("input", () => showValue(axis));
    controls[axis].input.addEventListener("change", () => {
      const preferred = normalizeChatWindowSize({
        width: controls.width.input.valueAsNumber, height: controls.height.input.valueAsNumber,
      });
      resize(preferred, true);
    });
  }
  window.addEventListener("storage", event => {
    if (event.storageArea === localStorage && (event.key === key || event.key === null)) load();
  });
  load();
}
