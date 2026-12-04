import { parseDice } from "./dice.js?v=4.1.10";
import { rollWithNativeDice } from "./native-dice.js?v=4.1.10";
import { rollWithRumble } from "./rumble.js?v=4.1.10";
import { RUMBLE_DICE } from "./rules.js?v=4.0.0";

export async function resolveRoll(obr, message, spans) {
  try {
    const kind = message.combatRoll?.kind;
    const damage = kind === "damage";
    const critical = damage && message.combatRoll.mode === "critical";
    const needsExtendedDice = critical && spans.some(({ notation }) => notation.length > 80 ||
      parseDice(notation, true).reduce((count, term) => count + (term.count ?? 0), 0) > 100);
    // Rumble can omit individual faces. Bonus dice make the kept d20 ambiguous from the total alone.
    const needsAttackBreakdown = kind === "attack" && spans.some(({ notation }) =>
      parseDice(notation).slice(1).some(term => term.count));
    const useRumble = !message.privateRoll && !needsExtendedDice && !needsAttackBreakdown &&
      (await obr.room.getMetadata())[RUMBLE_DICE] === true &&
      spans.every(({ notation }) => !/-\s*\d*d\d/i.test(notation)) &&
      (!damage || spans.every(({ notation }) => !/d(?!4\b|6\b|8\b|10\b|12\b|20\b)\d/i.test(notation)));
    if (!useRumble) return { ...await rollWithNativeDice(spans, critical), rollPhase: "resolved" };
    const rolls = [];
    for (const { notation } of spans) rolls.push(await rollWithRumble(notation, damage));
    return { rolls, rollPhase: "resolved" };
  } catch (error) {
    return { rollPhase: "failed", rollError: String(error.message || "Roll failed.").slice(0, 200) };
  }
}
