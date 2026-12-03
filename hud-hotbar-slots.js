import { actionForChord, bindingLabel, keyboardProfile, KEYBOARD_KEYS, INTERNATIONAL_KEYS } from "./key-bindings.js?v=4.0.3";
import { MIN_HOTBAR_SLOTS } from "./hotbar.js?v=4.0.12";
import { activeHotbarEffects } from "./hotbar-effects.js?v=4.0.3";
import { SKILLS } from "./skills.js?v=4.0.0";

const PRIORITY = "fghjklxcvbnmtyuiop";
const KEYS = new Set([...KEYBOARD_KEYS.map(({ code }) => code), ...INTERNATIONAL_KEYS]);
export const ICONS = {
  spear: "⚔", ranged: "🏹", bless: "✧", shield: "🛡", heart: "♥",
  sleep: "💤", missile: "✴", "burning-hands": "♨", "fire-bolt": "🔥",
  "eldritch-blast": "✷", "misty-step": "☁", shatter: "💥", fireball: "☄",
};
export const SHORT_NAMES = { spear: "melee attack", ranged: "ranged attack" };

export function hotbarSlotKeysStorageKey(obr) {
  return JSON.stringify(["chat.overhead.hotbar.v1", obr.room.id, obr.player.id, "slot-keys"]);
}

export function cleanHotbarSlotKeys(value) {
  return Object.fromEntries(Object.entries(value ?? {}).filter(([index, chord]) =>
    /^(0|[1-9][0-9]?)$/.test(index) && KEYS.has(chord?.code) &&
    Number.isInteger(chord.modifiers) && chord.modifiers >= 0 && chord.modifiers <= 15,
  ).map(([index, { code, modifiers }]) => [index, { code, modifiers }]));
}

function readSlotKeys(obr) {
  try { return cleanHotbarSlotKeys(JSON.parse(localStorage.getItem(hotbarSlotKeysStorageKey(obr)))); } catch { return {}; }
}

export function setHotbarSlotKey(obr, index, chord) {
  const slots = cleanHotbarSlotKeys({ ...readSlotKeys(obr), [index]: chord });
  localStorage.setItem(hotbarSlotKeysStorageKey(obr), JSON.stringify(slots));
}

export function hudHotbarSlots(obr, token, actions) {
  const { bindings, layout } = keyboardProfile(obr, token);
  const active = activeHotbarEffects(token);
  const grantedSkills = new Set(actions.flatMap(({ slot }) => slot.kind === "spell" ? [slot.skill] : []));
  const grantedEffects = new Set(actions.flatMap(({ slot }) => slot.kind === "effect" ? [slot.effect] : []));
  const order = id => SKILLS[id]?.key ? PRIORITY.indexOf(SKILLS[id].key) : PRIORITY.length;
  const namedSlot = (action, key) => {
    if (!action) return { key, name: "Unassigned key", unavailable: true };
    const { id, skill, condition, weapon, label } = action;
    const plainSkill = skill && id === "skill-" + skill;
    const unavailable = condition ? !grantedEffects.has(condition)
      : weapon ? !actions.some(({ slot }) => slot.weapon === weapon && id.startsWith(slot.kind + ":"))
      : skill ? !grantedSkills.has(skill) : false;
    return {
      key, actionId: id, name: id === "target" ? "target" : plainSkill ? SHORT_NAMES[skill] ?? label : label,
      icon: id === "target" ? "⊕" : condition ? "✧" : ICONS[skill] ?? "✦",
      unavailable,
      activeEffect: condition && !unavailable ? active.get(condition) : undefined,
    };
  };
  const slotFor = (chord) => chord ? namedSlot(actionForChord(bindings, chord), bindingLabel(chord, layout)) : {};
  const slots = [
    { key: bindingLabel(bindings.target, layout), actionId: "target", name: "target", icon: "⊕" },
    ...[...grantedSkills].sort((a, b) => order(a) - order(b)).map(id => bindings["skill-" + id]).filter(Boolean).map(slotFor),
    ...[...grantedEffects].map(id => bindings["effect-" + id]).filter(Boolean).map(slotFor),
  ];
  const overrides = readSlotKeys(obr);
  const length = Math.max(MIN_HOTBAR_SLOTS, slots.length, 1 + Math.max(-1, ...Object.keys(overrides).map(Number)));
  return Array.from({ length }, (_, index) => overrides[index] ? slotFor(overrides[index]) : slots[index] ?? {});
}
