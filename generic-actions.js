import { validAppliedEffect, validCombatFormulas } from "./combat-catalog.js?v=4.2.10";
import { parseDice } from "./dice.js";
import { ABILITIES } from "./stats.js?v=4.0.0";

export const GENERIC_ID = /^generic-[a-f0-9-]{36}$/i;
export const genericActionId = id => "generic-" + id.replace(/^custom-/, "");
export const GENERIC_OUTPUTS = { announce: "Chat message", check: "Chat roll", combat: "Combat log" };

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
  const presentation = { name, text, ...(animationFrom ? { animationFrom } : {}) };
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

export function genericActions(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  return Object.fromEntries(Object.entries(value).slice(0, 100).flatMap(([id, action]) => {
    if (!GENERIC_ID.test(id)) return [];
    try { return [[id, cleanGenericAction(action)]]; } catch { return []; }
  }));
}

export function genericFromChronicle(action, formulas = action.forge ?? action.combat ?? {}, appliedEffect) {
  const damageRows = (formulas.damageRows ?? []).filter(row => row.type);
  const toHit = formulas.toHit || "";
  if (appliedEffect || (damageRows.length || toHit) && validCombatFormulas({ toHit, damageRows })) {
    return cleanGenericAction({ name: action.name, output: "combat", toHit, damageRows, appliedEffect,
      saveAbility: action.forge?.saves?.length === 1 ? action.forge.saves[0] : undefined });
  }
  const formula = formulas.damageRows?.[0]?.expression ?? action.source;
  if (formula) {
    try { return cleanGenericAction({ name: action.name, output: "check", formula }); } catch {}
  }
  return cleanGenericAction({ name: action.name, output: "announce" });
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

export function genericActionTooltip(action, lines = genericActionLines(action)) {
  const note = typeof action.text === "string" ? action.text.trim() : "";
  return [...lines, note].filter(Boolean).join("\n");
}
