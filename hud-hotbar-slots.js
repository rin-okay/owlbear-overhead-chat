import { actionForChord, bindingLabel, keyboardProfile } from "./key-bindings.js?v=4.8.29";
import { hotbarSlotLayout } from "./hotbar-slot-layout.js?v=4.8.29";
import { activeHotbarEffects, hotbarConcentration } from "./hotbar-effects.js?v=4.8.29";
import { SKILLS } from "./skills.js?v=4.8.29";

const PRIORITY = "fghjklxcvbnmtyuiop";
export const ICONS = {
  spear: "⚔", ranged: "🏹", bless: "✧", shield: "🛡", heart: "♥",
  sleep: "💤", missile: "✴", "burning-hands": "♨", "fire-bolt": "🔥",
  "eldritch-blast": "✷", "misty-step": "☁", shatter: "💥", fireball: "☄",
};
export const SHORT_NAMES = { spear: "melee attack", ranged: "ranged attack" };

export function hudHotbarSlots(obr, token, actions, keyboard = keyboardProfile(obr, token)) {
  const { bindings, layout } = keyboard;
  const active = activeHotbarEffects(token);
  const concentration = hotbarConcentration(token);
  const grantedSkills = new Set(actions.flatMap(({ slot }) => slot.kind === "spell" ? [slot.skill] : []));
  const grantedEffects = new Set(actions.flatMap(({ slot }) => slot.kind === "effect" ? [slot.effect] : []));
  const grantedGeneric = new Set(actions.flatMap(({ slot }) => slot.kind === "generic" ? [slot.action] : []));
  const order = id => SKILLS[id]?.key ? PRIORITY.indexOf(SKILLS[id].key) : PRIORITY.length;
  const namedSlot = (action, key) => {
    if (!action) return { key, name: "Unassigned key", unavailable: true };
    const { id, skill, condition, weapon, label } = action;
    const plainSkill = skill && id === "skill-" + skill;
    const unavailable = action.generic ? !grantedGeneric.has(id) : condition ? !grantedEffects.has(condition)
      : weapon ? !actions.some(({ slot }) => slot.weapon === weapon && id.startsWith(slot.kind + ":"))
      : skill ? !grantedSkills.has(skill) : false;
    return {
      key, actionId: id, name: id === "target" ? "target" : plainSkill ? SHORT_NAMES[skill] ?? label : label,
      icon: id === "target" ? "⊕" : id === "interact" ? "🚪" : condition ? "✧" : ICONS[skill] ?? "✦",
      unavailable,
      activeEffect: condition && !unavailable ? active.get(condition) : undefined,
      concentration: skill && concentration?.spell === skill ? concentration.instance : undefined,
    };
  };
  const slotFor = (chord) => chord ? namedSlot(actionForChord(bindings, chord), bindingLabel(chord, layout)) : {};
  const slots = [
    { key: bindingLabel(bindings.target, layout), actionId: "target", name: "target", icon: "⊕" },
    ...[...grantedSkills].sort((a, b) => order(a) - order(b)).map(id => bindings["skill-" + id]).filter(Boolean).map(slotFor),
    ...[...grantedEffects].map(id => bindings["effect-" + id]).filter(Boolean).map(slotFor),
    ...[...grantedGeneric].map(id => bindings[id]).filter(Boolean).map(slotFor),
    ...(bindings.interact ? [slotFor(bindings.interact)] : []),
  ];
  return hotbarSlotLayout(obr, slots.length).map(entry =>
    Number.isInteger(entry) ? slots[entry] ?? {} : slotFor(entry));
}
