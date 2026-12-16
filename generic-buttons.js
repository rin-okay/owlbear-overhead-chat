import { hudMoveActive, markHudInteraction, restoreHudMoveFocus } from "./chat-shortcut.js?v=4.8.31";
import OBR from "./obr.js";
import { handleRoomKey } from "./keyboard-shortcuts.js?v=4.8.31";
import { requestBarAction } from "./bar-actions.js?v=4.8.31";
import { setupGenericActionGrid } from "./generic-action-tile.js?v=4.8.31";
import { genericActions } from "./generic-actions.js?v=4.8.31";
import {
  ACTION_PANEL_PLACEMENT, closeGenericActionWindow, GENERIC_PANEL, openGenericActionEditor, sendActionPanelCommand, watchGenericActionWindow,
} from "./generic-window.js?v=4.8.31";
import { setupHotbarPlacement } from "./hotbar-placement.js?v=4.8.31";
import { AVATAR, canSpeak } from "./rules.js?v=4.8.31";
import { savedAvatar } from "./session.js?v=4.8.31";
import { tokenProfile } from "./token-profile.js?v=4.8.31";

const list = document.getElementById("actions");
const status = document.getElementById("status");
const menu = document.getElementById("edit-menu");
const editor = document.getElementById("editor");
const closeButton = document.getElementById("close");
const rotate = document.getElementById("rotate-panel");
const move = document.getElementById("move-panel");
const params = new URLSearchParams(location.search);
const wide = params.get("wide") === "1";
document.body.classList.toggle("action-panel-wide", wide);
if (wide) editor.before(closeButton);
let id;
let role;
let permissions = [];
let revision = 0;
let activeTokenId;

function report(error) {
  console.error(error);
  status.textContent = "Couldn’t open the action.";
}

function openEditor(tokenId, actionId) {
  const resumeMove = hudMoveActive(OBR);
  markHudInteraction(OBR);
  return openGenericActionEditor(OBR, tokenId, actionId, { resumeMove });
}

const displayActions = setupGenericActionGrid({
  list, status, menu,
  onCast: (tokenId, actionId) => void requestBarAction(OBR, tokenId, actionId).catch(report),
  onEdit: (tokenId, actionId) => void openEditor(tokenId, actionId).catch(report),
});

function render(item) {
  const token = canSpeak({ role, id: OBR.player.id }, item, permissions) && !item.locked ? item : undefined;
  activeTokenId = token?.id;
  editor.disabled = !activeTokenId;
  const { genericActions: actions, genericActionOrder } = tokenProfile(token);
  displayActions(activeTokenId, genericActions(actions, genericActionOrder));
}

async function refresh() {
  const current = ++revision;
  const [ready, metadata, nextRole, nextPermissions] = await Promise.all([
    OBR.scene.isReady(), OBR.player.getMetadata(), OBR.player.getRole(), OBR.room.getPermissions(),
  ]);
  const nextId = ready ? metadata[AVATAR]?.tokenId ?? savedAvatar() : undefined;
  const [item] = nextId ? await OBR.scene.items.getItems([nextId]) : [];
  if (current !== revision) return;
  id = nextId;
  role = nextRole;
  permissions = nextPermissions;
  render(item);
}

OBR.onReady(() => {
  document.addEventListener("pointerdown", () => markHudInteraction(OBR), true);
  const instance = params.get("window");
  watchGenericActionWindow(OBR, GENERIC_PANEL, instance);
  if (instance) {
    const send = (command, data) => sendActionPanelCommand(OBR, instance, command, data);
    setupHotbarPlacement(OBR, move, undefined, { ...ACTION_PANEL_PLACEMENT, send, moveLabel: "Move action panel" });
    rotate.disabled = false;
    rotate.setAttribute("aria-pressed", String(wide));
    rotate.onclick = () => void send("rotate").catch(report);
  }
  editor.onclick = () => {
    if (activeTokenId) void openEditor(activeTokenId).catch(report);
  };
  const close = async () => {
    await closeGenericActionWindow(OBR, GENERIC_PANEL, instance ?? undefined);
    await restoreHudMoveFocus(OBR);
  };
  closeButton.onclick = () => void close().catch(report);
  const roomKeys = { "generic-panel": close };
  document.addEventListener("keydown", event => {
    if (handleRoomKey(OBR, event, roomKeys)) return;
    if (event.key === "Escape" && !menu.matches(":popover-open") && !event.defaultPrevented) void close().catch(report);
  });
  const reload = () => { void refresh().catch(report); };
  let playerState;
  OBR.player.onChange(({ metadata, role }) => {
    const state = JSON.stringify([metadata[AVATAR]?.tokenId ?? savedAvatar(), role]);
    if (state === playerState) return;
    playerState = state;
    reload();
  });
  OBR.room.onPermissionsChange(reload);
  OBR.scene.onReadyChange(reload);
  OBR.scene.items.onChange(items => {
    if (id) render(items.find(item => item.id === id));
  });
  reload();
});
