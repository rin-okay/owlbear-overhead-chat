import { toggleTokenLibrary } from "./token-library.js?v=4.8.36";
import { setupAssignmentTool } from "./assignment-window.js?v=4.8.36";
import { toggleGenericActionPanel } from "./generic-window.js?v=4.8.36";
import { registerKeyboardTool } from "./keyboard-shortcuts.js?v=4.8.36";
import { registerSavingThrowTool } from "./saving-throw-window.js?v=4.8.36";

export async function registerRoomTools(obr, openChat, toggleCameraFollow, report) {
  const add = (id, shortcut, label, icon, run, filter) => obr.tool.create({
    id: "chat.overhead.shortcut." + id,
    shortcut,
    icons: [{ icon: new URL(icon, import.meta.url).href, label, ...(filter ? { filter } : {}) }],
    onClick() {
      void run().catch(report);
      return false;
    },
  });
  const registrations = [
    () => add("chat", "F1", "Overhead Chat", "./toolbar-chat.svg", () => openChat("chat")),
    () => add("move", "F2", "Move Token", "./toolbar-move.svg", () => openChat("move")),
    () => registerSavingThrowTool(obr),
    () => add("generic-actions", "F4", "Generic Actions", "./toolbar-actions.svg", () => toggleGenericActionPanel(obr)),
    () => add("token-library", "F5", "Token Library", "./toolbar-token-library.svg", () => toggleTokenLibrary(obr), { roles: ["GM"] }),
    () => add("camera-follow", "F6", "Camera Follow", "./toolbar-camera-follow.svg", toggleCameraFollow),
    () => add("gm-speech", "F7", "Speak as GM", "./toolbar-chat.svg", () => openChat("gm-speech"), { roles: ["GM"] }),
    () => setupAssignmentTool(obr),
    () => registerKeyboardTool(obr),
  ];
  for (const register of registrations) {
    try { await register(); }
    catch (error) { report(error); }
  }
}
