import OBR from "./obr.js";
import { AVATAR, GENERAL_CHAT_ROOM, SPEECH, canSpeak } from "./rules.js";
import { normalizeAppearance } from "./appearance.js?v=3.2.15";
import { savedAppearance, savedAvatar } from "./session.js?v=3.2.15";
import { ABILITIES } from "./stats.js?v=3.6.0";
import { bindSaveOptions, savingThrowNotation } from "./saving-throws.js?v=3.6.4";
import { resolveRoll } from "./roll-resolution.js?v=3.6.4";
import { SAVING_THROW_POPOVER } from "./saving-throw-window.js?v=3.6.4";

OBR.onReady(() => {
  const choice = document.querySelector("#save-ability");
  const button = document.querySelector("#roll-save");
  const status = document.querySelector("#save-status");
  const menu = document.querySelector("#save-options");
  choice.append(...Object.entries(ABILITIES).map(([id, name]) => new Option(name, id)));
  let busy = false;
  let token;
  let revision = 0;

  async function currentToken() {
    if (!await OBR.scene.isReady()) return {};
    const [metadata, role, permissions, selection] = await Promise.all([
      OBR.player.getMetadata(), OBR.player.getRole(), OBR.room.getPermissions(), OBR.player.getSelection(),
    ]);
    const fallback = selection.length === 1 ? selection[0] : undefined;
    const ids = [...new Set([metadata[AVATAR]?.tokenId ?? savedAvatar(), fallback].filter(Boolean))];
    if (!ids.length) return {};
    const items = await OBR.scene.items.getItems(ids);
    const user = { role, id: OBR.player.id };
    return { role, token: ids.map(id => items.find(item => item.id === id)).find(item => canSpeak(user, item, permissions)) };
  }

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
      await OBR.broadcast.sendMessage(SPEECH, { ...message, ...result }, { destination: "ALL" });
      if (result.rollPhase !== "resolved") throw Error(result.rollError);
      status.textContent = (current.name || "Your avatar") + " rolled " + result.rolls[0].total + ".";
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
