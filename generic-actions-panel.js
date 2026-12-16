import { setupExportInput } from "./export-input.js?v=4.8.12";
import { conditionCatalog } from "./conditions.js?v=4.8.12";
import { resumeMoveWhenClosed } from "./chat-shortcut.js?v=4.8.12";
import { writeGenericActions } from "./generic-action-profile.js?v=4.8.12";
import { gameplayConnections, skillExecutor } from "./gameplay.js?v=4.8.12";
import { SKILL_REQUEST, SKILL_RESULT } from "./skills.js?v=4.8.12";
import OBR from "./obr.js";
import { genericActionTile } from "./generic-action-tile.js?v=4.8.12";
import { closeGenericActionWindow, GENERIC_EDITOR, openGenericActionPanel, watchGenericActionWindow } from "./generic-window.js?v=4.8.12";
import { chronicleDefinitionId, readChronicle } from "./chronicle-import.js?v=4.8.12";
import { cleanGenericAction, cleanGenericAnimation, genericActionId, genericActionLines, genericActionTooltip, genericActions, genericFromChronicle, GENERIC_OUTPUTS, GENERIC_TARGETS } from "./generic-actions.js?v=4.8.12";
import { setupFormulaEditor } from "./formula-editor.js?v=4.8.12";
import { AVATAR, canSpeak } from "./rules.js?v=4.8.12";
import { savedAvatar } from "./session.js?v=4.8.12";
import { ABILITIES } from "./stats.js?v=4.8.12";
import { tokenProfile } from "./token-profile.js?v=4.8.12";


export function setupGenericActionEditor(root, { writeChanges, close, openPanel }) {
  const newActionPreview = Symbol("new action");
  const get = key => root.querySelector("#generic-" + key);
  const status = get("status");
  const form = get("definition");
  const controls = form.elements;
  const rows = get("import-rows");
  const preview = get("preview");
  const menu = get("action-menu");
  const menuEdit = get("menu-edit");
  const menuDelete = get("menu-delete");
  let menuTarget;
  const tiles = new Map();
  let previewActions = new Map();
  const formulas = setupFormulaEditor(get("combat-fields"), { chooseType: true, inlineTypeFeedback: true });
  let token;
  let editing;
  let editingDraft;
  let busy = false;
  let drafts = [];
  let importing = false;
  let allowDelete = true;
  let sourceOptions = [];
  let effectOptions = [];
  let signature;
  let dragged;

  function putAnimationOptions(selected = controls.animationFrom.value) {
    const options = [new Option("No animation", ""), ...sourceOptions.map(({ kind, id, name }) =>
      new Option(name, JSON.stringify({ kind, id })))];
    if (selected && !options.some(option => option.value === selected)) {
      options.push(new Option("Unavailable attack", selected));
    }
    controls.animationFrom.replaceChildren(...options);
    controls.animationFrom.value = selected;
  }

  function putEffectOptions(selected = controls.appliedEffect.value) {
    const options = effectOptions.map(([id, name]) => new Option(name, id));
    if (selected && !effectOptions.some(([id]) => id === selected)) options.push(new Option("Unavailable condition", selected));
    controls.appliedEffect.replaceChildren(new Option("None", ""), ...options);
    controls.appliedEffect.value = selected;
  }

  controls.output.append(...Object.entries(GENERIC_OUTPUTS).map(([key, label]) => new Option(label, key)));
  controls.targetMode.append(...Object.entries(GENERIC_TARGETS).map(([key, label]) => new Option(label, key)));
  const saveOptions = () => [new Option("None", ""), ...Object.entries(ABILITIES).map(([key, label]) => new Option(label, key))];
  controls.saveAbility.append(...saveOptions());

  function showOutput() {
    get("check-fields").hidden = controls.output.value !== "check";
    get("combat-fields").hidden = controls.output.value !== "combat";
  }

  function edit(actionId, draft) {
    editing = actionId;
    editingDraft = draft;
    const action = draft?.data ?? genericActions(tokenProfile(token).genericActions)[actionId];
    form.hidden = false;
    if (importing) get("import-preview").hidden = true;
    get("save-action").textContent = importing ? "Save + Back" : "Save action";
    controls.label.value = action?.name ?? "";
    controls.output.value = action?.output ?? "announce";
    controls.targetMode.value = action?.targetMode ?? "target";
    controls.formula.value = action?.formula ?? "";
    controls.note.value = action?.text ?? "";
    controls.saveAbility.value = action?.saveAbility ?? "";
    putEffectOptions(action?.appliedEffect?.id ?? "");
    formulas.fill(action, "");
    putAnimationOptions(action?.animationFrom ? JSON.stringify(action.animationFrom) : "");
    get("remove").hidden = !allowDelete || !action || Boolean(draft);
    showOutput();
    renderPreview();
    controls.label.focus();
  }

  function editPreview(key, draft) {
    if (!form.hidden && key === (editingDraft?.key ?? editing ?? newActionPreview)) controls.label.focus();
    else edit(key, draft);
  }

  function closeActionMenu(restoreFocus = true) {
    menu.hidePopover();
    const target = menuTarget;
    menuTarget = undefined;
    if (restoreFocus) target?.origin.focus({ preventScroll: true });
    return target;
  }

  function showActionMenu(event, origin, key, draft) {
    event.preventDefault();
    if (!token || busy) return;
    menuTarget = { origin, key, draft };
    menuDelete.hidden = !draft && (!allowDelete || key === newActionPreview);
    if (!menu.matches(":popover-open")) menu.showPopover();
    const rect = origin.getBoundingClientRect();
    const left = event.clientX || rect.left;
    const top = event.clientY || rect.bottom;
    menu.style.left = Math.max(0, Math.min(left, window.innerWidth - menu.offsetWidth)) + "px";
    menu.style.top = Math.max(0, Math.min(top, window.innerHeight - menu.offsetHeight)) + "px";
    menuEdit.focus();
  }

  menuEdit.onclick = () => {
    const target = closeActionMenu();
    if (!target) return;
    const { key, draft } = target;
    if (draft ? drafts.includes(draft) : previewActions.has(key)) editPreview(key, draft);
  };

  menuDelete.onclick = () => {
    const target = closeActionMenu();
    if (target) void deleteAction(target.key, target.draft, target.origin);
  };

  async function deleteAction(key, draft, origin) {
    if (busy) return;
    if (!draft) return removeSavedAction(key, origin);
    const index = drafts.indexOf(draft);
    if (index < 0) return;
    drafts.splice(index, 1);
    draft.row.remove();
    if (editingDraft === draft) returnToImport();
    renderImportSelection();
    (drafts[index]?.button ?? drafts.at(-1)?.button ?? get("import")).focus();
    status.textContent = "Removed from this import.";
  }

  function quickDeleteButton(onClick) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "generic-quick-delete";
    button.textContent = "−";
    button.onclick = onClick;
    return button;
  }

  function nameDeleteButton(button, name, draft) {
    button.title = (draft ? "Remove from import: " : "Delete action: ") + name;
    button.setAttribute("aria-label", button.title);
  }

  function actionFields(readCombat = () => formulas.draft()) {
    return {
      name: controls.label.value.trim(), output: controls.output.value, text: controls.note.value, targetMode: controls.targetMode.value,
      formula: controls.formula.value, ...(controls.output.value === "combat" ? readCombat() : {}),
      saveAbility: controls.saveAbility.value,
      ...(controls.output.value === "combat" && controls.appliedEffect.value ?
        { appliedEffect: { id: controls.appliedEffect.value, target: "hit", logOnly: true } } : {}),
      animationFrom: controls.animationFrom.value ? JSON.parse(controls.animationFrom.value) : undefined,
    };
  }

  function savedActions() {
    const { genericActions: actions, genericActionOrder } = tokenProfile(token);
    return genericActions(actions, genericActionOrder);
  }

  function endDrag() {
    dragged = undefined;
    preview.querySelector(".generic-drop-target")?.classList.remove("generic-drop-target");
  }

  async function moveAction(key, order, from, to) {
    if (from < 0 || to < 0 || to >= order.length || from === to) return;
    order.splice(from, 1);
    order.splice(to, 0, key);
    if (await save([], order)) tiles.get(key)?.handle.focus({ preventScroll: true });
  }

  function reorderHandle(key, wrapper) {
    const handle = document.createElement("button");
    handle.type = "button";
    handle.className = "generic-reorder-handle";
    handle.textContent = "⠿";
    handle.draggable = true;
    handle.ondragstart = event => {
      if (busy || !token) {
        event.preventDefault();
        return;
      }
      dragged = { key, tokenId: token.id };
      event.dataTransfer.effectAllowed = "move";
      event.dataTransfer.setData("application/x-overhead-action", key);
      const rect = wrapper.getBoundingClientRect();
      event.dataTransfer.setDragImage(wrapper, event.clientX - rect.left, event.clientY - rect.top);
    };
    handle.ondragend = endDrag;
    const canDrop = () => dragged && dragged.tokenId === token?.id && dragged.key !== key && !busy && !handle.hidden;
    wrapper.ondragover = event => {
      if (!canDrop()) return;
      event.preventDefault();
      event.dataTransfer.dropEffect = "move";
      preview.querySelector(".generic-drop-target")?.classList.remove("generic-drop-target");
      wrapper.classList.add("generic-drop-target");
    };
    wrapper.ondragleave = event => {
      if (!wrapper.contains(event.relatedTarget)) wrapper.classList.remove("generic-drop-target");
    };
    wrapper.ondrop = event => {
      if (!canDrop()) return;
      event.preventDefault();
      const source = dragged.key;
      endDrag();
      const order = Object.keys(savedActions());
      void moveAction(source, order, order.indexOf(source), order.indexOf(key));
    };
    handle.onkeydown = event => {
      const offset = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -2, ArrowDown: 2 }[event.key];
      if (!Number.isInteger(offset) || busy) return;
      event.preventDefault();
      event.stopPropagation();
      const order = Object.keys(savedActions());
      const from = order.indexOf(key);
      void moveAction(key, order, from, from + offset);
    };
    return handle;
  }

  function renderPreview() {
    const saved = savedActions();
    const reorderable = Object.keys(saved).length > 1;
    const actions = new Map(Object.entries(saved).map(([key, data]) => [key, { data }]));
    for (const draft of drafts) {
      if (draft.check.checked) actions.set(draft.key, { data: draft.data, draft });
    }
    if (!form.hidden && (!editingDraft || editingDraft.check.checked)) {
      const data = actionFields();
      const key = editingDraft?.key ?? editing ?? newActionPreview;
      if (data.name) actions.set(key, { data, draft: editingDraft });
    }
    get("preview-empty").hidden = actions.size > 0;
    previewActions = actions;
    for (const [key, tile] of tiles) {
      if (!actions.has(key)) {
        tile.wrapper.remove();
        tiles.delete(key);
      }
    }
    let index = 0;
    for (const [key, { data, draft }] of actions) {
      const lines = genericActionLines(data);
      const label = lines.join("\n");
      let tile = tiles.get(key);
      if (tile?.label !== label) {
        const button = genericActionTile(data, () => editPreview(key, previewActions.get(key)?.draft));
        button.addEventListener("contextmenu", event => showActionMenu(event, button, key, previewActions.get(key)?.draft));
        if (tile) {
          tile.button.replaceWith(button);
          Object.assign(tile, { label, button });
        } else {
          const wrapper = document.createElement("div");
          wrapper.className = "generic-editor-tile";
          const remove = quickDeleteButton(() => {
            void deleteAction(key, previewActions.get(key)?.draft, remove);
          });
          const handle = reorderHandle(key, wrapper);
          wrapper.append(button, handle, remove);
          tile = { label, wrapper, button, remove, handle };
          tiles.set(key, tile);
        }
      }
      const title = genericActionTooltip(data);
      if (tile.button.title !== title) tile.button.title = title;
      tile.handle.hidden = !reorderable || !saved[key];
      if (!tile.handle.hidden) {
        tile.handle.title = "Drag to reorder " + data.name + ", or use the arrow keys";
        tile.handle.setAttribute("aria-label", tile.handle.title);
      }
      tile.remove.hidden = !draft && (!allowDelete || !saved[key]);
      if (!tile.remove.hidden) nameDeleteButton(tile.remove, data.name, draft);
      const before = preview.children[index++] ?? null;
      if (before !== tile.wrapper) preview.insertBefore(tile.wrapper, before);
    }
  }

  function returnToImport() {
    const button = editingDraft?.button ?? get("select-all");
    form.hidden = true;
    editing = editingDraft = undefined;
    get("import-preview").hidden = false;
    renderPreview();
    button.focus();
  }

  function clearImport() {
    importing = false;
    drafts = [];
    get("import-preview").hidden = true;
    renderPreview();
  }

  async function save(changes, order) {
    if (!token || busy) return;
    const id = token.id;
    busy = true;
    try {
      const updated = await writeChanges(id, changes, order);
      if (token?.id !== id) return;
      token = updated;
      renderPreview();
      status.textContent = order ? "Action order saved." : "Saved to " + (token.name || "the selected token") + ".";
      return true;
    } catch (error) { status.textContent = error.message; }
    finally { busy = false; }
  }

  get("close").hidden = !close;
  get("open-panel").hidden = !openPanel;
  get("close").onclick = () => void close?.().catch(console.error);
  function pressEscape(event) {
    if (event.key !== "Escape") return;
    if (menu.matches(":popover-open")) {
      event.preventDefault();
      event.stopPropagation();
      closeActionMenu();
      return;
    }
    if (importing && !form.hidden) {
      event.stopPropagation();
      returnToImport();
    } else if (close) void close().catch(console.error);
  }
  (close ? document : root).addEventListener("keydown", pressEscape);
  get("new").onclick = () => edit();
  get("open-panel").onclick = async () => {
    try { await openPanel(); } catch (error) { status.textContent = error.message; }
  };
  form.addEventListener("input", renderPreview);
  form.addEventListener("change", event => {
    if ((event.target === controls.appliedEffect || event.target === controls.saveAbility) && event.target.value) {
      controls.output.value = "combat";
    }
    if (event.target === controls.output && controls.output.value !== "combat") {
      controls.saveAbility.value = controls.appliedEffect.value = "";
    }
    showOutput();
    renderPreview();
  });
  get("combat-fields").addEventListener("click", event => {
    if (event.target.closest("button")) renderPreview();
  });
  form.onsubmit = async event => {
    event.preventDefault();
    if (controls.output.value === "combat" && formulas.focusMissingType()) {
      status.textContent = "";
      return;
    }
    try {
      const data = cleanGenericAction(actionFields(() => formulas.read(false)));
      if (editingDraft) {
        editingDraft.data = data;
        editingDraft.updateLabel();
        status.textContent = "";
        returnToImport();
        return;
      }
      const key = editing ?? "generic-" + crypto.randomUUID();
      if (await save([[key, data]])) {
        if (importing) returnToImport();
        else edit();
      }
    } catch (error) { status.textContent = error.message; }
  };
  async function removeSavedAction(key, origin) {
    if (!allowDelete || !genericActions(tokenProfile(token).genericActions)[key]) return;
    if (!await save([[key, null]])) return;
    if (editing === key && !editingDraft) {
      if (importing) returnToImport();
      else {
        form.hidden = true;
        editing = undefined;
        renderPreview();
      }
    }
    if (!origin.isConnected || origin.hidden || form.hidden && origin === get("remove")) {
      (preview.querySelector(".generic-tile") ?? get("new")).focus();
    }
  }
  get("remove").onclick = () => removeSavedAction(editing, get("remove"));
  const closeExportInput = setupExportInput(get("export-input"), [{ open: get("import"), label: "Chronicle" }],
    async (_source, text, current) => {
      if (!token) return false;
      const tokenId = token.id;
      const sheet = readChronicle(await text());
      const nextDrafts = await Promise.all(sheet.actions.map(async action => {
        const key = genericActionId(await chronicleDefinitionId("generic", action.id));
        const row = document.createElement("div");
        row.className = "import-action";
        const check = document.createElement("input");
        check.type = "checkbox";
        const button = document.createElement("button");
        button.type = "button";
        const draft = { key, data: genericFromChronicle(action, undefined, undefined, { draft: true }), row, check, button, updateLabel };
        const remove = quickDeleteButton(() => void deleteAction(key, draft, remove));
        const saveLabel = document.createElement("label");
        saveLabel.className = "import-save";
        const save = document.createElement("select");
        save.append(...saveOptions());
        saveLabel.append("Needs save", save);
        save.addEventListener("change", () => {
          if (save.value || draft.data.output === "combat") {
            draft.data = { ...draft.data, output: "combat", saveAbility: save.value };
            draft.updateLabel();
          }
        });
        function updateLabel() {
          nameDeleteButton(remove, draft.data.name, true);
          const needsType = draft.data.damageRows?.some(row => !row.type);
          button.textContent = draft.data.name + " · " + (needsType ? "Choose damage type" : GENERIC_OUTPUTS[draft.data.output]);
          button.title = genericActionTooltip(draft.data);
          save.value = draft.data.saveAbility ?? "";
          save.setAttribute("aria-label", "Needs save for " + draft.data.name);
          check.setAttribute("aria-label", "Import " + draft.data.name);
        }
        updateLabel();
        button.onclick = () => edit(key, draft);
        row.addEventListener("contextmenu", event => showActionMenu(event, button, key, draft));
        row.append(check, button, remove, saveLabel);
        return draft;
      }));
      if (!current() || token?.id !== tokenId) return false;
      drafts = nextDrafts;
      importing = true;
      form.hidden = true;
      editing = editingDraft = undefined;
      rows.replaceChildren(...drafts.map(draft => draft.row));
      get("import-preview").hidden = false;
      renderImportSelection();
      return true;
    });
  function renderImportSelection() {
    get("select-all").disabled = drafts.every(({ check }) => check.checked);
    renderPreview();
  }
  rows.addEventListener("change", renderImportSelection);
  get("select-all").onclick = () => {
    for (const { check } of drafts) check.checked = true;
    renderImportSelection();
  };
  get("cancel-import").onclick = clearImport;
  get("save-import").onclick = async () => {
    try {
      const selected = drafts.filter(draft => draft.check.checked);
      const pending = selected.find(({ data }) => data.damageRows?.some(row => !row.type));
      if (pending) {
        edit(pending.key, pending);
        status.textContent = "";
        formulas.focusMissingType();
        return;
      }
      const changes = selected.map(({ key, data }) => [key, data]);
      if (!changes.length) { status.textContent = "Select at least one action."; return; }
      if (await save(changes)) clearImport();
    } catch (error) { status.textContent = error.message; }
  };
  function show(item, options = sourceOptions, canDelete = true, sourceStatus = "", effects = conditionCatalog()) {
    const changed = item?.id !== token?.id;
    token = item;
    allowDelete = canDelete;
    const conditions = Object.entries(effects).map(([id, { name }]) => [id, name]).sort((a, b) => a[1].localeCompare(b[1]));
    const next = JSON.stringify([item?.name, savedActions(), options, canDelete, sourceStatus, conditions]);
    if (changed) {
      closeExportInput();
      endDrag();
      closeActionMenu(false);
      signature = undefined;
      form.hidden = true;
      editing = editingDraft = undefined;
      status.textContent = "";
      clearImport();
    }
    if (next === signature) return;
    signature = next;
    get("token-name").textContent = item ? item.name || "Unnamed character" : "Choose a token to edit its generic actions.";
    get("new").disabled = get("import").disabled = get("open-panel").disabled = !item;
    const value = controls.animationFrom.value;
    sourceOptions = options;
    effectOptions = conditions;
    putAnimationOptions(value);
    putEffectOptions();
    get("animation-status").textContent = item ? sourceStatus : "";
    get("remove").hidden = !allowDelete || editingDraft || !editing;
    renderPreview();
  }

  return { show, edit, report: message => { status.textContent = message; } };
}

async function requestAnimationOptions(obr, tokenId) {
  const authority = await gameplayConnections(obr);
  const executor = skillExecutor(authority, authority.self, "list");
  if (!executor) throw Error("No gameplay host is available to list animations.");
  const requestId = crypto.randomUUID();
  return new Promise((resolve, reject) => {
    const stop = obr.broadcast.onMessage(SKILL_RESULT, ({ connectionId, data }) => {
      if (connectionId !== executor.connectionId || data?.requestId !== requestId ||
          data.connectionId !== authority.self.connectionId || data.tokenId !== tokenId) return;
      if (!Array.isArray(data.genericAnimations)) return finish(Error("Couldn’t load animations for this token."));
      finish(undefined, data.genericAnimations.flatMap(entry => {
        const source = cleanGenericAnimation(entry);
        return source && typeof entry.name === "string" ? [{ ...source, name: entry.name }] : [];
      }));
    });
    const timeout = setTimeout(() => finish(Error("Couldn’t load animations for this token.")), 2800);
    function finish(error, options) {
      clearTimeout(timeout);
      stop();
      if (error) reject(error);
      else resolve(options);
    }
    void obr.broadcast.sendMessage(SKILL_REQUEST, {
      requestId, type: "list", tokenId, executor: executor.connectionId, genericAnimations: true,
      ...(!authority.gm ? { gameplayRevision: authority.state.revision } : {}),
    }, { destination: "ALL" }).catch(finish);
  });
}

const standalone = document.querySelector("#standalone-generic-editor");
if (standalone) OBR.onReady(async () => {
  const params = new URLSearchParams(location.search);
  const id = params.get("token");
  const fromTokenMenu = params.get("target") === "token";
  if (fromTokenMenu || params.get("move") === "1") resumeMoveWhenClosed(OBR);
  const readToken = async () => {
    const [role, permissions, meta, ready] = await Promise.all([
      OBR.player.getRole(), OBR.room.getPermissions(), OBR.player.getMetadata(), OBR.scene.isReady(),
    ]);
    const [item] = ready && id && (fromTokenMenu || (meta[AVATAR]?.tokenId ?? savedAvatar()) === id) ? await OBR.scene.items.getItems([id]) : [];
    if (!canSpeak({ role, id: OBR.player.id }, item, permissions) || item.locked) {
      throw Error("Choose an unlocked character you control.");
    }
    return item;
  };
  watchGenericActionWindow(OBR, GENERIC_EDITOR, params.get("window"));
  const close = () => closeGenericActionWindow(OBR, GENERIC_EDITOR);
  let displayed;
  const editor = setupGenericActionEditor(standalone, {
    async writeChanges(tokenId, changes, order) {
      await readToken();
      await writeGenericActions(OBR, tokenId, changes, { order });
      displayed = await readToken();
      return displayed;
    },
    close,
    openPanel: fromTokenMenu ? undefined : async () => { await openGenericActionPanel(OBR); await close(); },
  });
  try {
    let room;
    [displayed, room] = await Promise.all([readToken(), OBR.room.getMetadata()]);
    let animations = [];
    let sourceStatus = "Loading available attacks…";
    const show = () => editor.show(displayed, animations, true, sourceStatus, conditionCatalog(room, [displayed]));
    show();
    OBR.room.onMetadataChange(metadata => { room = metadata; show(); });
    const actionId = params.get("action");
    if (actionId && genericActions(tokenProfile(displayed).genericActions)[actionId]) editor.edit(actionId);
    try {
      animations = await requestAnimationOptions(OBR, displayed.id);
      displayed = await readToken();
      sourceStatus = "";
    } catch (error) { sourceStatus = error.message; }
    show();
  } catch (error) { editor.report(error.message); }
});
