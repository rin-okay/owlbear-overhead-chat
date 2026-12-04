import { tokenProfile } from "./token-profile.js?v=4.2.15";
import OBR from "./obr.js";
import { setupAvatarCreator } from "./avatar-creator.js?v=4.2.15";
import { BUILTIN_EMOTES } from "./emotes.js?v=4.0.0";
import { QUICKBAR_TYPES, quickbarActionKey, quickbarActionName, quickbarActionType } from "./quickbar-actions.js?v=4.2.22";
import { isPublicToken } from "./rules.js?v=4.2.15";
import { bindingStorageKey, eventChord } from "./key-bindings.js?v=4.2.22";
import { hudHotbarSlots } from "./hud-hotbar-slots.js?v=4.2.22";
import { hotbarSlotKeysStorageKey, MAX_HOTBAR_SLOTS, MIN_HOTBAR_SLOTS, resizeHotbarSlotLayout, setHotbarSlotKey } from "./hotbar-slot-layout.js?v=4.2.22";
import { sendHotbarCommand } from "./hotbar.js?v=4.2.23";
import {
  savedAvatarSlots, saveAvatarSlot, savedAvatarMode, saveAvatarMode,
  savedQuickbarSlots, saveQuickbarSlot,
} from "./session.js?v=4.2.15";

export function setupAvatarPanel(panel, openDialog = (open) => open()) {
  const list = panel.querySelector("#avatar-slots");
  const talkPanel = panel.querySelector("#avatar-talk-panel");
  const changePanel = panel.querySelector("#avatar-change-panel");
  const talkButton = panel.querySelector("#avatar-talk");
  const changeButton = panel.querySelector("#avatar-change");
  const views = [
    ["talk", talkButton, talkPanel],
    ["change", changeButton, changePanel],
  ];
  const creatorButton = panel.querySelector("#avatar-creator");
  const creatorPanel = panel.querySelector("#avatar-creator-panel");
  if (creatorButton && creatorPanel) {
    views.push(["creator", creatorButton, creatorPanel]);
    setupAvatarCreator(creatorPanel, openDialog);
  }

  const status = talkPanel.querySelector("[role=status]");
  let canTalk = false;
  const selects = Array.from({ length: 9 }, (_, index) => {
    const row = document.createElement("label");
    row.append(String(index + 1));
    const select = document.createElement("select");
    select.disabled = true;
    select.addEventListener("change", () => {
      if (canTalk) saveAvatarSlot(index, select.value);
    });
    row.append(select);
    list.append(row);
    return select;
  });
  let revision = 0;
  let lastChoices;

  const { setToken: setQuickbarToken, showActions } = setupHud(changePanel, openDialog);

  let activeView = "change";
  function selectView(mode) {
    activeView = mode;
    for (const [id, button, view] of views) {
      button.setAttribute("aria-pressed", String(id === mode));
      view.hidden = id !== mode;
    }
  }

  for (const [mode, button] of views) {
    button.addEventListener("click", () => {
      if (mode === "talk" && !canTalk) return;
      if (canTalk && (mode === "talk" || mode === "change")) saveAvatarMode(mode);
      selectView(mode);
      if (mode === "talk") void loadTokens();
    });
  }
  const refresh = (items, role) => {
    const gm = role === "GM";
    if (gm !== canTalk) {
      canTalk = gm;
      talkButton.hidden = !gm;
      if (activeView === "talk" || activeView === "change") selectView(gm ? savedAvatarMode() : "change");
      ++revision;
    }
    return loadTokens(items);
  };
  return { refresh, showActions, setQuickbarToken };

  async function loadTokens(items) {
    if (!canTalk || panel.hidden || talkPanel.hidden) return;
    const requested = ++revision;
    try {
      const ready = await OBR.scene.isReady();
      const tokens = ready ? (items ?? await OBR.scene.items.getItems()) : [];
      if (requested !== revision || panel.hidden || talkPanel.hidden) return;
      const choices = tokens.filter((token) => isPublicToken(token) && !token.locked)
        .map(({ id, name }) => ({ id, name: name || "Unnamed token" }))
        .sort((a, b) => a.name.localeCompare(b.name));
      status.textContent = ready ? "" : "Open a scene to assign avatars.";
      const signature = JSON.stringify([ready, choices, savedAvatarSlots()]);
      if (signature === lastChoices) return;
      lastChoices = signature;
      for (const [index, select] of selects.entries()) {
        const saved = savedAvatarSlots()[index];
        select.replaceChildren(new Option("No avatar", ""));
        if (saved && !choices.some(({ id }) => id === saved)) {
          select.add(new Option("Unavailable token", saved));
        }
        for (const { id, name } of choices) select.add(new Option(name, id));
        select.value = saved;
        select.disabled = !ready;
      }
    } catch {
      if (requested === revision) status.textContent = "Couldn’t load scene tokens.";
    }
  }
}

function setupHud(panel, openDialog) {
  const quickbarPanel = panel.querySelector("#hud-quickbar-panel");
  const helpToggle = panel.querySelector("#quickbar-help-toggle");
  const help = panel.querySelector("#quickbar-help");
  helpToggle?.addEventListener("click", () => {
    help.hidden = !help.hidden;
    helpToggle.setAttribute("aria-expanded", String(!help.hidden));
  });
  if (!quickbarPanel) {
    panel.querySelector("#open-quickbar")?.addEventListener("click", () => {
      void sendHotbarCommand(OBR, "open-quickbar").catch(console.error);
    });
    return setupQuickbar(panel, openDialog);
  }
  const hotbarPanel = panel.querySelector("#hud-hotbar-panel");
  const hotbarList = panel.querySelector("#hud-hotbar-slots");
  const hotbarStatus = panel.querySelector("#hud-hotbar-status");
  const addSlot = panel.querySelector("#hud-hotbar-add");
  const quickbar = setupQuickbar(quickbarPanel, openDialog);
  const quickbarButton = panel.querySelector("#hud-quickbar");
  const hotbarButton = panel.querySelector("#hud-hotbar");
  let token;
  let actions = [];
  let capture;
  let signature;
  let slotCount = 0;

  function drawHotbar(focusSlot) {
    if (hotbarPanel.hidden) return;
    const slots = hudHotbarSlots(OBR, token, actions);
    slotCount = slots.length;
    if (addSlot) addSlot.hidden = slotCount >= MAX_HOTBAR_SLOTS;
    const next = JSON.stringify(slots);
    if (signature === next) return;
    signature = next;
    hotbarList.replaceChildren(...slots.map(({ key, name }, index) => {
      const row = document.createElement("li");
      row.className = "avatar-art-slot hotbar-key-row";
      const button = document.createElement("button");
      button.type = "button";
      button.dataset.slot = index;
      const chord = document.createElement("kbd");
      chord.textContent = key || "Unassigned";
      const dash = document.createElement("span");
      dash.textContent = "–";
      dash.setAttribute("aria-hidden", "true");
      const label = document.createElement("span");
      label.textContent = name || "No action";
      button.setAttribute("aria-label", "Change key for slot " + (index + 1) + ": " + chord.textContent + ", " + label.textContent);
      button.append(chord);
      row.append(button, dash, label);
      if (index >= MIN_HOTBAR_SLOTS) {
        const remove = document.createElement("button");
        remove.className = "hotbar-entry-control";
        remove.type = "button";
        remove.textContent = "−";
        remove.setAttribute("aria-label", "Remove Hotbar slot " + (index + 1));
        remove.title = "Remove slot";
        remove.addEventListener("click", () => changeSlotCount(index));
        row.append(remove);
      }
      return row;
    }));
    if (focusSlot !== undefined) hotbarList.querySelector(`button[data-slot="${focusSlot}"]`)?.focus();
  }

  function clearCapture() {
    capture?.removeAttribute("data-capture");
    capture = undefined;
    hotbarStatus.textContent = "";
  }

  function changeSlotCount(removeIndex) {
    clearCapture();
    const focusSlot = removeIndex === undefined ? slotCount : Math.min(removeIndex, slotCount - 2);
    try {
      resizeHotbarSlotLayout(OBR, slotCount, removeIndex);
      drawHotbar(focusSlot);
    } catch {
      hotbarStatus.textContent = "Couldn’t change the Hotbar size.";
    }
  }

  addSlot?.addEventListener("click", () => changeSlotCount());
  hotbarList.addEventListener("click", (event) => {
    const button = event.target.closest("button[data-slot]");
    if (!button) return;
    clearCapture();
    capture = button;
    button.setAttribute("data-capture", "");
    hotbarStatus.textContent = "Press the key to display in slot " + (Number(button.dataset.slot) + 1) + ".";
  });
  hotbarList.addEventListener("focusout", (event) => {
    if (event.target === capture) clearCapture();
  });
  hotbarList.addEventListener("keydown", (event) => {
    if (event.target !== capture || event.key === "Tab") return;
    event.stopPropagation();
    event.preventDefault();
    if (event.key === "Escape") return clearCapture();
    const chord = eventChord(event);
    if (!chord || event.repeat) return;
    const index = Number(capture.dataset.slot);
    clearCapture();
    try {
      setHotbarSlotKey(OBR, index, chord);
      drawHotbar(index);
    } catch {
      hotbarStatus.textContent = "Couldn’t save this Hotbar slot.";
    }
  });

  function chooseHotbar(showHotbar) {
    clearCapture();
    quickbarPanel.hidden = showHotbar;
    hotbarPanel.hidden = !showHotbar;
    quickbarButton.setAttribute("aria-pressed", String(!showHotbar));
    hotbarButton.setAttribute("aria-pressed", String(showHotbar));
    drawHotbar();
    const command = showHotbar ? "toggle" : "mode";
    const status = showHotbar ? hotbarStatus : quickbarPanel.querySelector("[role=status]");
    void sendHotbarCommand(OBR, command).catch(() => { status.textContent = "Couldn’t change the bar."; });
  }

  quickbarButton.addEventListener("click", () => chooseHotbar(false));
  hotbarButton.addEventListener("click", () => chooseHotbar(true));
  window.addEventListener("storage", ({ key }) => {
    if (key === null || key === bindingStorageKey(OBR) || key === hotbarSlotKeysStorageKey(OBR)) {
      clearCapture();
      drawHotbar();
    }
  });
  return {
    setToken(next) {
      token = next;
      quickbar.setToken(next);
      drawHotbar();
    },
    showActions(next) {
      actions = next;
      quickbar.showActions(next);
      drawHotbar();
    },
  };
}

function setupQuickbar(panel, openDialog) {
  const list = panel.querySelector("#avatar-art-slots");
  const status = panel.querySelector("[role=status]");
  const picker = panel.querySelector("#avatar-scene-art");
  const source = panel.querySelector("#avatar-art-source");
  const use = panel.querySelector("#avatar-art-use");
  const cancel = panel.querySelector("#avatar-art-cancel");
  let token;
  let revision = 0;
  let actions = [];
  let slots = savedQuickbarSlots();
  let pending;
  let opening = false;
  let saving = false;
  const drafts = new Map();

  function closePicker(restoreFocus = false) {
    const previous = pending;
    pending = undefined;
    picker.hidden = true;
    source.replaceChildren();
    if (restoreFocus) previous?.control.focus();
  }

  function setToken(next) {
    const changed = next?.id !== token?.id;
    const profileChanged = JSON.stringify(tokenProfile(next).quickbar) !==
      JSON.stringify(tokenProfile(token).quickbar);
    const redraw = changed || profileChanged || next?.locked !== token?.locked || next?.name !== token?.name;
    token = next;
    if (changed) {
      revision++;
      drafts.clear();
      closePicker();
      status.textContent = "";
    }
    if (redraw) render();
  }

  function selectedToken() {
    const chosen = token;
    const at = revision;
    return { chosen, current: () => at === revision && chosen?.id === token?.id && !token?.locked };
  }

  async function save(operation, message = "") {
    if (!token || token.locked || saving) return;
    const { chosen, current } = selectedToken();
    saving = true;
    status.textContent = "";
    render();
    try {
      await operation(chosen, current);
      if (current()) {
        const [updated] = await OBR.scene.items.getItems([chosen.id]);
        if (current() && updated) { token = updated; status.textContent = message; }
      }
    } catch (error) {
      if (current()) status.textContent = error.message || "Couldn’t save this quickbar.";
    } finally {
      saving = false;
      render();
    }
  }

  function saveSlot(index, value) {
    return save((chosen, current) => saveQuickbarSlot(chosen, index, value, current));
  }

  function assignImage(index, kind, asset) {
    const value = kind === "avatar" ? { kind, artwork: asset }
      : { kind, emote: { image: asset.image }, name: asset.name };
    drafts.delete(index);
    return saveSlot(index, value);
  }

  async function chooseImage(index, kind, control) {
    if (opening || saving || !token) return;
    const { current } = selectedToken();
    opening = true;
    closePicker();
    render();
    status.textContent = "";
    try {
      let assets;
      try {
        assets = await openDialog(() =>
          OBR.assets.downloadImages(false, undefined, kind === "avatar" ? "CHARACTER" : undefined));
      } catch {
        if (!await OBR.scene.isReady()) throw Error("Open a scene to choose an image from one of your tokens.");
        const tokens = await OBR.scene.items.getItems((item) => item.type === "IMAGE" &&
          item.visible === true && item.createdUserId === OBR.player.id && (kind === "emote" || isPublicToken(item)));
        if (!current() || panel.closest("[hidden]")) return;
        if (!tokens.length) throw Error("The assets picker is unavailable. Place the image in the scene first, or ask the GM to assign you as its owner.");
        tokens.sort((left, right) => (left.name || "").localeCompare(right.name || ""));
        source.replaceChildren(...tokens.map((item) => new Option(item.name || "unnamed image", item.id)));
        pending = { index, kind, control, tokens };
        picker.hidden = false;
        status.textContent = "Choose an image for slot " + ((index + 1) % 10) + ".";
        source.focus();
        return;
      }
      if (!current()) return;
      const [asset] = assets;
      if (!asset) return;
      if (kind === "avatar" && asset.type !== "CHARACTER") throw Error("Choose an image from Characters.");
      await assignImage(index, kind, asset);
    } catch (error) {
      if (current()) status.textContent = error.message || "Couldn’t load this image.";
    } finally {
      opening = false;
      render();
    }
  }

  use.addEventListener("click", () => {
    if (!pending) return;
    const { index, kind, tokens } = pending;
    const image = tokens.find(({ id }) => id === source.value);
    if (!image) return;
    closePicker(true);
    void assignImage(index, kind, image);
  });
  cancel.addEventListener("click", () => {
    closePicker(true);
    status.textContent = "";
  });

  const rows = Array.from({ length: 10 }, (_, index) => {
    const key = (index + 1) % 10;
    const number = document.createElement("span");
    number.textContent = key;
    const row = document.createElement("div");
    row.className = "avatar-art-slot";
    const type = document.createElement("select");
    type.setAttribute("aria-label", "slot " + key + " type");
    for (const [id, name] of [["", "empty"], ["avatar", "avatar"], ["emote", "emote"], ...Object.entries(QUICKBAR_TYPES)]) {
      type.add(new Option(name, id));
    }
    const art = document.createElement("button");
    art.type = "button";
    const emote = document.createElement("select");
    emote.setAttribute("aria-label", "slot " + key + " emote");
    const action = document.createElement("select");
    action.setAttribute("aria-label", "slot " + key + " action");
    type.addEventListener("change", () => {
      if (pending?.index === index) closePicker();
      if (type.value) {
        drafts.set(index, type.value);
        render();
      } else {
        drafts.delete(index);
        void saveSlot(index, null);
      }
    });
    art.addEventListener("click", () => void chooseImage(index, "avatar", art));
    emote.addEventListener("change", () => {
      if (emote.value === "custom") {
        void chooseImage(index, "emote", emote);
      } else if (Object.hasOwn(BUILTIN_EMOTES, emote.value)) {
        if (pending?.index === index) closePicker();
        drafts.delete(index);
        void saveSlot(index, { kind: "emote", emote: { id: emote.value } });
      }
    });
    action.addEventListener("change", () => {
      const selection = actions.find(entry => entry.key === action.value && entry.type === type.value);
      if (!selection) return;
      drafts.delete(index);
      void saveSlot(index, selection.slot);
    });
    row.append(number, type, art, emote, action);
    list.append(row);
    return { type, art, emote, action };
  });

  function render() {
    slots = savedQuickbarSlots(token);
    const disabled = !token || token.locked || saving || opening;
    if (!token) status.textContent = "Choose an avatar to edit its quickbar.";
    if (token?.locked) status.textContent = "Unlock this token to edit its quickbar.";
    rows.forEach(({ type, art, emote, action }, index) => {
      const value = slots[index];
      type.value = drafts.get(index) ?? quickbarActionType(value);
      type.disabled = art.disabled = emote.disabled = action.disabled = disabled;
      art.hidden = type.value !== "avatar";
      emote.hidden = type.value !== "emote";
      action.hidden = !Object.hasOwn(QUICKBAR_TYPES, type.value);
      art.textContent = value?.artwork?.name ?? "choose art";
      art.title = art.textContent;
      emote.replaceChildren(new Option("choose emote", ""),
        ...Object.entries(BUILTIN_EMOTES).map(([id, glyph]) => new Option(glyph + " " + id, id)),
        new Option("choose asset…", "custom"));
      if (value?.emote?.image) emote.add(new Option(value.name || "custom image", "image"));
      emote.value = value?.emote?.id ?? (value?.emote?.image ? "image" : "");
      const choices = actions.filter(entry => entry.type === type.value);
      const key = quickbarActionType(value) === type.value ? quickbarActionKey(value) : "";
      action.replaceChildren(new Option(choices.length ? "choose action" : "no granted actions", ""),
        ...choices.map(entry => new Option(entry.name, entry.key)));
      if (key && !choices.some(entry => entry.key === key)) {
        action.add(new Option(quickbarActionName(value) + " (unavailable)", key));
      }
      action.value = key;
    });
  }

  render();
  return { setToken, showActions(next) {
    if (JSON.stringify(next) === JSON.stringify(actions)) return;
    actions = next;
    render();
  } };
}
