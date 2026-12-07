import { DAMAGE_TYPES, parseCombatFormula } from "./combat-catalog.js?v=4.5.0";
import { isPublicToken } from "./rules.js?v=4.5.19";
import { ABILITIES } from "./stats.js?v=4.5.0";

const commandPattern = /^\/(dmg|heal)(?:\s|$)/i;
const saves = new Map(Object.entries(ABILITIES).flatMap(([key, label]) => [[key, key], [label, key]]));
const damageEnding = new RegExp("\\s+(" + DAMAGE_TYPES.join("|") + ")(?:\\s+(.+))?$", "i");

export const isGMCombatCommand = text => commandPattern.test(text);

export function adjustmentFormula(expression, type) {
  const text = typeof expression === "string" ? expression.replace(/\s/g, "").replaceAll("−", "-") : "";
  if (!text || text.length > 80 || !/^[\dd+-]+$/i.test(text)) throw Error("Use dice, a flat number, or a sum like 4d6 + 2.");
  const terms = /^[+-]?\d+(?:[+-]\d+)*$/.test(text)
    ? (text.match(/[+-]?\d+/g) ?? []).map(value => ({ flat: Number(value), factor: 1 }))
    : parseCombatFormula(text);
  const groups = terms.filter(term => term.count);
  const modifier = terms.reduce((sum, term) => sum + (term.flat ?? 0) * term.factor, 0);
  if (!Number.isSafeInteger(modifier) || Math.abs(modifier) > 9999) throw Error("Use a flat modifier between −9999 and 9999.");
  return { type, groups, modifier };
}

export function parseGMCombatCommand(text, items) {
  const command = commandPattern.exec(text)?.[1]?.toLowerCase();
  const healing = command === "heal";
  const body = text.slice(command ? command.length + 1 : 0).trim();
  const lower = body.toLowerCase();
  const candidates = items.filter(token => isPublicToken(token) && token.name?.trim()).flatMap(token => {
    const name = token.name.trim().toLowerCase();
    const match = [name, '"' + name + '"'].find(value => lower.startsWith(value) && /\s/.test(body[value.length] ?? ""));
    return match ? [{ token, length: match.length }] : [];
  }).sort((a, b) => b.length - a.length);
  const target = candidates[0];
  if (!target) throw Error("Enter the name of a visible token, followed by the amount.");
  if (candidates[1]?.length === target.length) throw Error("More than one visible token has that name.");

  let expression = body.slice(target.length).trim();
  let type = "healing";
  let saveAbility;
  if (!healing) {
    const ending = damageEnding.exec(expression);
    if (!ending) throw Error("Use /dmg followed by a token name, an amount, and a damage type.");
    expression = expression.slice(0, ending.index).trim();
    type = ending[1].toLowerCase();
    if (ending[2]) {
      const saveName = ending[2].toLowerCase().trim().replace(/^save\s+|\s+(?:save|saving throw)$/g, "");
      saveAbility = saves.get(saveName);
      if (!saveAbility) throw Error("Choose an ability save, such as dex save or constitution save.");
    }
  }
  adjustmentFormula(expression, type);
  return { tokenId: target.token.id, expression, type, saveAbility };
}

export function adjustmentHeading(entry, applied) {
  const target = entry.hits[0].name;
  const healing = entry.adjustment === "healing";
  if (applied === undefined) return target + (healing ? " is offered healing!" : " is wounded!");
  return healing ? target + " regains " + Math.abs(applied) + " HP"
    : target + " takes " + applied + " " + entry.damage.type + " damage";
}
