import OBR from "./obr.js";
import { requestBarAction } from "./bar-actions.js?v=4.3.6";
import { setupGenericActionGrid } from "./generic-action-tile.js?v=4.3.12";
import { genericActions } from "./generic-actions.js?v=4.3.12";
import { closeGenericActionWindow, GENERIC_PANEL, openGenericActionEditor, watchGenericActionWindow } from "./generic-window.js?v=4.3.17";
import { AVATAR, canSpeak } from "./rules.js?v=4.3.6";
import { savedAvatar } from "./session.js?v=4.3.16";
import { tokenProfile } from "./token-profile.js?v=4.3.16";

const list = document.getElementById("actions");
const status = document.getElementById("status");
const menu = document.getElementById("edit-menu");
let id;
let role;
let permissions = [];
let revision = 0;

function report(error) {
  console.error(error);
  status.textContent = "Couldn’t open the action.";
}

const displayActions = setupGenericActionGrid({
  list, status, menu,
  onCast: (tokenId, actionId) => void requestBarAction(OBR, tokenId, actionId).catch(report),
  onEdit: (tokenId, actionId) => void openGenericActionEditor(OBR, tokenId, actionId).catch(report),
});

function render(item) {
  const token = canSpeak({ role, id: OBR.player.id }, item, permissions) && !item.locked ? item : undefined;
  displayActions(token?.id, genericActions(tokenProfile(token).genericActions));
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
  watchGenericActionWindow(OBR, GENERIC_PANEL, new URLSearchParams(location.search).get("window"));
  const close = () => void closeGenericActionWindow(OBR, GENERIC_PANEL).catch(console.error);
  document.getElementById("close").onclick = close;
  document.addEventListener("keydown", event => {
    if (event.key === "Escape" && !menu.matches(":popover-open") && !event.defaultPrevented) close();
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
