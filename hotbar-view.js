import { markHudInteraction, requestChatShortcut, restoreHudMoveFocus } from "./chat-shortcut.js?v=4.8.35";
import { toggleGenericActionPanel } from "./generic-window.js?v=4.8.35";
import { cameraFollowPreference } from "./avatar-viewport.js?v=4.8.35";
import { activeHotbarEffects, hotbarConcentration } from "./hotbar-effects.js?v=4.8.35";
import { barAlternateCasts, requestBarAction } from "./bar-actions.js?v=4.8.35";
import { conditionCatalog, mayControlConditions, removeActiveCondition } from "./conditions.js?v=4.8.35";
import { quickbarActionKey, quickbarActionName, quickbarActions } from "./quickbar-actions.js?v=4.8.35";
import { gameplayConnections, skillExecutor } from "./gameplay.js?v=4.8.35";
import { GAMEPLAY, GAMEPLAY_MEMBER } from "./gameplay-format.js?v=4.8.35";
import { openSavingThrow } from "./saving-throw-window.js?v=4.8.35";
import { avatarChanges } from "./scene-state.js?v=4.8.35";
import OBR from "./obr.js";
import { AVATAR, canSpeak, isPublicToken } from "./rules.js?v=4.8.35";
import { avatarKey, savedAvatar, savedAvatarMode, savedAvatarSlots, savedQuickbarSlots } from "./session.js?v=4.8.35";
import { SKILLS, SKILL_CHANGED, SKILL_REQUEST, SKILL_RESULT, skillCacheKey, rememberCustomSkills } from "./skills.js?v=4.8.35";
import { hotbarStorageKey, hotbarMode, sendHotbarCommand } from "./hotbar.js?v=4.8.35";
import { hotbarSlotKeysStorageKey, DEFAULT_BAR_SLOTS, savedHotbarSize } from "./hotbar-slot-layout.js?v=4.8.35";
import { hudHotbarSlots, ICONS, SHORT_NAMES } from "./hud-hotbar-slots.js?v=4.8.35";
import { setupHotbarPlacement } from "./hotbar-placement.js?v=4.8.35";
import { BUILTIN_EMOTES } from "./emotes.js?v=4.8.35";

import { bindingStorageKey, weaponLabelStorageKey, bindingLabel, keyboardProfile, KEY_ACTIONS, syncConditionActions } from "./key-bindings.js?v=4.8.35";
import { handleAssignmentShortcut, openSelectedAssignment } from "./assignment-window.js?v=4.8.35";
import { handleRoomKey, openKeyboard } from "./keyboard-shortcuts.js?v=4.8.35";

const list = document.querySelector("#hotbar");
const switchBar = document.querySelector("#switch-bar");
const alternateMenu = document.querySelector("#bar-alternatives");
const moveBar = document.querySelector("#move-bar, #place-bar");
const params = new URLSearchParams(location.search);
const position = params.get("position") ?? "bottom";
const left = position === "left";
const compact = params.get("labels") === "off";
document.documentElement.classList.toggle("left", left);
document.documentElement.classList.toggle("compact", compact);

function quickbarSlots(actions, talkIds, lookup, label, activeAvatar, active) {
  const concentration = hotbarConcentration(activeAvatar);
  return savedQuickbarSlots(activeAvatar).map((slot, index) => {
    const actionId = "slot-" + (index + 1) % 10;
    const key = label(actionId);
    if (talkIds && index < 9) {
      const id = talkIds[index];
      const token = lookup(id);
      return id ? { key, actionId, name: token?.name || "avatar", icon: "♙", image: token?.image?.url, unavailable: !token } : { key };
    }
    const actionKey = quickbarActionKey(slot);
    if (actionKey) {
      const unavailable = !actions.some(entry => entry.key === actionKey);
      const icon = slot.kind === "effect" ? "✧" : slot.kind === "weapon" ? ICONS.spear
        : slot.kind === "ranged-weapon" ? ICONS.ranged : ICONS[slot.skill] ?? "✦";
      const name = SHORT_NAMES[slot.skill] ?? quickbarActionName(slot, actions);
      return { key, actionId, name, icon, unavailable, activeEffect: slot.kind === "effect" ? active.get(slot.effect) : undefined,
        concentration: slot.kind === "spell" && concentration?.spell === slot.skill ? concentration.instance : undefined };
    }
    if (slot?.kind === "emote") {
      return { key, actionId, name: slot.name || slot.emote.id || "emote", icon: BUILTIN_EMOTES[slot.emote.id] || "☺",
        image: slot.emote.image?.url };
    }
    if (slot?.kind === "avatar") {
      return { key, actionId, name: slot.artwork.name, icon: "♙", image: slot.artwork.image.url };
    }
    return { key };
  });
}

function dismissAlternates(restoreFocus = false) {
  if (!alternateMenu || alternateMenu.hidden) return;
  alternateMenu.hidden = true;
  const anchor = list.querySelector(".slot-action[aria-expanded=true]");
  anchor?.setAttribute("aria-expanded", "false");
  if (restoreFocus) {
    anchor?.focus();
    void restoreHudMoveFocus(OBR).catch(console.error);
  }
}

function dispatchBarAction(tokenId, actionId, variant) {
  if (document.body.classList.contains("placing-bar")) return;
  dismissAlternates();
  void requestBarAction(OBR, tokenId, actionId, variant).catch((error) => {
    console.error("Overhead Chat bar action", error);
    void OBR.notification.show("Couldn’t use this bar action.").catch(console.error);
  });
}

function connectSlotAction(button, action, token, talkIds, canCast, concentration) {
  const index = action.digit === "0" ? 9 : Number(action.digit) - 1;
  const quickbarSpell = action.digit && (!talkIds || index === 9) ? savedQuickbarSlots(token)[index] : undefined;
  const alternates = canCast ? barAlternateCasts(action.skill ?? (quickbarSpell?.kind === "spell" ? quickbarSpell.skill : undefined)) : [];
  if (concentration) alternates.push({ id: "cancel-concentration", label: "Cancel concentration" });
  button.addEventListener("pointerdown", event => event.preventDefault());
  if (canCast) button.addEventListener("click", () => dispatchBarAction(token.id, action.id));
  if (!alternates.length) return;
  const opensMenu = concentration || alternates.length > 1;
  if (alternateMenu && opensMenu) {
    button.setAttribute("aria-controls", alternateMenu.id);
    button.setAttribute("aria-expanded", "false");
  }
  button.addEventListener("contextmenu", (event) => {
    if (document.body.classList.contains("placing-bar")) return;
    event.preventDefault();
    markHudInteraction(OBR);
    if (!opensMenu) return dispatchBarAction(token.id, action.id, alternates[0].id);
    if (!alternateMenu) return;
    const toggle = button.getAttribute("aria-expanded") !== "true";
    dismissAlternates(!toggle);
    if (!toggle) return;
    const choices = alternates.map(({ id, label }) => {
      const choice = document.createElement("button");
      choice.type = "button";
      choice.textContent = label;
      choice.addEventListener("click", () => {
        if (id !== "cancel-concentration") return dispatchBarAction(token.id, action.id, id);
        dismissAlternates();
        void removeActiveCondition(OBR, token.id, concentration, () => button.isConnected)
          .catch(error => OBR.notification.show(error.message || "Couldn’t cancel concentration."))
          .finally(() => restoreHudMoveFocus(OBR)).catch(console.error);
      });
      return choice;
    });
    const cancel = document.createElement("button");
    cancel.type = "button";
    cancel.textContent = "×";
    cancel.setAttribute("aria-label", "Close spell options");
    cancel.addEventListener("click", () => dismissAlternates(true));
    alternateMenu.replaceChildren(...choices, cancel);
    alternateMenu.hidden = false;
    button.setAttribute("aria-expanded", "true");
    if (document.activeElement === button) choices[0].focus();
  });
}

let lastRender;
const viewId = crypto.randomUUID();
const targetSlotsKey = () => hotbarStorageKey(OBR, "target-slots");
function render(loadout, role, lookup, activeAvatar, effects, permissions) {
  const quickbar = hotbarMode(OBR) === "quickbar";
  if (switchBar) {
    switchBar.title = quickbar ? "Switch to Hotbar" : "Switch to Quickbar";
    switchBar.setAttribute("aria-label", switchBar.title);
  }
  const talkIds = role === "GM" && savedAvatarMode() === "talk" ? savedAvatarSlots() : null;
  const keyboard = keyboardProfile(OBR, activeAvatar);
  const { bindings, layout } = keyboard;
  const label = (id) => bindings[id] ? bindingLabel(bindings[id], layout) : "";
  const actions = quickbarActions(loadout, activeAvatar, effects);
  const canManageEffects = mayControlConditions({ id: OBR.player.id, role }, activeAvatar, permissions);
  const hotbarActions = canManageEffects
    ? actions : actions.filter(({ slot }) => slot.kind !== "effect");
  const slots = quickbar ? quickbarSlots(actions, talkIds, lookup, label, activeAvatar, activeHotbarEffects(activeAvatar))
    : hudHotbarSlots(OBR, activeAvatar, hotbarActions, keyboard);
  const signature = JSON.stringify([quickbar, activeAvatar?.id, canManageEffects, slots]);
  if (signature === lastRender) return slots.length;
  lastRender = signature;
  try {
    sessionStorage.setItem(targetSlotsKey(), JSON.stringify({
      viewId, mode: quickbar ? "quickbar" : "skills", tokenId: activeAvatar?.id,
      actions: slots.map(slot => slot.unavailable ? null : slot.actionId),
    }));
  } catch {}
  dismissAlternates();
  list.style.setProperty("--slot-count", slots.length);
  list.setAttribute("aria-label", quickbar ? "Quickbar slots" : "Skill hotbar");
  list.replaceChildren(...slots.map(({ key, actionId, name, icon, image, unavailable, activeEffect, concentration }) => {
    const slot = document.createElement("li");
    slot.className = "slot" + (!name ? " empty" : unavailable ? " unavailable" : "");
    if (activeEffect || concentration) slot.dataset.activeEffect = concentration ? "concentration" : activeEffect;
    const effectLabel = concentration ? ", concentrating" : activeEffect ? ", active " + activeEffect : "";
    slot.setAttribute("aria-label", name ? (key ? key + " " : "") + name + effectLabel +
      (unavailable ? ", unavailable" : "")
      : key ? key + " empty" : "empty");
    if (key) {
      const label = document.createElement("kbd");
      label.textContent = key;
      slot.append(label);
    }
    const graphic = document.createElement("span");
    graphic.className = "icon";
    graphic.setAttribute("aria-hidden", "true");
    if (image) {
      const img = document.createElement("img");
      img.alt = "";
      img.src = image;
      img.addEventListener("error", () => { graphic.textContent = icon; }, { once: true });
      graphic.append(img);
    } else graphic.textContent = icon || "";
    const title = document.createElement("span");
    title.className = "name";
    title.textContent = name || "";
    slot.append(graphic, title);
    const action = KEY_ACTIONS[actionId];
    const cancelConcentration = canManageEffects ? concentration : undefined;
    if (activeAvatar && name && (!unavailable || cancelConcentration) && action &&
        (action.skill || action.condition || action.generic || action.digit || action.offset || action.cameraOffset || action.rotation ||
         action.mirror || ["target", "interact", "look-mode", "confirm", "cancel", "send"].includes(action.id))) {
      const button = document.createElement("button");
      button.className = "slot-action";
      button.type = "button";
      button.setAttribute("aria-label", name + effectLabel);
      slot.append(button);
      connectSlotAction(button, action, activeAvatar, talkIds, !unavailable, cancelConcentration);
    }
    return slot;
  }));
  return slots.length;
}

OBR.onReady(() => {
  document.addEventListener("pointerdown", () => markHudInteraction(OBR), true);
  list.addEventListener("click", event => {
    if (!event.target.closest(".slot-action") && !document.body.classList.contains("placing-bar")) {
      void restoreHudMoveFocus(OBR).catch(console.error);
    }
  });
  if (switchBar) {
    switchBar.disabled = false;
    switchBar.addEventListener("click", () => void sendHotbarCommand(OBR, "switch").catch(console.error));
  }
  alternateMenu?.addEventListener("pointerdown", event => event.preventDefault());
  alternateMenu?.addEventListener("keydown", (event) => {
    if (event.key === "Escape") dismissAlternates(true);
  });
  let placement;
  try { placement = JSON.parse(params.get("placement")); } catch {}
  if (moveBar) setupHotbarPlacement(OBR, moveBar, placement);
  const rotate = document.querySelector("#rotate-bar");
  if (rotate) {
    rotate.disabled = false;
    rotate.addEventListener("click", () => void sendHotbarCommand(OBR, "rotate").catch(console.error));
  }

  let loadout = { skills: [] };
  let effects = conditionCatalog();
  let role;
  let permissions = [];
  let sceneItems = [];
  let selectedId;
  const lookup = (id) => id ? sceneItems.find(item => item.id === id && isPublicToken(item)) : undefined;
  let itemRevision = 0;
  let expected;
  let avatarId;
  let activeGM;
  let partyGms;
  let revision = 0;
  let appliedLength = Number(params.get("slots")) || DEFAULT_BAR_SLOTS;
  let initialLoadout = params.has("slots");
  let resizing = Promise.resolve();
  let closed = false;
  const redraw = () => {
    const length = render(loadout, role, lookup, lookup(avatarId), effects, permissions);
    const mode = hotbarMode(OBR);
    resizing = resizing.then(async () => {
      if (closed || mode !== hotbarMode(OBR) || appliedLength === length ||
          (initialLoadout && mode === "skills" && !savedHotbarSize(OBR))) return;
      await sendHotbarCommand(OBR, "resize", { mode, position, compact, slots: length });
      appliedLength = length;
    }).catch(console.error);
  };
  window.addEventListener("pagehide", () => {
    closed = true;
    try {
      const key = targetSlotsKey();
      if (JSON.parse(sessionStorage.getItem(key))?.viewId === viewId) sessionStorage.removeItem(key);
    } catch {}
  }, { once: true });

  async function refresh() {
    const current = ++revision;
    expected = undefined;
    if (!await OBR.scene.isReady()) {
      if (current !== revision) return;
      initialLoadout = false;
      avatarId = undefined;
      activeGM = undefined;
      loadout = { skills: [] };
      sceneItems = [];
      selectedId = undefined;
      redraw();
      return;
    }
    const snapshot = itemRevision;
    const [metadata, nextPermissions, authority, items] = await Promise.all([
      OBR.player.getMetadata(), OBR.room.getPermissions(), gameplayConnections(OBR),
      OBR.scene.items.getItems(isPublicToken),
    ]);
    if (current !== revision) return;
    const { self } = authority;
    const gm = skillExecutor(authority, self, "list");
    role = self.role;
    permissions = nextPermissions;
    activeGM = gm?.connectionId;
    if (snapshot === itemRevision) sceneItems = items;
    selectedId = metadata[AVATAR]?.tokenId ?? savedAvatar();
    const candidate = lookup(selectedId);
    const avatar = canSpeak(self, candidate, permissions) && !candidate.locked ? candidate : undefined;
    if (avatarId !== avatar?.id || !gm) loadout = { skills: [] };
    avatarId = avatar?.id;
    if (!avatar || !gm) initialLoadout = false;
    redraw();
    if (!avatar || !gm) return;
    expected = { gm: gm.connectionId, requestId: crypto.randomUUID(), tokenId: avatar.id };
    await OBR.broadcast.sendMessage(SKILL_REQUEST, {
      type: "list", requestId: expected.requestId, tokenId: avatar.id, executor: gm.connectionId,
      ...(!authority.gm ? { gameplayRevision: authority.state.revision } : {}),
    }, { destination: "ALL" });
  }

  const reload = () => { void refresh().catch(console.error); };
  OBR.broadcast.onMessage(SKILL_RESULT, ({ connectionId, data }) => {
    if (!expected || connectionId !== expected.gm || data?.requestId !== expected.requestId ||
        data.tokenId !== expected.tokenId || !Array.isArray(data.skills)) return;
    expected = undefined;
    initialLoadout = false;
    rememberCustomSkills(OBR, data.customSkills);
    loadout = { ...data, skills: data.skills.filter((id) => Object.hasOwn(SKILLS, id)) };
    redraw();
  });
  OBR.broadcast.onMessage(SKILL_CHANGED, ({ connectionId }) => { if (connectionId === activeGM) reload(); });
  let playerState;
  OBR.player.onChange(({ metadata, role: nextRole }) => {
    const state = JSON.stringify([metadata[AVATAR]?.tokenId, nextRole]);
    if (state === playerState) return;
    playerState = state;
    reload();
  });
  OBR.party.onChange((players) => {
    const gm = players.filter(p => p.role === "GM" || p.metadata?.[GAMEPLAY_MEMBER] === p.connectionId).map(({ connectionId }) => connectionId).sort().join();
    if (gm === partyGms) return;
    partyGms = gm;
    reload();
  });
  let gameplayRevision;
  let effectsSignature;
  function readRoom(metadata) {
    const nextEffects = conditionCatalog(metadata);
    const signature = JSON.stringify(nextEffects);
    if (signature !== effectsSignature) {
      effectsSignature = signature;
      effects = nextEffects;
      syncConditionActions(OBR, effects);
      redraw();
    }
    const state = metadata[GAMEPLAY];
    const revision = state?.revision + "/" + metadata["chat.overhead.hosting.v1"]?.term;
    if (revision !== gameplayRevision) { gameplayRevision = revision; reload(); }
  }
  OBR.room.onMetadataChange(readRoom);
  void OBR.room.getMetadata().then(readRoom).catch(console.error);
  OBR.scene.onReadyChange(reload);
  OBR.room.onPermissionsChange(reload);
  OBR.scene.items.onChange((items) => {
    itemRevision++;
    const previous = sceneItems;
    const before = lookup(selectedId);
    sceneItems = items;
    const after = lookup(selectedId);
    const change = avatarChanges(before, after);
    if (change.identity || change.grants) reload();
    else if (change.bar) redraw();
    else if (role === "GM" && hotbarMode(OBR) === "quickbar" && savedAvatarMode() === "talk" &&
      savedAvatarSlots().some(id => {
        if (!id) return false;
        const old = previous.find(item => item.id === id && isPublicToken(item));
        const next = lookup(id);
        return Boolean(old) !== Boolean(next) || old?.name !== next?.name || old?.image?.url !== next?.image?.url;
      })) redraw();
  });
  const displayKeys = new Set([skillCacheKey(OBR), bindingStorageKey(OBR), weaponLabelStorageKey(OBR), hotbarSlotKeysStorageKey(OBR),
    hotbarStorageKey(OBR, "mode"), avatarKey() + ":mode", avatarKey() + ":slots"]);
  window.addEventListener("storage", ({ key }) => {
    if (key === null || key === avatarKey()) reload();
    else if (displayKeys.has(key)) redraw();
  });
  const roomKeys = {
    "generic-panel": () => toggleGenericActionPanel(OBR),
    "camera-follow": cameraFollowPreference(OBR).toggle,
    "hotbar-toggle": () => sendHotbarCommand(OBR, "toggle"),
    "hotbar-mode": () => sendHotbarCommand(OBR, "mode"),
    keyboard: () => openKeyboard(OBR),
    "chat-command": async () => {
      await OBR.action.open();
      requestChatShortcut(OBR, "chat-command");
    },
    "saving-throw": () => openSavingThrow(OBR),
  };
  document.addEventListener("keydown", (event) => {
    if (handleAssignmentShortcut(event, role, () => openSelectedAssignment(OBR))) return;
    handleRoomKey(OBR, event, roomKeys);
  });
  redraw();
  reload();
});
