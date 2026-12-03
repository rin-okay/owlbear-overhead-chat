import { genericActionRolls } from "./generic-actions.js?v=4.1.3";

export function genericActionTile(action, onClick) {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "generic-tile";
  const name = document.createElement("strong");
  name.textContent = action.name;
  button.append(name);
  for (const { formula, type } of genericActionRolls(action)) {
    const row = document.createElement("span");
    row.className = "generic-tile-roll";
    const dice = document.createElement("span");
    dice.textContent = formula;
    const damage = document.createElement("small");
    damage.textContent = type;
    row.append(dice, damage);
    button.append(row);
  }
  button.addEventListener("click", onClick);
  return button;
}
