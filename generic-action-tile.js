import { genericActionLines, genericActionTooltip } from "./generic-actions.js?v=4.3.12";

export function genericActionTile(action, onClick) {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "generic-tile";
  const [heading, detail] = genericActionLines(action);
  const name = document.createElement("strong");
  name.textContent = heading;
  const roll = document.createElement("span");
  roll.className = "generic-tile-roll";
  roll.textContent = detail;
  button.append(name, roll);
  button.title = genericActionTooltip(action);
  button.addEventListener("click", onClick);
  return button;
}

export function setupGenericActionGrid({ list, status, menu, onCast, onEdit }) {
  const edit = menu.querySelector("button");
  let previous;

  function showEdit(event, tile, tokenId, actionId) {
    event.preventDefault();
    event.stopPropagation();
    const rect = tile.getBoundingClientRect();
    const x = event.clientX || rect.left;
    const y = event.clientY || rect.bottom;
    if (!menu.matches(":popover-open")) menu.showPopover();
    menu.style.left = Math.max(4, Math.min(x, window.innerWidth - menu.offsetWidth - 4)) + "px";
    menu.style.top = Math.max(4, Math.min(y, window.innerHeight - menu.offsetHeight - 4)) + "px";
    edit.onclick = () => {
      menu.hidePopover();
      onEdit(tokenId, actionId);
    };
    edit.focus();
  }

  return (tokenId, actions) => {
    const signature = JSON.stringify([tokenId, actions]);
    if (signature === previous) return;
    previous = signature;
    if (menu.matches(":popover-open")) menu.hidePopover();
    const entries = Object.entries(actions);
    status.textContent = !tokenId ? "Choose an unlocked avatar you control."
      : entries.length ? "" : "This avatar has no generic actions.";
    list.replaceChildren(...entries.map(([actionId, action]) => {
      const tile = genericActionTile(action, () => onCast(tokenId, actionId));
      tile.setAttribute("aria-haspopup", "true");
      tile.addEventListener("pointerdown", event => { if (event.button === 0) event.preventDefault(); });
      tile.addEventListener("contextmenu", event => showEdit(event, tile, tokenId, actionId));
      tile.addEventListener("keydown", event => {
        if (event.key === "ContextMenu" || event.key === "F10" && event.shiftKey) showEdit(event, tile, tokenId, actionId);
      });
      return tile;
    }));
  };
}
