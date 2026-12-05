import { rollWithNativeDice } from "./native-dice.js?v=4.4.12";

export async function resolveRoll(message, spans) {
  try {
    const roll = message.combatRoll;
    const critical = roll?.kind === "damage" && roll.mode === "critical";
    return { ...await rollWithNativeDice(spans, critical), rollPhase: "resolved" };
  } catch (error) {
    return { rollPhase: "failed", rollError: String(error.message || "Roll failed.").slice(0, 200) };
  }
}
