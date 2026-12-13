// Recheck ownership and selection after the picker opens, before rolling.
export function createStandaloneRoll({
  OBR, SPEECH, GENERAL_CHAT_ROOM, selected, buttons, status, currentToken, normalizeAppearance,
  savedAppearance, savingThrowNotation, checkNotation, beginRoll, resolveRoll, publishRollResult,
  close, render, search,
}) {
  let busy = false;
  async function roll({ kind, key }, mode = "normal") {
    const token = selected();
    if (busy || !token) return;
    const tokenId = token.id;
    busy = true;
    for (const button of buttons()) button.disabled = true;
    status.textContent = "Rolling…";
    let sent = false;
    try {
      const { token: current, role } = await currentToken();
      if (current?.id !== tokenId) throw Error("The selected character changed. Choose the roll again.");
      const isSave = kind === "save";
      const notation = isSave ? savingThrowNotation(current, key, mode) : checkNotation(current, key, mode);
      const message = await beginRoll(OBR, SPEECH, {
        tokenId: current.id, text: "/r " + notation, roomId: GENERAL_CHAT_ROOM,
        rollId: crypto.randomUUID(), appearance: normalizeAppearance(savedAppearance(), role),
        ...(isSave ? { standaloneSave: true, saveAbility: key, saveMode: mode } : { abilityCheck: key }),
      }, current, role);
      const result = await resolveRoll(message, [{ notation }]);
      await publishRollResult(OBR, SPEECH, message, result);
      if (result.rollPhase !== "resolved") throw Error(result.rollError || "Couldn’t roll.");
      sent = true;
      status.textContent = "Roll sent.";
      await close();
    } catch (error) {
      status.textContent = sent ? "Roll sent. Use Close to return to move mode." : error.message || "Couldn’t roll.";
    } finally {
      busy = sent;
      if (!sent) {
        render();
        search.focus({ preventScroll: true });
      }
    }
  }

  return { roll, get busy() { return busy; } };
}
