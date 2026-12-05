import { appendRollDetails, rollResultClass } from "./roll-display.js?v=4.4.12";

let nextDetailsId = 0;

export function rollDetailsButton(text, details, className, label = text, roll, faceClass = roll && rollResultClass(roll)) {
  const button = document.createElement("button");
  button.type = "button";
  button.className = [className, "roll-detail-trigger", faceClass].filter(Boolean).join(" ");
  button.textContent = text;
  button.title = details;
  button.setAttribute("aria-label", label + ". " + details);
  button.setAttribute("aria-expanded", "false");
  let popover;
  button.addEventListener("click", (event) => {
    event.preventDefault();
    if (!popover) {
      popover = document.createElement("span");
      popover.id = "roll-details-" + ++nextDetailsId;
      popover.className = "roll-details-popover";
      popover.setAttribute("popover", "auto");
      if (roll) appendRollDetails(popover, details, roll);
      else popover.textContent = details;
      popover.addEventListener("toggle", () => {
        button.setAttribute("aria-expanded", String(popover.matches(":popover-open")));
      });
      button.setAttribute("aria-controls", popover.id);
      button.setAttribute("popovertarget", popover.id);
      button.after(popover);
    }
    if (popover.matches(":popover-open")) {
      popover.hidePopover();
      return;
    }
    popover.showPopover({ source: button });
    const { left, top, bottom } = button.getBoundingClientRect();
    const { width, height } = popover.getBoundingClientRect();
    popover.style.left = Math.max(6, Math.min(left, window.innerWidth - width - 6)) + "px";
    popover.style.top = (bottom + height + 12 <= window.innerHeight ? bottom + 6 : Math.max(6, top - height - 6)) + "px";
  });
  button.addEventListener("keydown", (event) => {
    if (event.key === " " || event.key === "Enter") event.stopPropagation();
  });
  return button;
}
