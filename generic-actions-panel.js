import OBR from "./obr.js";
import { chronicleDefinitionId, readChronicle } from "./chronicle-import.js?v=4.1.2";
import { cleanGenericAction, genericActionId, genericActions, genericFromChronicle, GENERIC_OUTPUTS } from "./generic-actions.js?v=4.1.2";
import { setupFormulaEditor } from "./formula-editor.js?v=4.0.0";
import { AVATAR, canSpeak } from "./rules.js?v=4.0.0";
import { savedAvatar } from "./session.js?v=4.1.2";
import { ABILITIES } from "./stats.js?v=4.0.0";
import { fillQuickbar, tokenProfile, updateTokenProfile } from "./token-profile.js?v=4.1.2";

const id = new URLSearchParams(location.search).get("token");
const get = key => document.getElementById(key);
const status = get("status");
const form = get("definition");
const controls = form.elements;
const rows = get("import-rows");
const formulas = setupFormulaEditor(get("combat-fields"), { chooseType: true });
let token;
let editing;
let busy = false;
let drafts = [];

controls.output.append(...Object.entries(GENERIC_OUTPUTS).map(([key, label]) => new Option(label, key)));
controls.saveAbility.append(new Option("None", ""), ...Object.entries(ABILITIES).map(([key, label]) => new Option(label, key)));

function showOutput() {
  get("check-fields").hidden = controls.output.value !== "check";
  get("combat-fields").hidden = controls.output.value !== "combat";
}

function edit(actionId) {
  editing = actionId;
  const action = genericActions(tokenProfile(token).genericActions)[actionId];
  form.hidden = false;
  controls.label.value = action?.name ?? "";
  controls.output.value = action?.output ?? "announce";
  controls.formula.value = action?.formula ?? "";
  controls.note.value = action?.text ?? "";
  controls.saveAbility.value = action?.saveAbility ?? "";
  formulas.fill(action, "");
  get("remove").hidden = !action;
  showOutput();
}

function showList() {
  const actions = genericActions(tokenProfile(token).genericActions);
  get("definitions").replaceChildren(...Object.entries(actions).map(([key, action]) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.textContent = action.name;
    btn.onclick = () => edit(key);
    return btn;
  }));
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
    showList();
    status.textContent = "Saved to " + (token.name || "your avatar") + ".";
    return true;
  } catch (error) { status.textContent = error.message; }
  finally { busy = false; }
}

function close() { void OBR.modal.close("chat.overhead.generic-actions").catch(console.error); }
get("close").onclick = close;
document.addEventListener("keydown", event => { if (event.key === "Escape") close(); });
get("new").onclick = () => edit();
controls.output.onchange = showOutput;
form.onsubmit = async event => {
  event.preventDefault();
  try {
    const data = cleanGenericAction({
      name: controls.label.value, output: controls.output.value, text: controls.note.value,
      formula: controls.formula.value, ...(controls.output.value === "combat" ? formulas.read(false) : {}),
      saveAbility: controls.saveAbility.value,
    });
    const key = editing ?? "generic-" + crypto.randomUUID();
    if (await save([[key, data]])) edit(key);
  } catch (error) { status.textContent = error.message; }
};
get("remove").onclick = async () => {
  if (editing && await save([[editing, null]])) form.hidden = true;
};
get("import").onclick = () => get("file").click();
get("file").onchange = async event => {
  const [file] = event.target.files;
  event.target.value = "";
  if (!file) return;
  try {
    if (file.size > 2 * 1024 * 1024) throw Error("Choose an export smaller than 2 MB.");
    const sheet = readChronicle(await file.text());
    drafts = await Promise.all(sheet.actions.map(async action => {
      const key = genericActionId(await chronicleDefinitionId("generic", action.id));
      const data = genericFromChronicle(action);
      const label = document.createElement("label");
      const check = document.createElement("input");
      check.type = "checkbox";
      label.append(check, action.name + " · " + GENERIC_OUTPUTS[data.output]);
      return { key, data, label, check };
    }));
    rows.replaceChildren(...drafts.map(draft => draft.label));
    get("import-preview").hidden = false;
  } catch (error) { status.textContent = error.message; }
};
get("cancel-import").onclick = () => { get("import-preview").hidden = true; };
get("save-import").onclick = async () => {
  const changes = drafts.filter(draft => draft.check.checked).map(({ key, data }) => [key, data]);
  if (!changes.length) { status.textContent = "Select at least one action."; return; }
  if (await save(changes)) get("import-preview").hidden = true;
};
OBR.onReady(async () => {
  try {
    token = await readToken();
    get("token-name").textContent = token.name || "Your avatar";
    get("new").disabled = get("import").disabled = false;
    showList();
  } catch (error) { status.textContent = error.message; }
});
