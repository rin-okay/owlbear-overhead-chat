export const SAVING_THROW_POPOVER = "chat.overhead.saving-throw.v1";

export async function openSavingThrow(obr) {
  const [width, height] = await Promise.all([obr.viewport.getWidth(), obr.viewport.getHeight()]);
  const panelWidth = Math.max(1, Math.min(330, width - 24));
  const panelHeight = Math.max(1, Math.min(256, height - 24));
  return obr.popover.open({
    id: SAVING_THROW_POPOVER,
    url: new URL("./saving-throw.html?v=3.6.5", import.meta.url).href,
    width: panelWidth,
    height: panelHeight,
    anchorPosition: { left: (width - panelWidth) / 2, top: (height - panelHeight) / 2 },
    anchorReference: "POSITION",
    anchorOrigin: { horizontal: "LEFT", vertical: "TOP" },
    transformOrigin: { horizontal: "LEFT", vertical: "TOP" },
  });
}

export function registerSavingThrowTool(obr) {
  return obr.tool.create({
    id: SAVING_THROW_POPOVER + "/shortcut",
    shortcut: "F6",
    icons: [{ icon: new URL("./saving-throw.svg", import.meta.url).href, label: "Saving Throw (F6)" }],
    onClick() {
      void openSavingThrow(obr).catch(console.error);
      return false;
    },
  });
}
