export const SAVING_THROW_POPOVER = "chat.overhead.saving-throw.v1";

export async function openSavingThrow(obr, tokenId) {
  const [width, height] = await Promise.all([obr.viewport.getWidth(), obr.viewport.getHeight()]);
  const panelWidth = Math.max(1, Math.min(360, width - 24));
  const panelHeight = Math.max(1, Math.min(450, height - 24));
  const url = new URL("./saving-throw.html?v=4.3.16", import.meta.url);
  if (tokenId) url.searchParams.set("token", tokenId);
  return obr.popover.open({
    id: SAVING_THROW_POPOVER,
    url: url.href,
    width: panelWidth,
    height: panelHeight,
    anchorPosition: { left: width / 2, top: height / 2 },
    anchorReference: "POSITION",
    anchorOrigin: { horizontal: "LEFT", vertical: "TOP" },
    transformOrigin: { horizontal: "CENTER", vertical: "CENTER" },
  });
}

export function registerSavingThrowTool(obr) {
  return obr.tool.create({
    id: SAVING_THROW_POPOVER + "/shortcut",
    shortcut: "F6",
    icons: [{ icon: new URL("./saving-throw.svg", import.meta.url).href, label: "Saving Throws and Checks (F6)" }],
    onClick() {
      void openSavingThrow(obr).catch(console.error);
      return false;
    },
  });
}
