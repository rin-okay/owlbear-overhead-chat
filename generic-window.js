export const GENERIC_EDITOR = "chat.overhead.generic-actions";
export const GENERIC_PANEL = "chat.overhead.generic-action-buttons";

export async function openGenericActionEditor(obr, tokenId, actionId) {
  const url = new URL("./generic-actions.html?v=4.1.3", import.meta.url);
  url.searchParams.set("token", tokenId);
  if (actionId) url.searchParams.set("action", actionId);
  const [width, height] = await Promise.all([obr.viewport.getWidth(), obr.viewport.getHeight()]);
  return obr.modal.open({
    id: GENERIC_EDITOR, url: url.href,
    width: Math.min(940, width), height: Math.min(740, height), hidePaper: true,
    fullScreen: width < 620 || height < 500,
  });
}

export async function openGenericActionPanel(obr) {
  const [width, height] = await Promise.all([obr.viewport.getWidth(), obr.viewport.getHeight()]);
  const top = Math.min(64, Math.floor(height / 4));
  return obr.popover.open({
    id: GENERIC_PANEL,
    url: new URL("./generic-buttons.html?v=4.1.3", import.meta.url).href,
    width: Math.max(1, Math.min(322, width - 24)),
    height: Math.max(1, Math.min(390, height - top - 12)),
    anchorPosition: { left: width - 12, top },
    anchorReference: "POSITION",
    anchorOrigin: { horizontal: "LEFT", vertical: "TOP" },
    transformOrigin: { horizontal: "RIGHT", vertical: "TOP" },
    disableClickAway: true,
  });
}
