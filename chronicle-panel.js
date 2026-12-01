import { applyChronicle, chronicleDamageForSpell, chronicleDefinitionId, readChronicle, suggestChronicleMapping } from "./chronicle-import.js?v=3.6.0";
import { DAMAGE_TYPES, isWeapon } from "./combat-catalog.js?v=3.6.0";
import { TOKEN_STATS } from "./stats.js?v=3.6.0";

const byId = (id) => document.getElementById(id);
function element(tag, text) {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  return node;
}
function field(parent, label, input) {
  const wrapper = element("label", label + " ");
  wrapper.append(input);
  parent.append(wrapper);
  return wrapper;
}

function actionRow(parent, action, id, entries) {
  const group = element("fieldset");
  const summary = [action.source, action.hitBonus === undefined ? "" : "to hit " + (action.hitBonus >= 0 ? "+" : "") + action.hitBonus].filter(Boolean);
  group.append(element("legend", action.name), element("p", summary.length ? summary.join(" · ") : "No attack roll or damage formula found."));
  if (action.description) {
    const details = element("details");
    details.append(element("summary", "Chronicle notes"), element("p", action.description));
    group.append(details);
  }
  const mapping = element("select");
  mapping.append(new Option("Skip", "skip"), new Option("Create melee attack", "weapon"), new Option("Create ranged attack", "ranged-weapon"));
  for (const [kind, title] of [["spell", "Spells"], ["weapon", "Melee attacks"], ["ranged-weapon", "Ranged attacks"], ["skill", "Skills"], ["ability", "Abilities"]]) {
    const options = element("optgroup");
    options.label = title;
    options.append(...entries.filter((entry) => entry.kind === kind).map((entry) => new Option(entry.name, entry.kind + ":" + entry.id)));
    if (options.children.length) mapping.append(options);
  }
  mapping.value = suggestChronicleMapping(action, entries);
  const override = element("input");
  override.type = "checkbox";
  override.checked = action.attack && Boolean(action.damageType);
  field(group, "Map to", mapping);
  const overrideField = field(group, "Use Chronicle attack values", override);
  const note = element("p");
  group.append(note);
  const values = element("div");
  values.className = "editor";
  const dice = element("input");
  dice.value = action.dice;
  dice.placeholder = "1d8";
  const flat = element("input");
  flat.type = "number";
  flat.min = "-99";
  flat.max = "99";
  flat.value = action.damageBonus ?? 0;
  const hit = element("input");
  hit.type = "number";
  hit.min = "-99";
  hit.max = "99";
  hit.value = action.hitBonus ?? "";
  const type = element("select");
  type.append(new Option("Choose a type", ""), ...DAMAGE_TYPES.map((value) => new Option(value, value)));
  type.value = action.damageType;
  field(values, "Damage dice", dice);
  field(values, "Flat damage bonus", flat);
  field(values, "Damage type", type);
  field(values, "To-hit bonus", hit);
  group.append(values);
  function refresh() {
    const [kind, target] = mapping.value.split(":");
    const create = isWeapon(kind) && !target;
    const canOverride = Boolean(target && (isWeapon(kind) || kind === "spell" && chronicleDamageForSpell(target)));
    overrideField.hidden = !canOverride;
    values.hidden = !create && !(canOverride && override.checked);
    for (const input of values.querySelectorAll("input, select")) input.disabled = values.hidden;
    note.textContent = mapping.value === "skip" ? "" :
      values.hidden && kind === "spell" ? "Grant with the spell’s current settings." :
      !values.hidden && target && isWeapon(kind) ? "Creates a custom copy for this token. Clear damage dice or to-hit to keep the mapped attack’s value." :
      !values.hidden && kind === "spell" && target === "eldritch-blast" ? "Damage is per beam. Leave dice blank to keep the current damage." :
      !values.hidden && kind === "spell" ? "Leave dice blank to keep the spell’s current damage." : "";
    note.hidden = !note.textContent;
  }
  mapping.addEventListener("change", refresh);
  override.addEventListener("change", refresh);
  refresh();
  parent.append(group);
  return () => ({
    action, id, mapping: mapping.value, override: !overrideField.hidden && override.checked,
    dice: dice.value, damageBonus: flat.value, damageType: type.value, hitBonus: hit.value,
  });
}

export function setupChronicleImport({ active, selected, scene, entries, report, save }) {
  const open = byId("chronicle-open");
  const file = byId("chronicle-file");
  const form = byId("chronicle-preview");
  const actionList = byId("chronicle-actions");
  const stats = byId("chronicle-stats");
  let preview;
  let readVersion = 0;
  const clear = () => {
    readVersion++;
    preview = undefined;
    form.hidden = true;
    actionList.replaceChildren();
  };
  open.addEventListener("click", () => file.click());
  byId("chronicle-cancel").addEventListener("click", clear);
  file.addEventListener("change", async () => {
    const input = file.files[0];
    file.value = "";
    if (!input || !active() || !selected()) return;
    clear();
    const version = readVersion;
    const item = selected();
    const selection = scene();
    try {
      if (input.size > 2 * 1024 * 1024) throw Error("Choose a Chronicle export smaller than 2 MB.");
      const sheet = readChronicle(await input.text());
      const ids = await Promise.all(sheet.actions.map(({ id }) => chronicleDefinitionId(item.id, id)));
      if (version !== readVersion || !active() || selection !== scene() || selected()?.id !== item.id) return;
      const options = entries();
      const readRows = sheet.actions.map((action, i) => actionRow(actionList, action, ids[i], options));
      const statText = [...Object.entries(sheet.scores).map(([key, value]) => key.toUpperCase() + " " + value),
        ...Object.entries(sheet.saves).map(([key, value]) => key.toUpperCase() + " save " + (value >= 0 ? "+" : "") + value),
        ...Object.entries(sheet.details).map(([key, value]) => ({ ac: "AC", level: "Level", proficiency: "Prof." })[key] + " " + value)];
      byId("chronicle-target").textContent = "Import to " + (item.name || "the selected token") + ". Review each action and choose what to grant.";
      byId("chronicle-stat-label").textContent = statText.length ? "Overwrite token stats · " + statText.join(" · ") : "No supported stats found";
      stats.checked = false;
      stats.disabled = !statText.length;
      preview = { readRows, selection, token: item.id, sheet, baselineStats: JSON.stringify(item.metadata[TOKEN_STATS]) };
      form.hidden = false;
      report("");
    } catch (error) { if (version === readVersion) report(error.message); }
  });
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    const item = selected();
    if (!active() || !preview || preview.token !== item?.id || preview.selection !== scene()) return;
    const { readRows, sheet, baselineStats } = preview;
    const rows = readRows.map((read) => read()).filter((row) => row.mapping !== "skip");
    const importStats = stats.checked;
    if (!rows.length && !importStats) { report("Choose at least one action or select the token stats."); return; }
    let restored;
    void save((config, _id, currentItem) => {
      if (importStats && JSON.stringify(currentItem.metadata[TOKEN_STATS]) !== baselineStats) {
        throw Error("The token’s stats changed after preview. Open the export again.");
      }
      restored = applyChronicle(config, currentItem, sheet, rows, importStats);
    }, { tokenRequired: true, restoredToken: () => restored, after: clear, message: "Chronicle import applied to " + (item.name || "the selected token") + "." });
  });
  return {
    render() {
      open.disabled = !active() || !selected();
      if (preview && (preview.token !== selected()?.id || preview.selection !== scene())) clear();
      form.querySelector('button[type="submit"]').disabled = open.disabled;
    },
  };
}
