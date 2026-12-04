export const GENERIC_EDITOR = "chat.overhead.generic-actions";
export const GENERIC_PANEL = "chat.overhead.generic-action-buttons";

export async function openGenericActionEditor(obr, tokenId, actionId, { fromTokenMenu = false } = {}) {
  const url = new URL("./generic-actions.html?v=4.2.4", import.meta.url);
  url.searchParams.set("token", tokenId);
  if (actionId) url.searchParams.set("action", actionId);
  if (fromTokenMenu) url.searchParams.set("target", "token");
  const [width, height] = await Promise.all([obr.viewport.getWidth(), obr.viewport.getHeight()]);
  return obr.modal.open({
    id: GENERIC_EDITOR, url: url.href,
    width: Math.min(940, width), height: Math.min(740, height), hidePaper: true,
    fullScreen: width < 620 || height < 500,
  });
}

export async function openGenericActionPanel(obr) {
  const [width, height] = await Promise.all([obr.viewport.getWidth(), obr.viewport.getHeight()]);
  return obr.popover.open({
    id: GENERIC_PANEL,
    url: new URL("./generic-buttons.html?v=4.2.4", import.meta.url).href,
    width: Math.max(1, Math.min(322, width - 24)),
    height: Math.max(1, Math.min(390, height - 24)),
    anchorPosition: { left: 12, top: height / 2 },
    anchorReference: "POSITION",
    anchorOrigin: { horizontal: "LEFT", vertical: "TOP" },
    transformOrigin: { horizontal: "LEFT", vertical: "CENTER" },
    disableClickAway: true,
  });
}
