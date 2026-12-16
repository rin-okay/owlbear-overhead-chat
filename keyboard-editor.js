import { groupedActions, setActionLabel } from "./action-groups.js?v=4.8.17";
import { gameplayConnections, skillExecutor } from "./gameplay.js?v=4.8.17";
import { avatarActionGrants, canBindAvatarAction } from "./keyboard-availability.js?v=4.8.17";
import { AVATAR, canSpeak } from "./rules.js?v=4.8.17";
import { savedAvatar } from "./session.js?v=4.8.17";
import { conditionCatalog } from "./conditions.js?v=4.8.17";
import { SKILL_CHANGED, SKILL_REQUEST, SKILL_RESULT, rememberCustomSkills, skillCacheKey } from "./skills.js?v=4.8.17";
import OBR from "./obr.js";
import {
  KEY_ACTIONS, KEYBOARD_KEYS, INTERNATIONAL_KEYS, FIXED_KEYS, KEYBOARD_LAYOUTS, MODIFIERS, actionForEvent, assignBinding, bindingLabel, bindingStorageKey, editableTarget, eventChord,
  automaticSkillHotkeys, keyLabel, readKeyboard, resolveBindings, setKeyboardLayout, syncConditionActions, syncKeyboardLayout, syncWeaponActions, unassignedSpellDefaults, weaponLabelStorageKey, writeKeyboard,
} from "./key-bindings.js?v=4.8.17";
import { connectKeyboardEditor, isFixedKeyboardShortcut, KEYBOARD_MODAL } from "./keyboard-shortcuts.js?v=4.8.17";

OBR.onReady(() => {
  const board = document.querySelector("#board");
  const extraKeys = document.querySelector("#international-keys");
  const layers = document.querySelector("#modifiers");
  const renderGroups = groupedActions(document.querySelector("#actions"));
  const selection = document.querySelector("#selection");
  const filter = document.querySelector("#filter");
  const showAll = document.querySelector("#show-all");
  const feedback = document.querySelector("#feedback");
  const transferType = "application/x-overhead-chat-action";
  const layoutSelect = document.querySelector("#keyboard-layout");
  const layoutStatus = document.querySelector("#layout-status");
  layoutSelect.replaceChildren(...Object.entries(KEYBOARD_LAYOUTS).map(([value, label]) => new Option(label, value)));
  let { overrides, layout, layoutMode, detectedLayout } = readKeyboard(OBR);
  let detecting = false;
  let bindings = resolveBindings(overrides);
  let layer = 0;
  const previewLayers = [...new Set(Object.values(KEY_ACTIONS).filter((action) => action.base).map((action) => action.modifiers))]
    .sort((a, b) => a - b);
  let selected;
  let capturing = false;
  let catalog = conditionCatalog();
  let avatarId;
  let avatar;
  let actor;
  let permissions = [];
  let avatarRevision = 0;
  let pendingWeapons;
  let grantSignature;
  let grants = avatarActionGrants(undefined, undefined, [], catalog);
  const available = id => canBindAvatarAction(KEY_ACTIONS[id], grants);

  function button(label, click) {
    const node = document.createElement("button");
    node.type = "button";
    node.textContent = label;
    if (click) node.addEventListener("click", click);
    return node;
  }

  function refresh(message) {
    bindings = resolveBindings(overrides, unassignedSpellDefaults(avatar));
    render();
    if (message) feedback.textContent = message;
  }

  function save(next, message) {
    try {
      writeKeyboard(OBR, { overrides: next });
      overrides = next;
      refresh(message);
    } catch {
      feedback.textContent = "Your browser couldn’t save the bindings.";
    }
  }

  function loadSettings() {
    const controlled = actor && canSpeak(actor, avatar, permissions) && !avatar.locked ? avatar : undefined;
    ({ overrides, layout, layoutMode, detectedLayout } = readKeyboard(OBR, controlled));
    if (selected && !available(selected)) {
      selected = undefined;
      capturing = false;
    }
    refresh();
  }

  async function detectLayout() {
    if (detecting || layoutMode !== "auto") return;
    detecting = true;
    renderLayoutStatus();
    await syncKeyboardLayout(OBR);
    detecting = false;
    loadSettings();
  }

  function renderLayoutStatus() {
    layoutSelect.value = layoutMode;
    layoutStatus.textContent = layoutMode !== "auto" ? ""
      : detecting ? "Detecting keyboard layout…"
      : detectedLayout ? "Using the last detected browser labels. Choose a layout if they differ from your keys."
      : "Auto couldn’t read your keyboard. US labels are shown. Choose your layout if they differ from your keys.";
  }

  function choose(id, capture = false) {
    if (!available(id)) return;
    if (layer !== 0) {
      layer = 0;
      renderLayout();
    }
    selected = id;
    capturing = capture;
    if (capture) {
      document.activeElement?.blur();
      feedback.textContent = "Press a key without modifiers for " + KEY_ACTIONS[id].label + ".";
    } else {
      feedback.textContent = "Choose a key for " + KEY_ACTIONS[id].label + ".";
    }
    paintSelection();
    for (const node of document.querySelectorAll("[data-action]")) {
      node.setAttribute("aria-pressed", String(node.dataset.action === id));
    }
  }

  function assign(id, next) {
    const action = KEY_ACTIONS[id];
    if (!available(id) || action.base || layer !== 0) return;
    const replaced = next && occupant(next.code, next.modifiers);
    selected = id;
    capturing = false;
    save(assignBinding(overrides, id, next, unassignedSpellDefaults(avatar)), next
      ? action.label + " → " + bindingLabel(next, layout) + (replaced && replaced !== id ? ". " + KEY_ACTIONS[replaced].label + " is now unassigned." : ".")
      : action.label + " is now unassigned.");
  }

  function dragSource(node, id) {
    node.draggable = true;
    node.dataset.action = id;
    node.addEventListener("dragstart", (event) => {
      event.dataTransfer.effectAllowed = "move";
      event.dataTransfer.setData(transferType, id);
    });
    node.addEventListener("dblclick", () => choose(id, true));
  }

  function dropTarget(node, handle) {
    node.addEventListener("dragover", (event) => {
      if (!event.dataTransfer.types.includes(transferType)) return;
      event.preventDefault();
      event.dataTransfer.dropEffect = "move";
      node.classList.add("drop");
    });
    node.addEventListener("dragleave", () => node.classList.remove("drop"));
    node.addEventListener("drop", (event) => {
      if (!event.dataTransfer.types.includes(transferType)) return;
      event.preventDefault();
      node.classList.remove("drop");
      handle(event.dataTransfer.getData(transferType));
    });
  }

  function occupant(code, modifiers) {
    return Object.keys(bindings).find((id) => bindings[id]?.code === code && bindings[id].modifiers === modifiers);
  }

  function renderLayout() {
    const toggles = [0, ...previewLayers].map((mask) => {
      const label = mask ? MODIFIERS.filter(([bit]) => mask & bit).map(([, name]) => name).join("+") : "Plain";
      const toggle = button(label, () => {
        layer = mask;
        selected = undefined;
        capturing = false;
        feedback.textContent = mask ? "Preview only. Change base bindings in Plain." : "";
        renderLayout();
        renderSidebar();
        paintSelection();
      });
      toggle.setAttribute("aria-pressed", String(mask === layer));
      return toggle;
    });
    layers.replaceChildren(...toggles);
    const left = board.scrollLeft;
    const keys = document.createElement("div");
    keys.className = "ansi-keyboard";
    for (const { code, x, y, width, height, fixed } of KEYBOARD_KEYS) {
      const key = renderKey(code, fixed);
      key.style.gridColumn = `${x + 1} / span ${width}`;
      key.style.gridRow = `${y} / span ${height}`;
      keys.append(key);
    }
    board.replaceChildren(keys);
    board.scrollLeft = left;
    extraKeys.replaceChildren(...INTERNATIONAL_KEYS.map((code) => renderKey(code)));
  }

  function renderKey(code, fixed = false) {
    const bound = fixed ? undefined : occupant(code, layer);
    const id = available(bound) ? bound : undefined;
    const actionName = fixed ? FIXED_KEYS.find(([key]) => key === code)?.[1] : KEY_ACTIONS[id]?.label;
    const editable = !layer && !fixed;
    const key = editable ? button("", () => {
      if (selected && selected !== id) assign(selected, { code, modifiers: 0 });
      else if (id) choose(id);
    }) : document.createElement("span");
    key.className = "key" + (id ? " bound" : fixed ? " fixed-key" : "");
    key.dataset.code = code;
    const name = fixed ? keyLabel(code) : bindingLabel({ code, modifiers: layer }, layout);
    const description = actionName ? name + " · " + actionName : name;
    key.setAttribute("aria-label", description + (fixed ? " · fixed" : ""));
    key.title = description + (fixed ? " · fixed" : "");
    const glyph = document.createElement("kbd");
    glyph.textContent = keyLabel(code, fixed ? undefined : layout);
    key.append(glyph);
    if (actionName) {
      const label = document.createElement("small");
      label.textContent = actionName;
      key.append(label);
    }
    if (editable) {
      if (id) {
        dragSource(key, id);
        if (id === selected) key.setAttribute("aria-pressed", "true");
      }
      dropTarget(key, (source) => assign(source, { code, modifiers: 0 }));
    }
    return key;
  }

  function renderSidebar() {
    const query = filter.value.trim().toLowerCase();
    const actions = Object.values(KEY_ACTIONS).filter(({ id, label, group, base }) =>
      !base && available(id) && (showAll.checked || !bindings[id]) && (label + " " + group).toLowerCase().includes(query));
    renderGroups(actions, ({ id, label }) => {
      const action = button("", () => choose(id));
      setActionLabel(action, label);
      action.setAttribute("aria-pressed", String(id === selected));
      if (bindings[id]) {
        const shortcut = document.createElement("kbd");
        shortcut.textContent = bindingLabel(bindings[id], layout);
        action.append(shortcut);
      }
      dragSource(action, id);
      return action;
    }, "No matching actions.");
  }

  function render() {
    renderLayoutStatus();
    renderLayout();
    renderSidebar();
    paintSelection();
  }

  function paintSelection() {
    selection.replaceChildren();
    if (!selected) return;
    const name = document.createElement("span");
    name.textContent = KEY_ACTIONS[selected].label + " · " + bindingLabel(bindings[selected], layout);
    selection.append(name);
    if (!capturing) selection.append(button("Press a key", () => choose(selected, true)));
    if (bindings[selected]) selection.append(button("Unassign", () => assign(selected, null)));
    selection.append(button(capturing ? "Cancel capture" : "Clear selection", () => {
      selected = undefined;
      capturing = false;
      feedback.textContent = "";
      render();
    }));
  }

  const notifyClosing = connectKeyboardEditor();
  const close = () => {
    notifyClosing();
    void OBR.modal.close(KEYBOARD_MODAL).catch(console.error);
  };
  const closeButton = document.querySelector("#close");
  closeButton.addEventListener("click", close);
  closeButton.focus({ preventScroll: true });
  document.querySelector("#reset").addEventListener("click", () => {
    selected = undefined;
    capturing = false;
    layer = 0;
    save({}, "Default bindings restored.");
  });
  layoutSelect.addEventListener("change", () => {
    try {
      setKeyboardLayout(OBR, layoutSelect.value);
      capturing = false;
      loadSettings();
      void detectLayout();
    } catch {
      layoutSelect.value = layoutMode;
      feedback.textContent = "Your browser couldn’t save the keyboard layout.";
    }
  });
  showAll.addEventListener("change", renderSidebar);
  filter.addEventListener("input", renderSidebar);
  dropTarget(document.querySelector("#sidebar"), (id) => assign(id, null));

  document.addEventListener("keydown", (event) => {
    if (event.defaultPrevented || event.isComposing || event.keyCode === 229) return;
    const toggle = isFixedKeyboardShortcut(event) ||
      !capturing && !editableTarget(event.target) && actionForEvent(bindings, event)?.id === "keyboard";
    if (toggle || !capturing && event.key === "Escape") {
      event.preventDefault();
      event.stopImmediatePropagation();
      if (!event.repeat) close();
      return;
    }
    if (!capturing) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    if (event.repeat) return;
    const next = eventChord(event);
    if (!next) {
      if (event.key === "/" || event.code === "Slash") feedback.textContent = "Slash is reserved for chat commands.";
      else if (/^F\d+$/.test(event.code || event.key)) feedback.textContent = "Function keys are fixed. Press another key.";
      return;
    }
    if (next.modifiers !== 0) {
      feedback.textContent = "Modifier shortcuts follow their base key. Press a key without modifiers.";
      return;
    }
    assign(selected, next);
  }, true);
  render();
  window.addEventListener("storage", (event) => {
    if (event.key !== null && event.key !== skillCacheKey(OBR) && event.key !== bindingStorageKey(OBR) && event.key !== weaponLabelStorageKey(OBR)) return;
    loadSettings();
  });
  async function requestWeaponNames() {
    const tokenId = avatar?.id;
    if (!tokenId || !grants.weapons.size && !grants.rangedWeapons.size) return;
    const request = { tokenId, requestId: crypto.randomUUID() };
    pendingWeapons = request;
    const authority = await gameplayConnections(OBR);
    const host = skillExecutor(authority, authority.self, "list");
    if (pendingWeapons !== request || avatar?.id !== tokenId || !host) return;
    request.host = host.connectionId;
    request.player = authority.self.connectionId;
    await OBR.broadcast.sendMessage(SKILL_REQUEST, {
      requestId: request.requestId, tokenId, type: "list", executor: request.host,
      ...(!authority.gm ? { gameplayRevision: authority.state.revision } : {}),
    }, { destination: "ALL" });
  }

  OBR.broadcast.onMessage(SKILL_RESULT, ({ connectionId, data }) => {
    const request = pendingWeapons;
    if (!request || request.tokenId !== avatar?.id || request.host !== connectionId ||
        data?.requestId !== request.requestId || data.connectionId !== request.player || data.tokenId !== request.tokenId) return;
    pendingWeapons = undefined;
    if (Array.isArray(data.weapons) && Array.isArray(data.rangedWeapons)) {
      syncWeaponActions(OBR, data.weapons, data.rangedWeapons, data.weaponLabels);
      rememberCustomSkills(OBR, data.customSkills);
      loadSettings();
    }
  });
  OBR.broadcast.onMessage(SKILL_CHANGED, () => void requestWeaponNames().catch(console.error));
  OBR.party.onChange(() => void requestWeaponNames().catch(console.error));

  function refreshGrants() {
    const next = avatarActionGrants(actor, avatar, permissions, catalog);
    const signature = JSON.stringify([avatar?.id, [...next.skills], [...next.effects], [...next.weapons],
      [...next.rangedWeapons], [...unassignedSpellDefaults(avatar)], automaticSkillHotkeys(avatar)]);
    const weaponGrantsChanged = JSON.stringify([[...grants.weapons], [...grants.rangedWeapons]]) !==
      JSON.stringify([[...next.weapons], [...next.rangedWeapons]]);
    grants = next;
    if (signature === grantSignature) return false;
    grantSignature = signature;
    syncWeaponActions(OBR, grants.weapons, grants.rangedWeapons);
    if (weaponGrantsChanged || pendingWeapons?.tokenId !== avatar?.id) {
      void requestWeaponNames().catch(console.error);
    }
    return true;
  }

  async function refreshAvatar() {
    const version = ++avatarRevision;
    const [ready, metadata, role, currentPermissions] = await Promise.all([
      OBR.scene.isReady(), OBR.player.getMetadata(), OBR.player.getRole(), OBR.room.getPermissions(),
    ]);
    const id = ready && (metadata[AVATAR]?.tokenId ?? savedAvatar());
    const [token] = id ? await OBR.scene.items.getItems([id]) : [];
    if (version !== avatarRevision) return;
    avatarId = id;
    avatar = token;
    actor = { role, id: OBR.player.id };
    permissions = currentPermissions;
    if (refreshGrants()) loadSettings();
  }

  const updateConditions = (metadata) => {
    catalog = conditionCatalog(metadata);
    const actionsChanged = syncConditionActions(OBR, catalog);
    if (refreshGrants() || actionsChanged) loadSettings();
  };
  const avatarChanged = () => void refreshAvatar().catch(console.error);
  OBR.scene.onReadyChange((ready) => {
    if (!ready) {
      avatarRevision++;
      avatarId = avatar = undefined;
      if (refreshGrants()) loadSettings();
    } else avatarChanged();
  });
  OBR.scene.items.onChange((items) => {
    if (!avatarId) return;
    avatar = items.find(item => item.id === avatarId);
    if (refreshGrants()) loadSettings();
  });
  OBR.player.onChange(avatarChanged);
  OBR.room.onPermissionsChange(avatarChanged);
  avatarChanged();
  OBR.room.onMetadataChange(updateConditions);
  void OBR.room.getMetadata().then(updateConditions).catch(console.error);
  void detectLayout();
});
