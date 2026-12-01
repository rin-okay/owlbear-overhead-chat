import { ABILITIES, COMBAT_STATS, abilityModifier, readTokenStats, validAbilityScore, writeTokenStats } from "./stats.js?v=3.6.0";
import { conditionAdjustment, formatConditionDice } from "./conditions.js?v=3.6.0";

export function setupStatsEditor(obr, form, { gm = false, save = (id, scores, options) => writeTokenStats(obr, id, scores, options), rollSave } = {}) {
  const fields = form.querySelector("fieldset");
  const details = form.querySelector(".stats-details");
  const saveHeading = document.createElement("h2");
  saveHeading.textContent = "Saving throws";
  const saves = document.createElement("fieldset");
  saves.className = "stats-saves";
  saves.setAttribute("aria-label", "Saving throws");
  fields.after(saveHeading, saves);
  let displayed;
  const button = form.querySelector("[type=submit]");
  const status = form.querySelector("[role=status]");
  const editable = form.elements.namedItem("editable");
  const controls = Object.fromEntries(Object.entries(ABILITIES).map(([key, name]) => {
    const label = document.createElement("label");
    const caption = document.createElement("span");
    caption.textContent = key;
    caption.title = name;
    const input = document.createElement("input");
    input.type = "number";
    input.name = key;
    input.min = 1;
    input.max = 30;
    input.step = 1;
    input.required = true;
    input.setAttribute("aria-label", name);
    const modifier = document.createElement("output");
    modifier.setAttribute("aria-label", name + " modifier");
    label.append(caption, input, modifier);
    fields.append(label);
    input.addEventListener("input", () => showModifier(input, modifier));
    return [key, { input, modifier }];
  }));

  const saveControls = Object.fromEntries(Object.entries(ABILITIES).map(([key, name]) => {
    const row = document.createElement("div");
    const label = document.createElement("label");
    label.textContent = key.toUpperCase();
    const input = document.createElement("input");
    Object.assign(input, { type: "number", name: "save-" + key, min: -99, max: 99, step: 1 });
    input.setAttribute("aria-label", name + " saving throw bonus");
    label.append(input);
    row.append(label);
    if (rollSave) {
      const roll = document.createElement("button");
      roll.type = "button";
      roll.textContent = "Roll";
      roll.setAttribute("aria-label", "Roll " + name + " saving throw");
      roll.onclick = async () => {
        if (!displayed) return;
        try { await rollSave(displayed.id, key); }
        catch (error) { status.textContent = error.message; }
      };
      row.append(roll);
    }
    const bonus = document.createElement("small");
    bonus.className = "save-bonus";
    row.append(bonus);
    saves.append(row);
    return [key, { input, bonus }];
  }));

  const combatControls = Object.fromEntries(Object.entries(COMBAT_STATS).map(([key, { label: name, minimum, maximum }]) => {
    const label = document.createElement("label");
    const caption = document.createElement("span");
    caption.textContent = key === "ac" ? "ac" : name;
    const input = document.createElement("input");
    input.type = "number";
    input.name = key;
    input.min = minimum;
    if (maximum !== undefined) input.max = maximum;
    input.step = 1;
    input.required = true;
    input.setAttribute("aria-label", name);
    label.append(caption, input);
    details.append(label);
    return [key, input];
  }));

  let tokenId;
  let baseline;
  let permission = false;
  let busy = false;
  let revision = 0;

  function showModifier(input, output) {
    const score = input.valueAsNumber;
    const modifier = validAbilityScore(score) ? abilityModifier(score) : undefined;
    output.value = modifier === undefined ? "—" : modifier >= 0 ? "+" + modifier : String(modifier);
  }

  function updateControls() {
    const locked = busy || !permission;
    for (const { input } of Object.values(controls)) input.readOnly = locked;
    for (const input of Object.values(combatControls)) input.readOnly = locked;
    for (const { input } of Object.values(saveControls)) input.readOnly = locked;
    if (editable) editable.disabled = locked;
    button.disabled = locked;
  }

  function show(token, allowed = true) {
    displayed = token;
    const stats = readTokenStats(token);
    const id = token?.id;
    const signature = id ? JSON.stringify(stats) : undefined;
    const nextPermission = Boolean(id && allowed && (gm || stats.editable));
    if (id !== tokenId || signature !== baseline || nextPermission !== permission) {
      const changedToken = id !== tokenId;
      const changedPermission = nextPermission !== permission;
      if (changedToken || changedPermission) revision++;
      tokenId = id;
      baseline = signature;
      permission = nextPermission;
      for (const [key, { input, modifier }] of Object.entries(controls)) {
        input.value = id ? stats.scores[key] : "";
        showModifier(input, modifier);
      }
      for (const [key, input] of Object.entries(combatControls)) input.value = id ? stats.details[key] : "";
      for (const [key, { input }] of Object.entries(saveControls)) {
        input.value = stats.saves[key] ?? "";
        input.placeholder = (stats.modifiers[key] >= 0 ? "+" : "") + stats.modifiers[key];
      }
      if (editable) editable.checked = stats.editable;
      if (changedToken || changedPermission) status.textContent = "";
    }
    for (const [key, { bonus }] of Object.entries(saveControls)) {
      const { mode, flat, dice } = conditionAdjustment(token, "save", key);
      const parts = [
        [flat ? (flat > 0 ? "+" : "") + flat : "", flat],
        ...dice.map(die => [formatConditionDice([die]), die.factor]),
        [mode === "normal" ? "" : mode, mode === "advantage" ? 1 : -1],
      ].filter(([label]) => label);
      bonus.replaceChildren(...parts.flatMap(([label, sign], index) => {
        const text = document.createElement("span");
        text.textContent = label;
        text.dataset.tone = sign > 0 ? "bonus" : "penalty";
        return index ? [" · ", text] : [text];
      }));
    }
    fields.hidden = details.hidden = saveHeading.hidden = saves.hidden = !id;
    if (editable) editable.closest("label").hidden = !id;
    button.hidden = !id || (!gm && !permission);
    updateControls();
    if (!id) status.textContent = gm ? "Choose a token to view its stats." : "Set an avatar to view its stats.";
    else if (!gm && !permission) status.textContent = "The GM controls this token’s stats.";
  }

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (!permission || busy || !tokenId || !form.reportValidity()) return;
    const expected = baseline;
    const id = tokenId;
    const at = revision;
    const current = () => at === revision && id === tokenId;
    const scores = Object.fromEntries(Object.entries(controls).map(([key, { input }]) => [key, input.valueAsNumber]));
    const values = Object.fromEntries(Object.entries(combatControls).map(([key, input]) => [key, input.valueAsNumber]));
    const saveValues = Object.fromEntries(Object.entries(saveControls).flatMap(([key, { input }]) =>
      input.value === "" ? [] : [[key, input.valueAsNumber]]));
    busy = true;
    updateControls();
    try {
      await save(id, scores, { gm, editable: editable?.checked, expected, current, details: values, saves: saveValues });
      if (current()) status.textContent = "Stats saved.";
    } catch (error) {
      if (current()) status.textContent = error.message || "Couldn’t save stats.";
    } finally {
      busy = false;
      updateControls();
    }
  });

  show();
  return show;
}
