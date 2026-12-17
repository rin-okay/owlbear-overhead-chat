import { indexCombatScene } from "./combat-scene.js?v=4.9.11";
import { SHIELD_AC_BONUS } from "./shield.js?v=4.9.11";
import { adjustmentHeading } from "./gm-combat-commands.js?v=4.9.11";
import { normalizeAppearance } from "./appearance.js?v=4.9.11";
import { ABILITIES, armorClassText, armorClassTotal, readTokenStats } from "./stats.js?v=4.9.11";
import { GENERIC_ID } from "./generic-actions.js?v=4.9.11";
import { canSpeak, HIDE_MONSTER_ROLLS, ROLL_DAMAGE_FROM_COMBAT_LOG, roomToggle } from "./rules.js?v=4.9.11";
import { actionForEvent, keyboardProfile } from "./key-bindings.js?v=4.9.11";
import OBR from "./obr.js";
import { attackD20Face, attackMissedOnMap, attackOutcomeText, canRollCombatAttack, mayReadTargetAC, attackPreviewText, prepareCombatAttack, closeCombatLog, collapsedCombatIds, combatDamageParts, combatHitEffectReady, combatOutcomesReady, concentrationSaveCount, concentrationSaveDC, damageChoiceForSave, damageRollPreview, formatCombatDamage, hasCriticalDamage, isCriticalAttack, openCombatChannel, requestAttackControl } from "./combat-log.js?v=4.9.11";
import { appliedCombatDamage, applyCombatDamage, health, undoCombatDamage } from "./combat-health.js?v=4.9.11";
import { activeConditions, combatConditionActive, endConcentration, mayControlConditions, setCombatCondition } from "./conditions.js?v=4.9.11";
import { validAppliedEffect } from "./combat-catalog.js?v=4.9.11";
import { rollDetailsButton } from "./roll-details.js?v=4.9.11";
import { appendDieFace, dieFaceClass } from "./roll-display.js?v=4.9.11";

let focusRoot;
let transcript;
let entries;
let empty;
let mixed;
let latest = [];
const displayed = new Map();
const collapsedEntries = new Set();
const inlineCollapse = new Map();
let inlineDefaults = new Set();
let role;
let permissions;

let tokens = new Map();
let sceneVersion = 0;
let rollSave;
let rollDamage;
let rollAttack;
let rollFromLog = false;
let hideMonsterRolls;
let shieldTargets = new Set();

export function setCombatRollers(saveRoller, damageRoller, attackRoller) {
  rollSave = saveRoller;
  rollDamage = damageRoller;
  rollAttack = attackRoller;
}

function restoreMovementFocus(control) {
  if (control.contains(document.activeElement)) focusRoot.focus({ preventScroll: true });
}

function paragraph(text, className) {
  const element = document.createElement("p");
  element.textContent = text;
  element.className = className;
  return element;
}

const customDialog = document.querySelector("#custom-damage");
const customInput = customDialog.querySelector("input");

function askCustomDamage(target, type, adjustment) {
  const healing = adjustment === "healing";
  customDialog.querySelector("label").textContent = "Custom " + (healing ? "healing" : (type ? type + " " : "") + "damage") + " for " + target.name;
  const help = customDialog.querySelector("#custom-damage-help");
  if (help) help.hidden = Boolean(adjustment);
  if (adjustment) customInput.min = "0";
  else if (help) customInput.removeAttribute("min");
  customDialog.returnValue = "";
  customInput.value = "";
  return new Promise((resolve) => {
    customDialog.addEventListener("close", () => {
      resolve(customDialog.returnValue === "apply" ? customInput.valueAsNumber : undefined);
    }, { once: true });
    customDialog.showModal();
    customInput.focus();
  });
}

function applyControls(entry, target, parent, { damage = entry.damage, type, visible = () => true, combined = false } = {}) {
  const pending = Boolean((entry.damageFormula || entry.damagePending) && !entry.damage);
  const form = document.createElement("form");
  form.className = "apply-row";
  const heals = entry.adjustment === "healing";
  const damageLabel = heals ? "healing" : type ? type + " damage" : combined ? "combined damage" : "damage";
  const resultType = combined ? "damage" : damage?.type ?? "damage";
  form.setAttribute("aria-label", damageLabel + " for " + target.name);
  if (type || combined) {
    const text = type && Number.isSafeInteger(damage?.amount) ? damage.amount + " " + type : type ?? "combined";
    const title = document.createElement("span");
    title.className = "apply-damage-type";
    title.textContent = text;
    form.append(title);
  }
  const choices = ["full", "half", "custom"].map((kind) => {
    const label = document.createElement("label");
    const input = document.createElement("input");
    input.type = "radio";
    input.name = "damage";
    input.value = kind;
    label.append(input, kind);
    form.append(label);
    return input;
  });
  const [full, half, custom] = choices;
  (damage || pending ? full : custom).checked = true;
  const button = document.createElement("button");
  button.className = "compact-button apply-button";
  const feedback = paragraph("", "feedback");
  feedback.setAttribute("role", "status");
  let localReceipt;
  let hasReceipt = false;
  let busy = false;
  let error = "";
  let lastSave;

  function suggest(total) {
    if (lastSave === total) return;
    lastSave = total;
    if (hasReceipt || combined || (!damage && !pending)) return;
    const choice = damageChoiceForSave(entry, total);
    if (choice) (choice === "half" ? half : full).checked = true;
  }

  function update() {
    const token = tokens.get(target.id);
    if (localReceipt && localReceipt.token !== token) localReceipt = undefined;
    const receipt = localReceipt ? localReceipt.amount : appliedCombatDamage(token, entry.id, type);
    const applied = receipt !== undefined;
    hasReceipt = applied;
    const ready = Number.isSafeInteger(health(token).hp);
    const visibleToGM = role === "GM" && visible(token);
    const hidden = !visibleToGM || (!applied && !ready);
    if (hidden) restoreMovementFocus(form);
    form.hidden = hidden;
    choices.forEach((input) => { input.disabled = pending || applied || combined || busy || (!damage && input !== custom); });
    button.type = applied ? "button" : "submit";
    button.disabled = pending || busy || combined && !applied;
    const healing = receipt < 0;
    const result = applied ? Math.abs(receipt) + " " + (healing || heals ? "healing" : resultType) : "";
    button.textContent = result || "apply";
    button.title = applied ? "Right-click to revert " + result : "";
    button.classList.toggle("applied", applied);
    button.classList.toggle("hp-lost", receipt > 0);
    button.classList.toggle("hp-restored", healing);
    button.setAttribute("aria-label", applied
      ? result + " applied to " + target.name : "apply " + damageLabel + " to " + target.name);
    if (applied) button.setAttribute("aria-haspopup", "true");
    else button.removeAttribute("aria-haspopup");
    feedback.hidden = !visibleToGM;
    feedback.textContent = error || (!token ? "target unavailable"
      : !ready ? "set this token’s current HP in token stats to apply " + damageLabel : "");
  }

  async function submit(kind, undoing = false) {
    if (pending || busy || form.hidden || role !== "GM" || hasReceipt !== undoing || combined && !undoing) return;
    const version = sceneVersion;
    const current = () => version === sceneVersion && displayed.has(entry.id);
    restoreMovementFocus(form);
    busy = true;
    error = "";
    update();
    try {
      const amount = undoing ? undefined : kind === "custom" ? await askCustomDamage(target, type, entry.adjustment)
        : kind === "half" ? Math.floor(damage.amount / 2) : damage.amount;
      if ((!undoing && amount === undefined) || !current()) return;
      const before = tokens.get(target.id);
      const applied = undoing
        ? await undoCombatDamage(OBR, target.id, entry.id, current, type)
        : await applyCombatDamage(OBR, target.id, entry.id, heals ? -amount : amount, current, type);
      if (current() && tokens.get(target.id) === before) localReceipt = { token: before, amount: applied };
    } catch (cause) {
      error = cause.message || "Couldn’t update damage.";
    } finally {
      busy = false;
      if (current()) update();
    }
  }

  custom.addEventListener("change", () => { if (custom.checked) void submit("custom"); });
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    if (button.type === "submit" && !button.disabled) return submit(choices.find((input) => input.checked)?.value);
  });
  bindCombatOptions(button, [["revert", "Revert"]], () => submit(undefined, true), () => hasReceipt);
  form.append(button);
  parent.append(form, feedback);
  update();
  suggest(entry.saves?.[target.id]);
  return { update, suggest };
}

function damageApplicationControls(entry, target, parent) {
  const bonus = entry.damageFormula?.bonus;
  const parts = entry.damage?.components ?? (bonus?.length ? [entry.damageFormula, ...bonus] : []);
  if (parts.length < 2) return [applyControls(entry, target, parent)];
  const hasCombinedReceipt = token => appliedCombatDamage(token, entry.id) !== undefined;
  return [
    applyControls(entry, target, parent, { visible: hasCombinedReceipt, combined: true }),
    ...parts.map(damage => applyControls(entry, target, parent, {
      damage, type: damage.type, visible: token => !hasCombinedReceipt(token),
    })),
  ];
}

const saveMenu = document.createElement("div");
saveMenu.className = "save-menu";
saveMenu.popover = "auto";
const rollModeOptions = [
  ["advantage", "roll with advantage"],
  ["disadvantage", "roll with disadvantage"],
];

function showRollError(error, fallback) {
  void OBR.notification.show(error.message || fallback).catch(console.error);
}

function bindCombatOptions(button, choices, choose, available = () => true) {
  const enabled = () => button.isConnected && !button.disabled && !button.closest("[hidden]") && available();
  function openMenu(event) {
    if (!enabled()) return;
    event.preventDefault();
    saveMenu.replaceChildren(...choices.map(([mode, label]) => {
      const option = document.createElement("button");
      option.type = "button";
      option.textContent = label;
      option.addEventListener("click", () => {
        saveMenu.hidePopover();
        focusRoot.focus({ preventScroll: true });
        if (enabled()) void choose(mode);
      });
      return option;
    }));
    const bounds = button.getBoundingClientRect();
    if (!saveMenu.matches(":popover-open")) saveMenu.showPopover();
    const left = Math.max(4, Math.min(bounds.left, window.innerWidth - saveMenu.offsetWidth - 4));
    const top = bounds.bottom + saveMenu.offsetHeight + 4 > window.innerHeight
      ? Math.max(4, bounds.top - saveMenu.offsetHeight - 3) : bounds.bottom + 3;
    saveMenu.style.left = left + "px";
    saveMenu.style.top = top + "px";
    saveMenu.firstElementChild.focus({ preventScroll: true });
  }
  button.addEventListener("contextmenu", openMenu);
  button.addEventListener("keydown", (event) => {
    if (enabled() && actionForEvent(keyboardProfile(OBR).bindings, event)?.id === "save-options") {
      event.stopPropagation();
      openMenu(event);
    }
  });
}

function bindRollModes(button, roll, { primary = "normal", choices = rollModeOptions } = {}) {
  button.setAttribute("aria-haspopup", "true");
  button.addEventListener("click", () => roll(primary));
  bindCombatOptions(button, choices, roll);
}

let nextAttackTooltip = 0;

function bindAttackPreview(button, entry) {
  let tooltip;
  let hovered = false;
  let generation = 0;
  const inspected = () => button.isConnected && !button.closest("[hidden]") && !button.disabled &&
    (hovered || document.activeElement === button);
  function hide() {
    generation++;
    if (tooltip?.matches(":popover-open")) tooltip.hidePopover();
  }
  async function show() {
    if (!inspected()) return;
    const request = ++generation;
    const token = tokens.get(entry.casterId);
    let details;
    try {
      if (!canSpeak({ id: OBR.player.id, role }, token, permissions ?? [])) {
        throw Error("You can only roll for a token you control.");
      }
      details = attackPreviewText(await prepareCombatAttack(OBR, entry, token));
    } catch (error) { details = error.message; }
    if (generation !== request || !inspected()) return;
    if (!tooltip) {
      tooltip = document.createElement("span");
      tooltip.id = "attack-preview-" + ++nextAttackTooltip;
      tooltip.className = "attack-preview";
      tooltip.setAttribute("role", "tooltip");
      tooltip.setAttribute("popover", "manual");
      button.setAttribute("aria-describedby", tooltip.id);
      button.after(tooltip);
    }
    tooltip.textContent = details;
    if (!tooltip.matches(":popover-open")) tooltip.showPopover();
    const bounds = button.getBoundingClientRect();
    const { width, height } = tooltip.getBoundingClientRect();
    tooltip.style.left = Math.max(6, Math.min(bounds.left, window.innerWidth - width - 6)) + "px";
    tooltip.style.top = (bounds.bottom + height + 12 <= window.innerHeight
      ? bounds.bottom + 6 : Math.max(6, bounds.top - height - 6)) + "px";
  }
  button.addEventListener("pointerenter", () => { hovered = true; void show(); });
  button.addEventListener("pointerleave", () => { hovered = false; if (document.activeElement !== button) hide(); });
  button.addEventListener("focus", () => { if (!hovered) void show(); });
  button.addEventListener("blur", () => { if (!hovered) hide(); });
  button.addEventListener("click", hide);
  button.addEventListener("contextmenu", hide);
  button.addEventListener("keydown", event => { if (event.key === "Escape") hide(); });
  return {
    hide,
    refresh() { if (tooltip?.matches(":popover-open")) void show(); },
  };
}

function saveControl(entry, hit, concentration = false, concentrationIndex) {
  const ability = concentration ? "con" : entry.saveAbility;
  const label = (concentration ? "CON" : ability) + " save" +
    (concentrationIndex === undefined ? "" : " " + (concentrationIndex + 1));
  const saves = concentration ? entry.concentrationSaves : entry.saves;
  const initial = concentrationIndex === undefined ? saves?.[hit.id] : saves?.[hit.id]?.[concentrationIndex];
  function resultLabel(total) {
    let dc = entry.saveDC;
    if (concentration) {
      const count = concentrationSaveCount(hit);
      let damage = entry.damage;
      if (count === 1) {
        const token = tokens.get(hit.id);
        const byType = [...new Set(damage?.components?.map(part => part.type))].flatMap(type => {
          const amount = appliedCombatDamage(token, entry.id, type);
          return amount === undefined ? [] : [amount];
        });
        const applied = appliedCombatDamage(token, entry.id) ??
          (byType.length ? byType.reduce((sum, amount) => sum + amount, 0) : undefined);
        if (applied !== undefined) damage = { amount: applied };
      }
      dc = concentrationSaveDC(damage, count, concentrationIndex);
    }
    return label + ": " + total + (Number.isSafeInteger(dc) ? " vs DC " + dc : "");
  }
  if (entry.resolution === "automatic") {
    const text = document.createElement("span");
    const update = (total) => {
      text.hidden = total === undefined;
      text.textContent = total === undefined ? "" : resultLabel(total);
    };
    if (concentration) text.title = hit.name + " must maintain concentration.";
    update(initial ?? undefined);
    return { button: text, update };
  }
  const button = document.createElement("button");
  button.className = "compact-button save-button";
  button.type = "button";
  button.title = (concentration ? hit.name + " must maintain concentration. " : "") +
    "Click to roll. Right-click for advantage or disadvantage.";
  let lastTotal;
  const update = (total) => {
    lastTotal = total;
    const text = total === undefined ? label : resultLabel(total);
    if (button.textContent === text) return;
    button.textContent = text;
    button.setAttribute("aria-label", text + " for " + hit.name);
  };
  update(initial ?? undefined);

  async function roll(mode) {
    if (!rollSave || button.disabled || !button.isConnected) return;
    restoreMovementFocus(button);
    button.disabled = true;
    try {
      await rollSave(entry.id, hit.id, ability, mode, concentration, concentrationIndex);
    } catch (error) {
      showRollError(error, "Couldn’t roll the save.");
    } finally {
      button.disabled = false;
    }
  }
  bindRollModes(button, roll);
  return { button, update, refresh: () => update(lastTotal) };
}

function effectControl(entry, target, { row, content }, keepRowVisible = false) {
  const { id, name } = entry.appliedEffect;
  const button = document.createElement("button");
  button.type = "button";
  button.className = "compact-button effect-button";
  content.append(button);
  let busy = false;
  let local;
  const active = token => local?.token === token ? local?.active : combatConditionActive(token, entry.id, id);

  function update() {
    const token = tokens.get(target.id);
    if (local && local.token !== token) local = undefined;
    button.hidden = !combatHitEffectReady(entry, rollFromLog) ||
      !mayControlConditions({ role, id: OBR.player.id }, token, permissions);
    if (button.hidden) restoreMovementFocus(button);
    if (!keepRowVisible) row.hidden = button.hidden;
    const applied = active(token);
    button.disabled = busy;
    button.textContent = name;
    button.classList.toggle("effect-active", applied);
    button.setAttribute("aria-pressed", String(applied));
    button.title = (applied ? "Remove " : "Apply ") + name;
    button.setAttribute("aria-label", button.title + " · " + target.name);
  }

  button.addEventListener("click", async () => {
    if (button.hidden || busy) return;
    const token = tokens.get(target.id);
    const apply = !active(token);
    const version = sceneVersion;
    const current = () => version === sceneVersion && displayed.has(entry.id);
    restoreMovementFocus(button);
    busy = true;
    update();
    try {
      await setCombatCondition(OBR, { tokenId: target.id, casterId: entry.casterId, entryId: entry.id, id, apply }, current);
      if (current() && tokens.get(target.id) === token) local = { token, active: apply };
    } catch (error) {
      showRollError(error, "Couldn’t change the effect.");
    } finally {
      busy = false;
      if (current()) update();
    }
  });
  update();
  return update;
}

function concentrationControl(hit) {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "compact-button effect-button";
  button.textContent = "− Concentration";
  button.title = "End concentration for " + hit.name;
  button.setAttribute("aria-label", button.title);
  function update() {
    const token = tokens.get(hit.id);
    button.hidden = !mayControlConditions({ role, id: OBR.player.id }, token, permissions) ||
      !activeConditions(token).some(({ id }) => id === "concentrating");
  }
  update();
  button.addEventListener("click", async () => {
    if (button.hidden || button.disabled) return;
    const version = sceneVersion;
    const current = () => version === sceneVersion && button.isConnected;
    restoreMovementFocus(button);
    button.disabled = true;
    try { await endConcentration(OBR, hit.id, current); }
    catch (error) { showRollError(error, "Couldn’t end concentration."); }
    finally {
      button.disabled = false;
      update();
    }
  });
  return { button, update };
}

function concentrationRows(entry, hit, count) {
  const remove = concentrationControl(hit);
  if (count === 1) {
    const { button, update, refresh } = saveControl(entry, hit, true);
    return { rows: [combatControlRow(hit.name, button, remove.button).row], update, updateRemove() {
      remove.update();
      refresh?.();
    } };
  }
  const saves = Array.from({ length: count }, (_, index) => saveControl(entry, hit, true, index));
  const { row: rolls } = combatControlRow(hit.name, ...saves.map(({ button }) => button));
  const automatic = entry.resolution === "automatic";
  const batch = document.createElement(automatic ? "span" : "button");
  batch.textContent = "CON saves: " + count;
  if (!automatic) {
    batch.type = "button";
    batch.className = "compact-button save-button";
    batch.title = "Roll all " + count + " concentration saves for " + hit.name +
      ". Right-click for advantage or disadvantage.";
    bindRollModes(batch, async mode => {
      if (!rollSave || batch.disabled || !batch.isConnected) return;
      restoreMovementFocus(batch);
      batch.disabled = true;
      try { await rollSave(entry.id, hit.id, "con", mode, true, undefined, count); }
      catch (error) { showRollError(error, "Couldn’t roll the concentration saves."); }
      finally { batch.disabled = false; }
    });
  }
  return {
    rows: [combatControlRow(hit.name, batch, remove.button).row, rolls],
    update: totals => saves.forEach(({ update }, index) => update(totals?.[index] ?? undefined)),
    updateRemove: remove.update,
  };
}

function combatControlRow(name, ...controls) {
  const row = document.createElement("div");
  row.className = "outcome combat-control-row";
  const label = document.createElement("span");
  label.className = "combat-token-name";
  label.textContent = name;
  label.title = name;
  const content = document.createElement("div");
  content.className = "combat-row-controls";
  content.append(...controls);
  row.append(label, content);
  return { row, content };
}

function styleCombatRollBubble(element, palette) {
  const { fill, border, color } = normalizeAppearance(palette);
  element.classList.add("combat-roll-bubble");
  element.style.setProperty("--roll-fill", fill);
  element.style.setProperty("--roll-border", border);
  element.style.setProperty("--roll-color", color);
}

function damageLine(entry) {
  if (entry.damage) {
    const line = paragraph("", "damage");
    if (entry.adjustment) {
      line.textContent = entry.adjustmentExpression + " " + entry.damage.type + " → " + entry.damage.amount;
      line.title = formatCombatDamage(entry.damage);
      return combatControlRow("gm", line).row;
    }
    if (entry.damage.criticalPalette) styleCombatRollBubble(line, entry.damage.criticalPalette);
    for (const part of combatDamageParts(entry.damage)) {
      if (typeof part === "string") line.append(part);
      else appendDieFace(line, part.text, part.value, part.sides);
    }
    return combatControlRow(entry.actor, line).row;
  }
  const button = document.createElement("button");
  button.type = "button";
  button.className = "damage-roll";
  const critical = hasCriticalDamage(entry.attackRoll);
  const mode = critical ? "critical" : "normal";
  const { notation, effects } = damageRollPreview(entry, mode);
  button.textContent = notation;
  button.setAttribute("aria-label", "Roll " + (critical ? "critical damage " : "damage ") + button.textContent);
  if (critical) {
    styleCombatRollBubble(button, entry.attackRoll.palette);
    const reason = isCriticalAttack(entry.attackRoll) ? "Natural 20." : "The target takes critical damage if this attack hits.";
    button.title = [notation, ...effects, reason + " Click to roll critical damage. Right-click for roll options."].join("\n");
    bindRollModes(button, roll, { primary: "critical", choices: [["normal", "Roll normal damage"]] });
  } else {
    button.title = ["Roll damage · " + notation, ...effects].join("\n");
    button.addEventListener("click", () => void roll("normal"));
  }
  async function roll(damageMode) {
    if (!rollDamage || button.disabled || !button.isConnected) return;
    restoreMovementFocus(button);
    button.disabled = true;
    try {
      await rollDamage(entry, damageMode);
      // The GM publishes the result separately from the chat roll.
      setTimeout(() => { if (button.isConnected) button.disabled = false; }, 2500);
    } catch (error) {
      button.disabled = false;
      showRollError(error, "Couldn’t roll damage.");
    }
  }
  return combatControlRow(entry.actor, button).row;
}

function rollResult(label, roll, faceClass) {
  const { total, notation, detail, effects = [] } = roll;
  const tooltip = [notation, detail, ...effects].filter(Boolean).join("\n");
  if (tooltip) {
    return rollDetailsButton(String(total), tooltip, "log-roll-result", label + ": " + total, roll, faceClass);
  }
  const value = document.createElement("span");
  value.textContent = total;
  return value;
}

function chatRollHeading(actor, text) {
  const line = paragraph("", "roll-heading");
  const name = document.createElement("strong");
  name.className = "name";
  name.textContent = actor;
  line.append(name, text);
  return line;
}

function collapsedOutcomes(entry) {
  if (attackMissedOnMap(entry)) return [entry.selected ? entry.selected.name + ": missed" : "Missed"];
  if (entry.defense && entry.defense !== "hit") return entry.hits.map(({ name }) => name + ": " + entry.defense);
  if (!combatOutcomesReady(entry)) {
    return entry.hits.map(({ name }) => name + ": " + (entry.hitConfirmed === false ? "missed" : "hit pending"));
  }
  const damage = entry.damage;
  const result = damage?.blocked ? "blocked" :
    damage ? (damage.components ?? [damage]).map(({ amount, type }) => amount + " " + type).join(" + ") :
    entry.damageFormula || entry.damagePending ? "damage pending" : "no damage";
  if (entry.hits.length) return entry.hits.map(({ name }) => name + ": " + result);
  if (entry.untargeted) return [result];
  return [];
}

async function submitAttackControl(entry, button, action) {
  if (role !== "GM" || button.disabled || !button.isConnected) return;
  restoreMovementFocus(button);
  button.disabled = true;
  try { await requestAttackControl(OBR, entry, action); }
  catch (error) { showRollError(error, "Couldn’t update the attack roll."); }
  finally { button.disabled = false; }
}

function confirmAttackControl(entry) {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "compact-button confirm-hit";
  button.textContent = "✓";
  button.title = "Confirm hit";
  button.setAttribute("aria-label", button.title);
  const update = () => { button.hidden = role !== "GM"; };
  update();
  button.addEventListener("click", () => void submitAttackControl(entry, button, "confirm"));
  return { button, update };
}

function createEntry(entry, inline) {
  const item = document.createElement("li");
  item.className = inline ? "combat-log-entry combat-log-entry--inline roll-message" : "combat-log-entry";
  if (entry.resolution === "summary") {
    const text = " hits " + entry.hits.map(({ name }) => name).join(", ") + " with " + entry.action;
    item.append(inline ? chatRollHeading(entry.actor, text) : paragraph(entry.actor + text, "action"));
    return { item, inline, controls: [], targets: [], saves: new Map(), hasDamage: false };
  }
  if (entry.saveRoll) {
    const { ability } = entry.saveRoll;
    const label = ABILITIES[ability];
    const action = " rolled " + (/^[aeiou]/.test(label) ? "an " : "a ") + label + " save: ";
    const line = inline ? chatRollHeading(entry.actor, action) : paragraph(entry.actor + action, "action");
    line.append(rollResult(label + " save", entry.saveRoll));
    item.append(line);
    return { item, inline, controls: [], targets: [], saves: new Map(), hasDamage: false };
  }
  const level = entry.level > 0 ? " (level " + entry.level + ")" : "";
  const multiple = entry.hits.length > 1;
  const generic = GENERIC_ID.test(entry.skill);
  const actionLabel = entry.action + (generic && entry.selected ? " → " + entry.selected.name : entry.untargeted ? " → empty cell" : "");
  const uses = " uses " + actionLabel;
  const heading = !entry.hits.length && entry.selected && entry.attack
    ? entry.actor + " attacks " + entry.selected.name + " with " + entry.action + level
    : entry.actor + uses + level;
  const header = document.createElement("div");
  header.className = "combat-entry-heading";
  const adjustment = entry.adjustment && entry.hits[0];
  const headingLine = adjustment ? paragraph("", "action")
    : inline ? chatRollHeading(entry.actor, uses) : paragraph(heading, "action");
  if (!adjustment && !generic && entry.hits.length === 1) {
    const targeting = document.createElement("span");
    targeting.className = "combat-entry-targets";
    targeting.textContent = "targeting: " + entry.hits.map(({ name }) => name).join(", ");
    headingLine.append(" ", targeting);
  }
  header.append(headingLine);
  const details = document.createElement("div");
  details.className = "combat-entry-details";
  item.append(header, details);
  if (inline && level) details.append(paragraph("Level " + entry.level, "outcome"));
  const controls = [];
  const effect = validAppliedEffect(entry.appliedEffect) && typeof entry.appliedEffect.name === "string" &&
    entry.appliedEffect.name.length <= 60 ? entry.appliedEffect : undefined;
  if (effect?.target === "caster") {
    const line = combatControlRow(entry.actor);
    controls.push(effectControl(entry, { id: entry.casterId, name: entry.actor }, line));
    details.append(line.row);
  }
  if (entry.attackRoll) {
    const { row, content } = combatControlRow(entry.actor);
    const { total, notation, detail, effects = [] } = entry.attackRoll;
    const label = "To hit: " + total;
    const tooltip = [notation, detail, ...effects, "Total: " + total].filter(Boolean).join("\n");
    const face = attackD20Face(entry.attackRoll);
    const value = rollDetailsButton(label, tooltip, "chat-roll attack-result", label, entry.attackRoll, dieFaceClass(face, 20));
    if (!entry.resolution) {
      const canReroll = () => role === "GM";
      const update = () => {
        if (canReroll()) value.setAttribute("aria-haspopup", "true");
        else value.removeAttribute("aria-haspopup");
        value.title = canReroll() ? tooltip + "\nRight-click for Reroll." : tooltip;
      };
      bindCombatOptions(value, [["reset", "Reroll"]], action => submitAttackControl(entry, value, action), canReroll);
      update();
      controls.push(update);
    }
    content.append(value);
    if (face === 20) {
      styleCombatRollBubble(value, entry.attackRoll.palette);
      const critical = document.createElement("span");
      critical.className = "attack-critical";
      critical.textContent = combatOutcomesReady(entry) ? "Critical hit" : "Natural 20";
      content.append(critical);
    }
    const outcome = document.createElement("span");
    const targetId = entry.hits.length === 1 ? entry.hits[0].id : undefined;
    const updateOutcome = () => {
      const target = tokens.get(targetId);
      const canSeeAC = targetId && (role === "GM" ||
        hideMonsterRolls !== undefined && mayReadTargetAC(role, OBR.player.id, target, hideMonsterRolls));
      const breakdown = canSeeAC ? entry.attackRoll.targetACBreakdown ?? (target ? {
        ...readTokenStats(target).armorClass, effects: shieldTargets.has(targetId) ? SHIELD_AC_BONUS : 0,
      } : undefined) : undefined;
      const breakdownTotal = breakdown && armorClassTotal(breakdown);
      const armorClass = canSeeAC ? entry.attackRoll.targetAC ?? breakdownTotal : undefined;
      const text = attackOutcomeText(entry, armorClass);
      outcome.textContent = text;
      outcome.hidden = !text;
      outcome.title = text && breakdown && breakdownTotal === armorClass ? armorClassText(breakdown) : "";
    };
    updateOutcome();
    controls.push(updateOutcome);
    content.append(outcome);
    if (entry.hitConfirm === "always" && !entry.hitConfirmed) {
      const confirm = confirmAttackControl(entry);
      controls.push(confirm.update);
      content.append(confirm.button);
    }
    details.append(row);
  } else if (canRollCombatAttack(entry, true)) {
    const attackRoll = document.createElement("button");
    attackRoll.type = "button";
    attackRoll.className = "compact-button log-attack-roll";
    attackRoll.textContent = "roll to hit";
    const { row } = combatControlRow(entry.actor, attackRoll);
    const preview = bindAttackPreview(attackRoll, entry);
    const canRollAttack = () => canRollCombatAttack(entry, rollFromLog);
    attackRoll.setAttribute("aria-label", "roll to hit. Right-click to choose advantage or disadvantage.");
    bindRollModes(attackRoll, async (mode) => {
      if (!canRollAttack() || !rollAttack || attackRoll.disabled || !attackRoll.isConnected) return;
      restoreMovementFocus(attackRoll);
      attackRoll.disabled = true;
      try { await rollAttack(entry, mode); }
      catch (error) { showRollError(error, "Couldn’t roll to hit."); }
      finally { attackRoll.disabled = false; }
    });
    const showAttackRoll = () => {
      const visible = canRollAttack();
      if (!visible) {
        preview.hide();
        restoreMovementFocus(attackRoll);
      }
      row.hidden = !visible;
      if (visible) preview.refresh();
    };
    showAttackRoll();
    controls.push(showAttackRoll);
    details.append(row);
  }

  const saves = new Map();
  const damageSelections = new Map();
  const concentrationSaves = new Map();
  if (attackMissedOnMap(entry)) details.append(paragraph("it misses!", "outcome"));
  if (combatOutcomesReady(entry)) {
    const hasDamageLine = entry.damage || entry.damageFormula;
    const canApplyDamage = (adjustment || entry.attack || (generic || multiple || entry.saveAbility) && hasDamageLine) &&
      !entry.damage?.blocked;
    const damageRow = hasDamageLine && (entry.hits.length || entry.untargeted) ? damageLine(entry) : undefined;
    function applicationRow(hit) {
      const { row, content } = combatControlRow("gm");
      row.classList.add("damage-target");
      const rows = damageApplicationControls(entry, hit, content);
      controls.push(...rows.map(({ update }) => update));
      if (entry.saveAbility) damageSelections.set(hit.id, total => rows.forEach(({ suggest }) => suggest(total)));
      return row;
    }
    if (multiple && damageRow) details.append(damageRow);
    for (const hit of entry.hits) {
      const hitSection = document.createElement("section");
      if (multiple) hitSection.className = "target-line";
      const hitEffect = effect?.target === "hit" && !entry.damage?.blocked;
      if (entry.saveAbility || multiple || hitEffect) {
        const line = combatControlRow(hit.name);
        if (entry.saveAbility) {
          const { button, update } = saveControl(entry, hit);
          saves.set(hit.id, total => {
            update(total);
            damageSelections.get(hit.id)?.(total);
          });
          line.content.append(button);
        }
        if (hitEffect) controls.push(effectControl(entry, hit, line, Boolean(entry.saveAbility || multiple)));
        hitSection.append(line.row);
      }
      const concentrationCount = concentrationSaveCount(hit);
      if (concentrationCount) {
        const { rows, update, updateRemove } = concentrationRows(entry, hit, concentrationCount);
        concentrationSaves.set(hit.id, update);
        controls.push(updateRemove);
        hitSection.append(...rows);
      }
      if (multiple && canApplyDamage) hitSection.append(applicationRow(hit));
      if (hitSection.childElementCount) details.append(hitSection);
    }
    if (damageRow && !multiple) {
      if (adjustment) {
        const update = () => {
          const applied = appliedCombatDamage(tokens.get(adjustment.id), entry.id);
          headingLine.textContent = adjustmentHeading(entry, applied);
          damageRow.hidden = applied !== undefined && role !== "GM";
        };
        update();
        controls.push(update);
      }
      details.append(damageRow);
    }
    if (!multiple && canApplyDamage && entry.hits[0]) details.append(applicationRow(entry.hits[0]));
  }

  let toggle;
  let updateExpansion;
  if (details.childElementCount) {
    const summary = inline ? null : document.createElement("div");
    if (summary) {
      summary.className = "combat-entry-details";
      for (const outcome of collapsedOutcomes(entry)) summary.append(paragraph(outcome, "outcome"));
      item.append(summary);
    }
    toggle = document.createElement("button");
    toggle.type = "button";
    toggle.className = "combat-entry-toggle";
    const isCollapsed = () => inline
      ? inlineCollapse.get(entry.id) ?? inlineDefaults.has(entry.id)
      : collapsedEntries.has(entry.id);
    updateExpansion = () => {
      const collapsed = isCollapsed();
      if (summary) summary.hidden = !collapsed;
      if (collapsed) {
        if (details.contains(document.activeElement)) toggle.focus({ preventScroll: true });
        for (const popup of details.querySelectorAll(".roll-details-popover:popover-open, .attack-preview:popover-open")) popup.hidePopover();
      }
      details.hidden = collapsed;
      toggle.textContent = collapsed ? "▸" : "▾";
      toggle.title = collapsed ? "Expand combat entry" : "Collapse combat entry";
      toggle.setAttribute("aria-label", toggle.title);
      toggle.setAttribute("aria-expanded", String(!collapsed));
    };
    toggle.addEventListener("click", () => {
      if (inline) inlineCollapse.set(entry.id, !isCollapsed());
      else if (!collapsedEntries.delete(entry.id)) collapsedEntries.add(entry.id);
      updateExpansion();
    });
    toggle.addEventListener("keydown", (event) => {
      if (event.key === " " || event.key === "Enter") event.stopPropagation();
    });
    header.append(toggle);
    updateExpansion();
  }
  return { item, inline, toggle, updateExpansion, controls, targets: [entry.casterId, ...entry.hits.map(hit => hit.id)],
    saves, concentrationSaves, hasDamage: Boolean(entry.damage), attackTotal: entry.attackRoll?.total,
    attackRollId: entry.attackRollId, hitConfirmed: entry.hitConfirmed };
}

function render(log, collapseMode, defaultChanged) {
  const ids = new Set(log.map(({ id }) => id));
  for (const [id, { item }] of displayed) {
    if (ids.has(id)) continue;
    restoreMovementFocus(item);
    item.remove();
    displayed.delete(id);
  }
  const atTop = !mixed && transcript.scrollTop < 12;
  const atBottom = mixed && transcript.scrollHeight - transcript.clientHeight - transcript.scrollTop < 32;
  const inline = mixed?.inline() === true;
  const previousDefaults = inlineDefaults;
  if (inline) {
    inlineDefaults = collapsedCombatIds(log, collapseMode);
    if (collapseMode === "old") {
      for (const id of inlineDefaults) if (!previousDefaults.has(id)) inlineCollapse.delete(id);
    }
  }
  for (const entry of log) {
    const previous = displayed.get(entry.id);
    const wasCollapsed = previousDefaults.has(entry.id);
    const autoCollapse = inlineDefaults.has(entry.id);
    if (previous?.inline === inline && previous.hasDamage === Boolean(entry.damage) &&
        previous.attackTotal === entry.attackRoll?.total && previous.attackRollId === entry.attackRollId &&
        previous.hitConfirmed === entry.hitConfirmed) {
      for (const [id, update] of previous.saves) update(entry.saves?.[id]);
      for (const [id, update] of previous.concentrationSaves ?? []) update(entry.concentrationSaves?.[id]);
      if (inline && (defaultChanged || wasCollapsed !== autoCollapse)) previous.updateExpansion?.();
      continue;
    }
    const row = createEntry(entry, inline);
    row.item.dataset.activityAt = entry.receivedAt ?? 0;
    displayed.set(entry.id, row);
    if (previous) {
      const toggleFocused = previous.toggle === document.activeElement && row.toggle;
      if (!toggleFocused) restoreMovementFocus(previous.item);
      previous.item.replaceWith(row.item);
      if (toggleFocused) row.toggle.focus({ preventScroll: true });
    } else if (mixed) mixed.insert(row.item);
    else entries.prepend(row.item);
  }
  if (atTop) transcript.scrollTop = 0;
  if (atBottom) transcript.scrollTop = transcript.scrollHeight;
  if (mixed) mixed.onChange(displayed.size);
  else empty.hidden = displayed.size > 0;
}

function refreshControls() {
  for (const { controls } of displayed.values()) for (const update of controls) update();
}

function updateItems(items) {
  const index = indexCombatScene(items, tokens, shieldTargets);
  tokens = index.tokens;
  shieldTargets = index.shields;
  for (const { controls, targets } of displayed.values()) {
    if (!controls.length) continue;
    let changed = false;
    for (const id of targets) {
      // Check every target to preserve references for pending damage receipts.
      if (index.changed(id)) changed = true;
    }
    if (changed) for (const update of controls) update();
  }
}

export function setupCombatLogPanel(options) {
  mixed = options;
  focusRoot = mixed?.transcript ?? document.querySelector("#combat-window") ?? document.body;
  transcript = mixed?.transcript ?? document.querySelector("#combat-transcript");
  entries = mixed?.entries ?? document.querySelector("#combat-entries");
  empty = document.querySelector("#combat-empty");
  focusRoot.append(saveMenu);
  if (mixed) document.body.append(customDialog);
  else document.querySelector("#combat-close").addEventListener("click", () => void closeCombatLog(OBR).catch(console.error));
  let previousDefault = mixed?.collapseMode();
  const refresh = () => {
    const visible = !mixed || mixed.visible();
    const adjustmentsVisible = mixed?.adjustmentsVisible?.();
    const collapseDefault = mixed?.collapseMode();
    const defaultChanged = collapseDefault !== previousDefault;
    if (defaultChanged) inlineCollapse.clear();
    previousDefault = collapseDefault;
    if (!visible && !adjustmentsVisible) {
      if (customDialog.open) customDialog.close();
      if (saveMenu.matches(":popover-open")) saveMenu.hidePopover();
    }
    const log = visible ? latest : adjustmentsVisible ? latest.filter(entry => entry.adjustment) : [];
    render(mixed?.inline() && mixed.entryVisible ? log.filter(mixed.entryVisible) : log, collapseDefault, defaultChanged);
  };
  OBR.player.onChange((player) => {
    if (role === player.role) return;
    role = player.role;
    refreshControls();
  });
  const updateRoom = (metadata) => {

    const nextRollMode = roomToggle(metadata, ROLL_DAMAGE_FROM_COMBAT_LOG);
    const nextHide = metadata[HIDE_MONSTER_ROLLS] === true;
    if (rollFromLog === nextRollMode && hideMonsterRolls === nextHide) return;
    hideMonsterRolls = nextHide;

    rollFromLog = nextRollMode;
    refreshControls();
  };
  let roomChanged = false;
  OBR.room.onMetadataChange((metadata) => {
    roomChanged = true;
    updateRoom(metadata);
  });
  let itemRevision = 0;
  const loadItems = async () => {
    const revision = ++itemRevision;
    if (!await OBR.scene.isReady()) return;
    const items = await OBR.scene.items.getItems();
    if (revision === itemRevision) updateItems(items);
  };
  OBR.scene.items.onChange((items) => {
    itemRevision++;
    updateItems(items);
  });
  OBR.scene.onReadyChange((ready) => {
    itemRevision++;
    sceneVersion++;
    if (customDialog.open) customDialog.close();
    if (saveMenu.matches(":popover-open")) saveMenu.hidePopover();
    updateItems([]);
    latest = [];
    collapsedEntries.clear();
    inlineCollapse.clear();
    refresh();
    if (ready) void loadItems().catch(console.error);
  });
  void OBR.player.getRole().then((value) => { role = value; refreshControls(); }).catch(console.error);
  void OBR.room.getPermissions().then((value) => { permissions = value; refreshControls(); }).catch(console.error);
  OBR.room.onPermissionsChange(value => { permissions = value; refreshControls(); });
  void OBR.room.getMetadata().then((metadata) => { if (!roomChanged) updateRoom(metadata); }).catch(console.error);
  void loadItems().catch(console.error);
  void openCombatChannel(OBR).then((channel) => {
    channel.onmessage = ({ data }) => {
      if (data?.type !== "entries") return;
      latest = data.entries;
      const activeIds = new Set(latest.map(({ id }) => id));
      for (const id of collapsedEntries) if (!activeIds.has(id)) collapsedEntries.delete(id);
      for (const id of inlineCollapse.keys()) if (!activeIds.has(id)) inlineCollapse.delete(id);
      refresh();
    };
    channel.postMessage({ type: "history" });
    window.addEventListener("pagehide", () => channel.close(), { once: true });
  }).catch(console.error);
  return refresh;
}
