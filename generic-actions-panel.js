import OBR from "./obr.js";
import { genericActionTile } from "./generic-action-tile.js?v=4.1.5";
import { GENERIC_EDITOR, openGenericActionPanel } from "./generic-window.js?v=4.1.5";
import { chronicleDefinitionId, readChronicle } from "./chronicle-import.js?v=4.1.2";
import { cleanGenericAction, genericActionId, genericActions, genericFromChronicle, GENERIC_OUTPUTS } from "./generic-actions.js?v=4.1.5";
import { setupFormulaEditor } from "./formula-editor.js?v=4.0.0";
import { AVATAR, canSpeak } from "./rules.js?v=4.0.0";
import { savedAvatar } from "./session.js?v=4.1.2";
import { ABILITIES } from "./stats.js?v=4.0.0";
import { fillQuickbar, tokenProfile, updateTokenProfile } from "./token-profile.js?v=4.1.2";

const params = new URLSearchParams(location.search);
const id = params.get("token");
const newActionPreview = Symbol("new action");
const get = key => document.getElementById(key);
const status = get("status");
const form = get("definition");
const controls = form.elements;
const rows = get("import-rows");
const formulas = setupFormulaEditor(get("combat-fields"), { chooseType: true });
let token;
let editing;
let editingDraft;
let busy = false;
let drafts = [];
let importing = false;

controls.output.append(...Object.entries(GENERIC_OUTPUTS).map(([key, label]) => new Option(label, key)));
controls.saveAbility.append(new Option("None", ""), ...Object.entries(ABILITIES).map(([key, label]) => new Option(label, key)));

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
  controls.formula.value = action?.formula ?? "";
  controls.note.value = action?.text ?? "";
  controls.saveAbility.value = action?.saveAbility ?? "";
  formulas.fill(action, "");
  get("remove").hidden = !action || Boolean(draft);
  showOutput();
  renderPreview();
  controls.label.focus();
}

function actionFields(readCombat = () => formulas.draft()) {
  return {
    name: controls.label.value.trim(), output: controls.output.value, text: controls.note.value,
    formula: controls.formula.value, ...(controls.output.value === "combat" ? readCombat() : {}),
    saveAbility: controls.saveAbility.value,
  };
}

function renderPreview() {
  const actions = new Map(Object.entries(genericActions(tokenProfile(token).genericActions))
    .map(([key, data]) => [key, { data }]));
  for (const draft of drafts) {
    if (draft.check.checked) actions.set(draft.key, { data: draft.data, draft });
  }
  if (!form.hidden && (!editingDraft || editingDraft.check.checked)) {
    const data = actionFields();
    const key = editingDraft?.key ?? editing ?? newActionPreview;
    if (data.name) actions.set(key, { data, draft: editingDraft });
  }
  get("preview-empty").hidden = actions.size > 0;
  get("preview").replaceChildren(...[...actions].map(([key, { data, draft }]) =>
    genericActionTile(data, () => {
      if (!form.hidden && key === (editingDraft?.key ?? editing ?? newActionPreview)) controls.label.focus();
      else edit(key, draft);
    })));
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

async function readToken() {
  const [role, permissions, meta, ready] = await Promise.all([
    OBR.player.getRole(), OBR.room.getPermissions(), OBR.player.getMetadata(), OBR.scene.isReady(),
  ]);
  const [item] = ready && id && (meta[AVATAR]?.tokenId ?? savedAvatar()) === id ? await OBR.scene.items.getItems([id]) : [];
  if (!canSpeak({ role, id: OBR.player.id }, item, permissions) || item.locked) throw Error("Choose an unlocked avatar you control.");
  return item;
}

async function save(changes) {
  if (busy) return;
  busy = true;
  try {
    token = await readToken();
    await updateTokenProfile(OBR, token.id, {}, profile => {
      const actions = genericActions(profile.genericActions);
      const newSlots = [];
      const deleted = new Set();
      for (const [key, action] of changes) {
        if (action) {
          if (!actions[key]) newSlots.push({ kind: "generic", action: key });
          actions[key] = action;
        } else {
          delete actions[key];
          deleted.add(key);
        }
      }
      if (Object.keys(actions).length > 100) throw Error("This token already has 100 generic actions.");
      const quickbar = profile.quickbar?.map(slot => slot?.kind === "generic" && deleted.has(slot.action) ? null : slot);
      return { ...profile, genericActions: actions, quickbar: fillQuickbar(quickbar, newSlots) ?? [] };
    });
    token = await readToken();
    renderPreview();
    status.textContent = "Saved to " + (token.name || "your avatar") + ".";
    return true;
  } catch (error) { status.textContent = error.message; }
  finally { busy = false; }
}

function close() { return OBR.modal.close(GENERIC_EDITOR); }
get("close").onclick = () => void close().catch(console.error);
document.addEventListener("keydown", event => {
  if (event.key !== "Escape") return;
  if (importing && !form.hidden) returnToImport();
  else void close().catch(console.error);
});
get("new").onclick = () => edit();
get("open-panel").onclick = async () => {
  try {
    await openGenericActionPanel(OBR);
    await close();
  } catch (error) { status.textContent = error.message; }
};
form.addEventListener("input", renderPreview);
form.addEventListener("change", () => { showOutput(); renderPreview(); });
get("combat-fields").addEventListener("click", event => {
  if (event.target.closest("button")) renderPreview();
});
form.onsubmit = async event => {
  event.preventDefault();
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
      else edit(key);
    }
  } catch (error) { status.textContent = error.message; }
};
get("remove").onclick = async () => {
  if (editing && await save([[editing, null]])) {
    if (importing) returnToImport();
    else {
      form.hidden = true;
      renderPreview();
    }
  }
};
get("import").onclick = () => get("file").click();
get("file").onchange = async event => {
  const [file] = event.target.files;
  event.target.value = "";
  if (!file) return;
  try {
    if (file.size > 2 * 1024 * 1024) throw Error("Choose an export smaller than 2 MB.");
    const sheet = readChronicle(await file.text());
    const nextDrafts = await Promise.all(sheet.actions.map(async action => {
      const key = genericActionId(await chronicleDefinitionId("generic", action.id));
      const row = document.createElement("div");
      row.className = "import-action";
      const check = document.createElement("input");
      check.type = "checkbox";
      const button = document.createElement("button");
      button.type = "button";
      const draft = { key, data: genericFromChronicle(action), row, check, button, updateLabel };
      function updateLabel() {
        button.textContent = draft.data.name + " · " + GENERIC_OUTPUTS[draft.data.output];
        check.setAttribute("aria-label", "Import " + draft.data.name);
      }
      updateLabel();
      button.onclick = () => edit(key, draft);
      row.append(check, button);
      return draft;
    }));
    drafts = nextDrafts;
    importing = true;
    form.hidden = true;
    editing = editingDraft = undefined;
    rows.replaceChildren(...drafts.map(draft => draft.row));
    get("import-preview").hidden = false;
    renderImportSelection();
  } catch (error) { status.textContent = error.message; }
};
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
    const changes = drafts.filter(draft => draft.check.checked).map(({ key, data }) => [key, data]);
    if (!changes.length) { status.textContent = "Select at least one action."; return; }
    if (await save(changes)) clearImport();
  } catch (error) { status.textContent = error.message; }
};
OBR.onReady(async () => {
  try {
    token = await readToken();
    get("token-name").textContent = token.name || "Your avatar";
    get("new").disabled = get("import").disabled = get("open-panel").disabled = false;
    const actionId = params.get("action");
    if (actionId && genericActions(tokenProfile(token).genericActions)[actionId]) edit(actionId);
    else renderPreview();
  } catch (error) { status.textContent = error.message; }
});
