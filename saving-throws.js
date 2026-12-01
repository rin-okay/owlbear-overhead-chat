import { conditionAdjustment, d20Notation, CONDITION_MODES } from "./conditions.js?v=3.6.4";
import { ABILITIES, abilitySaveModifier, readTokenStats } from "./stats.js?v=3.6.0";

export function savingThrowNotation(token, ability, mode) {
  if (!Object.hasOwn(ABILITIES, ability) || !CONDITION_MODES.includes(mode)) throw Error("Choose a valid saving throw.");
  return d20Notation(abilitySaveModifier(readTokenStats(token), ability), conditionAdjustment(token, "save", ability, mode));
}

export function bindSaveOptions(button, menu, roll, { available = () => true } = {}) {
  const open = event => {
    event.preventDefault();
    event.stopPropagation();
    if (!available()) return;
    for (const option of menu.querySelectorAll("[data-mode]")) {
      option.onclick = () => {
        menu.hidePopover();
        button.focus({ preventScroll: true });
        void roll(option.dataset.mode);
      };
    }
    if (!menu.matches(":popover-open")) menu.showPopover();
    const { left, bottom, top } = button.getBoundingClientRect();
    menu.style.left = Math.max(4, Math.min(left, window.innerWidth - menu.offsetWidth - 4)) + "px";
    menu.style.top = (bottom + menu.offsetHeight + 4 <= window.innerHeight
      ? bottom + 4 : Math.max(4, top - menu.offsetHeight - 4)) + "px";
    menu.firstElementChild.focus({ preventScroll: true });
  };
  button.addEventListener("contextmenu", open);
  button.addEventListener("keydown", event => {
    if (event.key === "ContextMenu" || event.key === "F10" && event.shiftKey || event.key === "ArrowDown") open(event);
  });
}
