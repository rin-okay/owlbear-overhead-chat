import { SPEECH, canSpeak } from "./rules.js?v=4.8.25";
import { beginRoll, publishRollResult } from "./roll-presentation.js?v=4.8.25";
import { resolveRoll } from "./roll-resolution.js?v=4.8.25";
import { openSessionChannel } from "./session.js?v=4.8.25";

export async function executeChatRoll(OBR, tokenId, prepare, current, { forceHidden, beforeRoll, initiative } = {}) {
  if (!current() || !await OBR.scene.isReady()) {
    throw Error("The scene changed before this roll could start.");
  }
  const [[token], role, permissions] = await Promise.all([
    OBR.scene.items.getItems([tokenId]), OBR.player.getRole(), OBR.room.getPermissions(),
  ]);
  if (!current()) throw Error("The scene changed before this roll could start.");
  const hidden = initiative && role === "GM" && token?.type === "IMAGE" && token.layer === "CHARACTER" && !token.visible;
  if (!hidden && !canSpeak({ id: OBR.player.id, role }, token, permissions)) {
    throw Error("You can only roll for a token you control.");
  }
  const { message, spans } = await prepare(token, role);
  if (hidden) { message.hiddenToken=true; forceHidden=true; }
  await beforeRoll?.();
  if (!current()) throw Error("The scene changed before this roll could start.");
  const roll = await beginRoll(OBR, SPEECH, { ...message, rollId: crypto.randomUUID() }, token, role, forceHidden);
  const result = await resolveRoll(roll, spans);
  try {
    await publishRollResult(OBR, SPEECH, roll, result, openSessionChannel);
  } catch (error) {
    throw Error("Couldn’t share the completed roll.", { cause: error });
  }
  if (result.rollPhase !== "resolved") throw Error(result.rollError || "Couldn’t share this roll.");
}
