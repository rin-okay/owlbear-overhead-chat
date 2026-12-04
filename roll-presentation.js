import { hideMonsterRoll, hiddenRollPacket, MONSTER_ROLL } from "./monster-rolls.js?v=4.1.10";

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

export function createRollQueue() {
  let tail = Promise.resolve();
  return submit => {
    const completion = tail.then(submit);
    tail = completion.catch(() => {});
    return completion;
  };
}

export async function beginRoll(obr, topic, message, token, role, forceHidden) {
  const privateRoll = forceHidden || hideMonsterRoll(await obr.room.getMetadata(), token);
  if (privateRoll) message = { ...message, privateRoll: true, publicOnly: role !== "GM" };
  if (!message.publicOnly) {
    await obr.broadcast.sendMessage(topic, { ...message, rollPhase: "pending" }, { destination: privateRoll ? "LOCAL" : "ALL" });
  }
  return message;
}

export async function publishRollResult(obr, topic, message, result, openChannel) {
  const masked = message.privateRoll && hiddenRollPacket(message, result);
  const send = async () => {
    if (masked) await obr.broadcast.sendMessage(MONSTER_ROLL, masked, { destination: message.publicOnly ? "ALL" : "REMOTE" });
    if (!message.publicOnly) {
      await obr.broadcast.sendMessage(topic, { ...message, ...result }, { destination: message.privateRoll ? "LOCAL" : "ALL" });
    }
  };
  const waitsForTray = message.publicOnly ? masked : result.tray;
  const channel = waitsForTray && await openChannel().catch(() => undefined);
  if (!channel) {
    await send();
    return !waitsForTray;
  }
  let timeout, unsubscribe;
  try {
    const revealed = new Promise(resolve => {
      timeout = setTimeout(() => resolve(false), 70_000);
      unsubscribe = obr.scene?.onReadyChange?.(ready => { if (!ready) resolve(false); });
      channel.onmessage = ({ data }) => {
        const entry = data?.entry;
        if (entry?.own && entry.rollPhase === "resolved" && entry.id?.endsWith(":" + message.rollId)) resolve(true);
      };
    });
    await send();
    return await revealed;
  } finally {
    clearTimeout(timeout);
    unsubscribe?.();
    channel.close();
  }
}
