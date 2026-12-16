import { hideMonsterRoll, hiddenRollPacket, MONSTER_ROLL } from "./monster-rolls.js?v=4.8.32";
import { ABILITIES, isCheck } from "./stats.js?v=4.8.32";

export function combatRollAction(combatRoll) {
  const { kind, action } = combatRoll ?? {};
  if ((kind === "attack" || kind === "damage") && typeof action === "string") {
    return action.trim().replace(/\s+/gu, " ").slice(0, 80);
  }
  return "";
}

export function rollNotationLabel(notation, action) {
  return action ? action + " (" + notation + ")" : notation;
}

export function rollBubbleText(roll, { check, combatRoll }) {
  const label = isCheck(check) ? ABILITIES[check] ?? check : combatRollAction(combatRoll);
  if (!label || !Number.isFinite(roll?.total)) return;
  if (combatRoll?.kind === "damage") return label + " (dmg): " + roll.total;
  const bonus = /^(?:1d20|2d20k[hl]1)((?:[+-]\d+(?:d\d+)?)*)$/i.exec(roll.notation)?.[1];
  if (bonus === undefined) return;
  return label + " (" + (bonus || "+0") + "): " + roll.total;
}

export function savingThrowBubbleText(ability, totals) {
  if (!Object.hasOwn(ABILITIES, ability) || !totals.length || !totals.every(Number.isFinite)) return;
  return ability + (totals.length === 1 ? " save: " : " saves: ") + totals.join(" · ");
}

export function createRollQueue() {
  let tail = Promise.resolve();
  return submit => {
    const completion = tail.then(submit);
    tail = completion.catch(() => {});
    return completion;
  };
}

async function rollDeadline(promise, milliseconds = 10_000) {
  let timer;
  try {
    return await Promise.race([promise, new Promise((_, reject) => {
      timer = setTimeout(() => reject(Error("Owlbear didn’t respond to the roll request.")), milliseconds);
    })]);
  } finally {
    clearTimeout(timer);
  }
}

export async function beginRoll(obr, topic, message, token, role, forceHidden) {
  const privateRoll = forceHidden || hideMonsterRoll(await rollDeadline(obr.room.getMetadata()), token);
  if (privateRoll) message = { ...message, privateRoll: true, publicOnly: role !== "GM" };
  if (!message.publicOnly) {
    await rollDeadline(obr.broadcast.sendMessage(topic, { ...message, rollPhase: "pending" }, { destination: privateRoll ? "LOCAL" : "ALL" }));
  }
  return message;
}

export async function publishRollResult(obr, topic, message, result, openChannel) {
  const masked = !message.hiddenToken && message.privateRoll && hiddenRollPacket(message, result);
  const send = async () => {
    if (masked) await rollDeadline(obr.broadcast.sendMessage(MONSTER_ROLL, masked, { destination: message.publicOnly ? "ALL" : "REMOTE" }));
    if (!message.publicOnly) {
      await rollDeadline(obr.broadcast.sendMessage(topic, { ...message, ...result }, { destination: message.privateRoll ? "LOCAL" : "ALL" }));
    }
  };
  const waitsForTray = message.publicOnly ? masked : result.tray;
  let channel;
  if (waitsForTray) {
    const connecting = Promise.resolve().then(openChannel);
    try { channel = await rollDeadline(connecting, 4_000); }
    catch { void connecting.then(late => late?.close()).catch(() => {}); }
  }
  if (!channel) {
    await send();
    return !waitsForTray;
  }
  let timeout, unsubscribe;
  try {
    const cancelled = new Promise(resolve => {
      unsubscribe = obr.scene?.onReadyChange?.(ready => { if (!ready) resolve(false); });
    });
    const revealed = new Promise(resolve => {
      timeout = setTimeout(() => resolve(false), 70_000);
      channel.onmessage = ({ data }) => {
        const entry = data?.entry;
        if (entry?.own && entry.rollPhase === "resolved" && entry.id?.endsWith(":" + message.rollId)) resolve(true);
      };
    });
    return await Promise.race([Promise.all([send(), revealed]).then(([, shown]) => shown), cancelled]);
  } finally {
    clearTimeout(timeout);
    unsubscribe?.();
    channel.close();
  }
}
