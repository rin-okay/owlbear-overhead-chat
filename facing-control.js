import { FACINGS } from "./skills.js?v=4.8.18";
import { tokenEquipment } from "./token-profile.js?v=4.8.18";

export function facingFor(token) {
  return tokenEquipment(token).facing ?? 0;
}

export function setupFacingControl(select, preview, save) {
  const portrait = preview.querySelector("img");
  const arrow = preview.querySelector("span");
  for (const [angle, label] of FACINGS) select.add(new Option(label, angle));
  select.addEventListener("change", () => {
    const angle = Number(select.value);
    if (!select.disabled && FACINGS.some(([value]) => value === angle)) save(angle);
  });

  return (token, enabled = Boolean(token)) => {
    const url = token?.image?.url;
    select.disabled = !token || !enabled;
    select.value = String(facingFor(token));
    preview.hidden = !url;
    if (url && portrait.getAttribute("src") !== url) portrait.src = url;
    if (!url) portrait.removeAttribute("src");
    arrow.style.transform = `rotate(${select.value}deg)`;
  };
}
