export async function publishRollResult(obr, topic, message, result, openChannel) {
  const channel = result.tray && await openChannel().catch(() => undefined);
  if (!channel) {
    await obr.broadcast.sendMessage(topic, { ...message, ...result }, { destination: "ALL" });
    return !result.tray;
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
    await obr.broadcast.sendMessage(topic, { ...message, ...result }, { destination: "ALL" });
    return await revealed;
  } finally {
    clearTimeout(timeout);
    unsubscribe?.();
    channel.close();
  }
}
