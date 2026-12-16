import { weaponDefinition } from "./melee-damage.js?v=4.8.16";
import { skillAnimationSource } from "./skill-animation.js?v=4.8.16";
import { availableRangedWeapons, availableSkills, availableWeapons, configuredSkill, spellParameter } from "./skills.js?v=4.8.16";
import { readTokenStats } from "./stats.js?v=4.8.16";
import { tokenEquipment } from "./token-profile.js?v=4.8.16";

export function genericAnimationSources(config, token) {
  if (config.enabled === false) return [];
  const sources = [];
  const add = (kind, id, name, animation, radius) => {
    if (animation && skillAnimationSource(animation.kind, animation.id)) {
      sources.push({ kind, id, name, animation, radius });
    }
  };
  const weapons = availableWeapons(config.weaponsByToken?.[token.id], config);
  const ranged = availableRangedWeapons(config.rangedWeaponsByToken?.[token.id], config);
  const animationOf = (kind, id) => ({ kind, id: weaponDefinition(config, kind, id)?.animation });
  for (const [kind, ids] of [["weapon", weapons], ["ranged-weapon", ranged]]) {
    for (const id of ids) add(kind, id, weaponDefinition(config, kind, id).name, animationOf(kind, id));
  }

  const equipment = tokenEquipment(token);
  const equipped = (kind) => {
    const ids = kind === "weapon" ? weapons : ranged;
    const selected = kind === "weapon" ? equipment.weapon : equipment.rangedWeapon;
    return animationOf(kind, ids.includes(selected) ? selected : ids[0]);
  };
  const { spellLevel } = readTokenStats(token).details;
  for (const id of availableSkills({ ...config, enabled: true }, token.id)) {
    if (id === "spear" || id === "ranged") continue;
    const skill = configuredSkill(config, id);
    if (!skill || skill.spellLevel > spellLevel || skill.location === "teleport" ||
        !(skill.range || skill.meleeReach || skill.cone || skill.damage || skill.damageRows?.length)) continue;
    const animation = skill.animationClone ?? (["weapon", "ranged-weapon"].includes(skill.uses)
      ? equipped(skill.uses) : { kind: "spell", id: skill.spellBase ?? id });
    add("skill", id, skill.name, animation, skill.radius ?? skill.spellArea ?? spellParameter(config, token.id, id));
  }
  return sources.sort((a, b) => a.name.localeCompare(b.name));
}
