import { rollWithNativeDice } from "./native-dice.js?v=4.0.0";
import { rollWithRumble } from "./rumble.js?v=3.6.18";
import { RUMBLE_DICE } from "./rules.js?v=4.0.0";

export async function resolveRoll(obr, message, spans) {
  try {
    const damage = message.combatRoll?.kind === "damage";
    const useRumble = !message.privateRoll && (await obr.room.getMetadata())[RUMBLE_DICE] === true &&
      spans.every(({ notation }) => !/-\s*\d*d\d/i.test(notation)) &&
      (!damage || spans.every(({ notation }) => !/d(?!4\b|6\b|8\b|10\b|12\b|20\b)\d/i.test(notation)));
    if (!useRumble) return { ...await rollWithNativeDice(spans), rollPhase: "resolved" };
    const rolls = [];
    for (const { notation } of spans) rolls.push(await rollWithRumble(notation, damage));
    return { rolls, rollPhase: "resolved" };
  } catch (error) {
    return { rollPhase: "failed", rollError: String(error.message || "Roll failed.").slice(0, 200) };
  }
}
