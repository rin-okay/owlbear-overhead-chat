import { isShieldGraphic } from "./shield.js?v=4.7.18";
import { TOKEN_STATS } from "./stats.js?v=4.7.18";
import { TOKEN_CONDITIONS } from "./conditions.js?v=4.7.18";
import { COMBAT_APPLICATIONS } from "./combat-health.js?v=4.7.18";
import { sameData } from "./same-data.js?v=4.7.18";

function controlState(token) {
  if (!token) return null;
  const data = token.metadata ?? {};
  const stats = data[TOKEN_STATS];
  return [token.type, token.layer, token.visible, token.locked, token.createdUserId,
    stats?.details?.ac, stats?.armorClass, stats?.scores?.dex, stats?.details?.currentHP, stats?.details?.maxHP, stats?.details?.tempHP,
    data[COMBAT_APPLICATIONS], data[TOKEN_CONDITIONS]];
}

export function indexCombatScene(items, previous, previousShields) {
  const tokens = new Map(), shields = new Set(), checked = new Map();
  for (const item of items) {
    tokens.set(item.id, item);
    if (isShieldGraphic(item)) shields.add(item.attachedTo);
  }
  function changed(id) {
    if (checked.has(id)) return checked.get(id);
    const old = previous.get(id), next = tokens.get(id);
    const differs = previousShields.has(id) !== shields.has(id) ||
      (old !== next && !sameData(controlState(old), controlState(next)));
    checked.set(id, differs);
    if (!differs && old) tokens.set(id, old);
    return differs;
  }
  return { tokens, shields, changed };
}
