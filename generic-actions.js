import { validAppliedEffect, validCombatFormulas } from "./combat-catalog.js?v=4.7.21";
import { parseDice } from "./dice.js?v=4.7.21";
import { ABILITIES } from "./stats.js?v=4.7.21";

export const GENERIC_ID = /^generic-[a-f0-9-]{36}$/i;
export const genericActionId = id => "generic-" + id.replace(/^custom-/, "");
export const GENERIC_OUTPUTS = { announce: "Chat message", check: "Chat roll", combat: "Combat log" };
export const GENERIC_TARGETS = { target: "Target", any: "Any", self: "Self" };

export function cleanGenericAnimation(value) {
  if (["weapon", "ranged-weapon", "skill"].includes(value?.kind) &&
      typeof value.id === "string" && /^[a-z0-9_.-]{1,80}$/i.test(value.id)) {
    return { kind: value.kind, id: value.id };
  }
}

export function cleanGenericAction(value) {
  const name = typeof value?.name === "string" ? value.name.trim() : "";
  if (!name || name.length > 80 || !Object.hasOwn(GENERIC_OUTPUTS, value.output)) throw Error("Enter a name and choose an output.");
  const text = typeof value.text === "string" ? value.text.trim().slice(0, 150) : "";
  const animationFrom = cleanGenericAnimation(value.animationFrom);
  const targetMode = value.targetMode ?? "target";
  if (typeof targetMode !== "string" || !Object.hasOwn(GENERIC_TARGETS, targetMode)) throw Error("Choose a target mode.");
  const presentation = { name, text, ...(animationFrom ? { animationFrom } : {}),
    ...(targetMode !== "target" ? { targetMode } : {}) };
  if (value.output === "check") {
    const formula = typeof value.formula === "string" ? value.formula.trim() : "";
    if (!formula || formula.length > 80) throw Error("Enter a dice formula.");
    parseDice(formula);
    return { ...presentation, output: "check", formula };
  }
  if (value.output === "combat") {
    const toHit = value.toHit || "";
    const damageRows = value.damageRows ?? [];
    if (!validCombatFormulas({ toHit, damageRows })) throw Error("Enter valid attack and damage formulas.");
    if (value.saveAbility && !Object.hasOwn(ABILITIES, value.saveAbility)) throw Error("Choose a valid saving throw.");
    if (value.appliedEffect !== undefined && (!validAppliedEffect(value.appliedEffect) || value.appliedEffect.target !== "hit")) {
      throw Error("Choose a valid condition.");
    }
    return { ...presentation, output: "combat", toHit, damageRows, ...(value.saveAbility ? { saveAbility: value.saveAbility } : {}),
      ...(value.appliedEffect ? { appliedEffect: { id: value.appliedEffect.id, target: "hit", logOnly: true } } : {}) };
  }
  return { ...presentation, output: "announce" };
}

export function genericActions(value, order) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  const actions = Object.fromEntries(Object.entries(value).slice(0, 100).flatMap(([id, action]) => {
    if (!GENERIC_ID.test(id)) return [];
    try { return [[id, cleanGenericAction(action)]]; } catch { return []; }
  }));
  if (!Array.isArray(order)) return actions;
  const ids = new Set([...order.filter(id => typeof id === "string" && Object.hasOwn(actions, id)), ...Object.keys(actions)]);
  return Object.fromEntries([...ids].map(id => [id, actions[id]]));
}

export function importedSaveAbility(action) {
  return action.saveAbility ?? (action.forge?.saves?.length === 1 ? action.forge.saves[0] : "");
}

export function genericFromChronicle(action, formulas = action.forge ?? action.combat ?? {}, appliedEffect,
    { draft = false, name = action.name, text = "", saveAbility = importedSaveAbility(action) } = {}) {
  const { toHit = "", damageRows = [] } = formulas;
  const needsDamageType = damageRows.some(row => !row.type);
  const combat = appliedEffect || toHit || damageRows.some(row => row.type) ||
    saveAbility || action.spell && needsDamageType && /^ATK\s*:/i.test(action.name);
  if (combat) {
    const data = { name, text, output: "combat", toHit, damageRows, appliedEffect, saveAbility };
    if (needsDamageType) {
      if (draft) return data;
      throw Error("Choose a damage type for " + action.name + " before importing.");
    }
    return cleanGenericAction(data);
  }
  const formula = damageRows[0]?.expression ?? action.source;
  if (formula) {
    try { return cleanGenericAction({ name, text, output: "check", formula }); } catch {}
  }
  return cleanGenericAction({ name, text, output: "announce" });
}

export function genericActionLines(action) {
  if (action.output === "check") return [action.name, action.formula?.trim() || "No roll"];
  if (action.output !== "combat") return [action.name, "No roll"];

  const toHit = action.toHit?.trim();
  const bonus = toHit && (/^[+-]/.test(toHit) ? toHit : "+" + toHit);
  const damage = (action.damageRows ?? []).flatMap(({ expression, type }) => {
    const formula = expression.trim();
    if (!formula && !type) return [];
    return [type ? (formula || "—") + " (" + type + ")" : formula];
  });
  return [bonus ? action.name + " (" + bonus + ")" : action.name, damage.join(" · ") || "No damage"];
}

export function genericActionTooltip(action) {
  return typeof action.text === "string" ? action.text.trim() : "";
}
