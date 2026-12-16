import { activeConditions } from "./conditions.js?v=4.8.10";

export function activeHotbarEffects(token) {
  return new Map(activeConditions(token).map(({ id, definition }) => [id, definition.kind]));
}
