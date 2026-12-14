import { activeConditions } from "./conditions.js?v=4.7.12";

export function activeHotbarEffects(token) {
  return new Map(activeConditions(token).map(({ id, definition }) => [id, definition.kind]));
}
