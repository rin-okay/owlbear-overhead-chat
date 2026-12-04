import { conditionGrants, mayControlConditions } from "./conditions.js?v=4.2.18";
import { canSpeak } from "./rules.js?v=4.2.15";
import { tokenProfile } from "./token-profile.js?v=4.2.15";
import { genericActions } from "./generic-actions.js?v=4.2.18";

export function avatarActionGrants(actor, token, permissions, catalog) {
  const skills = new Set(["spear", "sleep"]);
  const weapons = new Set();
  const rangedWeapons = new Set();
  const generic = new Set();
  if (canSpeak(actor, token, permissions) && !token.locked) {
    const grants = tokenProfile(token).grants ?? {};
    for (const key of ["spells", "skills"]) {
      if (Array.isArray(grants[key])) for (const id of grants[key]) skills.add(id);
    }
    if (Array.isArray(grants.weapons)) for (const id of grants.weapons) weapons.add(id);
    if (Array.isArray(grants.rangedWeapons)) for (const id of grants.rangedWeapons) rangedWeapons.add(id);
    if (rangedWeapons.size) skills.add("ranged");
    for (const id of Object.keys(genericActions(tokenProfile(token).genericActions))) generic.add(id);
  }
  const effects = new Set(mayControlConditions(actor, token, permissions)
    ? conditionGrants(token, catalog).map(({ id }) => id) : []);
  return { skills, effects, weapons, rangedWeapons, generic };
}

export function canBindAvatarAction(action, grants) {
  return Boolean(action && (!action.skill || grants.skills.has(action.skill)) &&
    (!action.condition || grants.effects.has(action.condition)) &&
    (!action.generic || grants.generic?.has(action.generic)) &&
    (!action.weapon || (action.skill === "ranged" ? grants.rangedWeapons : grants.weapons).has(action.weapon)));
}
