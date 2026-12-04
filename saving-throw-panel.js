import { resumeMoveWhenClosed } from "./chat-shortcut.js?v=4.2.7";
import { beginRoll, publishRollResult } from "./roll-presentation.js?v=4.2.15";
import OBR from "./obr.js";
import { GENERAL_CHAT_ROOM, SPEECH } from "./rules.js?v=4.2.15";
import { normalizeAppearance } from "./appearance.js?v=3.2.15";
import { openSessionChannel, savedAppearance, savedAvatar } from "./session.js?v=4.2.15";
import { ABILITIES } from "./stats.js?v=4.2.15";
import { bindSaveOptions, savingThrowCharacter, savingThrowNotation } from "./saving-throws.js?v=4.2.15";
import { resolveRoll } from "./roll-resolution.js?v=4.2.15";
import { SAVING_THROW_POPOVER } from "./saving-throw-window.js?v=4.2.15";

OBR.onReady(() => {
  resumeMoveWhenClosed(OBR);
  const choice = document.querySelector("#save-ability");
  const button = document.querySelector("#roll-save");
  const status = document.querySelector("#save-status");
  const menu = document.querySelector("#save-options");
  choice.append(...Object.entries(ABILITIES).map(([id, name]) => new Option(name, id)));
  let busy = false;
  let token;
  let revision = 0;

  const requestedToken = new URLSearchParams(location.search).get("token");
  const currentToken = () => savingThrowCharacter(OBR, savedAvatar(), requestedToken);

  async function refresh() {
    const version = ++revision;
    try {
      const next = await currentToken();
      if (version !== revision) return;
      token = next.token;
      choice.disabled = button.disabled = busy || !token;
      if (!busy) status.textContent = token ? "Rolling for " + (token.name || "your avatar") + "."
        : "Choose an avatar or select a character you control.";
    } catch {
      if (version !== revision) return;
      token = undefined;
      choice.disabled = button.disabled = true;
      if (!busy) status.textContent = "Couldn’t load a character for the roll.";
    }
  }

  async function roll(mode = "normal") {
    if (busy) return;
    busy = true;
    choice.disabled = button.disabled = true;
    status.textContent = "Rolling…";
    try {
      const { token: current, role } = await currentToken();
      if (!current) throw Error("Choose an avatar or select a character you control.");
      const ability = choice.value;
      const notation = savingThrowNotation(current, ability, mode);
      const message = await beginRoll(OBR, SPEECH, {
        tokenId: current.id, text: "/r " + notation, roomId: GENERAL_CHAT_ROOM,
        rollId: crypto.randomUUID(), appearance: normalizeAppearance(savedAppearance(), role),
        standaloneSave: true, saveAbility: ability, saveMode: mode,
      }, current, role);
      const result = await resolveRoll(OBR, message, [{ notation }]);
      const revealed = await publishRollResult(OBR, SPEECH, message, result, openSessionChannel);
      if (result.rollPhase !== "resolved") throw Error(result.rollError);
      status.textContent = revealed ? (current.name || "Your avatar") + " rolled " + result.rolls[0].total + "."
        : "Roll sent to chat and the combat log.";
    } catch (error) {
      status.textContent = error.message || "Couldn’t roll the saving throw.";
    } finally {
      busy = false;
      choice.disabled = button.disabled = !token;
    }
  }

  document.querySelector("form").onsubmit = event => { event.preventDefault(); void roll(); };
  document.querySelector("#close-save").onclick = () => void OBR.popover.close(SAVING_THROW_POPOVER).catch(console.error);
  bindSaveOptions(button, menu, roll, { available: () => !button.disabled });
  OBR.player.onChange(() => void refresh());
  OBR.room.onPermissionsChange(() => void refresh());
  OBR.scene.onReadyChange(() => void refresh());
  void refresh();
});
