import { defaultSpellFormulas } from "./combat-catalog.js?v=4.2.10";
import { linkedSpellCondition } from "./conditions.js?v=4.2.14";
import { canCloneSpell, SKILLS, spellParameter } from "./skills.js?v=4.2.10";

export function spellTemplate(config, tokenId, id, metadata) {
  if (!canCloneSpell(id)) return;
  const base = SKILLS[id];
  const { combat, castSound, castDelay, hitSound, missSound, missDelay, loopSound } = config.spellSounds?.[id] ?? {};
  const tokenCombat = spellParameter(config, tokenId, id, "combat");
  const tokenDamage = spellParameter(config, tokenId, id, "damage");
  const tokenHit = spellParameter(config, tokenId, id, "hitBonus");
  const formulas = combat ?? defaultSpellFormulas(id, base) ?? { toHit: "", damageRows: [] };
  const damageRows = tokenCombat?.damageRows.length ? tokenCombat.damageRows : tokenDamage ? [{
    type: tokenDamage.type,
    expression: tokenDamage.count + "d" + tokenDamage.sides + (tokenDamage.modifier > 0 ? "+" : "") +
      (tokenDamage.modifier || ""),
  }] : formulas.damageRows;
  const effect = linkedSpellCondition(metadata, id);
  return {
    kind: "skill", uses: "none", name: base.name, spellBase: id, spellLevel: base.spellLevel ?? 0,
    range: base.range ?? 6, saveAbility: base.saveAbility,
    spellArea: spellParameter(config, tokenId, id), spellTargets: spellParameter(config, tokenId, id, "targetLimit"),
    toHit: tokenCombat?.toHit?.trim() || (tokenHit === undefined ? formulas.toHit : String(tokenHit)),
    damageRows: damageRows.map(row => ({ ...row })),
    castSound, castDelay, hitSound, missSound, missDelay, loopSound,
    ...(effect ? { appliedEffect: { id: effect.id, target: effect.target === "caster" ? "caster" : "hit" }, autoApplyEffect: true } : {}),
  };
}
