import OBR from "./obr.js";
import { openAssignment } from "./assignment-window.js?v=4.2.7";
import { mayControlConditions } from "./conditions.js?v=4.2.4";
import { toggleGenericActions } from "./generic-window.js?v=4.2.7";
import { openSavingThrow } from "./saving-throw-window.js?v=4.2.7";
import { AVATAR, canSpeak } from "./rules.js?v=4.0.0";
import { savedAvatar, saveAvatar } from "./session.js?v=4.1.2";

export const CONDITION_PICKER = "chat.overhead.condition-picker";
const TOKEN_MENU = "chat.overhead.token-menu";
const TOKEN_ACTION = TOKEN_MENU + "/action";
const TOKEN_MENU_POPOVER = TOKEN_MENU + "/popover";
const isCharacter = item => item?.type === "IMAGE" && item.layer === "CHARACTER";

export function setupTokenMenu(obr, focus) {
  let activeMenu;
  let menuRevision = 0;
  let pending = Promise.resolve();
  const report = error => obr.notification.show(error.message).catch(console.error);

  obr.broadcast.onMessage(TOKEN_ACTION, ({ connectionId, data }) => {
    pending = pending.then(async () => {
      if (connectionId !== await obr.player.getConnectionId() || !activeMenu || data?.menu !== activeMenu.id) return;
      const { tokenId } = activeMenu;
      activeMenu = undefined;
      await runTokenAction(obr, { action: data.action, tokenId }, focus);
    }).catch(report);
  });
  obr.scene.onReadyChange(() => { menuRevision++; activeMenu = undefined; });

  return obr.contextMenu.create({
    id: TOKEN_MENU,
    icons: [{
      icon: new URL("./toolbar-chat.svg", import.meta.url).href,
      label: "Overhead Chat",
      filter: { min: 1, max: 1, every: [{ key: "type", value: "IMAGE" }, { key: "layer", value: "CHARACTER" }] },
    }],
    onClick({ items, selectionBounds }) {
      const [item] = items;
      if (items.length !== 1 || !isCharacter(item)) return;
      const revision = ++menuRevision;
      const menu = { id: crypto.randomUUID(), tokenId: item.id };
      void openTokenMenu(obr, menu, item, selectionBounds, () => {
        if (revision !== menuRevision) return false;
        activeMenu = menu;
        return true;
      }).catch(report);
    },
  });
}

async function openTokenMenu(obr, menu, item, bounds, current) {
  const y = bounds?.center?.y ?? item.position.y;
  const [width, height, left, right] = await Promise.all([
    obr.viewport.getWidth(), obr.viewport.getHeight(),
    obr.viewport.transformPoint({ x: bounds?.min?.x ?? item.position.x, y }),
    obr.viewport.transformPoint({ x: bounds?.max?.x ?? item.position.x, y }),
  ]);
  if (!current()) return;
  const panelWidth = Math.max(1, Math.min(224, width - 16));
  const panelHeight = Math.max(1, Math.min(210, height - 16));
  const x = right.x + panelWidth + 16 <= width ? right.x + 8 : left.x - panelWidth - 8;
  const url = new URL("./token-menu.html?v=4.2.8", import.meta.url);
  url.searchParams.set("token", menu.tokenId);
  url.searchParams.set("menu", menu.id);
  return obr.popover.open({
    id: TOKEN_MENU_POPOVER, url: url.href, width: panelWidth, height: panelHeight,
    anchorReference: "POSITION",
    anchorOrigin: { horizontal: "LEFT", vertical: "TOP" },
    transformOrigin: { horizontal: "LEFT", vertical: "TOP" },
    anchorPosition: {
      left: Math.max(8, Math.min(x, width - panelWidth - 8)),
      top: Math.max(8, Math.min(right.y - panelHeight / 2, height - panelHeight - 8)),
    },
  });
}

async function openConditions(obr, tokenId) {
  const url = new URL("./condition-picker.html?v=4.2.7", import.meta.url);
  url.searchParams.set("token", tokenId);
  const [width, height] = await Promise.all([obr.viewport.getWidth(), obr.viewport.getHeight()]);
  return obr.modal.open({
    id: CONDITION_PICKER, url: url.href, hidePaper: true,
    width: Math.max(1, Math.min(630, width - 24)), height: Math.max(1, Math.min(490, height - 24)),
    fullScreen: width < 530 || height < 420,
  });
}

async function menuToken(obr, tokenId) {
  const [ready, role, permissions, metadata] = await Promise.all([
    obr.scene.isReady(), obr.player.getRole(), obr.room.getPermissions(), obr.player.getMetadata(),
  ]);
  const [item] = ready && tokenId ? await obr.scene.items.getItems([tokenId]) : [];
  const token = isCharacter(item) ? item : undefined;
  const actor = { id: obr.player.id, role };
  return {
    token, role,
    avatar: (metadata[AVATAR]?.tokenId ?? savedAvatar()) === token?.id && Boolean(token),
    canSpeak: canSpeak(actor, token, permissions),
    canApply: mayControlConditions(actor, token, permissions),
  };
}

export async function runTokenAction(obr, { action, tokenId } = {}, focus) {
  if (!["avatar", "conditions", "saves", "actions", "assign"].includes(action) || typeof tokenId !== "string") return;
  await obr.popover.close(TOKEN_MENU_POPOVER);
  const state = await menuToken(obr, tokenId);
  if (!state.token) throw Error("The selected character is unavailable.");
  if (action === "avatar" && !state.avatar && !state.canSpeak || action === "saves" && !state.canSpeak ||
      action === "actions" && (!state.canSpeak || state.token.locked)) {
    throw Error("Choose a visible character token you can update.");
  }
  if (action === "conditions" && !state.canApply) throw Error("Choose a character you own.");
  if (action === "assign" && state.role !== "GM") throw Error("GM access is required.");

  const modal = action === "conditions" || action === "assign" || action === "actions" && !state.avatar;
  if (modal) await focus("move").catch(console.error);
  switch (action) {
    case "avatar":
      await obr.player.setMetadata({ [AVATAR]: { tokenId: state.avatar ? "" : tokenId } });
      saveAvatar(state.avatar ? null : tokenId);
      break;
    case "conditions":
      await openConditions(obr, tokenId);
      break;
    case "saves":
      await openSavingThrow(obr, tokenId);
      break;
    case "actions":
      await toggleGenericActions(obr, tokenId, state.avatar);
      break;
    case "assign":
      await openAssignment(obr, tokenId, { resumeMove: true });
      break;
  }
  if (!modal) await focus("move");
}

const row = document.querySelector("#token-menu");
if (row) OBR.onReady(() => {
  const avatar = row.querySelector("#menu-avatar");
  const conditions = row.querySelector("#menu-conditions");
  const saves = row.querySelector("#menu-saves");
  const generic = row.querySelector("#menu-generic");
  const assign = row.querySelector("#menu-assign");
  const status = row.querySelector("[role=status]");
  const params = new URLSearchParams(location.search);
  const tokenId = params.get("token");
  const menu = params.get("menu");
  let revision = 0;
  let submitting = false;

  async function refresh() {
    const reading = ++revision;
    try {
      const state = await menuToken(OBR, tokenId);
      if (revision !== reading) return;
      avatar.textContent = state.avatar ? "Remove avatar" : "Set as avatar";
      avatar.disabled = !state.avatar && !state.canSpeak;
      conditions.disabled = !state.canApply;
      saves.disabled = !state.canSpeak;
      generic.disabled = !state.canSpeak || state.token.locked;
      assign.hidden = state.role !== "GM";
      assign.disabled = !state.token;
    } catch (error) { if (revision === reading) status.textContent = error.message; }
  }

  for (const [button, action] of [[avatar, "avatar"], [conditions, "conditions"], [saves, "saves"],
    [generic, "actions"], [assign, "assign"]]) {
    button.onclick = async () => {
      if (!tokenId || !menu || submitting) return;
      submitting = true;
      try { await OBR.broadcast.sendMessage(TOKEN_ACTION, { action, menu }, { destination: "LOCAL" }); }
      catch (error) { status.textContent = error.message; submitting = false; }
    };
  }
  document.addEventListener("keydown", event => {
    if (event.key === "Escape") void OBR.popover.close(TOKEN_MENU_POPOVER).catch(console.error);
  });
  OBR.player.onChange(() => void refresh());
  OBR.room.onPermissionsChange(() => void refresh());
  void refresh();
});
