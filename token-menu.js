import OBR from "./obr.js";
import { openAssignment } from "./assignment-window.js?v=4.8.22";
import { mayControlConditions } from "./conditions.js?v=4.8.22";
import { toggleGenericActions } from "./generic-window.js?v=4.8.22";
import { openSavingThrow } from "./saving-throw-window.js?v=4.8.22";
import { AVATAR, GM_AVATAR, canSpeak } from "./rules.js?v=4.8.22";
import { sendHotbarCommand } from "./hotbar.js?v=4.8.22";
import { savedAvatar, saveAvatar, saveAvatarMode } from "./session.js?v=4.8.22";

export const CONDITION_PICKER = "chat.overhead.condition-picker";
const TOKEN_MENU = "chat.overhead.token-menu";
const TOKEN_ACTION = TOKEN_MENU + "/action";

export function requestTokenAction(obr, action, tokenId) {
  return obr.broadcast.sendMessage(TOKEN_ACTION, { action, tokenId }, { destination: "LOCAL" });
}

export function setupTokenMenu(obr, focus) {
  const character = [{ key: "type", value: "IMAGE" }, { key: "layer", value: "CHARACTER" }];
  let pending = Promise.resolve();
  function run(data) {
    pending = pending.then(() => runTokenAction(obr, data, focus))
      .catch(error => obr.notification.show(error.message).catch(console.error));
    return pending;
  }
  obr.broadcast.onMessage(TOKEN_ACTION, async ({ connectionId, data }) => {
    if (connectionId === await obr.player.getConnectionId()) return run(data);
  });
  return Promise.all([
    obr.contextMenu.create({
      id: TOKEN_MENU + "/avatar",
      shortcut: "G",
      icons: [{
        icon: new URL("./toolbar-camera-follow.svg", import.meta.url).href,
        label: "Set as avatar",
        filter: { min: 1, max: 1, every: [...character, { key: "visible", value: true }, { key: "locked", value: false }] },
      }],
      onClick: ({ items: [token] }) => run({ action: "set-avatar", tokenId: token?.id }),
    }),
    ...["GM", "PLAYER"].map(role => obr.contextMenu.create({
      id: role === "GM" ? TOKEN_MENU : TOKEN_MENU + "/player",
      icons: [{
        icon: new URL("./toolbar-chat.svg", import.meta.url).href,
        label: "Overhead Chat",
        filter: { min: 1, max: 1, roles: [role], every: character },
      }],
      embed: { url: new URL("./token-menu.html?v=4.8.22", import.meta.url).href, height: role === "GM" ? 170 : 104 },
    })),
  ]);
}

export async function openConditions(obr, tokenId) {
  const url = new URL("./condition-picker.html?v=4.8.22", import.meta.url);
  url.searchParams.set("token", tokenId);
  const [width, height] = await Promise.all([obr.viewport.getWidth(), obr.viewport.getHeight()]);
  return obr.modal.open({
    id: CONDITION_PICKER, url: url.href, hidePaper: true,
    width: Math.max(1, Math.min(630, width - 24)), height: Math.max(1, Math.min(490, height - 24)),
    fullScreen: width < 530 || height < 420,
  });
}

async function selectedToken(obr) {
  const [selection, role, permissions, metadata] = await Promise.all([
    obr.player.getSelection(), obr.player.getRole(), obr.room.getPermissions(), obr.player.getMetadata(),
  ]);
  const [item] = selection?.length === 1 && await obr.scene.isReady() ? await obr.scene.items.getItems(selection) : [];
  const token = item?.type === "IMAGE" && item.layer === "CHARACTER" ? item : undefined;
  const actor = { id: obr.player.id, role };
  const gmAvatar = role === "GM" ? (await obr.room.getMetadata())[GM_AVATAR] : undefined;
  return {
    token, role, gmAvatar: Boolean(token && gmAvatar === token.id), gmAvatarId: gmAvatar ?? null,
    avatar: (metadata[AVATAR]?.tokenId ?? savedAvatar()) === token?.id && Boolean(token),
    canSpeak: canSpeak(actor, token, permissions),
    canApply: mayControlConditions(actor, token, permissions),
  };
}

export async function runTokenAction(obr, { action, tokenId } = {}, focus) {
  if (!["avatar", "set-avatar", "gm-avatar", "conditions", "saves", "actions", "assign"].includes(action) || typeof tokenId !== "string") return;
  const state = await selectedToken(obr);
  if (state.token?.id !== tokenId) throw Error("The selected character changed.");
  if (action === "set-avatar" && (!state.canSpeak || state.token.locked) ||
      action === "avatar" && !state.avatar && !state.canSpeak || action === "saves" && !state.canSpeak ||
      action === "actions" && (!state.canSpeak || state.token.locked)) {
    throw Error("Choose a visible character token you can update.");
  }
  if (action === "conditions" && !state.canApply) throw Error("Choose a character you own.");
  if ((action === "assign" || action === "gm-avatar") && state.role !== "GM") throw Error("GM access is required.");
  if (action === "gm-avatar" && !state.gmAvatar && !state.canSpeak) throw Error("Choose a visible character token.");

  // Deselecting closes Owlbear's context menu and removes its iframe.
  if (action !== "set-avatar") await obr.player.deselect([tokenId]);
  const modal = action === "conditions" || action === "assign" || action === "actions" && !state.avatar;
  if (modal) await focus("move").catch(console.error);
  switch (action) {
    case "gm-avatar":
      await obr.room.setMetadata({ [GM_AVATAR]: state.gmAvatar ? null : tokenId });
      break;
    case "avatar":
    case "set-avatar": {
      const removing = action === "avatar" && state.avatar;
      if (removing || !state.avatar) {
        await obr.player.setMetadata({ [AVATAR]: { tokenId: removing ? "" : tokenId } });
        saveAvatar(removing ? null : tokenId);
      }
      if (action === "set-avatar") await obr.player.deselect([tokenId]);
      if (!removing && !state.avatar) {
        if (state.role === "GM") saveAvatarMode("change");
        await sendHotbarCommand(obr, "open-quickbar").catch(error => {
          console.error("Couldn’t open the assigned avatar’s Quickbar", error);
          return obr.notification.show("Avatar assigned. Couldn’t open the Quickbar.").catch(console.error);
        });
      }
      break;
    }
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
  const gmAvatar = row.querySelector("#menu-gm-avatar");
  const report = error => void OBR.notification.show(error.message).catch(console.error);
  let tokenId, gmAvatarId;
  let revision = 0;

  async function refresh() {
    const reading = ++revision;
    try {
      const state = await selectedToken(OBR);
      if (revision !== reading) return;
      tokenId = state.token?.id;
      gmAvatarId = state.gmAvatarId;
      avatar.hidden = avatar.disabled = !state.avatar;
      conditions.disabled = !state.canApply;
      saves.disabled = !state.canSpeak;
      generic.disabled = !state.canSpeak || state.token.locked;
      assign.hidden = state.role !== "GM";
      assign.disabled = !tokenId;
      gmAvatar.hidden = state.role !== "GM";
      gmAvatar.disabled = !state.gmAvatar && !state.canSpeak;
      gmAvatar.textContent = state.gmAvatar ? "Remove GM avatar" : "Set GM avatar";
    } catch (error) { if (revision === reading) report(error); }
  }

  for (const [button, action] of [[avatar, "avatar"], [conditions, "conditions"], [saves, "saves"],
    [generic, "actions"], [gmAvatar, "gm-avatar"], [assign, "assign"]]) {
    button.onclick = async () => {
      if (!tokenId) return;
      try { await requestTokenAction(OBR, action, tokenId); }
      catch (error) { report(error); }
    };
  }
  OBR.player.onChange(() => void refresh());
  OBR.room.onPermissionsChange(() => void refresh());
  if (gmAvatar) OBR.room.onMetadataChange(metadata => {
    if (!gmAvatar.hidden && (metadata[GM_AVATAR] ?? null) !== gmAvatarId) void refresh();
  });
  void refresh();
});
