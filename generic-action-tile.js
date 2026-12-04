import { genericActionLines, genericActionTooltip } from "./generic-actions.js?v=4.2.11";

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
  button.title = genericActionTooltip(action, [heading, detail]);
  button.addEventListener("click", onClick);
  return button;
}
