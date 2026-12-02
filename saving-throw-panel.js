import { publishRollResult } from "./roll-presentation.js";
import OBR from "./obr.js";
import { GENERAL_CHAT_ROOM, SPEECH } from "./rules.js";
import { normalizeAppearance } from "./appearance.js?v=3.2.15";
import { openSessionChannel, savedAppearance, savedAvatar } from "./session.js?v=3.2.15";
import { ABILITIES } from "./stats.js?v=3.6.0";
import { bindSaveOptions, savingThrowCharacter, savingThrowNotation } from "./saving-throws.js?v=3.6.23";
import { resolveRoll } from "./roll-resolution.js?v=3.6.18";
import { SAVING_THROW_POPOVER } from "./saving-throw-window.js?v=3.6.23";

OBR.onReady(() => {
  const choice = document.querySelector("#save-ability");
  const button = document.querySelector("#roll-save");
  const status = document.querySelector("#save-status");
  const menu = document.querySelector("#save-options");
  const content = document.querySelector("main");
  let height;
  new ResizeObserver(() => {
    const next = Math.ceil(content.getBoundingClientRect().height);
    if (next <= 0 || next === height) return;
    height = next;
    void OBR.popover.setHeight(SAVING_THROW_POPOVER, next).catch(error => {
      if (height === next) height = undefined;
      console.error("Couldn’t fit the saving throw popup", error);
    });
  }).observe(content);
  choice.append(...Object.entries(ABILITIES).map(([id, name]) => new Option(name, id)));
  let busy = false;
  let token;
  let revision = 0;

  const currentToken = () => savingThrowCharacter(OBR, savedAvatar());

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
      const message = {
        tokenId: current.id, text: "/r " + notation, roomId: GENERAL_CHAT_ROOM,
        rollId: crypto.randomUUID(), appearance: normalizeAppearance(savedAppearance(), role),
        standaloneSave: true, saveAbility: ability, saveMode: mode,
      };
      await OBR.broadcast.sendMessage(SPEECH, { ...message, rollPhase: "pending" }, { destination: "ALL" });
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
