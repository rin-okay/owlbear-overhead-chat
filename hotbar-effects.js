import { activeConditions, conditionGrants } from "./conditions.js?v=3.6.16";

export function activeHotbarEffects(token) {
  return new Map(activeConditions(token).map(({ id, definition }) => [id, definition.kind]));
}

export function boundEffectSlots(token, catalog, label, active) {
  return conditionGrants(token, catalog).flatMap(({ id, definition }) => {
    const key = label("effect-" + id);
    return key ? [{ key, name: definition.name, icon: "✧", activeEffect: active.get(id) }] : [];
  });
}
