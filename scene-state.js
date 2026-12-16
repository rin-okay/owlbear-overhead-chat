import { sameData } from "./same-data.js?v=4.8.15";
import { tokenProfile } from "./token-profile.js?v=4.8.15";
import { TOKEN_CONDITIONS } from "./conditions.js?v=4.8.15";
import { TOKEN_STATS } from "./stats.js?v=4.8.15";

export function avatarChanges(before, after) {
  const identity = ["id", "name", "visible", "locked", "type", "layer", "createdUserId"]
    .some(field => before?.[field] !== after?.[field]) || before?.image?.url !== after?.image?.url;
  const a = tokenProfile(before), b = tokenProfile(after);
  const grants = !sameData(a.grants, b.grants) || !sameData(a.combatDefinitions, b.combatDefinitions);
  const effects = !sameData(before?.metadata?.[TOKEN_CONDITIONS], after?.metadata?.[TOKEN_CONDITIONS]) ||
    !sameData(a.conditionDefinitions, b.conditionDefinitions);
  const actions = !sameData(a.genericActions, b.genericActions) || !sameData(a.genericActionOrder, b.genericActionOrder);
  const slots = !sameData(a.quickbar, b.quickbar);
  return {
    identity, grants, actions, slots,
    skills: grants || actions || effects || !sameData(a.equipment, b.equipment),
    movement: !sameData(a.movement, b.movement),
    stats: effects || !sameData(before?.metadata?.[TOKEN_STATS], after?.metadata?.[TOKEN_STATS]),
    bar: slots || effects || actions,
  };
}
