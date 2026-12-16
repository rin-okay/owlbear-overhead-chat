import { activeConditions } from "./conditions.js?v=3.9.0";

export function activeHotbarEffects(token) {
  return new Map(activeConditions(token).map(({ id, definition }) => [id, definition.kind]));
}

export function hotbarConcentration(token) {
  return activeConditions(token).find(entry => entry.id === "concentrating" && entry.castId && entry.spell);
}
