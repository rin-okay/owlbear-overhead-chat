import { resumeMoveWhenClosed } from "./chat-shortcut.js?v=4.5.2";
import { beginRoll, publishRollResult } from "./roll-presentation.js?v=4.5.0";
import { resolveRoll } from "./roll-resolution.js?v=4.4.12";
import { GENERAL_CHAT_ROOM, SPEECH } from "./rules.js?v=4.5.0";
import { normalizeAppearance } from "./appearance.js?v=4.5.0";
import OBR from "./obr.js";
import { savedAppearance, savedAvatar } from "./session.js?v=4.5.3";
import { TOKEN_CONDITIONS } from "./conditions.js?v=4.5.3";
import { TOKEN_STATS } from "./stats.js?v=4.5.0";
import { bindSaveOptions, matchingRollChoices, rollChoices, savingThrowCharacter, checkNotation, savingThrowNotation } from "./saving-throws.js?v=4.5.3";
import { SAVING_THROW_POPOVER } from "./saving-throw-window.js?v=4.5.14";

OBR.onReady(() => {
  resumeMoveWhenClosed(OBR);
  const search = document.querySelector("#roll-search");
  const status = document.querySelector("#save-status");
  const list = document.querySelector("#roll-options");
  const empty = document.querySelector("#roll-empty");
  const menu = document.querySelector("#save-options");
  let busy = false;
  let token;
  let tokenSignature;
  let choices = [];
  let revision = 0;

  const requestedToken = new URLSearchParams(location.search).get("token");
  const currentToken = () => savingThrowCharacter(OBR, savedAvatar(), requestedToken);
  const close = () => OBR.popover.close(SAVING_THROW_POPOVER);
  const buttons = () => [...list.querySelectorAll("button:enabled")];

  function render() {
    const matches = matchingRollChoices(choices, search.value);
    empty.hidden = !token || matches.length > 0;
    if (menu.matches(":popover-open")) menu.hidePopover();
    list.replaceChildren(...matches.map(choice => {
      const button = document.createElement("button");
      const label = document.createElement("span");
      const bonus = document.createElement("span");
      button.type = "button";
      button.disabled = busy;
      button.title = (choice.mode === "normal" ? "" : choice.mode + " · ") + "Right-click for advantage or disadvantage";
      button.setAttribute("aria-haspopup", "true");
      label.textContent = choice.label;
      bonus.textContent = choice.bonus;
      bonus.className = "roll-option-bonus";
      button.append(label, bonus);
      button.onclick = () => void roll(choice);
      bindSaveOptions(button, menu, mode => roll(choice, mode), {
        available: () => token && !busy && button.isConnected,
        arrowDown: false,
      });
      return button;
    }));
  }

  function updateToken(next) {
    const signature = JSON.stringify([next?.id, next?.name, next?.metadata?.[TOKEN_STATS], next?.metadata?.[TOKEN_CONDITIONS]]);
    token = next;
    if (signature !== tokenSignature) {
      tokenSignature = signature;
      choices = token ? rollChoices(token) : [];
      render();
    }
    if (!busy) status.textContent = token ? "Rolling for " + (token.name || "your avatar") + "."
      : "Choose an avatar or select a character you control.";
  }

  async function refresh() {
    const version = ++revision;
    try {
      const next = await currentToken();
      if (version === revision) updateToken(next.token);
    } catch {
      if (version !== revision) return;
      updateToken(undefined);
      if (!busy) status.textContent = "Couldn’t load a character for the roll.";
    }
  }

  async function roll({ kind, key }, mode = "normal") {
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

  document.querySelector("#roll-search-form").onsubmit = event => {
    event.preventDefault();
    buttons()[0]?.click();
  };
  search.oninput = () => { list.scrollTop = 0; render(); };
  search.onkeydown = event => {
    if (event.key !== "ArrowDown") return;
    event.preventDefault();
    buttons()[0]?.focus();
  };
  list.onkeydown = event => {
    if (event.key !== "ArrowUp" && event.key !== "ArrowDown") return;
    const options = buttons();
    const index = options.indexOf(event.target);
    if (index < 0) return;
    event.preventDefault();
    const next = event.key === "ArrowUp" ? index - 1 : index + 1;
    if (next < 0) search.focus();
    else options[next]?.focus();
  };
  const dismiss = () => void close().catch(console.error);
  document.querySelector("#close-save").onclick = dismiss;
  document.addEventListener("keydown", event => {
    if (event.key !== "Escape" && event.key !== "F3") return;
    event.preventDefault();
    event.stopPropagation();
    if (!event.repeat) dismiss();
  }, { capture: true });
  OBR.player.onChange(() => void refresh());
  OBR.room.onPermissionsChange(() => void refresh());
  OBR.scene.onReadyChange(() => void refresh());
  OBR.scene.items.onChange(items => {
    if (!token) return;
    const next = items.find(item => item.id === token.id);
    if (next?.locked !== token.locked || next?.visible !== token.visible || next?.createdUserId !== token.createdUserId) void refresh();
    else updateToken(next);
  });
  search.focus();
  void refresh();
});
