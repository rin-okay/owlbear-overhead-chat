import { setupExportInput } from "./export-input.js?v=4.8.25";
import { readForge, readForgeToken } from "./forge-import.js?v=4.8.25";
import { readClash } from "./clash-import.js?v=4.8.25";
import { setupFormulaEditor } from "./formula-editor.js?v=4.8.25";
import { CONDITION_KEY, CONDITION_MARKERS, CONDITION_TEXT_MARKER, conditionCatalog } from "./conditions.js?v=4.8.25";
import { setupEffectAdjustments } from "./condition-panel.js?v=4.8.25";
import { suggestedEffectDraft } from "./chronicle-effects.js?v=4.8.25";
import { applyChronicle, chronicleDamageForSpell, chronicleDefinitionId, planChronicleEffects, readChronicle, suggestChronicleMapping } from "./chronicle-import.js?v=4.8.25";
import { genericActionId, genericFromChronicle, importedSaveAbility } from "./generic-actions.js?v=4.8.25";
import { tokenProfile } from "./token-profile.js?v=4.8.25";
import { isWeapon } from "./combat-catalog.js?v=4.8.25";
import { ABILITIES, COMBAT_STATS, TOKEN_STATS } from "./stats.js?v=4.8.25";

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
  const duration = element("input");
  Object.assign(duration, { type: "number", min: 1, max: 999, step: 1, required: true });
  const marker = element("select");
  marker.append(new Option("No animation", ""), new Option("Bless loop", "bless"), new Option("Text above token", CONDITION_TEXT_MARKER),
    ...Object.entries(CONDITION_MARKERS).map(([key, color]) => new Option(color + " marker", key)));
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
    read(kind) { return { ...values.read(), kind, duration: duration.valueAsNumber, marker: marker.value }; },
  };
}

function createImportEditor(parent, action) {
  const editor = element("fieldset");
  editor.className = "formula-editor";
  const toHit = element("input");
  toHit.setAttribute("data-to-hit", "");
  toHit.placeholder = "+STR+PROF";
  toHit.maxLength = 80;
  field(editor, "To hit", toHit);
  const list = element("div");
  list.setAttribute("data-damage-rows", "");
  const add = element("button", "Add another damage type (+)");
  add.type = "button";
  add.setAttribute("data-add-damage", "");
  editor.append(list, add);
  const options = element("div");
  options.className = "editor";
  const range = element("input");
  Object.assign(range, { type: "number", min: 1, max: 120, step: 1, required: true, value: action.forge?.range ?? 1 });
  field(options, "Range (cells)", range);
  editor.append(options);
  const formulas = setupFormulaEditor(editor, { chooseType: true });
  formulas.fill(action.forge ?? action.combat, "");
  parent.append(editor);
  return {
    show(visible, skill) {
      editor.hidden = editor.disabled = !visible;
      options.hidden = range.disabled = !skill;
    },
    read(required) {
      return { formulas: formulas.read(required), forgeRange: range.valueAsNumber };
    },
  };
}

function actionRow(parent, action, id, entries, source) {
  const group = element("fieldset");
  const summary = [action.source, (action.forge?.toHit || action.combat?.toHit) ? "to hit " + (action.forge?.toHit || action.combat?.toHit) : ""].filter(Boolean);
  group.append(element("legend", action.name), element("p", action.includedWith ? "Included in " + action.includedWith + "." : action.effect ?
    ["Suggested " + action.effect.kind, ...summary].join(" · ") : summary.length ? summary.join(" · ") : "No attack roll or damage formula found."));
  if (action.description) {
    const details = element("details");
    details.append(element("summary", source + " notes"), element("p", action.description));
    group.append(details);
  }
  const mapping = element("select");
  mapping.append(new Option("Skip", "skip"), new Option("Create melee attack", "weapon"), new Option("Create ranged attack", "ranged-weapon"),
    new Option("Create buff", "buff"), new Option("Create debuff", "debuff"), new Option("Create generic action", "generic"));
  if (action.forge) mapping.add(new Option("Create skill", "skill"));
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
  const name = element("input");
  name.value = action.name;
  const nameField = field(group, "Import as", name);
  const notes = element("textarea");
  Object.assign(notes, { rows: 2, maxLength: 150 });
  const notesField = field(group, "Message or note", notes);
  const save = element("select");
  save.append(new Option("None", ""), ...Object.entries(ABILITIES).map(([key, label]) => new Option(label, key)));
  save.value = importedSaveAbility(action);
  const saveField = field(group, "Needs save", save);
  const applied = element("select");
  applied.append(new Option("None", ""), ...entries.filter(({ kind }) => kind === "buff" || kind === "debuff")
    .sort((a, b) => a.name.localeCompare(b.name)).map(({ id, name }) => new Option(name, id)));
  const appliedField = field(group, "Applies condition", applied);
  const overrideField = field(group, "Use " + source + " attack values", override);
  const effectOverride = element("input");
  effectOverride.type = "checkbox";
  effectOverride.checked = Boolean(action.effect?.damage || action.effect?.hasDuration);
  const effectOverrideField = field(group, "Use " + source + " damage and duration where available", effectOverride);
  const note = element("p");
  group.append(note);
  const effectEditors = {};
  let formulaEditor;
  function refresh() {
    const [kind, target] = mapping.value.split(":");
    const supportsCombatOptions = kind === "generic" || kind === "skill" && !target;
    saveField.hidden = save.disabled = appliedField.hidden = applied.disabled = !supportsCombatOptions;
    const effect = kind === "buff" || kind === "debuff";
    const createEffect = effect && !target;
    nameField.hidden = name.disabled = kind === "skip" || Boolean(target && !isWeapon(kind));
    name.maxLength = createEffect ? 60 : 80;
    if (name.value === action.name || name.value === action.name.slice(0, 60)) name.value = action.name.slice(0, name.maxLength);
    notesField.hidden = notes.disabled = kind !== "generic";
    if (createEffect && !effectEditors[kind]) {
      const base = entries.find(entry => entry.kind === kind && entry.name.toLowerCase() === action.name.toLowerCase());
      effectEditors[kind] = createEffectEditor(group, action, id + "-" + kind, kind, base?.definition);
    }
    for (const [key, editor] of Object.entries(effectEditors)) editor.show(createEffect && key === kind);
    effectOverrideField.hidden = !(effect && target && (action.effect?.damage || action.effect?.hasDuration));
    effectOverride.disabled = effectOverrideField.hidden;
    const create = !target && (isWeapon(kind) || action.forge && kind === "skill" ||
      kind === "generic" && (save.value || action.attack || action.forge || action.combat?.toHit ||
        action.spell && (action.damageType || /^ATK\s*:/i.test(action.name))));
    const canOverride = Boolean(target && (isWeapon(kind) || kind === "spell" && chronicleDamageForSpell(target)));
    overrideField.hidden = !canOverride;
    const showFormulas = create || canOverride && override.checked;
    if (showFormulas && !formulaEditor) formulaEditor = createImportEditor(group, action);
    formulaEditor?.show(showFormulas, Boolean(action.forge && kind === "skill"));
    note.textContent = mapping.value === "skip" ? (action.forge ? "Review the notes to map this action manually." : "") :
      kind === "generic" ? "Adds a targetable action to the selected token." :
      createEffect ? "Creates an effect on the selected token." :
      effect ? "Grants the existing effect. " + source + " overrides apply only to this token." :
      action.forge && showFormulas && target ? "Creates a custom copy with these formulas for the selected token." :
      !showFormulas && kind === "spell" ? "Grant with the spell’s current settings." :
      showFormulas && target && isWeapon(kind) ? "Creates a custom copy for this token. Clear damage or to hit to keep the mapped attack’s value." :
      showFormulas && kind === "spell" && target === "eldritch-blast" ? "Damage is per beam. Leave damage blank to keep the current damage." :
      showFormulas && kind === "spell" && target === "missile" ? "Damage is per dart. Leave damage blank to keep the current damage." :
      showFormulas && kind === "spell" ? "Leave damage blank to keep the spell’s current damage." :
      target && isWeapon(kind) ? "Changing the name creates a copy for this token." : "";
    note.hidden = !note.textContent;
  }
  mapping.addEventListener("change", refresh);
  override.addEventListener("change", refresh);
  save.addEventListener("change", refresh);
  refresh();
  parent.append(group);
  return () => {
    const [kind, target] = mapping.value.split(":");
    const useOverride = !overrideField.hidden && override.checked;
    const hasFormulas = formulaEditor && (!target && (isWeapon(kind) || kind === "skill" || kind === "generic") || target && useOverride);
    const renamed = name.disabled ? undefined : name.value.trim();
    if (renamed !== undefined && (!renamed || renamed.length > name.maxLength)) {
      throw Error("Enter an import name of 1 to " + name.maxLength + " characters for " + action.name + ".");
    }
    const definition = effectEditors[mapping.value]?.read(mapping.value);
    return { action, id, name: renamed, mapping: mapping.value, override: useOverride,
      ...(hasFormulas ? formulaEditor.read(isWeapon(kind) && (!target || Boolean(action.forge))) : {}),
      effectOverride: !effectOverrideField.hidden && effectOverride.checked,
      ...(!save.disabled ? { saveAbility: save.value } : {}),
      ...(!applied.disabled && applied.value ? { appliedEffect: { id: applied.value, target: "hit", logOnly: true } } : {}),
      ...(kind === "generic" ? { text: notes.value } : {}),
      definition: definition && { ...definition, name: renamed ?? action.name },
    };
  };
}

export function setupChronicleImport({ active, selected, scene, entries, roomMetadata, report, save }) {
  const sources = [
    { open: byId("chronicle-open"), read: readChronicle, label: "Chronicle", id: "chronicle" },
    { open: byId("clash-open"), read: readClash, label: "Clash!", id: "clash" },
    { open: byId("forge-open"), read: readForge, label: "Forge!", id: "forge" },
  ];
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
  byId("chronicle-cancel").addEventListener("click", clear);
  const forgeToken = byId("forge-token");
  const closeInput = setupExportInput(byId("token-export-input"), sources, (source, text, current) =>
    previewImport(source, async () => source.read(await text()), current));
  forgeToken.addEventListener("click", () => {
    closeInput();
    void previewImport(sources[2], readForgeToken).catch(error => report(error.message));
  });

  async function previewImport({ label, id }, read, inputCurrent = () => true) {
    const item = selected();
    if (!item || !active()) return false;
    clear();
    const version = readVersion;
    const selection = scene();
    const current = () => version === readVersion && inputCurrent() && active() &&
      selection === scene() && selected()?.id === item.id;
    try {
      const metadata = await roomMetadata();
      if (!current()) return false;
      const sheet = await read(item, metadata);
      const ids = await Promise.all(sheet.actions.map(action => chronicleDefinitionId(item.id, action.id, id)));
      if (!current()) return false;
      const options = [...entries(), ...Object.entries(conditionCatalog(metadata, [item])).map(([id, definition]) =>
        ({ id, name: definition.name, kind: definition.kind, chronicleToken: definition.chronicleToken, definition }))]
        .filter(entry => !entry.chronicleToken || entry.chronicleToken.id === item.id);
      const readRows = sheet.actions.map((action, i) => actionRow(actionList, action, ids[i], options, label));
      const statText = [...Object.entries(sheet.scores).map(([key, value]) => key.toUpperCase() + " " + value),
        ...Object.entries(sheet.saves).map(([key, value]) => key.toUpperCase() + " save " + (value >= 0 ? "+" : "") + value),
        ...Object.entries(sheet.skillBonuses ?? {}).map(([key, value]) => key + " " + (value >= 0 ? "+" : "") + value),
        ...Object.entries(sheet.details).map(([key, value]) => (COMBAT_STATS[key]?.label ?? key) + " " + value)];
      byId("chronicle-target").textContent = "Import from " + label + " to " + (item.name || "the selected token") + ". Review each action and choose what to grant.";
      byId("chronicle-stat-label").textContent = statText.length ? "Overwrite token stats · " + statText.join(" · ") : "No supported stats found";
      stats.checked = false;
      stats.disabled = stats.closest("label").hidden = !statText.length;
      preview = { readRows, selection, label, token: item.id, sheet, baselineStats: JSON.stringify(item.metadata[TOKEN_STATS]) };
      form.hidden = false;
      report("");
      return true;
    } catch (error) { if (current()) throw error; }
  }
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    const item = selected();
    if (!active() || !preview || preview.token !== item?.id || preview.selection !== scene()) return;
    const { readRows, sheet, baselineStats, label } = preview;
    let rows;
    try { rows = readRows.map((read) => read()).filter((row) => row.mapping !== "skip"); }
    catch (error) { report(error.message); return; }
    const importStats = stats.checked;
    if (!rows.length && !importStats) {
      report(!stats.disabled ? "Choose at least one action or select the token stats." : "Choose at least one action to grant.");
      return;
    }
    let restored;
    void save(async (config, _id, currentItem) => {
      if (importStats && JSON.stringify(currentItem.metadata[TOKEN_STATS]) !== baselineStats) {
        throw Error("The token’s stats changed after preview. Open the export again.");
      }
      const combat = applyChronicle(config, currentItem, sheet, rows, importStats);
      const conditions = planChronicleEffects(await roomMetadata(), currentItem, rows, sheet.source);
      const profile = tokenProfile(currentItem);
      const generic = await Promise.all(rows.filter(row => row.mapping === "generic").map(async ({ action, formulas, appliedEffect, name, text, saveAbility }) => [
        genericActionId(await chronicleDefinitionId("generic", action.id)), genericFromChronicle(action, formulas, appliedEffect, { name, text, saveAbility }),
      ]));
      const definitions = Object.fromEntries(Object.entries(conditions?.definitions ?? {}).map(([key, definition]) =>
        [key.slice(CONDITION_KEY.length), definition]));
      const actions = { ...profile.genericActions, ...Object.fromEntries(generic) };
      if (Object.keys(actions).length > 100) throw Error("This token already has 100 generic actions.");
      restored = { ...combat,
        setup: { ...(generic.length ? { genericActions: actions } : {}),
          ...(Object.keys(definitions).length ? { conditionDefinitions: { ...profile.conditionDefinitions, ...definitions } } : {}) },
        conditions: conditions && { ...conditions, definitions: {} },
      };
    }, { tokenRequired: true, restoredToken: () => restored, after: clear, message: label + " import applied to " + (item.name || "the selected token") + "." });
  });
  let previousToken, previousScene;
  return {
    render() {
      const disabled = !active() || !selected();
      for (const { open } of sources) open.disabled = disabled;
      forgeToken.disabled = disabled;
      const token = selected()?.id;
      const version = scene();
      if (disabled || token !== previousToken || version !== previousScene) closeInput();
      previousToken = token;
      previousScene = version;
      if (preview && (preview.token !== selected()?.id || preview.selection !== scene())) clear();
      form.querySelector('button[type="submit"]').disabled = disabled;
    },
  };
}
