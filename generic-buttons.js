import OBR from "./obr.js";
import { requestBarAction } from "./bar-actions.js?v=4.2.18";
import { genericActionTile } from "./generic-action-tile.js?v=4.2.18";
import { genericActions } from "./generic-actions.js?v=4.2.18";
import { closeGenericActionWindow, GENERIC_PANEL, openGenericActionEditor, watchGenericActionWindow } from "./generic-window.js?v=4.2.18";
import { AVATAR, canSpeak } from "./rules.js?v=4.2.15";
import { savedAvatar } from "./session.js?v=4.2.15";
import { tokenProfile } from "./token-profile.js?v=4.2.15";

const list = document.getElementById("actions");
const status = document.getElementById("status");
const menu = document.getElementById("edit-menu");
const editButton = document.getElementById("edit");
let id;
let role;
let permissions = [];
let signature;
let revision = 0;

function showEditMenu(event, button, tokenId, actionId) {
  event.preventDefault();
  const rect = button.getBoundingClientRect();
  const x = event.clientX || rect.left;
  const y = event.clientY || rect.bottom;
  menu.showPopover();
  menu.style.left = Math.max(0, Math.min(x, window.innerWidth - menu.offsetWidth)) + "px";
  menu.style.top = Math.max(0, Math.min(y, window.innerHeight - menu.offsetHeight)) + "px";
  editButton.onclick = () => {
    menu.hidePopover();
    void openGenericActionEditor(OBR, tokenId, actionId).catch(report);
  };
  editButton.focus();
}

function report(error) {
  console.error(error);
  status.textContent = "Couldn’t open the action.";
}

function render(item) {
  const token = canSpeak({ role, id: OBR.player.id }, item, permissions) && !item.locked ? item : undefined;
  const actions = genericActions(tokenProfile(token).genericActions);
  const next = JSON.stringify([token?.id, actions]);
  if (next === signature) return;
  signature = next;
  menu.hidePopover();
  status.textContent = !token ? "Choose an unlocked avatar you control."
    : Object.keys(actions).length ? "" : "This avatar has no generic actions.";
  list.replaceChildren(...Object.entries(actions).map(([actionId, action]) => {
    const tile = genericActionTile(action, () => {
      void requestBarAction(OBR, token.id, actionId).catch(report);
    });
    tile.addEventListener("pointerdown", event => { if (event.button === 0) event.preventDefault(); });
    tile.addEventListener("contextmenu", event => showEditMenu(event, tile, token.id, actionId));
    return tile;
  }));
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
