import { readShieldArmorBonus, shieldArmorBonus } from "./shield.js?v=4.8.35";
import { TOKEN_STATS, ABILITIES, ARMOR_COMPONENTS, COMBAT_STATS, SKILL_ABILITIES, abilityModifier, armorClassText, armorClassTotal, readTokenHealth, readTokenStats, signedBonus, validAbilityScore, writeTokenStats } from "./stats.js?v=4.8.35";
import { TOKEN_CONDITIONS, conditionAdjustment, formatConditionDice } from "./conditions.js?v=4.8.35";

function statCard(heading, fields) {
  const card = document.createElement("section");
  card.className = "stats-card";
  const title = document.createElement("h2");
  title.textContent = heading;
  fields.before(card);
  card.append(title, fields);
  return card;
}

export function setupStatsEditor(obr, form, { gm = false, save = (id, scores, options) => writeTokenStats(obr, id, scores, options), rollSave } = {}) {
  const fields = form.querySelector("fieldset");
  const details = form.querySelector(".stats-details");
  const skillFields = document.createElement("fieldset");
  skillFields.className = "stats-skill-bonuses";
  skillFields.setAttribute("aria-label", "Skill bonuses");
  details.after(skillFields);
  const skillCard = statCard("Skills", skillFields);
  fields.classList.add("stats-ability-grid");
  fields.setAttribute("aria-label", "Ability scores and saving throws");
  const abilityCard = statCard("Ability scores and saves", fields);
  const combatCard = statCard("Combat stats", details);
  let displayed;
  let lastView;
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
    abilityCard.after(rollMenu);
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
    const column = document.createElement("div");
    column.className = "stats-ability-column";
    label.className = "stats-score-pair";
    label.append(input, modifier);
    caption.className = "stats-ability-label";
    column.append(label, caption);
    fields.append(column);
    input.addEventListener("input", () => showModifier(input, modifier));
    return [key, { input, modifier, column }];
  }));

  const saveControls = Object.fromEntries(Object.entries(ABILITIES).map(([key, name]) => {
    const row = document.createElement("div");
    const label = document.createElement("label");
    const input = document.createElement("input");
    Object.assign(input, { type: "number", name: "save-" + key, min: -99, max: 99, step: 1 });
    input.setAttribute("aria-label", name + " saving throw bonus");
    label.append(input);
    const value = document.createElement("div");
    value.className = "stats-save-value";
    value.append(label);
    if (gm) {
      const caption = document.createElement("span");
      caption.className = "stats-save-label";
      caption.textContent = "Save";
      caption.setAttribute("aria-hidden", "true");
      label.append(caption);
    }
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
    controls[key].column.append(row);
    return [key, { input, bonus }];
  }));

  const armorFields = document.createElement("div");
  armorFields.className = "armor-class-components";
  const armorLabel = document.createElement("span");
  armorLabel.className = "stats-ability-label";
  armorLabel.textContent = "AC";
  const armorGrid = document.createElement("div");
  armorGrid.className = "armor-class-grid";
  armorFields.append(armorLabel, armorGrid);

  function addArmorBox(name, value) {
    const column = document.createElement("div");
    const label = document.createElement("span");
    label.className = "stats-ability-label";
    label.textContent = name;
    column.append(label, value);
    armorGrid.append(column);
  }

  const armorControls = Object.fromEntries(Object.entries(ARMOR_COMPONENTS).filter(([key]) => key !== "dex").map(([key, name]) => {
    const input = document.createElement("input");
    Object.assign(input, { type: "text", name: "ac-" + key, inputMode: "numeric", value: "", required: true });
    input.setAttribute("aria-label", name + " armor class");
    input.addEventListener("input", updateArmorDisplay);
    addArmorBox(name, input);
    return [key, input];
  }));
  const armorDex = document.createElement("output");
  armorDex.setAttribute("aria-label", "Dexterity modifier applied to armor class");
  const armorEffects = document.createElement("output");
  armorEffects.setAttribute("aria-label", "Armor class bonus from active effects");
  const armorTotal = document.createElement("output");
  armorTotal.setAttribute("aria-label", "Total armor class");
  addArmorBox(ARMOR_COMPONENTS.dex, armorDex);
  addArmorBox("Effects", armorEffects);
  addArmorBox("Total", armorTotal);
  details.append(armorFields);
  controls.dex.input.addEventListener("input", updateArmorDisplay);
  let armorRevision = 0;
  let effects = 0;

  const readArmorFields = () => Object.fromEntries(Object.entries(armorControls).map(([key, { value }]) =>
    [key, /^[+-]?[0-9]+$/.test(value.trim()) ? Number(value) : NaN]));

  function updateArmorDisplay() {
    const dexterity = controls.dex.input.valueAsNumber ?? Number(controls.dex.input.value);
    const dex = validAbilityScore(dexterity) ? abilityModifier(dexterity) : NaN;
    const breakdown = { ...readArmorFields(), dex, effects };
    armorDex.value = Number.isInteger(dex) ? (dex ? signedBonus(dex) : "0") : "—";
    const total = armorClassTotal(breakdown);
    armorTotal.value = Number.isSafeInteger(total) ? String(total) : "—";
    armorTotal.title = Number.isSafeInteger(total) ? armorClassText(breakdown) : "";
    armorEffects.value = effects ? signedBonus(effects) : "0";
    armorEffects.title = effects ? signedBonus(effects) + " from Shield" : "";
    armorEffects.dataset.active = String(effects !== 0);
  }

  function showArmorBonus(bonus) {
    effects = bonus;
    updateArmorDisplay();
  }

  function refreshArmorBonus() {
    const revision = ++armorRevision;
    showArmorBonus(0);
    if (!displayed || !obr.scene?.items) return;
    void readShieldArmorBonus(obr, displayed.id).then(bonus => {
      if (revision === armorRevision) showArmorBonus(bonus);
    }).catch(console.error);
  }

  obr.scene?.items?.onChange?.(items => {
    if (!displayed) return;
    armorRevision++;
    showArmorBonus(shieldArmorBonus(items, displayed.id));
  });

  const combatControls = Object.fromEntries(Object.entries(COMBAT_STATS).filter(([key]) => key !== "ac").map(([key, { label: name, minimum, maximum, optional }]) => {
    const label = document.createElement("label");
    const caption = document.createElement("span");
    caption.textContent = name;
    const input = document.createElement("input");
    input.type = "number";
    input.name = key;
    input.min = minimum;
    if (maximum !== undefined) input.max = maximum;
    input.step = 1;
    input.required = !optional;
    input.setAttribute("aria-label", name);
    label.append(caption, input);
    details.append(label);
    return [key, input];
  }));

  const skillControls = Object.fromEntries(Object.keys(SKILL_ABILITIES).map(name => {
    const label = document.createElement("label");
    const caption = document.createElement("span");
    caption.textContent = name;
    const input = document.createElement("input");
    Object.assign(input, { type: "number", name: "skill-" + name, min: -99, max: 99, step: 1 });
    input.setAttribute("aria-label", name + " bonus");
    label.append(caption, input);
    skillFields.append(label);
    return [name, input];
  }));

  let tokenId;
  let baseline;
  let permission = false;
  let busy = false;
  let revision = 0;

  function showModifier(input, output) {
    const score = input.valueAsNumber;
    const modifier = validAbilityScore(score) ? abilityModifier(score) : undefined;
    output.value = modifier === undefined ? "—" : signedBonus(modifier);
  }

  function updateControls() {
    const locked = busy || !permission;
    form.dataset.viewOnly = String(!permission);
    for (const { input } of Object.values(controls)) input.readOnly = locked;
    for (const input of [...Object.values(combatControls), ...Object.values(armorControls)]) input.readOnly = locked;
    for (const { input } of Object.values(saveControls)) input.readOnly = locked;
    for (const input of Object.values(skillControls)) input.readOnly = locked;
    if (editable) editable.disabled = locked;
    button.disabled = locked;
  }

  function show(token, allowed = true) {
    const changed = token?.id !== displayed?.id;
    if (changed && rollMenu?.matches(":popover-open")) rollMenu.hidePopover();
    displayed = token;
    if (changed) refreshArmorBonus();
    const view = JSON.stringify([token?.id, allowed, token?.metadata?.[TOKEN_STATS], token?.metadata?.[TOKEN_CONDITIONS]?.active]);
    if (lastView === view) return;
    lastView = view;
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
      for (const [key, input] of Object.entries(combatControls)) input.value = id ? stats.details[key] ?? "" : "";
      const { hp, temp } = readTokenHealth(token);
      combatControls.currentHP.placeholder = id && hp !== undefined ? String(hp) : "";
      combatControls.currentHP.title = stats.details.currentHP === undefined && hp !== undefined
        ? "Current HP defaults to max HP when left blank." : "";
      combatControls.tempHP.placeholder = id ? String(temp) : "";
      for (const [key, input] of Object.entries(armorControls)) {
        const value = stats.armorClass[key];
        input.value = id ? (key === "base" || !value ? String(value) : signedBonus(value)) : "";
      }
      updateArmorDisplay();
      for (const [key, { input }] of Object.entries(saveControls)) {
        input.value = stats.saves[key] ?? "";
        input.placeholder = signedBonus(stats.modifiers[key]);
      }
      for (const [key, input] of Object.entries(skillControls)) {
        input.value = stats.skillBonuses[key] ?? "";
        input.placeholder = signedBonus(stats.modifiers[SKILL_ABILITIES[key]]);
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
    abilityCard.hidden = combatCard.hidden = skillCard.hidden = !id;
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
    const values = Object.fromEntries(Object.entries(combatControls).map(([key, input]) => [key, COMBAT_STATS[key].optional && input.value === "" ? null : input.valueAsNumber]));
    const saveValues = Object.fromEntries(Object.entries(saveControls).flatMap(([key, { input }]) =>
      input.value === "" ? [] : [[key, input.valueAsNumber]]));
    const skillBonuses = Object.fromEntries(Object.entries(skillControls).flatMap(([key, input]) =>
      input.value === "" ? [] : [[key, input.valueAsNumber]]));
    busy = true;
    updateControls();
    try {
      await save(id, scores, { gm, editable: editable?.checked, expected, current, details: values, armorClass: readArmorFields(), saves: saveValues, skillBonuses });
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
