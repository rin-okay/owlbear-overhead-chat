import OBR from "./obr.js";
import { openAssignment } from "./assignment-window.js?v=4.2.4";
import { mayControlConditions } from "./conditions.js?v=4.2.4";
import { openGenericActionEditor, openGenericActionPanel } from "./generic-window.js?v=4.2.4";
import { openSavingThrow } from "./saving-throw-window.js?v=4.2.4";
import { AVATAR, canSpeak } from "./rules.js?v=4.0.0";
import { savedAvatar, saveAvatar } from "./session.js?v=4.1.2";

export const CONDITION_PICKER = "chat.overhead.condition-picker";
const TOKEN_MENU = "chat.overhead.token-menu";

export function setupTokenMenu(obr) {
  return obr.contextMenu.create({
    id: TOKEN_MENU,
    icons: [{
      icon: new URL("./toolbar-chat.svg", import.meta.url).href,
      label: "Overhead Chat",
      filter: { min: 1, max: 1, every: [{ key: "type", value: "IMAGE" }, { key: "layer", value: "CHARACTER" }] },
    }],
    embed: { url: new URL("./token-menu.html?v=4.2.4", import.meta.url).href, height: 140 },
  });
}

async function openConditions(obr, tokenId) {
  const url = new URL("./condition-picker.html?v=4.2.4", import.meta.url);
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
  return {
    token, role,
    avatar: (metadata[AVATAR]?.tokenId ?? savedAvatar()) === token?.id && Boolean(token),
    canSpeak: canSpeak(actor, token, permissions),
    canApply: mayControlConditions(actor, token, permissions),
  };
}

const row = document.querySelector("#token-menu");
if (row) OBR.onReady(() => {
  const toggle = row.querySelector("#menu-toggle");
  const actions = row.querySelector("#token-actions");
  const avatar = row.querySelector("#menu-avatar");
  const conditions = row.querySelector("#menu-conditions");
  const saves = row.querySelector("#menu-saves");
  const generic = row.querySelector("#menu-generic");
  const assign = row.querySelector("#menu-assign");
  const status = row.querySelector("[role=status]");
  let tokenId;
  let revision = 0;
  let pinned = false;

  const show = visible => {
    actions.hidden = !visible;
    toggle.setAttribute("aria-expanded", String(visible));
  };
  row.addEventListener("pointerenter", () => show(true));
  row.addEventListener("pointerleave", () => { if (!pinned && !actions.contains(document.activeElement)) show(false); });
  row.addEventListener("focusout", event => {
    if (!pinned && !row.contains(event.relatedTarget) && !row.matches(":hover")) show(false);
  });
  toggle.onclick = () => { pinned = !pinned; show(pinned || row.matches(":hover")); };
  row.addEventListener("keydown", event => {
    if (event.key === "ArrowRight" && event.target === toggle) {
      event.preventDefault();
      show(true);
      actions.querySelector("button:not([disabled]):not([hidden])")?.focus();
    }
    if (!actions.hidden && (event.key === "Escape" || event.key === "ArrowLeft" && actions.contains(event.target))) {
      event.preventDefault();
      event.stopPropagation();
      pinned = false;
      toggle.focus();
      show(false);
    }
  });

  async function refresh() {
    const reading = ++revision;
    try {
      const state = await selectedToken(OBR);
      if (revision !== reading) return;
      tokenId = state.token?.id;
      avatar.textContent = state.avatar ? "Remove avatar" : "Set as avatar";
      avatar.disabled = !state.avatar && !state.canSpeak;
      conditions.disabled = !state.canApply;
      saves.disabled = !state.canSpeak;
      generic.disabled = !state.canSpeak || state.token.locked;
      assign.hidden = state.role !== "GM";
      assign.disabled = !tokenId;
    } catch (error) { if (revision === reading) status.textContent = error.message; }
  }

  function bind(button, action) {
    button.onclick = async () => {
      const intended = tokenId;
      try {
        const state = await selectedToken(OBR);
        if (!intended || state.token?.id !== intended) throw Error("The selected character changed.");
        await action(state, intended);
      } catch (error) { status.textContent = error.message; }
    };
  }
  bind(avatar, async (state, id) => {
    if (!state.avatar && !state.canSpeak) throw Error("Choose a visible character token you can update.");
    await OBR.player.setMetadata({ [AVATAR]: { tokenId: state.avatar ? "" : id } });
    saveAvatar(state.avatar ? null : id);
    if (!state.avatar) await OBR.action.open();
    void refresh();
  });
  bind(conditions, (state, id) => {
    if (!state.canApply) throw Error("Choose a character you own.");
    return openConditions(OBR, id);
  });
  bind(saves, (state, id) => {
    if (!state.canSpeak) throw Error("Choose a visible character you can update.");
    return openSavingThrow(OBR, id);
  });
  bind(generic, (state, id) => {
    if (!state.canSpeak || state.token.locked) throw Error("Choose an unlocked character you can update.");
    return state.avatar ? openGenericActionPanel(OBR) : openGenericActionEditor(OBR, id, undefined, { fromTokenMenu: true });
  });
  bind(assign, (_state, id) => openAssignment(OBR, id));
  OBR.player.onChange(() => void refresh());
  OBR.room.onPermissionsChange(() => void refresh());
  void refresh();
});
