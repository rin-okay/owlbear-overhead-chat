import { CONDITION_MARKERS, conditionCatalog } from "./conditions.js?v=3.6.16";
import { setupEffectAdjustments } from "./condition-panel.js?v=3.6.16";
import { suggestedEffectDraft } from "./chronicle-effects.js?v=3.6.16";
import { applyChronicle, chronicleDamageForSpell, chronicleDefinitionId, planChronicleEffects, readChronicle, suggestChronicleMapping } from "./chronicle-import.js?v=3.6.16";
import { DAMAGE_TYPES, isWeapon } from "./combat-catalog.js?v=3.6.16";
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

function createEffectEditor(parent, action, id, kind, base) {
  const editor = element("fieldset");
  editor.className = "condition-effects";
  editor.append(element("legend", "Effect definition"));
  const details = element("div");
  details.className = "editor";
  const name = element("input");
  Object.assign(name, { value: action.name.slice(0, 60), maxLength: 60, required: true });
  const duration = element("input");
  Object.assign(duration, { type: "number", min: 1, max: 999, step: 1, required: true });
  const marker = element("select");
  marker.append(new Option("No animation", ""), new Option("Bless loop", "bless"),
    ...Object.entries(CONDITION_MARKERS).map(([key, color]) => new Option(color + " marker", key)));
  field(details, "Name", name);
  field(details, "Duration", duration);
  field(details, "Loop animation", marker);
  const checks = element("div");
  checks.className = "condition-checks";
  for (const [key, label, controls] of [
    ["attack", "Attack rolls", "attack"], ["damage", "Damage rolls", "damage"], ["saves", "Saving throws", "save"],
  ]) {
    const input = element("input");
    Object.assign(input, { type: "checkbox", name: "has-" + key });
    input.setAttribute("aria-controls", id + "-" + controls + "-options");
    field(checks, label, input).className = "check";
  }
  const adjustments = element("div");
  adjustments.className = "condition-adjustments";
  const trigger = element("div");
  trigger.className = "condition-damage-trigger";
  const scope = element("select");
  scope.name = "scope";
  const consume = element("input");
  Object.assign(consume, { type: "checkbox", name: "consume" });
  field(trigger, "Damage applies to", scope);
  field(trigger, "End after the first qualifying damaging hit", consume).className = "check";
  adjustments.append(trigger);
  editor.append(details, checks, adjustments);
  const values = setupEffectAdjustments(editor, id);
  const draft = suggestedEffectDraft(action, kind, base);
  duration.value = draft.duration;
  marker.value = draft.marker;
  values.fill(draft);
  parent.append(editor);
  return {
    show(visible) { editor.hidden = editor.disabled = !visible; },
    read(kind) { return { ...values.read(), name: name.value, kind, duration: duration.valueAsNumber, marker: marker.value }; },
  };
}

function actionRow(parent, action, id, entries) {
  const group = element("fieldset");
  const summary = [action.source, action.hitBonus === undefined ? "" : "to hit " + (action.hitBonus >= 0 ? "+" : "") + action.hitBonus].filter(Boolean);
  group.append(element("legend", action.name), element("p", action.includedWith ? "Included in " + action.includedWith + "." : action.effect ?
    ["Suggested " + action.effect.kind, ...summary].join(" · ") : summary.length ? summary.join(" · ") : "No attack roll or damage formula found."));
  if (action.description) {
    const details = element("details");
    details.append(element("summary", "Chronicle notes"), element("p", action.description));
    group.append(details);
  }
  const mapping = element("select");
  mapping.append(new Option("Skip", "skip"), new Option("Create melee attack", "weapon"), new Option("Create ranged attack", "ranged-weapon"),
    new Option("Create buff", "buff"), new Option("Create debuff", "debuff"));
  for (const [kind, title] of [["spell", "Spells"], ["weapon", "Melee attacks"], ["ranged-weapon", "Ranged attacks"], ["skill", "Skills"], ["ability", "Abilities"], ["buff", "Buffs"], ["debuff", "Debuffs"]]) {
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
  const effectOverride = element("input");
  effectOverride.type = "checkbox";
  effectOverride.checked = Boolean(action.effect?.damage || action.effect?.hasDuration);
  const effectOverrideField = field(group, "Use Chronicle damage and duration where available", effectOverride);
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
  const effectEditors = {};
  function refresh() {
    const [kind, target] = mapping.value.split(":");
    const effect = kind === "buff" || kind === "debuff";
    const createEffect = effect && !target;
    if (createEffect && !effectEditors[kind]) {
      const base = entries.find(entry => entry.kind === kind && entry.name.toLowerCase() === action.name.toLowerCase());
      effectEditors[kind] = createEffectEditor(group, action, id + "-" + kind, kind, base?.definition);
    }
    for (const [key, editor] of Object.entries(effectEditors)) editor.show(createEffect && key === kind);
    effectOverrideField.hidden = !(effect && target && (action.effect?.damage || action.effect?.hasDuration));
    effectOverride.disabled = effectOverrideField.hidden;
    const create = isWeapon(kind) && !target;
    const canOverride = Boolean(target && (isWeapon(kind) || kind === "spell" && chronicleDamageForSpell(target)));
    overrideField.hidden = !canOverride;
    values.hidden = !create && !(canOverride && override.checked);
    for (const input of values.querySelectorAll("input, select")) input.disabled = values.hidden;
    note.textContent = mapping.value === "skip" ? "" :
      createEffect ? "Creates a room effect and grants it to the selected token." :
      effect ? "Grants the existing effect. Chronicle overrides apply only to this token." :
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
    effectOverride: !effectOverrideField.hidden && effectOverride.checked,
    definition: effectEditors[mapping.value]?.read(mapping.value),
  });
}

export function setupChronicleImport({ active, selected, scene, entries, roomMetadata, report, save }) {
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
      const [ids, metadata] = await Promise.all([
        Promise.all(sheet.actions.map(({ id }) => chronicleDefinitionId(item.id, id))),
        roomMetadata(),
      ]);
      if (version !== readVersion || !active() || selection !== scene() || selected()?.id !== item.id) return;
      const options = [...entries(), ...Object.entries(conditionCatalog(metadata)).map(([id, definition]) =>
        ({ id, name: definition.name, kind: definition.kind, chronicleToken: definition.chronicleToken, definition }))]
        .filter(entry => !entry.chronicleToken || entry.chronicleToken.id === item.id);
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
    let rows;
    try { rows = readRows.map((read) => read()).filter((row) => row.mapping !== "skip"); }
    catch (error) { report(error.message); return; }
    const importStats = stats.checked;
    if (!rows.length && !importStats) { report("Choose at least one action or select the token stats."); return; }
    let restored;
    void save(async (config, _id, currentItem) => {
      if (importStats && JSON.stringify(currentItem.metadata[TOKEN_STATS]) !== baselineStats) {
        throw Error("The token’s stats changed after preview. Open the export again.");
      }
      const combat = applyChronicle(config, currentItem, sheet, rows, importStats);
      const conditions = planChronicleEffects(await roomMetadata(), currentItem, rows);
      restored = { ...combat, conditions };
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
