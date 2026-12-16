import { activeConditions } from "./conditions.js?v=4.8.18";

export function activeHotbarEffects(token) {
  return new Map(activeConditions(token).map(({ id, definition }) => [id, definition.kind]));
}

export function hotbarConcentration(token) {
  return activeConditions(token).find(entry => entry.id === "concentrating" && entry.castId && entry.spell);
}
