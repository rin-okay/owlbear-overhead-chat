import { ABILITIES, COMBAT_STATS, abilityModifier, readTokenStats, validAbilityScore, writeTokenStats } from "./stats.js?v=4.2.15";
import { conditionAdjustment, formatConditionDice } from "./conditions.js?v=4.2.15";

export function setupStatsEditor(obr, form, { gm = false, save = (id, scores, options) => writeTokenStats(obr, id, scores, options), rollSave, rollCheck } = {}) {
  const fields = form.querySelector("fieldset");
  const details = form.querySelector(".stats-details");
  const saveHeading = document.createElement("h2");
  saveHeading.textContent = "Saving throws";
  const saves = document.createElement("fieldset");
  saves.className = "stats-saves";
  saves.setAttribute("aria-label", "Saving throws");
  const checks = rollCheck ? document.createElement("fieldset") : undefined;
  if (checks) {
    checks.className = "stats-checks";
    const legend = document.createElement("legend");
    legend.textContent = "Ability check";
    const ability = document.createElement("select");
    ability.setAttribute("aria-label", "Ability to check");
    ability.append(...Object.entries(ABILITIES).map(([key, name]) => new Option(name, key)));
    const sightLabel = document.createElement("label");
    const sight = document.createElement("input");
    sight.type = "checkbox";
    sightLabel.append(sight, "Requires sight");
    const roll = document.createElement("button");
    roll.type = "button";
    roll.textContent = "Roll check";
    roll.onclick = async () => {
      if (!displayed || roll.disabled) return;
      const id = displayed.id;
      const check = ability.value;
      const requiresSight = sight.checked;
      roll.disabled = true;
      status.textContent = "";
      try { await rollCheck(id, check, requiresSight); }
      catch (error) { if (displayed?.id === id) status.textContent = error.message; }
      finally { roll.disabled = false; }
    };
    checks.append(legend, ability, sightLabel, roll);
    fields.after(checks, saveHeading, saves);
  } else fields.after(saveHeading, saves);
  let displayed;
  let selectedSave;
  let rolling = false;
  const rollMenu = rollSave ? document.createElement("div") : null;
  if (rollMenu) {
    rollMenu.className = "stats-save-menu";
    rollMenu.popover = "auto";
    rollMenu.setAttribute("aria-label", "Saving throw roll options");
    for (const mode of ["advantage", "disadvantage"]) {
      const option = document.createElement("button");
      option.type = "button";
      option.textContent = "Roll with " + mode;
      option.onclick = () => {
        const { key, trigger } = selectedSave;
        rollMenu.hidePopover();
        trigger.focus({ preventScroll: true });
        void startRoll(key, mode);
      };
      rollMenu.append(option);
    }
    saves.after(rollMenu);
  }

  async function startRoll(key, mode = "normal") {
    if (!displayed || rolling) return;
    const id = displayed.id;
    rolling = true;
    try { await rollSave(id, key, mode); }
    catch (error) { if (displayed?.id === id) status.textContent = error.message; }
    finally { rolling = false; }
  }

  function openRollMenu(trigger, key, event) {
    event.preventDefault();
    event.stopPropagation();
    if (!displayed || rolling) return;
    selectedSave = { trigger, key };
    if (!rollMenu.matches(":popover-open")) rollMenu.showPopover();
    const { left, bottom, top } = trigger.getBoundingClientRect();
    rollMenu.style.left = Math.max(4, Math.min(left, window.innerWidth - rollMenu.offsetWidth - 4)) + "px";
    rollMenu.style.top = (bottom + rollMenu.offsetHeight + 4 <= window.innerHeight
      ? bottom + 4 : Math.max(4, top - rollMenu.offsetHeight - 4)) + "px";
    rollMenu.firstElementChild.focus({ preventScroll: true });
  }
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
    const value = document.createElement("div");
    value.className = "stats-save-value";
    value.append(label);
    row.append(value);
    if (rollSave) {
      const roll = document.createElement("button");
      roll.type = "button";
      roll.className = "stats-save-dice";
      roll.textContent = "⚄";
      roll.title = "Roll " + name + " save. Right-click for advantage or disadvantage.";
      roll.setAttribute("aria-label", "Roll " + name + " saving throw");
      roll.setAttribute("aria-haspopup", "true");
      roll.onclick = () => void startRoll(key);
      roll.oncontextmenu = (event) => openRollMenu(roll, key, event);
      roll.onkeydown = (event) => {
        if (event.key === "ContextMenu" || event.key === "F10" && event.shiftKey || event.key === "ArrowDown") {
          openRollMenu(roll, key, event);
        }
      };
      value.append(roll);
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
    if (token?.id !== displayed?.id && rollMenu?.matches(":popover-open")) rollMenu.hidePopover();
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
    if (checks) checks.hidden = !id;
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
