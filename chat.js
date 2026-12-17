import { DICE_DUEL_COMMAND, duelOpponent, isDiceDuelCommand, sendDiceDuelCommand } from "./knucklebones.js?v=4.9.11";
import { executeChatRoll } from "./chat-roll.js?v=4.9.11";
import { battleCommand, isTalkListCommand, runBattleCommand, setupBattleChat } from "./battle-chat.js?v=4.9.11";
import { nextCombatSpeaker } from "./encounter.js?v=4.9.11";
import { talkListKey, talkListOpen, talkSpeakerKey } from "./initiative-window.js?v=4.9.11";
let battleChat;
import { startChat } from "./chat-startup.js?v=4.9.11";
import { createRoster } from "./chat-roster.js?v=4.9.11";
import { avatarChanges } from "./scene-state.js?v=4.9.11";
import { insertActivity, mergeActivity, visibleCombatEntry } from "./activity-view.js?v=4.9.11";
import { playerActionsView } from "./player-actions-view.js?v=4.9.11";
import { requestTokenAction } from "./token-menu.js?v=4.9.11";
import { toggleTokenLibrary } from "./token-library.js?v=4.9.11";
import { isGMCombatCommand, parseGMCombatCommand } from "./gm-combat-commands.js?v=4.9.11";
import { setupChatCommandHistory } from "./chat-command-history.js?v=4.9.11";
import { ROLL_OFFER, isOfferTarget, isRollOfferCommand, offerLabel, parseRollOffer } from "./roll-offers.js?v=4.9.11";
import { activeConditions, removeActiveCondition, setEntangleRestraint } from "./conditions.js?v=4.9.11";
import { setupRollInboxView } from "./roll-inbox-view.js?v=4.9.11";
import { DEFAULT_TOKEN_STYLE, TOKEN_STYLES, previousTokenStyle } from "./token-style.js?v=4.9.11";
import { namedChatCheck, namedChatSave, setupChatRollCompletion } from "./chat-roll-completion.js?v=4.9.11";
import { observeGenericActionPanel, openGenericActionEditor, openGenericActionPanel, toggleGenericActionPanel } from "./generic-window.js?v=4.9.11";
import { applyAvatarStep } from "./avatar-mirroring.js?v=4.9.11";
import { createRollQueue, rollNotationLabel } from "./roll-presentation.js?v=4.9.11";
import { quickbarAttack } from "./quickbar-actions.js?v=4.9.11";
import { genericActions } from "./generic-actions.js?v=4.9.11";
import { setupGenericActionGrid } from "./generic-action-tile.js?v=4.9.11";
import { gameplayConnections, skillExecutor } from "./gameplay.js?v=4.9.11";
import { effectiveTokenMovement, tokenProfile } from "./token-profile.js?v=4.9.11";
import { barAlternateCasts, listenForBarActions } from "./bar-actions.js?v=4.9.11";
import { bindSaveOptions, checkNotation, savingThrowNotation } from "./saving-throws.js?v=4.9.11";
import { openSavingThrow } from "./saving-throw-window.js?v=4.9.11";
import { callHost } from "./hosting-rpc.js?v=4.9.11";
import { CHARACTER_CHANNEL } from "./player-characters.js?v=4.9.11";
import { preferenceKeys } from "./player-profiles.js?v=4.9.11";
import { setupChatWindowSize } from "./chat-window-size.js?v=4.9.11";
import { handleAssignmentShortcut, openSelectedAssignment } from "./assignment-window.js?v=4.9.11";
import OBR from "./obr.js";
import {
  AVATAR, GENERAL_CHAT_ROOM, HABBO_SCALE, SPEECH,
  canSpeak, isPublicToken, normalizeHabboScale, parseSpeech, roomToggle,
} from "./rules.js?v=4.9.11";

import {
  openSessionChannel, savedAvatar, saveAvatar, savedAvatarSlots, savedAvatarMode, saveAvatarMode, savedQuickbarSlots,
  savedAppearance, saveAppearance,
} from "./session.js?v=4.9.11";

import { drawBubble, normalizeAppearance, prepareBubbleFont } from "./appearance.js?v=4.9.11";
import { setupGMTab } from "./discord-panel.js?v=4.9.11";
import { attackD20Face, attackPreviewText, hasCriticalDamage, prepareCombatAttack, damageFormulaForRoll, damageNotation, damageRollPreview } from "./combat-log.js?v=4.9.11";
import { aimsAtLocation, artworkFacingAngle, friendlyFireMode, MAX_CAST_LEVEL, readSkills, skillsStorageKey, SKILL_CHANGED, SKILL_REQUEST, SKILL_RESULT, SKILLS, skillConnections, writeSkills } from "./skills.js?v=4.9.11";
import { ABILITIES, checkLabel } from "./stats.js?v=4.9.11";
import { setupSkillPanel } from "./skill-panel.js?v=4.9.11";
import { EMOTE } from "./emotes.js?v=4.9.11";
import { setupTargeting } from "./targeting.js?v=4.9.11";
import { areaSpell } from "./spell-area.js?v=4.9.11";
import { clearHudInteraction, listenForChatShortcut, recentHudInteraction, requestChatShortcut, setHudMoveActive } from "./chat-shortcut.js?v=4.9.11";
import { cameraFollowPreference, centerAvatar, panCameraStep } from "./avatar-viewport.js?v=4.9.11";

import { avatarMovementAction, readMovementGrid, turnAvatar, turnGridHeading } from "./movement.js?v=4.9.11";
import { concentrationBatchSize, rollSpans, validateRollSpans } from "./dice.js?v=4.9.11";
import { dieFaceClass } from "./roll-display.js?v=4.9.11";
import { rollDetailsButton } from "./roll-details.js?v=4.9.11";
import { activeTargetBar, hotbarShowsLabels, sendHotbarCommand, setHotbarLabels } from "./hotbar.js?v=4.9.11";
import { actionForChord, actionForEvent, bindingLabel, editableTarget, eventChord, keyIdentity, keyboardProfile, KEY_ACTIONS, modifierMask } from "./key-bindings.js?v=4.9.11";
import { handleRoomKey, openKeyboard } from "./keyboard-shortcuts.js?v=4.9.11";

const combatView = new URLSearchParams(location.search).has("combat-log");
const combatWindow = combatView ? document.querySelector("#combat-window") : null;
const transcript = document.querySelector("#transcript");
const chatRoom = document.querySelector("#chat-room");
const entries = document.querySelector("#entries");
const empty = document.querySelector("#empty");
const form = document.querySelector("form");
const speaker = document.querySelector("#speaker");
let speakAsGM, combatSpeakerId;
function setCombatSpeakerId(id) {
  combatSpeakerId = id;
}
function setGMSpeech(enabled) {
  speakAsGM = enabled;
  setCombatSpeakerId(undefined);
  try { sessionStorage.setItem(gmSpeechKey(), speakAsGM ? "on" : "off"); } catch {}
}
const gmSpeechKey = () => JSON.stringify(["chat.overhead.gm-speech", OBR.room.id, OBR.player.id]);
function gmSpeechSelected() {
  if (speakAsGM !== undefined) return speakAsGM;
  try { return sessionStorage.getItem(gmSpeechKey()) === "on"; } catch { return false; }
}
const input = document.querySelector("#message");
const roster = createRoster();
let duelPlayerNames = [];
const refreshRollCompletion = setupChatRollCompletion(input, document.querySelector("#roll-completion"),
  () => playerRole === "GM" ? roster.offers : undefined,
  () => playerRole === "GM" ? roster.combat : undefined, () => battleChat?.profiles() ?? [],
  () => playerRole === "GM" ? ["self", ...duelPlayerNames] : duelPlayerNames);
input.addEventListener("keydown", event => {
  if (event.key !== "Tab" || event.defaultPrevented || event.isComposing || event.keyCode === 229 ||
      event.ctrlKey || event.metaKey || event.altKey || input.disabled || input.readOnly ||
      input.value.trimStart().startsWith("/") || talkListOpen(OBR) || !canUseCombatSpeaker()) return;
  const currentId = combatSpeakerId ?? (usingGMSpeech() ? undefined : avatar?.id);
  const next = nextCombatSpeaker(battleChat?.speakers() ?? [], currentId, event.shiftKey ? -1 : 1);
  if (!next) return;
  event.preventDefault();
  if (!event.repeat) {
    setCombatSpeakerId(next.id);
    updateSpeaker(next);
  }
});
const rememberChatCommand = setupChatCommandHistory(input, refreshRollCompletion,
  () => JSON.stringify(["chat.overhead.command-history.v1", OBR.room.id, OBR.player.id]));
const send = form.querySelector("[type=submit]");
const moveButton = form.querySelector("#move-avatar");
const combatOpenButton = document.querySelector("#combat-log-open");
const chatMain = document.querySelector("main");
const moveModeLabel = form.querySelector("#move-mode-label");
const moveWarning = form.querySelector("#move-warning");
const status = document.querySelector("#status");
const COMBAT_LOG_ROOM = "combat-log";
const combatRoomSelected = () => chatRoom.value === COMBAT_LOG_ROOM;
const hideCombat = document.querySelector("#hide-combat");
const collapseCombat = document.querySelector("#collapse-combat");
const combatRoomOption = chatRoom.querySelector(`[value="${COMBAT_LOG_ROOM}"]`);
let combinedCombatEnabled = false;
let refreshCombatTranscript;

function configureCombinedCombat(enabled) {
  if (combinedCombatEnabled === enabled) return;
  combinedCombatEnabled = enabled;
  combatRoomOption.hidden = combatRoomOption.disabled = !enabled;
  if (!enabled && combatRoomSelected()) {
    chatRoom.value = GENERAL_CHAT_ROOM;
    chatRoom.dispatchEvent(new Event("change"));
  } else {
    refreshCombatTranscript?.();
  }
}

if (combatWindow) {
  chatMain.hidden = true;
  combatWindow.hidden = false;
  document.body.classList.add("combat-view");
}

const RUNNING_VERSION = "4.9.11";

let avatar = null;
let selectedAvatarId = null;
let updateQuickbarToken;
let observedToken = null;
let avatarState = "";
let playerRole;
let sending = false;
const enqueueRoll = createRollQueue();
let rollInboxView;
let rollSceneVersion = 0;
let refreshVersion = 0;
let movementAccess;
let tokenControl;
let controlsInactive = false;
let tokenFocusHandoff;
let focusLossTimer;
let hudFocusRequest;
let panelDialogHandoff;
let keyboardMoveMode;
let pendingChatShortcut;
let combatAvatarId;
let combatModePaused = false;
let sendChatNotice;
let movingAvatar = false;
let modeExitKey;
let refreshAvatarPanel;
let skillPanel;
let showPlayerStats;
let showPlayerActions;
let targeting;
let quickcastEnabled = true;
const playerMovement = { mode: "directional", style: DEFAULT_TOKEN_STYLE, areaPreview: true };
let moveWarningTimer;
let moveWarningFade;
const SLOT_DOUBLE_TAP_MS = 500;

const offerOptions = document.createElement("div");
offerOptions.className = "save-menu";
offerOptions.popover = "auto";
for (const mode of ["advantage", "disadvantage"]) {
  const choice = document.createElement("button");
  choice.type = "button";
  choice.dataset.mode = mode;
  choice.textContent = "Roll with " + mode;
  offerOptions.append(choice);
}
document.body.append(offerOptions);

function updateOfferButtons() {
  for (const button of entries.querySelectorAll("[data-roll-offer]")) {
    button.disabled = !rollInboxView?.canTakeOffer(button.dataset.rollOffer);
  }
}

function updateConditionOfferButtons() {
  for (const button of entries.querySelectorAll("[data-condition-offer]")) {
    button.hidden = playerRole !== "GM";
  }
}

function appendOffer(line, entry) {
  const offer = entry.rollOffer;
  line.className = "combat-log-entry combat-log-entry--inline";
  const title = document.createElement("div");
  title.className = "combat-entry-heading";
  title.textContent = entry.text;
  line.append(title);
  if (offer.status === "expired") return;
  const details = document.createElement("div");
  details.className = "combat-entry-details";
  details.append(offerRow(offer));
  line.append(details);
}

function offerRow(offer) {
  const entangle = offer.effect?.purpose === "entangle-save";
  const escape = offer.effect?.purpose === "entangle-escape";
  const label = entangle ? "str save" : escape ? "strength check" :
    offer.kind === "save" ? offer.key.toUpperCase() + " save" : offerLabel(offer.kind, offer.key);
  const row = document.createElement("div");
  row.className = "outcome combat-control-row";
  if (escape) row.classList.add("combat-escape-row");
  const name = document.createElement("span");
  name.className = "combat-token-name";
  name.textContent = name.title = escape ? "Action: Escape" : offer.name;
  const controls = document.createElement("div");
  controls.className = "combat-row-controls";
  const { effect } = offer;
  const result = offer.status === "rolled" ?
    label + ": " + offer.total + (effect ? " vs DC " + effect.dc : "") : label;
  if (offer.status === "expired") {
    controls.textContent = label + " expired";
  } else if (offer.closed || offer.status === "rolled" && !effect) {
    controls.textContent = result;
  } else {
    const button = document.createElement("button");
    button.className = "compact-button save-button";
    button.dataset.rollOffer = offer.id;
    button.textContent = result;
    button.setAttribute("aria-haspopup", "true");
    button.disabled = !rollInboxView?.canTakeOffer(offer.id);
    const roll = mode => rollInboxView?.takeOffer(offer.id, mode);
    button.onclick = () => roll("normal");
    bindSaveOptions(button, offerOptions, roll, { available: () => button.isConnected && !button.disabled });
    controls.append(button);
  }
  if (!offer.closed && offer.status !== "expired" &&
      (entangle || escape || effect?.purpose === "repeat-save")) {
    const change = document.createElement("button");
    change.type = "button";
    change.className = "compact-button effect-button";
    change.dataset.conditionOffer = offer.id;
    change.hidden = playerRole !== "GM";
    change.textContent = entangle ? "Restrained" : "Remove " + (escape ? "Restrained" : effect.name);
    let applied = effect.applied === true;
    function showRestraint() {
      change.classList.toggle("effect-active", applied);
      change.setAttribute("aria-pressed", String(applied));
      change.title = applied ? "Revoke Restrained" : "Apply Restrained";
    }
    if (entangle) showRestraint();
    change.onclick = async () => {
      change.disabled = true;
      const version = rollSceneVersion;
      const current = () => version === rollSceneVersion;
      try {
        if (await OBR.player.getRole() !== "GM" || !current()) return;
        if (effect.purpose === "repeat-save") await removeActiveCondition(OBR, offer.tokenId, effect.instance, current);
        else await setEntangleRestraint(OBR, offer.tokenId, effect.casterId, effect.castId, entangle && !applied, current);
        if (entangle && current()) {
          applied = !applied;
          showRestraint();
          change.disabled = false;
        } else {
          change.textContent = "Condition removed";
        }
      } catch (error) {
        change.disabled = false;
        status.textContent = error.message || "Couldn’t update this condition.";
      }
    };
    controls.append(change);
  }
  row.append(name, controls);
  return row;
}

function appendLine(entry, target) {
  const line = document.createElement("li");
  if (entry.id) line.dataset.entryId = entry.id;
  line.dataset.sequence = entry.sequence;
  line.dataset.activityAt = entry.receivedAt ?? 0;
  if (entry.rollOffer) {
    appendOffer(line, entry);
    target?.append(line);
    return line;
  }
  if (entry.localNotice || entry.grantNotice || entry.conditionNotice) {
    line.className = "roll-status";
    line.textContent = entry.text;
    target?.append(line);
    return line;
  }
  const save = Object.hasOwn(ABILITIES, entry.saveAbility) ? ABILITIES[entry.saveAbility] + " save" : "";
  const batch = concentrationBatchSize(entry.combatRoll) > 1;
  const check = entry.abilityCheck ? checkLabel(entry.abilityCheck) : "";
  if (entry.rolling || entry.rollError) {
    line.className = "roll-status";
    const subject = batch ? " CON saves" : check === "initiative" ? " initiative"
      : save || check ? " a " + (save || check) : entry.combatAction ? " " + entry.combatAction : "";
    line.textContent = entry.rolling ? `${entry.name} is rolling${subject}…` : `${entry.name} couldn’t roll: ${entry.rollError}`;
    target?.append(line);
    return line;
  }

  const heading = document.createElement("div");
  heading.className = "message-heading";

  const name = document.createElement("strong");
  name.className = "name";
  name.textContent = entry.name;
  heading.append(name);

  if (!entry.standaloneRoll && Number.isFinite(entry.receivedAt)) {
    const stamp = new Date(entry.receivedAt);
    const hours = String(stamp.getHours()).padStart(2, "0");
    const minutes = String(stamp.getMinutes()).padStart(2, "0");
    const time = document.createElement("time");
    time.dateTime = stamp.toISOString();
    time.textContent = `${hours}:${minutes}`;
    heading.append(time);
  }

  const message = document.createElement(entry.standaloneRoll ? "span" : "div");
  message.className = "message-text";
  for (const part of entry.parts ?? [entry.text]) {
    if (typeof part === "string") {
      message.append(part);
      continue;
    }

    const text = entry.standaloneRoll ? String(part.total) : `${part.notation}: ${part.total}`;
    const details = [part.notation, part.detail, "Total: " + part.total].filter(Boolean).join("\n");
    const faceClass = entry.combatRoll?.kind === "attack" ? dieFaceClass(attackD20Face(part), 20) : undefined;
    message.append(rollDetailsButton(text, details, "chat-roll", text, part, faceClass));
  }
  if (entry.standaloneRoll) {
    line.className = "roll-message";
    heading.className = "roll-heading";
    const notation = entry.parts[0].notation;
    heading.append(batch ? ` rolled CON saves (${notation} each): `
      : check === "initiative" ? ` rolled initiative (${notation}): `
      : save || check ? ` rolled a ${save || check} (${notation}): `
        : ` rolled ${rollNotationLabel(notation, entry.combatAction)}: `, message);
    line.append(heading);
  } else {
    line.append(heading, message);
  }
  target?.append(line);
  return line;
}

function scrollToLatest() {
  transcript.scrollTop = transcript.scrollHeight;
}

async function openCombatPanel(options) {
  const { setCombatRollers, setupCombatLogPanel } = await import("./combat-log-panel.js?v=4.9.11");
  setCombatRollers(rollCombatSave, rollCombatDamage, rollCombatAttack);
  return setupCombatLogPanel(options);
}

function connectTranscript() {
  openSessionChannel().then((channel) => {
    const noticeRoom = () => combatRoomSelected() ? GENERAL_CHAT_ROOM : chatRoom.value;
    sendChatNotice = (text) => {
      channel.postMessage({ type: "local-notice", roomId: noticeRoom(), text });
      return true;
    };
    window.addEventListener("pagehide", () => {
      sendChatNotice = undefined;
      channel.close();
    }, { once: true });
    if (combatWindow) return;
    const older = document.querySelector("#older-messages");
    const rows = new Map();
    const entangleGroups = new Map();
    let combatCount = 0;
    let combatPanel;
    let refreshCombat;
    let request;
    let oldestDisplayed;
    let wasCombined = false;
    const showCombat = () => combinedCombatEnabled &&
      (combatRoomSelected() || (chatRoom.value === GENERAL_CHAT_ROOM && !hideCombat.checked));
    const showAdjustments = () => chatRoom.value === GENERAL_CHAT_ROOM;
    const updateEmpty = () => { empty.hidden = rows.size + combatCount > 0; };
    const clearChatRows = () => {
      for (const row of rows.values()) row.remove();
      for (const { item } of entangleGroups.values()) item.remove();
      entangleGroups.clear();
      rows.clear();
      oldestDisplayed = undefined;
    };
    const sendRequest = () => channel.postMessage({ type: "request", ...request });
    const insertLine = (row, target) => {
      if (target) target.append(row);
      else if (showCombat() || showAdjustments()) insertActivity(entries, row);
      else entries.append(row);
    };

    function renderChatEntry(entry, target, previous) {
      const offer = entry.rollOffer;
      const effect = offer?.effect;
      if (effect?.purpose === "entangle-save" && effect.casterName) {
        let group = entangleGroups.get(effect.castId);
        if (!group) {
          const item = document.createElement("li");
          item.className = "combat-log-entry combat-log-entry--inline";
          item.dataset.activityAt = entry.receivedAt ?? 0;
          const title = document.createElement("div");
          title.className = "combat-entry-heading";
          title.textContent = `${effect.casterName} uses ${effect.spellName} (level ${effect.level})`;
          const details = document.createElement("div");
          details.className = "combat-entry-details";
          item.append(title, details);
          group = { item, details };
          entangleGroups.set(effect.castId, group);
          insertLine(item, target);
        }
        const row = offerRow(offer);
        row.dataset.sequence = entry.sequence;
        row.dataset.activityAt = entry.receivedAt ?? 0;
        row.dataset.entangleCast = effect.castId;
        if (previous?.parentElement === group.details) previous.replaceWith(row);
        else {
          previous?.remove();
          insertActivity(group.details, row);
        }
        rows.set(entry.id, row);
        return;
      }
      const row = appendLine(entry);
      if (previous) previous.replaceWith(row);
      else insertLine(row, target);
      rows.set(entry.id, row);
    }
    const chatCombat = {
      transcript, entries, visible: showCombat,
      entryVisible: entry => !entangleGroups.has(entry.id) && visibleCombatEntry(entry, rows),
      adjustmentsVisible: showAdjustments, inline: () => !combatRoomSelected(),
      collapseMode: () => collapseCombat.value,
      insert: row => insertActivity(entries, row),
      onChange(count) {
        combatCount = count;
        updateEmpty();
      },
    };
    function updateCombat() {
      const showing = showCombat() || showAdjustments();
      if (showing && !wasCombined) {
        const ordered = Array.from(entries.children).sort((a, b) => Number(a.dataset.activityAt) - Number(b.dataset.activityAt));
        for (let index = 0; index < ordered.length; index++) {
          const before = entries.children[index];
          if (before !== ordered[index]) entries.insertBefore(ordered[index], before);
        }
      }
      wasCombined = showing;
      if (refreshCombat) refreshCombat();
      if (combatPanel || !showing) return;
      combatPanel = openCombatPanel(chatCombat).then((refresh) => {
        refreshCombat = refresh;
        refresh();
      }).catch((error) => {
        combatPanel = undefined;
        console.error("Overhead Chat combat transcript unavailable", error);
      });
    }

    function requestHistory(before) {
      if (combatRoomSelected()) {
        request = undefined;
        updateEmpty();
        return;
      }
      request = { requestId: crypto.randomUUID(), roomId: chatRoom.value, before };
      older.disabled = true;
      sendRequest();
    }

    older.addEventListener("click", () => {
      if (!request && rows.size) {
        requestHistory(Math.min(...Array.from(rows.values(), (row) => Number(row.dataset.sequence))));
      }
    });
    chatRoom.addEventListener("change", () => {
      clearChatRows();
      older.hidden = true;
      empty.hidden = true;
      empty.textContent = combatRoomSelected() ? "No combat yet." : "No messages yet.";
      transcript.setAttribute("aria-label", combatRoomSelected() ? "combat results" : "session chat");
      updateControls();
      updateCombat();
      requestHistory();
      if (combatRoomSelected()) scrollToLatest();
    });

    channel.onmessage = ({ data }) => {
      if (data?.type === "ready" && request) sendRequest();
      if (data?.type === "resync") requestHistory();
      if (data?.type === "chat-cleared") {
        clearChatRows();
        request = undefined;
        older.hidden = true;
        older.disabled = false;
        refreshCombat?.();
        updateEmpty();
      }
      if (data?.type === "history" && request && data.requestId === request.requestId) {
        const initial = request.before === undefined;
        request = undefined;
        const oldHeight = transcript.scrollHeight;
        const oldTop = transcript.scrollTop;
        const fragment = document.createDocumentFragment();
        if (initial) clearChatRows();
        for (const entry of data.entries) {
          if (!rows.has(entry.id)) renderChatEntry(entry, fragment);
        }
        if (showCombat() || showAdjustments()) {
          mergeActivity(entries, fragment);
        } else if (initial) entries.append(fragment);
        else entries.prepend(fragment);
        refreshCombat?.();
        updateEmpty();
        older.hidden = !data.hasOlder;
        older.disabled = false;
        if (initial) scrollToLatest();
        else transcript.scrollTop = oldTop + transcript.scrollHeight - oldHeight;
      }
      if (data?.type === "line" || data?.type === "replace") {
        const nearBottom = transcript.scrollHeight - transcript.clientHeight - transcript.scrollTop < 32;
        const { entry, oldestSequence } = data;
        const inSelectedRoom = (entry.roomId ?? GENERAL_CHAT_ROOM) === chatRoom.value;
        if (inSelectedRoom) {
          const previous = rows.get(entry.id);
          if (previous || data.type === "line") renderChatEntry(entry, undefined, previous);
        }
        let saveRowsChanged = inSelectedRoom && Boolean(entry.saveAbility || entry.rollOffer?.effect?.purpose === "entangle-save");
        if (oldestDisplayed !== oldestSequence) {
          oldestDisplayed = oldestSequence;
          for (const [id, row] of rows) {
            const sequence = Number(row.dataset.sequence);
            if (sequence === oldestSequence) older.hidden = true;
            if (sequence >= oldestSequence) continue;
            rows.delete(id);
            saveRowsChanged = true;
            row.remove();
            const castId = row.dataset.entangleCast;
            const group = entangleGroups.get(castId);
            if (group && !group.details.childElementCount) {
              group.item.remove();
              entangleGroups.delete(castId);
            }
          }
        }
        if (saveRowsChanged) refreshCombat?.();
        updateEmpty();
        if (inSelectedRoom && (nearBottom || (entry.own && data.type === "line"))) scrollToLatest();
      }
    };
    refreshCombatTranscript = updateCombat;
    updateCombat();
    requestHistory();
  }).catch((error) => console.error("Overhead Chat transcript unavailable", error));
}

function usingGMSpeech() {
  return playerRole === "GM" && (gmSpeechSelected() || !avatar);
}

function inCombatOrTalkList() {
  return battleChat?.active() || talkListOpen(OBR);
}

function canUseCombatSpeaker() {
  return playerRole === "GM" && (inCombatOrTalkList() || usingGMSpeech());
}

function combatSpeaker() {
  if (combatSpeakerId && canUseCombatSpeaker()) return battleChat?.speaker(combatSpeakerId);
}

function updateSpeaker(voice = combatSpeaker()) {
  if (!voice && combatSpeakerId) setCombatSpeakerId(undefined);
  const active = voice ?? (!usingGMSpeech() ? avatar : undefined);
  const label = active ? `Speaking as ${active.name || "Character"}` : usingGMSpeech() ? "Speaking as GM" : "Pick an avatar";
  if (speaker.textContent !== label) speaker.textContent = label;
  if (playerRole === "GM" && talkListOpen(OBR)) try {
    const key = talkSpeakerKey(OBR);
    if (active) sessionStorage.setItem(key, active.id);
    else sessionStorage.removeItem(key);
  } catch {}
}

function updateControls() {
  const labelled = Boolean(tokenControl) || controlsInactive;
  const canWrite = Boolean(avatar) || playerRole === "GM" || playerRole === "PLAYER";
  input.disabled = !canWrite;
  updateSpeaker();
  input.readOnly = labelled || combatRoomSelected();
  input.placeholder = combatRoomSelected() ? "Combat log is read-only"
    : avatar || playerRole === "GM" ? "message" : "/diceduel player name";
  input.toggleAttribute("data-controls-inactive", controlsInactive);
  input.setAttribute("aria-describedby", labelled ? "move-mode-label status" : "status");
  moveModeLabel.hidden = !labelled;
  if (labelled || combatWindow) updateMoveModeLabel();
  send.disabled = !canWrite || sending || controlsInactive || combatRoomSelected();
  refreshRollCompletion();
  moveButton.disabled = !tokenControl && (!avatar || avatar.locked || sending);
}

function inactiveKey() {
  return JSON.stringify(["chat.overhead.controls-inactive", OBR.room.id, OBR.player.id]);
}

function combatFocusKey() {
  return JSON.stringify(["chat.overhead.combat-focus", OBR.room.id, OBR.player.id]);
}

function setControlsInactive(inactive) {
  if (controlsInactive === inactive) return;
  controlsInactive = inactive;
  if (!combatWindow) {
    try {
      if (inactive) sessionStorage.setItem(inactiveKey(), "1");
      else sessionStorage.removeItem(inactiveKey());
    } catch {}
  }
  updateControls();
}

function suspendTokenControl(allowTokenHandoff = false) {
  if (!tokenControl) return;
  tokenFocusHandoff = allowTokenHandoff ? { mode: tokenControl, until: Date.now() + 350 } : undefined;
  stopTokenControl();
  setControlsInactive(true);
}

async function getAvatar() {
  if (!await OBR.scene.isReady()) return { hint: "Open a scene to start chatting." };

  const [metadata, role, permissions] = await Promise.all([
    OBR.player.getMetadata(),
    OBR.player.getRole(),
    OBR.room.getPermissions(),
  ]);
  const current = metadata[AVATAR]?.tokenId;
  const tokenId = current ?? savedAvatar();
  if (current) saveAvatar(current);
  const choose = "Select a character token and choose Set as avatar.";

  if (!tokenId) return { hint: choose };
  const [token] = await OBR.scene.items.getItems([tokenId]);
  if (!canSpeak({ role, id: OBR.player.id }, token, permissions)) {
    return { tokenId, observed: token, hint: choose };
  }

  return { tokenId, observed: token, token, role, permissions, usesSavedAvatar: !current, hint: "" };
}

function focusChatCommand() {
  if (input.disabled || input.readOnly) return false;
  input.focus();
  if (input.value.startsWith("/")) input.setSelectionRange(input.value.length, input.value.length);
  else {
    input.value = ("/" + input.value).slice(0, input.maxLength);
    input.setSelectionRange(1, 1);
    refreshRollCompletion();
  }
  return true;
}

async function refresh() {
  const version = ++refreshVersion;
  try {
    const { token, tokenId, observed, role, permissions, usesSavedAvatar, hint } = await getAvatar();
    if (version !== refreshVersion) return;

    const shouldFocus = token && token.id !== avatar?.id;
    if (tokenControl && !tokenControl.switching && tokenId !== tokenControl.tokenId) stopTokenControl();
    movementAccess = token ? { tokenId, role, permissions, usesSavedAvatar } : undefined;
    setAvatar(token ?? null);
    selectedAvatarId = tokenId ?? null;
    observedToken = observed ?? null;
    status.textContent = playerRole === "GM" && !token ? "" : hint;
    updateQuickbarToken?.(avatar);
    skillPanel?.refresh(avatar);
    showPlayerStats?.(avatar);
    showPlayerActions?.(avatar);
    updateControls();
    const shortcut = pendingChatShortcut;
    pendingChatShortcut = undefined;
    if (combatWindow) {
      if (!avatar) {
        combatAvatarId = undefined;
        stopTokenControl();
      } else if (combatAvatarId !== avatar.id) {
        combatAvatarId = avatar.id;
        startTokenControl();
      }
    } else if (shortcut === "move") {
      if (moveButton.disabled) focusTokenControls();
      else if (talkListOpen(OBR)) void focusHudMove(tokenId, () => version === refreshVersion);
      else startTokenControl();
    } else if (shortcut === "chat-command") {
      focusChatCommand();
    } else if ((shortcut || (shouldFocus && !controlsInactive)) && !tokenControl && !input.disabled) input.focus();
  } catch (error) {
    if (version !== refreshVersion) return;
    movementAccess = undefined;
    pendingChatShortcut = undefined;
    console.error("Overhead Chat could not read the avatar", error);
    if (tokenControl) {
      warnMoveFailed();
      return;
    }
    setAvatar(null);
    updateQuickbarToken?.(null);
    skillPanel?.refresh(null);
    showPlayerStats?.();
    showPlayerActions?.();
    status.textContent = "Couldn’t read your avatar. Close and reopen chat to retry.";
    updateControls();
  }
}

function stopTokenControl() {
  clearTimeout(focusLossTimer);
  if (!tokenControl) return;
  if (!combatWindow) {
    setHudMoveActive(OBR, false);
    clearHudInteraction(OBR);
  }
  stopRotation(tokenControl);
  tokenControl.projectilePrompt?.resolve(undefined);
  tokenControl = undefined;
  if (targeting?.editing()) targeting.clear();
  moveButton.setAttribute("aria-pressed", "false");
  updateControls();
}

function focusTokenControls() {
  const target = !moveButton.disabled && !moveButton.closest("[hidden]") ? moveButton
    : chatMain.querySelector('header nav > button[aria-controls][aria-pressed="true"]:not([hidden])') ?? chatMain;
  target.focus({ preventScroll: true });
  return target;
}

function startTokenControl({ combatKey = false, deferFailure = false, preserveHudInteraction = false } = {}) {
  if (moveButton.disabled || !avatar) return;
  const focusTarget = combatWindow || focusTokenControls();
  const focused = combatWindow && combatKey ||
    document.hasFocus() && (combatWindow || document.activeElement === focusTarget);
  if (!focused) {
    if (!deferFailure) {
      suspendTokenControl();
      setControlsInactive(true);
    }
    return false;
  }
  clearTimeout(focusLossTimer);
  if (!combatWindow) {
    setHudMoveActive(OBR, true);
    if (!preserveHudInteraction) clearHudInteraction(OBR);
  }
  if (!tokenControl) {
    tokenControl = { tokenId: avatar.id, actions: [] };
    if (combatWindow) {
      combatAvatarId = avatar.id;
      try { sessionStorage.setItem(combatFocusKey(), crypto.randomUUID()); } catch {}
    }
  }
  tokenFocusHandoff = undefined;
  setControlsInactive(false);
  moveButton.setAttribute("aria-pressed", "true");
  updateControls();
  return true;
}

async function focusHudMove(tokenId, current) {
  const request = Symbol();
  hudFocusRequest = request;
  const valid = () => hudFocusRequest === request && current() && avatar?.id === tokenId;
  try {
    for (let attempt = 0; attempt < 12 && valid(); attempt++) {
      window.focus();
      if (startTokenControl({ deferFailure: true, preserveHudInteraction: true })) return true;
      await new Promise(resolve => setTimeout(resolve, 50));
    }
    if (valid()) {
      suspendTokenControl();
      setControlsInactive(true);
    }
    return false;
  } finally {
    if (hudFocusRequest === request) hudFocusRequest = undefined;
  }
}

function toggleTokenControl() {
  if (!tokenControl) startTokenControl();
  else {
    stopTokenControl();
    input.focus();
  }
}

function setAvatar(next) {
  const before = effectiveTokenMovement(avatar, playerMovement).mode;
  avatar = next;
  if (effectiveTokenMovement(next, playerMovement).mode !== before) {
    stopRotation(tokenControl);
    updateMoveModeLabel();
  }
}

function queueAvatarAction(mode, action) {
  mode.actions.push(action);
  if (!movingAvatar) void moveAvatar(mode);
}

function queueSkill(mode, skill, spellLevel, weapon, slot) {
  if (previewsArea(skill)) {
    if (!skillPanel?.hasSkill(skill)) return;
    stopRotation(mode);
    aimSpell(mode, { skill, spellLevel, weapon, slot });
    return;
  }
  if (!quickcastEnabled || !targeting?.editing() || !aimsAtLocation(skill)) {
    queueAvatarAction(mode, { skill, ...targeting?.location(), spellLevel, weapon });
    return;
  }
  queueTargetCast(mode, { skill, spellLevel, weapon });
}

function queueTargetCast(mode, cast) {
  if (mode.actions.length >= 4) return;
  void targeting.consumeLocation(cast.previewArea).then((aim) => {
    if (aim && mode === tokenControl && !mode.switching && mode.actions.length < 4) {
      queueAvatarAction(mode, { ...cast, ...aim });
    }
  }).catch(console.error);
}

function previewsArea(skill) {
  return Boolean(targeting && areaSpell(skill) && effectiveTokenMovement(avatar, playerMovement).areaPreview !== false);
}

function aimSpell(mode, cast) {
  const tokenId = mode.tokenId;
  targeting.aim(tokenId, async () => {
    const { token } = await getAvatar();
    if (token?.id !== tokenId || token.locked) throw Error("Avatar is unavailable or locked.");
    return token.rotation + artworkFacingAngle(token, skillPanel.facingFor(token));
  }, { ...cast, previewArea: previewsArea(cast.skill), friendlyFire: skillPanel.friendlyFire() });
}

function stopRotation(mode) {
  if (!mode?.heldRotation) return;
  clearTimeout(mode.heldRotation.timer);
  mode.heldRotation = undefined;
}

function holdRotation(mode, key, action) {
  stopRotation(mode);
  const held = { key };
  mode.heldRotation = held;

  function repeat() {
    if (mode !== tokenControl || mode.heldRotation !== held) return;
    if (!movingAvatar && !mode.switching) queueAvatarAction(mode, action);
    held.timer = setTimeout(repeat, 120);
  }

  held.timer = setTimeout(repeat, 240);
}

function warnMoveFailed() {
  clearTimeout(moveWarningTimer);
  moveWarningFade?.cancel();
  moveWarning.textContent = "Couldn’t update your avatar.";
  if (!matchMedia("(prefers-reduced-motion: reduce)").matches) {
    moveWarningFade = moveWarning.animate([
      { opacity: 1, offset: 0 },
      { opacity: 1, offset: 0.85 },
      { opacity: 0 },
    ], 3200);
  }
  moveWarningTimer = setTimeout(() => { moveWarning.textContent = ""; }, 3200);
}

async function moveAvatar(mode) {
  movingAvatar = true;
  try {
    while (mode === tokenControl && !mode.switching && mode.actions.length) {
      const tokenId = mode.tokenId;
      const queued = mode.actions.shift();
      const { cameraOffset } = queued;
      if (cameraOffset) {
        await panCameraStep(OBR, tokenId, cameraOffset, () => mode === tokenControl && !mode.switching);
        continue;
      }
      const current = () => mode === tokenControl && !mode.switching && tokenId === mode.tokenId;
      const { movement, artwork, onApplied, skill, targetLocation, targetId, spellLevel, weapon, emote, interact } = queued;
      let token;
      let grid;
      let pendingGrid;
      if (movement) {
        if (movement.offset) {
          do {
            pendingGrid = mode.movementGrid ??= readMovementGrid(OBR.scene.grid);
            grid = await pendingGrid;
          } while (current() && pendingGrid !== mode.movementGrid);
        }
      } else {
        ({ token } = await getAvatar());
        if (!current()) return;
        if (token?.id !== tokenId || token.locked) throw new Error("Avatar is unavailable or locked.");
      }
      if (!current()) return;
      if (interact) {
        await skillPanel.interact(token);
        continue;
      }
      if (skill) {
        await skillPanel.cast(skill, token, targetLocation, spellLevel, {
          weapon, targetId,
          chooseCounts: (targets, count, unit) => askProjectileCounts(mode, targets, count, unit),
          openTarget: (facing) => {
            if (mode !== tokenControl || mode.switching || tokenId !== mode.tokenId) return;
            stopRotation(mode);
            targeting?.start(tokenId, token.rotation + artworkFacingAngle(token, facing), {
              skill, spellLevel, previewArea: previewsArea(skill), friendlyFire: skillPanel.friendlyFire(),
            });
          },
        });
        continue;
      }

      if (emote) {
        await OBR.broadcast.sendMessage(EMOTE, { tokenId, emote }, { destination: "ALL" });
        continue;
      }

      let applied = false;
      await OBR.scene.items.updateItems([tokenId], ([item]) => {
        if (!current() || item?.id !== tokenId || !isPublicToken(item) || item.locked) return;
        if (artwork) {
          item.image = artwork.image;
          item.grid = artwork.grid;
        } else if (movement) {
          // The SDK reads the current token before calling this updater.
          const access = movementAccess;
          if (pendingGrid && pendingGrid !== mode.movementGrid || access?.tokenId !== tokenId ||
              access.usesSavedAvatar && savedAvatar() !== tokenId ||
              !canSpeak({ id: OBR.player.id, role: access.role }, item, access.permissions)) return;
          const settings = effectiveTokenMovement(item, playerMovement);
          const action = avatarMovementAction(movement, settings.mode);
          if (action?.offset || action?.forward !== undefined) {
            if (activeConditions(item).some(entry => entry.id === "restrained" && entry.instance.startsWith("entangle:"))) {
              status.textContent = "This token is restrained by Entangle.";
            } else {
              if (!grid || !Number.isFinite(grid.dpi) || grid.dpi <= 0) throw new Error("Scene grid size unavailable.");
              applyAvatarStep(item, action, grid, skillPanel?.facingFor(item) ?? 0, settings);
            }
          } else if (action?.mirror) {
            item.scale.x = -item.scale.x;
          } else if (action?.gridRotation) {
            const art = artworkFacingAngle(item, skillPanel?.facingFor(item) ?? 0);
            const heading = turnGridHeading(item.rotation + art, action.gridRotation);
            item.rotation = ((heading - art) % 360 + 360) % 360;
          } else if (action?.rotation) {
            item.rotation = turnAvatar(item.rotation, action.rotation);
          }
        }
        applied = true;
      });
      if (!current()) return;
      if (!applied) throw new Error("Avatar changed before the update.");
      onApplied?.();
    }
  } catch (error) {
    if (mode !== tokenControl) return;
    console.error("Overhead Chat token movement failed", error);
    mode.actions.length = 0;
    mode.movementGrid = undefined;
    stopRotation(mode);
    warnMoveFailed();
  } finally {
    movingAvatar = false;
    if (tokenControl?.actions.length && !tokenControl.switching) void moveAvatar(tokenControl);
  }
}

async function switchAvatarSlot(mode, index, onApplied) {
  if (mode.switching || playerRole !== "GM") return;
  const tokenId = savedAvatarSlots()[index];
  if (!tokenId) {
    status.textContent = `Assign avatar ${index + 1} in the avatar tab first.`;
    return;
  }

  mode.switching = true;
  stopRotation(mode);
  mode.actions.length = 0;
  try {
    const [role, [token]] = await Promise.all([
      OBR.player.getRole(), OBR.scene.items.getItems([tokenId]),
    ]);
    if (mode !== tokenControl || role !== "GM" || playerRole !== "GM") return;
    if (!isPublicToken(token) || token.locked) {
      status.textContent = `Avatar ${index + 1} is unavailable in this scene.`;
      return;
    }
    await OBR.player.setMetadata({ [AVATAR]: { tokenId } });
    saveAvatar(tokenId);
    mode.tokenId = tokenId;
    mode.switching = false;
    await refresh();
    if (avatar?.id === tokenId) onApplied();
  } catch {
    if (mode === tokenControl) status.textContent = "Couldn’t switch avatars.";
  } finally {
    mode.switching = false;
  }
}

function slotIndex(key) {
  return key === "0" ? 9 : Number(key) - 1;
}

function usesTalkSlots(key) {
  return key !== "0" && playerRole === "GM" && savedAvatarMode() === "talk";
}

function useAvatarSlot(mode, key) {
  const index = slotIndex(key);
  const talking = usesTalkSlots(key);
  const quickbar = talking ? undefined : savedQuickbarSlots(avatar)[index];
  const attack = quickbarAttack(quickbar);
  if (attack || quickbar?.kind === "emote" || quickbar?.kind === "effect") {
    mode.slotTap = undefined;
    if (!mode.switching && mode.actions.length < 4) {
      status.textContent = "";
      if (attack) queueSkill(mode, attack.skill, undefined, attack.weapon, key);
      else if (quickbar.kind === "effect") void skillPanel?.toggleCondition(quickbar.effect, avatar);
      else queueAvatarAction(mode, { emote: quickbar.emote });
    }
    return;
  }
  const now = performance.now();
  const previous = mode.slotTap;
  if (previous?.index === index && now - previous.time <= SLOT_DOUBLE_TAP_MS) {
    previous.returnToChat = true;
    modeExitKey = key;
    if (previous.applied) toggleTokenControl();
    return;
  }
  if (mode.switching) return;

  const tap = { index, time: now, applied: false, returnToChat: false };
  mode.slotTap = tap;
  function onApplied() {
    if (mode !== tokenControl || mode.slotTap !== tap) return;
    tap.applied = true;
    if (tap.returnToChat) toggleTokenControl();
  }

  if (talking) {
    void switchAvatarSlot(mode, index, onApplied);
    return;
  }
  const artwork = quickbar?.artwork;
  if (!artwork) {
    status.textContent = `Assign slot ${key} in the quickbar first.`;
    return;
  }
  status.textContent = "";
  queueAvatarAction(mode, { artwork, onApplied });
}

function askProjectileCounts(mode, targets, count, unit) {
  if (mode !== tokenControl || mode.switching) return;
  return new Promise((resolve) => {
    stopRotation(mode);
    mode.projectilePrompt = { targets, remaining: count, counts: [], unit, resolve };
    updateMoveModeLabel();
  });
}

function handleProjectileCount(event, action) {
  const mode = tokenControl;
  const prompt = mode?.projectilePrompt;
  if (!prompt) return false;
  const digit = choiceDigit(action);
  if (event.repeat) return true;
  if (action?.id === "cancel") {
    mode.projectilePrompt = undefined;
    prompt.resolve(undefined);
  } else if (digit) {
    const slots = prompt.targets.length - prompt.counts.length;
    const count = Number(digit) || 10;
    if (count > prompt.remaining - slots + 1) return true;
    prompt.counts.push(count);
    prompt.remaining -= count;
    const left = slots - 1;
    if (left === 1 || prompt.remaining === left) {
      if (left === 1) prompt.counts.push(prompt.remaining);
      else prompt.counts.push(...Array(left).fill(1));
      mode.projectilePrompt = undefined;
      prompt.resolve(prompt.counts);
    }
  }
  updateMoveModeLabel();
  return true;
}

function controlAction(event) {
  return actionForEvent(keyboardProfile(OBR, avatar).bindings, event);
}

function shortcutLabel(id) {
  const { bindings, layout } = keyboardProfile(OBR, avatar);
  return bindingLabel(bindings[id], layout);
}

function choiceDigit(action) {
  return action?.id.startsWith("slot-") ? action.digit : undefined;
}

function updateMoveModeLabel() {
  const prompt = tokenControl?.projectilePrompt;
  const max = prompt ? prompt.remaining - (prompt.targets.length - prompt.counts.length) + 1 : 0;
  const cancel = shortcutLabel("cancel");
  const confirm = shortcutLabel("confirm");
  const question = prompt ? `number of ${prompt.unit} for target: ${prompt.targets[prompt.counts.length].name || "unnamed character"} · choices 1–${max}${max === 10 ? " (0 = 10)" : ""} · ${cancel} to cancel` : "";
  const combatPrompt = combatWindow?.querySelector("#combat-projectile-prompt");
  if (combatPrompt) {
    combatPrompt.hidden = !question;
    combatPrompt.textContent = question;
  }
  const spell = SKILLS[tokenControl?.upcast?.skill];
  const aimedSpell = SKILLS[targeting?.pendingCast()?.skill];
  const generic = genericActions(tokenProfile(avatar).genericActions)[targeting?.pendingCast()?.generic];
  const moveMode = effectiveTokenMovement(avatar, playerMovement).mode === "forward" ? "forward move mode" : "move mode";
  moveModeLabel.textContent = controlsInactive ? "controls inactive · press F1 to chat or F2 to move"
    : tokenControl?.looking ? "look mode · movement keys pan · esc to return"
    : question || targeting?.feedback() || (generic ? generic.name + " · WASD to aim · Tab to cycle · Space, Enter, or the same key to use"
    : spell ? `${spell.name} level · choices ${spell.spellLevel}–${spell.maxCastLevel ?? MAX_CAST_LEVEL} · ${cancel} to cancel`
    : aimedSpell ? targeting.pendingCast().previewArea
      ? `${aimedSpell.name} · WASD to aim · Space, Enter, or cast key to confirm`
      : `${aimedSpell.name} · move marker · ${confirm} to cast${quickcastEnabled ? " or press a bar slot key" : ""}`
    : targeting?.editing() ? `target · move marker · ${confirm} to set${quickcastEnabled ? " or press a skill or bar slot key" : ""}`
    : targeting?.location() ? moveMode + " · target set" : moveMode + " enabled");
}

function handleSpellLevelKey(event, action) {
  const mode = tokenControl;
  const upcast = mode?.upcast;
  if (!upcast) return false;
  // The modifiers that began an upcast can stay held while deciding its level.
  if (!choiceDigit(action) && action?.id !== "cancel") {
    const pressed = eventChord(event);
    if (pressed && (pressed.modifiers & upcast.heldModifiers)) {
      action = actionForChord(keyboardProfile(OBR, avatar).bindings, { ...pressed, modifiers: pressed.modifiers & ~upcast.heldModifiers });
    }
  }
  const digit = choiceDigit(action);
  if (!event.repeat && digit && Number(digit) > (SKILLS[upcast.skill]?.maxCastLevel ?? MAX_CAST_LEVEL)) return true;
  if (!event.repeat && ((digit && digit !== "0") || action?.id === "cancel")) {
    mode.upcast = undefined;
    updateMoveModeLabel();
    if (digit && digit !== "0" && !mode.switching) {
      const spellLevel = Number(digit);
      if (upcast.aim) aimSpell(mode, { skill: upcast.skill, spellLevel });
      else if (!targeting?.editing() || mode.actions.length < 4) queueSkill(mode, upcast.skill, spellLevel, undefined, upcast.slot);
    }
  }
  return true;
}

function boundSkill(action) {
  if (action?.skill) return action.skill;
  if (action?.digit && !usesTalkSlots(action.digit)) {
    const slot = savedQuickbarSlots(avatar)[slotIndex(action.digit)];
    if (slot?.kind === "spell") return slot.skill;
  }
}

function genericFor(action) {
  if (action?.generic) return action.generic;
  if (!choiceDigit(action) || usesTalkSlots(action.digit)) return;
  const slot = savedQuickbarSlots(avatar)[slotIndex(action.digit)];
  if (slot?.kind === "generic") return slot.action;
}

async function executeGeneric(mode, id, { token: target, point }) {
  const { token, role } = await getAvatar();
  if (mode !== tokenControl || token?.id !== mode.tokenId || token.locked) return;
  const definition = genericActions(tokenProfile(token).genericActions)[id];
  if (!definition) throw Error("That action is no longer on this token.");
  if (definition.targetMode === "self") target = token;
  if (!target && (definition.targetMode !== "any" || !point)) throw Error("Aim at a valid target for this action.");
  const targetId = target?.id;
  const requestHost = async () => {
    const authority = await gameplayConnections(OBR);
    const executor = skillExecutor(authority, authority.self, "generic");
    if (!executor) throw Error("A gameplay host is needed for this action.");
    const selectedInScene = Boolean(targetId && (await OBR.player.getSelection())?.includes(targetId));
    if (definition.output === "combat" && mode !== tokenControl) return;
    const requestId = crypto.randomUUID();
    let timer;
    const unsubscribe = OBR.broadcast.onMessage(SKILL_RESULT, ({ connectionId, data }) => {
      if (connectionId !== executor.connectionId || data?.requestId !== requestId ||
          data.connectionId !== authority.self.connectionId) return;
      clearTimeout(timer);
      unsubscribe();
      if (data.error) status.textContent = data.error;
    });
    timer = setTimeout(() => {
      unsubscribe();
      status.textContent = "The gameplay host didn’t answer.";
    }, 3000);
    try {
      await OBR.broadcast.sendMessage(SKILL_REQUEST, {
        type: "generic", requestId, tokenId: token.id, skill: id,
        ...(targetId ? { targetId, selectedInScene } : { targetLocation: point }),
        executor: executor.connectionId, ...(authority.gm ? {} : { gameplayRevision: authority.state.revision }),
      }, { destination: "ALL" });
    } catch (error) {
      clearTimeout(timer);
      unsubscribe();
      throw error;
    }
  };
  if (definition.output === "combat") return requestHost();
  const roomId = combatRoomSelected() ? GENERAL_CHAT_ROOM : chatRoom.value;
  const text = (definition.name + " → " + (target ? target.name || "target" : "empty cell") + (definition.text ? " · " + definition.text : "")).slice(0, 180);
  const message = {
    ...parseSpeech({ tokenId: token.id, text, roomId }),
    appearance: normalizeAppearance(savedAppearance(), role), messageId: crypto.randomUUID(),
  };
  const announce = async () => {
    await OBR.broadcast.sendMessage(SPEECH, message, { destination: "ALL" });
    if (definition.animationFrom) {
      void requestHost().catch(error => { status.textContent = "Couldn’t play the inherited animation. " + error.message; });
    }
  };
  if (definition.output === "check") {
    const rollText = "/r " + definition.formula;
    await sendChatRoll({ ...message, text: rollText, messageId: crypto.randomUUID() }, rollSpans(rollText), { beforeRoll: announce });
  } else {
    await announce();
  }
}

function handleAimKey(event, action) {
  const mode = tokenControl;
  if (!action?.aim || !mode || mode.switching || !targeting) return false;
  const skill = boundSkill(action);
  const cast = targeting.editing() && targeting.pendingCast();
  if (cast?.previewArea && cast.skill === skill) {
    if (!event.repeat) queueTargetCast(mode, cast);
    return true;
  }
  if ((!Number.isInteger(SKILLS[skill]?.spellLevel) && !SKILLS[skill]?.custom) || !aimsAtLocation(skill) ||
      !skillPanel?.hasSkill(skill) || (action.upcast && !SKILLS[skill].upcast)) return false;
  if (!event.repeat) useSkillKey(mode, skill, action.upcast, true, modifierMask(event));
  return true;
}

function quickcastGeneric(mode, id) {
  const definition = genericActions(tokenProfile(avatar).genericActions)[id];
  if (!definition) return;
  const targetMode = definition.targetMode ?? "target";
  const target = targetMode === "self" ? Promise.resolve({ token: avatar }) : targeting.consumeGenericTarget(targetMode);
  void target.then(result => {
    if (result) return executeGeneric(mode, id, result);
  }).catch(error => { status.textContent = error.message || "Couldn’t use this action."; });
}

function quickcastTargetSlot(mode, digit, bar) {
  if (avatar?.id !== mode.tokenId || mode.actions.length >= 4) return;
  if (bar.mode === "quickbar") {
    if (usesTalkSlots(digit)) return;
    const slot = savedQuickbarSlots(avatar)[slotIndex(digit)];
    if (slot?.kind === "generic") quickcastGeneric(mode, slot.action);
    else if (quickbarAttack(slot) || slot?.kind === "effect") useAvatarSlot(mode, digit);
    return;
  }
  const action = KEY_ACTIONS[bar.actions[slotIndex(digit)]];
  if (action?.generic) quickcastGeneric(mode, action.generic);
  else if (action?.condition) void skillPanel?.toggleCondition(action.condition, avatar);
  else if (action?.weapon && skillPanel?.hasWeapon(action.skill, action.weapon)) queueSkill(mode, action.skill, undefined, action.weapon);
  else if (action?.skill && !action.weapon && skillPanel?.hasSkill(action.skill)) {
    useSkillKey(mode, action.skill, action.upcast, false, 0, digit);
  }
}

function handleTargetKey(event, action) {
  const mode = tokenControl;
  if (!mode || mode.switching || !targeting) return false;
  const digit = choiceDigit(action);
  const cast = targeting.editing() && targeting.pendingCast();
  const bar = digit && targeting.editing() ? activeTargetBar(OBR, mode.tokenId) : undefined;
  const pressedSkill = bar?.mode === "skills" ? KEY_ACTIONS[bar.actions[slotIndex(digit)]]?.skill : boundSkill(action);
  if (cast?.previewArea && (digit && digit === cast.slot || cast.skill === pressedSkill || ["confirm", "send"].includes(action?.id) ||
      [" ", "Enter"].includes(event.key))) {
    if (!event.repeat) {
      modeExitKey = keyIdentity(event);
      queueTargetCast(mode, cast);
    }
    return true;
  }
  if (digit && !action.aim && targeting.editing()) {
    if (!event.repeat && quickcastEnabled && bar) quickcastTargetSlot(mode, digit, bar);
    return true;
  }
  const generic = genericFor(action);
  const pending = targeting.pendingCast()?.generic;
  if (pending || generic) {
    if (pending && action?.offset) {
      targeting.move(action.offset);
      return true;
    }
    if (event.repeat) return true;
    if (action?.id === "cancel" || event.key === "Escape") targeting.clear();
    else if (pending && (pending === generic || ["confirm", "send"].includes(action?.id) || [" ", "Enter"].includes(event.key))) {
      void targeting.consumeGenericTarget().then(target => {
        if (target) return executeGeneric(mode, pending, target);
      }).catch(error => { status.textContent = error.message || "Couldn’t use this action."; });
    } else if (generic) {
      if (avatar?.id !== mode.tokenId) return true;
      stopRotation(mode);
      targeting.clear();
      const targetMode = genericActions(tokenProfile(avatar).genericActions)[generic]?.targetMode;
      if (targetMode === "self") {
        void executeGeneric(mode, generic, { token: avatar }).catch(error => {
          status.textContent = error.message || "Couldn’t use this action.";
        });
      } else {
        const heading = targetMode === "any" ? (avatar.rotation ?? 0) + artworkFacingAngle(avatar, skillPanel.facingFor(avatar)) : undefined;
        targeting.start(mode.tokenId, heading, { generic, targetMode });
      }
    }
    return true;
  }
  if (action?.id === "target") {
    if (!event.repeat) {
      stopRotation(mode);
      targeting.toggle(mode.tokenId);
    }
    return true;
  }
  if (!targeting.editing()) return false;
  if (action?.offset) targeting.move(action.half ? action.offset.map((offset) => offset * 2) : action.offset);
  else if (!event.repeat && action?.id === "confirm") {
    modeExitKey = keyIdentity(event);
    if (cast) queueTargetCast(mode, cast);
    else void targeting.confirm();
  } else if (!event.repeat && mode.actions.length < 4 && !action?.aim) {
    const skill = boundSkill(action);
    if ((previewsArea(skill) || quickcastEnabled && aimsAtLocation(skill)) && skillPanel?.hasSkill(skill)) {
      useSkillKey(mode, skill, action?.upcast, false, modifierMask(event));
    }
  }
  return true;
}

function useSkillKey(mode, skill, upcast, aim, heldModifiers, slot) {
  if (upcast && !SKILLS[skill].upcast) return;
  if (upcast || aim) stopRotation(mode);
  if (upcast) {
    mode.upcast = { skill, aim, heldModifiers, slot };
    updateMoveModeLabel();
  } else if (aim) aimSpell(mode, { skill });
  else queueSkill(mode, skill, undefined, undefined, slot);
}

async function openPanelDialog(open) {
  if (!tokenControl || combatWindow) return open();
  const handoff = { mode: tokenControl };
  panelDialogHandoff = handoff;
  const clear = () => {
    if (panelDialogHandoff === handoff) panelDialogHandoff = undefined;
  };
  try {
    const result = await open();
    // Owlbear can focus the new frame after acknowledging the open request.
    setTimeout(clear, 1000);
    return result;
  } catch (error) {
    clear();
    throw error;
  }
}

chatMain.addEventListener("focusout", () => stopRotation(tokenControl));
window.addEventListener("blur", () => {
  const handoff = panelDialogHandoff;
  panelDialogHandoff = undefined;
  if (!tokenControl) return;
  stopRotation(tokenControl);
  if (keyboardMoveMode === tokenControl || handoff?.mode === tokenControl) return;
  if (combatWindow) {
    suspendTokenControl();
    return;
  }
  const mode = tokenControl;
  clearTimeout(focusLossTimer);
  // The HUD iframe can receive its pointer event after Owlbear has blurred chat.
  function checkHudFocus() {
    if (mode !== tokenControl || document.hasFocus()) return;
    if (hudFocusRequest || recentHudInteraction(OBR)) focusLossTimer = setTimeout(checkHudFocus, 15_000);
    else suspendTokenControl(true);
  }
  focusLossTimer = setTimeout(checkHudFocus, 350);
});
window.addEventListener("pagehide", () => suspendTokenControl());
input.addEventListener("pointerdown", () => {
  tokenFocusHandoff = undefined;
  if (!tokenControl) setControlsInactive(false);
});
moveButton.addEventListener("click", toggleTokenControl);
function handleControlKeyUp(event) {
  const physicalKey = keyIdentity(event);
  if (physicalKey && physicalKey === modeExitKey) {
    modeExitKey = undefined;
    event.preventDefault();
  }
  if (tokenControl?.heldRotation?.key === physicalKey) stopRotation(tokenControl);
}

function handleControlKeyDown(event, fromBar) {
  if (event.defaultPrevented || event.isComposing || event.keyCode === 229) return;
  const physicalKey = keyIdentity(event);
  if (physicalKey && event.repeat && tokenControl?.heldRotation?.key === physicalKey) {
    event.preventDefault();
    return;
  }
  if (physicalKey && physicalKey === modeExitKey) {
    if (event.repeat) {
      event.preventDefault();
      return;
    }
    modeExitKey = undefined;
  }
  const action = fromBar ?? controlAction(event);
  const mode = tokenControl;
  if (mode && targeting?.active() && (physicalKey === "Escape" || event.key === "Escape" || action?.id === "cancel")) {
    event.preventDefault();
    if (!event.repeat) {
      modeExitKey = physicalKey;
      const prompt = mode.projectilePrompt;
      mode.projectilePrompt = mode.upcast = undefined;
      prompt?.resolve(undefined);
      targeting.clear();
    }
    return;
  }
  if (mode && action?.id === "roll-next") {
    event.preventDefault();
    if (!event.repeat) rollInboxView?.next();
    return;
  }
  if (mode && (action?.id === "look-mode" || mode.looking && (physicalKey === "Escape" || action?.id === "cancel"))) {
    event.preventDefault();
    if (!event.repeat && !mode.switching) {
      stopRotation(mode);
      mode.looking = !mode.looking;
      updateMoveModeLabel();
    }
    return;
  }
  const cameraOffset = action?.cameraOffset ?? (mode?.looking ? action?.offset : undefined);
  if (mode && cameraOffset) {
    event.preventDefault();
    if (!mode.switching && mode.actions.length < 4) queueAvatarAction(mode, { cameraOffset });
    return;
  }
  if (handleProjectileCount(event, action) || handleSpellLevelKey(event, action) || handleAimKey(event, action) || handleTargetKey(event, action)) {
    event.preventDefault();
    return;
  }
  if (tokenControl) {
    if (["cancel", "confirm", "send"].includes(action?.id)) {
      // A HUD confirm or cancel can finish a prompt, but an idle click keeps movement active.
      if (fromBar) return;
      event.preventDefault();
      if (event.repeat) return;
      modeExitKey = physicalKey;
      stopTokenControl();
      if (combatWindow) combatModePaused = true;
      else input.focus();
    } else if (action?.id === "interact") {
      event.preventDefault();
      if (!event.repeat && !tokenControl.switching && !tokenControl.looking && tokenControl.actions.length < 4) {
        queueAvatarAction(tokenControl, { interact: true });
      }
    } else if (choiceDigit(action)) {
      event.preventDefault();
      if (!event.repeat) useAvatarSlot(tokenControl, action.digit);
    } else if (action?.offset || action?.rotation || action?.mirror) {
      event.preventDefault();
      const motion = avatarMovementAction(action, effectiveTokenMovement(avatar, playerMovement).mode);
      const turns = motion?.rotation || motion?.gridRotation;
      if (!motion) return;
      if (tokenControl.switching || event.repeat &&
          (turns || motion.mirror || tokenControl.actions.length >= 4)) return;
      const queued = { movement: action };
      queueAvatarAction(tokenControl, queued);
      if (turns && physicalKey) holdRotation(tokenControl, physicalKey, queued);
    } else if (action?.condition) {
      if (tokenControl.switching) return;
      event.preventDefault();
      if (!event.repeat) void skillPanel?.toggleCondition(action.condition, avatar);
    } else if (action?.weapon) {
      if (tokenControl.switching || !skillPanel?.hasWeapon(action.skill, action.weapon)) return;
      event.preventDefault();
      if (!event.repeat && tokenControl.actions.length < 4) queueSkill(tokenControl, action.skill, undefined, action.weapon);
    } else if (action?.skill && !action.aim && (action.skill !== "ranged" || skillPanel?.hasSkill("ranged"))) {
      if (tokenControl.switching) return;
      event.preventDefault();
      if (event.repeat || tokenControl.actions.length >= 4) return;
      useSkillKey(tokenControl, action.skill, action.upcast, false, modifierMask(event));
    }
    return;
  }
  if (combatWindow || action?.id !== "send") return;
  event.preventDefault();
  if (event.repeat) return;
  if (!controlsInactive && !input.value.trim() && !moveButton.disabled) {
    modeExitKey = physicalKey;
    startTokenControl();
  } else {
    form.requestSubmit();
  }
}

async function focusChatFromCombat(mode = "chat") {
  stopTokenControl();
  combatModePaused = true;
  await OBR.action.open();
  requestChatShortcut(OBR, mode);
}

if (!combatWindow) {
  document.addEventListener("keydown", (event) => {
    const target = event.target;
    if (target === input) {
      handleControlKeyDown(event);
      return;
    }
    if (!tokenControl || target.closest?.("dialog, [popover]:popover-open") || editableTarget(target)) return;
    const moveKeyTarget = target === moveButton || target === chatMain || target.closest?.("nav > button[aria-controls], .avatar-modes > button[aria-controls]");
    if (!moveKeyTarget && !tokenControl.upcast && !tokenControl.projectilePrompt && !targeting?.editing()) {
      if (event.key === " " && target.closest?.("button, input[type=checkbox], input[type=radio]")) return;
      if (event.key === "Enter" && target.closest?.("button, a[href]")) return;
    }
    handleControlKeyDown(event);
  });
  document.addEventListener("keyup", handleControlKeyUp);
}

function resumeCombatControls({ combatKey = false } = {}) {
  combatModePaused = false;
  if (!tokenControl) startTokenControl({ combatKey });
}

function combatKeyTarget(target) {
  return target === document.body || target === document.documentElement ||
    combatWindow.contains(target) && !target.closest("dialog");
}

if (combatWindow) {
  window.addEventListener("focus", resumeCombatControls);
  combatWindow.addEventListener("focusin", (event) => {
    if (event.target.closest("dialog")) stopRotation(tokenControl);
    else resumeCombatControls();
  });
  combatWindow.addEventListener("pointerdown", (event) => {
    if (event.target.closest("dialog")) return;
    if (!event.target.closest("button, input, label, a")) combatWindow.focus({ preventScroll: true });
    resumeCombatControls();
  });
}
if (combatWindow) {
  // A disabled or replaced button can leave keyboard events on the document body.
  document.addEventListener("keyup", (event) => {
    if (combatKeyTarget(event.target)) handleControlKeyUp(event);
  });
  document.addEventListener("keydown", (event) => {
    if (event.defaultPrevented || !combatKeyTarget(event.target) ||
        event.target.closest?.("input, textarea, select, [contenteditable], [popover]:popover-open") ||
        event.isComposing || event.keyCode === 229) return;
    if (controlAction(event)?.id === "confirm" && !targeting?.editing() && !tokenControl?.upcast &&
        !tokenControl?.projectilePrompt) {
      event.preventDefault();
      if (!event.repeat) void focusChatFromCombat().catch(console.error);
      return;
    }
    // Enter activates the focused Apply or Undo button as usual.
    if (event.key === "Enter" && !tokenControl?.projectilePrompt && !targeting?.pendingCast()?.previewArea && event.target.closest("button, input")) return;
    if (!tokenControl && !combatModePaused) resumeCombatControls({ combatKey: true });
    if (tokenControl) handleControlKeyDown(event);
  });
}

async function sendRollOffer(text) {
  const offer = parseRollOffer(text);
  if (await OBR.player.getRole() !== "GM") throw Error("Only the GM can offer a roll.");
  if (!offer) throw Error("Use /o followed by a save or check and a character name.");
  const items = await OBR.scene.items.getItems();
  const matches = items.filter(token => isOfferTarget(token) && token.name?.trim().toLowerCase() === offer.recipient.toLowerCase());
  if (matches.length !== 1) throw Error(matches.length
    ? "More than one player character has that name."
    : "Choose a visible token marked as a player character.");
  return OBR.broadcast.sendMessage(ROLL_OFFER, {
    requestId: crypto.randomUUID(), tokenId: matches[0].id, kind: offer.kind, key: offer.key,
  }, { destination: "ALL" });
}

let rosterRevision = 0;
function setCommandTargets(items) {
  rosterRevision++;
  battleChat?.setItems(items);
  if (!roster.update(items)) return false;
  if (isRollOfferCommand(input.value) || isGMCombatCommand(input.value)) refreshRollCompletion();
  return true;
}

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (sending || tokenControl || controlsInactive || combatRoomSelected()) return;

  const draft = input.value;
  const command = draft.trim();
  if (isDiceDuelCommand(command) || battleCommand(command) || isRollOfferCommand(command) || isGMCombatCommand(command)) {
    sending = true;
    updateControls();
    try {
      let feedback;
      if (isDiceDuelCommand(command)) {
        const name = command.slice(DICE_DUEL_COMMAND.length).trim();
        if (name.toLowerCase() === "self") {
          if (await OBR.player.getRole() !== "GM") throw Error("Only the GM can test both sides.");
          await sendDiceDuelCommand(OBR, "self");
        } else {
          const [players, items] = await Promise.all([
            OBR.party.getPlayers(), OBR.scene.items.getItems(isPublicToken).catch(() => []),
          ]);
          const opponent = duelOpponent(name, players, items, OBR.player.id);
          await sendDiceDuelCommand(OBR, "invite", { opponent: opponent.connectionId });
        }
      } else if (battleCommand(command)) feedback = (await runBattleCommand(OBR,command))?.message;
      else if (isGMCombatCommand(command)) {
        if (await OBR.player.getRole() !== "GM") throw Error("Only a GM can use /dmg or /heal.");
        const adjustment = parseGMCombatCommand(command, await OBR.scene.items.getItems());
        await callHost(OBR, "combat-adjustment", { ...adjustment, requestId: crypto.randomUUID() });
      } else await sendRollOffer(command);
      rememberChatCommand(draft);
      if (input.value === draft) input.value = "";
      if (/^\/(start|next|prev)\b/i.test(command)) focusTokenControls();
      if (!isDiceDuelCommand(command) && !isTalkListCommand(command) && chatRoom.value !== GENERAL_CHAT_ROOM) {
        chatRoom.value = GENERAL_CHAT_ROOM;
        chatRoom.dispatchEvent(new Event("change"));
      }
      status.textContent = feedback ?? "";
    } catch (error) {
      status.textContent = error.message || "Couldn’t send the command.";
    } finally {
      sending = false;
      updateControls();
    }
    return;
  }
  const voice = combatSpeaker();
  const gmSpeaker = usingGMSpeech() && !voice;
  if (!voice && !gmSpeaker && !avatar) {
    status.textContent = "Assign an avatar to send chat, or use /diceduel player name.";
    return;
  }
  const rollCommand = Boolean(namedChatSave(draft) || namedChatCheck(draft) || rollSpans(draft).length);
  if (gmSpeaker && rollCommand && !avatar) {
    status.textContent = "Assign a character to roll dice.";
    return;
  }
  const gmMessage = gmSpeaker && !rollCommand;
  const intendedToken = voice?.id ?? avatar?.id;
  const speech = parseSpeech({ ...(gmMessage ? { gmSpeech: true } : { tokenId: intendedToken }), text: draft, roomId: chatRoom.value });
  if (!speech) return;

  sending = true;
  updateControls();
  try {
    const { token, role } = voice ? { token: voice, role: await OBR.player.getRole() }
      : gmMessage ? { role: await OBR.player.getRole() } : await getAvatar();
    if ((gmMessage || voice) && role !== "GM") throw Error("GM access is required.");
    if (voice && combatSpeaker()?.id !== intendedToken) {
      status.textContent = "Your speaker changed. Review the speaker and send again.";
      return;
    }
    if (!gmMessage && token?.id !== intendedToken) {
      await refresh();
      status.textContent = "Your avatar changed. Review the speaker and send again.";
      return;
    }

    const save = namedChatSave(speech.text);
    const check = namedChatCheck(speech.text);
    const spans = save || check ? [] : rollSpans(speech.text);
    try {
      validateRollSpans(spans);
    } catch (error) {
      status.textContent = error.message;
      return;
    }

    const appearance = normalizeAppearance(savedAppearance(), role ?? null);
    if (voice || role === "GM" && inCombatOrTalkList() && battleChat?.speaker(token?.id)) {
      appearance.name = "";
    }
    const message = { ...speech, appearance, messageId: crypto.randomUUID() };
    if (save || check || spans.length) {
      const version = rollSceneVersion;
      const roll = save || check ? queueChatRoll(intendedToken, current => {
        const notation = save ? savingThrowNotation(current, save, "normal") : checkNotation(current, check);
        const fields = save ? { standaloneSave: true, saveAbility: save, saveMode: "normal" } : { abilityCheck: check };
        return { message: { ...message, ...fields, text: "/r " + notation }, spans: [{ notation }] };
      }) : sendChatRoll(message, spans);
      void roll.catch(error => {
        console.error("Overhead Chat roll failed", error);
        if (version === rollSceneVersion && (combatSpeaker()?.id ?? avatar?.id) === intendedToken && chatRoom.value === speech.roomId && !input.value) {
          input.value = draft;
          refreshRollCompletion();
        }
        status.textContent = error.message || "Couldn’t send your roll.";
      });
    } else {
      await OBR.broadcast.sendMessage(SPEECH, message, { destination: "ALL" });
    }
    rememberChatCommand(draft);
    if (input.value === draft) input.value = "";
    status.textContent = "";
  } catch (error) {
    console.error("Overhead Chat send failed", error);
    status.textContent = "Couldn’t send your message. Your draft is still here.";
  } finally {
    sending = false;
    updateControls();
  }
});

function sendChatRoll(message, spans, options) {
  return queueChatRoll(message.tokenId, () => ({ message, spans }), options);
}

function queueChatRoll(tokenId, prepare, { forceHidden, beforeRoll, initiative } = {}) {
  const version = rollSceneVersion;
  return enqueueRoll(() => executeChatRoll(OBR, tokenId, prepare, () => version === rollSceneVersion,
    { forceHidden, beforeRoll, initiative }));
}

async function rollCombatSave(entryId, tokenId, ability, mode, concentration = false, concentrationIndex, concentrationCount, beforeRoll) {
  if (!Object.hasOwn(ABILITIES, ability)) throw Error("Unknown saving throw.");
  return rollFromCombatLog(entryId, tokenId, concentration ? "concentration" : "save", (token) => ({
    notation: savingThrowNotation(token, ability, mode),
    fields: { saveAbility: ability, saveMode: mode }, concentrationIndex, concentrationCount,
  }), undefined, beforeRoll);
}

async function rollCombatDamage(entry, mode, beforeRoll) {
  const formula = damageFormulaForRoll(entry, mode);
  if (!formula) throw Error("This damage roll is no longer available.");
  return rollFromCombatLog(entry.id, entry.casterId, "damage", () => ({
    notation: damageNotation(formula), mode, action: entry.action,
  }), entry.hiddenRoll, beforeRoll);
}

async function rollCombatAttack(entry, mode, beforeRoll) {
  return rollFromCombatLog(entry.id, entry.casterId, "attack", async token => {
    const { notation } = await prepareCombatAttack(OBR, entry, token, mode);
    return { notation, mode, action: entry.action };
  }, entry.hiddenRoll, beforeRoll);
}

async function rollStatSave(tokenId, ability, mode = "normal") {
  return rollFromCombatLog(null, tokenId, null, (token) => ({
    notation: savingThrowNotation(token, ability, mode),
    fields: { standaloneSave: true, saveAbility: ability, saveMode: mode },
  }));
}

function rollFromCombatLog(entryId, tokenId, kind, prepare, forceHidden, beforeRoll,
  roomId = combatRoomSelected() ? GENERAL_CHAT_ROOM : chatRoom.value, initiative=false) {
  return queueChatRoll(tokenId, async (token, role) => {
    const { notation, fields, mode, action, concentrationIndex, concentrationCount } = await prepare(token);
    const speech = parseSpeech({ tokenId, text: "/r " + notation, roomId });
    if (!speech) throw Error("Couldn’t prepare this roll.");
    const appearance = normalizeAppearance(savedAppearance(), role);
    if (role === "GM" && (fields?.saveAbility || fields?.offerId)) appearance.name = "";
    const message = {
      ...speech, appearance, messageId: crypto.randomUUID(), ...fields,
      ...(kind ? { combatRoll: { id: entryId.split(".")[0], kind, ...(mode ? { mode } : {}), ...(action ? { action } : {}),
        ...(concentrationIndex !== undefined ? { concentrationIndex } : {}),
        ...(concentrationCount !== undefined ? { concentrationCount } : {}) } } : {}),
    };
    return { message, spans: rollSpans(speech.text, concentrationBatchSize(message.combatRoll)) };
  }, { forceHidden, beforeRoll, initiative });
}

function executeInboxRoll(job, beforeRoll, mode = "normal") {
  const { entry, tokenId, kind, ability, concentrationIndex } = job;
  if (kind === "offer-save" || kind === "offer-check") {
    const save = kind === "offer-save";
    return rollFromCombatLog(null, tokenId, null, token => ({
      notation: save ? savingThrowNotation(token, ability, mode) : checkNotation(token, ability, mode),
      fields: { offerId: entry.id, offerMode: mode, ...(save ? { standaloneSave: true, saveAbility: ability, saveMode: mode }
        : { abilityCheck: ability }) },
    }), undefined, beforeRoll, GENERAL_CHAT_ROOM, ability === "initiative" || entry.privateOffer);
  }
  if (kind === "attack") return rollCombatAttack(entry, mode, beforeRoll);
  if (kind === "damage") return rollCombatDamage(entry, hasCriticalDamage(entry.attackRoll) ? "critical" : "normal", beforeRoll);
  return rollCombatSave(entry.id, tokenId, ability, mode, kind === "concentration", concentrationIndex, undefined, beforeRoll);
}

async function previewInboxRoll({ entry, tokenId, kind, ability }) {
  if (kind === "damage") {
    const mode = hasCriticalDamage(entry.attackRoll) ? "critical" : "normal";
    const { notation, effects } = damageRollPreview(entry, mode);
    return [notation, ...effects].filter(Boolean).join("\n");
  }
  const [token] = await OBR.scene.items.getItems([tokenId]);
  if (!token) return;
  if (kind === "attack") return attackPreviewText(await prepareCombatAttack(OBR, entry, token, "normal"));
  if (kind === "offer-check") return checkNotation(token, ability);
  return savingThrowNotation(token, ability, "normal");
}

function setupRoomSetting(id, key, onSync, read = (metadata) => roomToggle(metadata, key)) {
  const setting = document.getElementById(id);
  const control = setting.querySelector("input, select");
  const field = control.type === "checkbox" ? "checked" : "value";
  const feedback = setting.querySelector("[role=status]");
  let saved = read({});
  let revision = 0;

  function sync(metadata) {
    revision++;
    saved = read(metadata);
    control[field] = saved;
    control.disabled = false;
    feedback.textContent = "";
    onSync?.(saved);
  }

  function showForRole(role) {
    setting.hidden = role !== "GM";
  }

  OBR.player.getRole().then(showForRole).catch(() => showForRole("PLAYER"));
  OBR.player.onChange(({ role }) => showForRole(role));
  OBR.room.onMetadataChange(sync);
  const initialRevision = revision;
  OBR.room.getMetadata().then((metadata) => {
    if (revision === initialRevision) sync(metadata);
  }).catch(() => {
    if (revision === initialRevision) feedback.textContent = "Couldn’t load room settings.";
  });

  control.addEventListener("change", async () => {
    const requested = control[field];
    control.disabled = true;
    try {
      if (await OBR.player.getRole() !== "GM") return;
      await callHost(OBR, "room-setting", { key, value: requested });
      saved = requested;
      feedback.textContent = "";
    } catch {
      feedback.textContent = "Couldn’t save the room setting.";
    } finally {
      control[field] = saved;
      control.disabled = false;
    }
  });
}

function setupClearHistory(id, action, label, prepare = async () => ({})) {
  const get = suffix => document.getElementById(id + suffix);
  const open = get("");
  const confirmation = get("-confirmation");
  const apply = get("-apply");
  const cancel = get("-cancel");
  const feedback = get("-status");
  let request;

  open.onclick = async () => {
    open.disabled = true;
    feedback.textContent = "";
    try {
      request = await prepare();
      open.hidden = true;
      confirmation.hidden = false;
      cancel.focus();
    } catch (error) {
      feedback.textContent = error.message;
    } finally {
      open.disabled = false;
    }
  };
  function close() {
    confirmation.hidden = true;
    open.hidden = false;
    open.focus();
  }
  cancel.onclick = close;
  apply.onclick = async () => {
    apply.disabled = cancel.disabled = true;
    try {
      await callHost(OBR, action, request);
      close();
      feedback.textContent = label + " cleared.";
    } catch (error) {
      feedback.textContent = error.message || "Couldn’t clear " + label.toLowerCase() + ".";
    } finally {
      apply.disabled = cancel.disabled = false;
    }
  };
}

function setupGMCombatSettings() {
  const enable = document.querySelector("#enable-skills");
  const friendly = document.querySelector("#friendly-fire");
  const feedback = document.querySelector("#gm-skill-settings [role=status]");
  let revision = 0;
  let saving = false;

  async function render() {
    const request = ++revision;
    const { self, gm } = await skillConnections(OBR);
    if (request !== revision) return;
    const allowed = self.role === "GM" && Boolean(gm);
    const config = !allowed ? {} : self.connectionId === gm.connectionId ? readSkills(OBR, "gm") :
      await callHost(OBR, "combat-settings");
    if (request !== revision) return;
    enable.checked = allowed && config.enabled !== false;
    friendly.value = friendlyFireMode(config);
    enable.disabled = friendly.disabled = !allowed || saving;
  }

  const panel = enable.closest("#gm-panel");
  function refreshSettings() {
    if (!panel.hidden) void render().catch(console.error);
  }

  async function save(key, value) {
    if (saving) return;
    saving = true;
    enable.disabled = friendly.disabled = true;
    feedback.textContent = "";
    try {
      const { self, gm } = await skillConnections(OBR);
      if (self.role !== "GM" || !gm) throw Error("An active host is required.");
      if (self.connectionId !== gm.connectionId) {
        await callHost(OBR, "combat", { [key]: value });
        return;
      }
      writeSkills(OBR, "gm", { ...readSkills(OBR, "gm"), [key]: value });
      await OBR.broadcast.sendMessage(SKILL_CHANGED, {}, { destination: "ALL" }).catch(console.error);
    } catch (error) {
      feedback.textContent = error.message || "Couldn’t save combat settings.";
    } finally {
      saving = false;
      refreshSettings();
    }
  }

  enable.addEventListener("change", () => void save("enabled", enable.checked));
  friendly.addEventListener("change", () => void save("friendlyFire", friendly.value));
  let role, connectedGMs;
  OBR.player.onChange(player => {
    if (role !== player.role) { role = player.role; refreshSettings(); }
  });
  OBR.party.onChange(players => {
    const next = players.filter(player => player.role === "GM").map(player => player.connectionId).sort().join();
    if (connectedGMs !== next) { connectedGMs = next; refreshSettings(); }
  });
  let term;
  OBR.room.onMetadataChange(metadata => {
    const state = metadata["chat.overhead.hosting.v1"];
    const next = state?.term + "/" + state?.ready;
    if (next !== term) { term = next; refreshSettings(); }
  });
  OBR.broadcast.onMessage(SKILL_CHANGED, refreshSettings);
  const catalogKey = skillsStorageKey(OBR, "gm");
  window.addEventListener("storage", ({ key }) => {
    if (key === null || key === catalogKey) refreshSettings();
  });
  refreshSettings();
  return refreshSettings;
}

function setupCharacterButton() {
  const panel = document.querySelector("#character-placement");
  const button = document.querySelector("#place-character");
  const status = document.querySelector("#character-placement-status");
  let connection;
  const request = (kind) => OBR.broadcast.sendMessage(CHARACTER_CHANNEL, { kind }, { destination: "LOCAL" });
  OBR.broadcast.onMessage(CHARACTER_CHANNEL, ({ connectionId, data }) => {
    if (!connection || connection !== connectionId || data?.kind !== "view") return;
    button.disabled = false;
    button.hidden = data.place !== true;
    panel.hidden = !data.error && button.hidden;
    status.textContent = data.error || data.name || "";
  });
  button.addEventListener("click", () => {
    button.disabled = true;
    status.textContent = "Placing your character…";
    void request("place").catch(() => {
      button.disabled = false;
      status.textContent = "Couldn’t request your character. Try again.";
    });
  });
  void OBR.player.getConnectionId().then((id) => {
    connection = id;
    return request("probe");
  }).catch(console.error);
}

function setupHabboScale() {
  const input = document.querySelector("#habbo-scale");
  const feedback = document.querySelector("#habbo-scale-status");
  let saved = normalizeHabboScale();
  input.valueAsNumber = saved;
  let revision = 0;
  function sync(metadata) {
    revision++;
    saved = normalizeHabboScale(metadata[HABBO_SCALE]);
    if (document.activeElement !== input) input.valueAsNumber = saved;
  }
  OBR.room.onMetadataChange(sync);
  OBR.room.getMetadata().then((metadata) => {
    if (!revision) sync(metadata);
    input.disabled = false;
  }).catch(() => {
    if (!revision) feedback.textContent = "Couldn’t load bubble scale.";
    input.disabled = false;
  });

  input.addEventListener("keydown", (event) => {
    if (event.key === "Enter") input.blur();
  });
  input.addEventListener("change", async () => {
    if (!input.validity.valid) {
      feedback.textContent = "Enter a scale from 0.5 to 5 in steps of 0.1.";
      input.valueAsNumber = saved;
      return;
    }
    const requested = input.valueAsNumber;
    input.disabled = true;
    try {
      if (await OBR.player.getRole() !== "GM") return;
      await callHost(OBR, "room-setting", { key: HABBO_SCALE, value: requested });
      saved = requested;
      feedback.textContent = "";
    } catch {
      feedback.textContent = "Couldn’t save bubble scale.";
    } finally {
      input.valueAsNumber = saved;
      input.disabled = false;
    }
  });
}

function setupPanelKeys(cameraFollow, openFromShortcut) {
  async function showKeyboard() {
    const mode = tokenControl;
    keyboardMoveMode = mode;
    try {
      await openKeyboard(OBR, () => {
        keyboardMoveMode = undefined;
        // Let Owlbear finish removing the modal's focus trap first.
        requestAnimationFrame(() => {
          if (!mode || tokenControl !== mode) return;
          const focusTarget = combatWindow || (moveButton.closest("[hidden]") ? chatMain : moveButton);
          chatMain.tabIndex = -1;
          window.focus();
          focusTarget.focus({ preventScroll: true });
        });
      });
    } catch (error) {
      keyboardMoveMode = undefined;
      throw error;
    }
  }
  document.getElementById("open-keyboard")?.addEventListener("click", () => void showKeyboard().catch(console.error));
  const roomKeys = {
    "token-library": () => toggleTokenLibrary(OBR),
    "generic-panel": () => toggleGenericActionPanel(OBR, () => openPanelDialog(() => openGenericActionPanel(OBR))),
    "camera-follow": cameraFollow.toggle,
    "gm-speech": () => combatWindow ? focusChatFromCombat("gm-speech") : openFromShortcut("gm-speech"),
    "hotbar-toggle": () => sendHotbarCommand(OBR, "toggle"),
    "hotbar-mode": () => sendHotbarCommand(OBR, "mode"),
    keyboard: showKeyboard,
    "chat-command": () => combatWindow ? focusChatFromCombat("chat-command") : openFromShortcut("chat-command"),
    "saving-throw": () => openPanelDialog(() => openSavingThrow(OBR)),
    "move-mode": () => combatWindow
      ? (tokenControl ? focusChatFromCombat() : resumeCombatControls({ combatKey: true }))
      : openFromShortcut("toggle-move"),
    "combat-log": () => { if (!combatWindow) combatOpenButton.click(); },
    "roll-next": () => rollInboxView?.next(),
  };
  const { "gm-speech": gmSpeechShortcut, ...playerRoomKeys } = roomKeys;
  document.getElementById("center-chat-avatar")?.addEventListener("click", () => void centerAvatar(OBR).catch(console.error));
  window.addEventListener("storage", updateMoveModeLabel);
  document.addEventListener("keydown", (event) => {
    if (!event.defaultPrevented && !event.isComposing && event.keyCode !== 229 &&
        event.code === "Tab" && !event.ctrlKey && !event.altKey && !event.metaKey &&
        tokenControl && !tokenControl.switching && targeting?.editing() &&
        !event.target.closest?.("dialog, [popover]:popover-open") &&
        (event.target === input || !editableTarget(event.target))) {
      event.preventDefault();
      event.stopPropagation();
      if (!event.repeat) targeting.cycle(event.shiftKey ? -1 : 1);
      return;
    }
    if (handleAssignmentShortcut(event, playerRole, () => openPanelDialog(() => openSelectedAssignment(OBR)))) return;
    if (playerRole === "GM" && (event.code === "F7" || event.key === "F7") &&
        !event.ctrlKey && !event.metaKey && !event.altKey && !event.shiftKey && !event.target.closest?.("dialog")) {
      event.preventDefault();
      event.stopPropagation();
      if (!event.repeat) void Promise.resolve(gmSpeechShortcut()).catch(console.error);
      return;
    }
    if (handleRoomKey(OBR, event, playerRole === "GM" ? roomKeys : playerRoomKeys)) return;
    if (combatWindow && event.key !== "F2" && event.target.closest?.("dialog")) return;
    if (!["F1", "F2"].includes(event.key) || event.ctrlKey || event.altKey ||
        event.metaKey || event.shiftKey || event.isComposing) return;
    event.preventDefault();
    event.stopPropagation();
    if (event.repeat) return;
    if (!combatWindow) openFromShortcut(event.key === "F1" ? "chat" : "move");
    else if (event.key === "F1") void focusChatFromCombat().catch(console.error);
    else {
      combatWindow.querySelector("dialog[open]")?.close("cancel");
      combatWindow.querySelector(".save-menu:popover-open")?.hidePopover();
      combatWindow.focus({ preventScroll: true });
      resumeCombatControls({ combatKey: true });
    }
  }, true);
}

function setupSettings() {
  const chatTab = document.querySelector("#chat-tab");
  const settingsTab = document.querySelector("#settings-tab");
  const playerTab = document.querySelector("#player-tab");
  const tokenTab = document.querySelector("#token-tab");
  const chatPanel = document.querySelector("#chat-panel");
  const settingsPanel = document.querySelector("#settings-panel");
  const followCamera = settingsPanel.querySelector("#follow-camera");
  const cameraFollow = cameraFollowPreference(OBR, (enabled) => { followCamera.checked = enabled; });
  followCamera.addEventListener("change", () => cameraFollow.set(followCamera.checked));
  const playerKeys = preferenceKeys(OBR);
  if (!combatWindow) {
    setupChatWindowSize(OBR, settingsPanel.querySelector("#chat-window-settings"), playerKeys.chatWindowSize);
    const setCollapseMode = (value) => {
      collapseCombat.value = value === "on" || value === "off" ? value : "old";
    };
    try {
      hideCombat.checked = localStorage.getItem(playerKeys.hideCombat) === "on";
      setCollapseMode(localStorage.getItem(playerKeys.collapseCombat));
    } catch {}
    hideCombat.addEventListener("change", () => {
      try { localStorage.setItem(playerKeys.hideCombat, hideCombat.checked ? "on" : "off"); } catch {}
      refreshCombatTranscript?.();
    });
    collapseCombat.addEventListener("change", () => {
      try { localStorage.setItem(playerKeys.collapseCombat, collapseCombat.value); } catch {}
      refreshCombatTranscript?.();
    });
    window.addEventListener("storage", (event) => {
      if (event.storageArea !== localStorage) return;
      if (event.key === null || event.key === playerKeys.hideCombat) {
        hideCombat.checked = event.newValue === "on";
      } else if (event.key !== playerKeys.collapseCombat) return;
      if (event.key === null || event.key === playerKeys.collapseCombat) setCollapseMode(event.newValue);
      refreshCombatTranscript?.();
    });
  }
  const moveMode = settingsPanel.querySelector("#movement-mode");
  const style = settingsPanel.querySelector("#player-token-style");
  const setMoveMode = (value) => {
    const next = value === "forward" ? "forward" : "directional";
    const before = effectiveTokenMovement(avatar, playerMovement).mode;
    moveMode.value = playerMovement.mode = next;
    if (effectiveTokenMovement(avatar, playerMovement).mode !== before) stopRotation(tokenControl);
    style.disabled = next === "forward";
    updateMoveModeLabel();
  };
  try { setMoveMode(localStorage.getItem(playerKeys.movement)); } catch {}
  moveMode.addEventListener("change", () => {
    setMoveMode(moveMode.value);
    try { localStorage.setItem(playerKeys.movement, playerMovement.mode); } catch {}
  });
  window.addEventListener("storage", (event) => {
    if (event.storageArea === localStorage && (event.key === playerKeys.movement || event.key === null)) setMoveMode(event.newValue);
  });
  const setStyle = value => {
    style.value = playerMovement.style = TOKEN_STYLES.includes(value) ? value : DEFAULT_TOKEN_STYLE;
  };
  try { setStyle(localStorage.getItem(playerKeys.tokenStyle) ?? previousTokenStyle(OBR, localStorage)); } catch {}
  style.addEventListener("change", () => {
    setStyle(style.value);
    try { localStorage.setItem(playerKeys.tokenStyle, playerMovement.style); } catch {}
  });
  window.addEventListener("storage", event => {
    if (event.storageArea === localStorage && (event.key === playerKeys.tokenStyle || event.key === null)) setStyle(event.newValue);
  });
  const areaPreview = settingsPanel.querySelector("#area-preview");
  const setAreaPreview = value => { areaPreview.checked = playerMovement.areaPreview = value !== "off"; };
  try { setAreaPreview(localStorage.getItem(playerKeys.areaPreview)); } catch {}
  areaPreview.addEventListener("change", () => {
    const value = areaPreview.checked ? "on" : "off";
    setAreaPreview(value);
    try { localStorage.setItem(playerKeys.areaPreview, value); } catch {}
  });
  window.addEventListener("storage", event => {
    if (event.storageArea === localStorage && (event.key === playerKeys.areaPreview || event.key === null)) setAreaPreview(event.newValue);
  });
  const quickcast = document.querySelector("#quickcast");
  if (quickcast) {
    const key = JSON.stringify(["chat.overhead.quickcast", OBR.room.id, OBR.player.id]);
    try { quickcastEnabled = localStorage.getItem(key) !== "off"; } catch {}
    quickcast.checked = quickcastEnabled;
    quickcast.addEventListener("change", () => {
      quickcastEnabled = quickcast.checked;
      try { localStorage.setItem(key, quickcastEnabled ? "on" : "off"); } catch {}
      updateMoveModeLabel();
    });
    window.addEventListener("storage", (event) => {
      if (event.key !== key || event.storageArea !== localStorage) return;
      quickcast.checked = quickcastEnabled = event.newValue !== "off";
      updateMoveModeLabel();
    });
  }
  if (combatWindow) {
    refreshAvatarPanel = () => {};
    skillPanel = setupSkillPanel(OBR, () => avatar, () => {}, (text) => sendChatNotice?.(text), updateMoveModeLabel);
    setupPanelKeys(cameraFollow);
    return () => {};
  }
  const labels = document.querySelector("#hotbar-labels");
  if (labels) {
    labels.checked = hotbarShowsLabels(OBR);
    labels.addEventListener("change", () => {
      setHotbarLabels(OBR, labels.checked);
      void sendHotbarCommand(OBR, "layout").catch(console.error);
    });
  }
  const playerPanel = document.querySelector("#player-panel");
  const tokenPanel = document.querySelector("#token-panel");
  const quickbarPanel = document.querySelector("#hud-quickbar-panel");
  const hotbarPanel = document.querySelector("#hud-hotbar-panel");
  const creatorPanel = document.querySelector("#avatar-creator-panel");
  const talkPanel = document.querySelector("#avatar-talk-panel");
  const talkTab = document.querySelector("#avatar-talk");
  const tutorialPanel = document.querySelector("#tutorial-panel");
  const tutorialButton = document.querySelector("#open-tutorial");
  const doneButton = document.querySelector("#tutorial-done");
  let avatarView;
  let showAvatarActions;
  let drawPlayerHotbar;
  let latestActions;
  let playerView = 0;
  let refreshTalkSlots;

  refreshAvatarPanel = (items) => {
    talkTab.hidden = playerRole !== "GM";
    if (talkTab.hidden && playerView === 2) selectPlayerView(0);
    return refreshTalkSlots?.(items, playerRole);
  };
  function loadAvatarView() {
    avatarView ??= import("./avatar-panel.js?v=4.9.11").then(({ setupAvatarPanel }) => {
      const controller = setupAvatarPanel({ quickbarPanel, hotbarPanel, creatorPanel, talkPanel }, openPanelDialog, playerMovement);
      updateQuickbarToken = controller.setQuickbarToken;
      refreshTalkSlots = controller.refresh;
      showAvatarActions = controller.showActions;
      drawPlayerHotbar = controller.drawHotbar;
      updateQuickbarToken(avatar);
      if (latestActions) showAvatarActions(latestActions);
    }).catch(error => {
      avatarView = undefined;
      throw error;
    });
    return avatarView;
  }
  skillPanel = setupSkillPanel(OBR, () => avatar, actions => {
    latestActions = actions;
    showAvatarActions?.(actions);
  }, (text) => sendChatNotice?.(text), updateMoveModeLabel);
  const loadoutTab = document.querySelector("#player-loadout-tab");
  const statsTab = document.querySelector("#skill-stats-tab");
  const actionsTab = document.querySelector("#skill-actions-tab");
  const loadout = document.querySelector("#player-skills");
  const stats = document.querySelector("#player-stats");
  const actions = document.querySelector("#player-actions");
  const actionStatus = actions.querySelector("#player-actions-status");
  const actionMenu = actions.querySelector("#player-action-menu");
  const panelButton = actions.querySelector("#open-action-panel");
  const editorButton = actions.querySelector("#open-action-editor");
  let actionPanelOpen = false;
  let actionPanelBusy = false;
  let canOpenActionPanel = false;
  const updateActionPanelButton = () => {
    panelButton.textContent = actionPanelOpen ? "Close action panel" : "Open action panel";
    panelButton.disabled = actionPanelBusy || (!actionPanelOpen && !canOpenActionPanel);
  };
  observeGenericActionPanel(OBR, open => {
    actionPanelOpen = open;
    updateActionPanelButton();
  });
  const reportActionWindow = error => {
    console.error(error);
    actionStatus.textContent = "Couldn’t open the action window.";
  };
  const openEditor = (tokenId, actionId) =>
    void openPanelDialog(() => openGenericActionEditor(OBR, tokenId, actionId, {
      resumeMove: Boolean(tokenControl),
    })).catch(reportActionWindow);
  const displayActions = setupGenericActionGrid({
    list: actions.querySelector("#player-action-grid"), status: actionStatus, menu: actionMenu,
    onCast: (tokenId, actionId) => queueBarAction({ tokenId, actionId, variant: "default" }),
    onEdit: openEditor,
  });
  showPlayerActions = playerActionsView(actions, tokenPanel, editorButton, available => {
    canOpenActionPanel = available;
    updateActionPanelButton();
  }, displayActions);
  panelButton.addEventListener("click", async () => {
    actionPanelBusy = true;
    updateActionPanelButton();
    try {
      await toggleGenericActionPanel(OBR, () => openPanelDialog(() => openGenericActionPanel(OBR)));
    } catch (error) {
      console.error(error);
      actionStatus.textContent = actionPanelOpen ? "Couldn’t close the action panel." : "Couldn’t open the action panel.";
    } finally {
      actionPanelBusy = false;
      updateActionPanelButton();
    }
  });
  editorButton.addEventListener("click", () => { if (avatar && !avatar.locked) openEditor(avatar.id); });
  let statsView;
  function loadStatsView() {
    statsView ??= import("./stats-panel.js?v=4.9.11")
      .then(({ setupStatsEditor }) => {
        showPlayerStats = setupStatsEditor(OBR, stats.querySelector("form"), { rollSave: rollStatSave });
        showPlayerStats(avatar);
      }).catch(error => {
        statsView = undefined;
        throw error;
      });
    return statsView;
  }
  const tokenViews = [
    { tab: statsTab, panel: stats },
    { tab: actionsTab, panel: actions },
    { tab: document.querySelector("#token-quickbar-tab"), panel: quickbarPanel },
    { tab: document.querySelector("#token-avatar-tab"), panel: creatorPanel },
  ];
  const playerViews = [
    { tab: loadoutTab, panel: loadout },
    { tab: document.querySelector("#player-hotbar-tab"), panel: hotbarPanel },
    { tab: talkTab, panel: talkPanel },
  ];

  function showSubview(views, index) {
    views.forEach(({ tab, panel }, i) => {
      panel.hidden = i !== index;
      tab.setAttribute("aria-pressed", String(!panel.hidden));
    });
  }

  let tokenView = 0;
  function selectTokenView(index) {
    tokenView = index;
    showSubview(tokenViews, index);
    if (actions.hidden && actionMenu.matches(":popover-open")) actionMenu.hidePopover();
    if (tokenPanel.hidden) return;
    const panel = tokenViews[index].panel;
    if (panel === actions) showPlayerActions(avatar);
    else if (panel === stats) void loadStatsView().catch(console.error);
    else {
      if (panel === quickbarPanel && playerRole === "GM") saveAvatarMode("change");
      void loadAvatarView().then(() => {
        if (panel === quickbarPanel) skillPanel.refresh(avatar, true);
        else updateQuickbarToken(avatar);
      }).catch(console.error);
    }
  }

  function selectPlayerView(index) {
    playerView = playerViews[index].tab.hidden ? 0 : index;
    showSubview(playerViews, playerView);
    if (playerPanel.hidden) return;
    const panel = playerViews[playerView].panel;
    if (panel === loadout) skillPanel.refresh(avatar, true);
    else {
      if (panel === talkPanel) saveAvatarMode("talk");
      void loadAvatarView().then(() => {
        if (panel === talkPanel) void refreshAvatarPanel();
        else {
          drawPlayerHotbar();
          skillPanel.refresh(avatar, true);
        }
      }).catch(console.error);
    }
  }

  tokenViews.forEach(({ tab }, index) => tab.addEventListener("click", () => selectTokenView(index)));
  playerViews.forEach(({ tab }, index) => tab.addEventListener("click", () => selectPlayerView(index)));
  for (const [buttonId, panel, command] of [["hud-quickbar", quickbarPanel, "mode"], ["hud-hotbar", hotbarPanel, "toggle"]]) {
    panel.querySelector("#" + buttonId).addEventListener("click", () => {
      void sendHotbarCommand(OBR, command).catch(() => {
        panel.querySelector("[role=status]").textContent = "Couldn’t change the bar.";
      });
    });
  }
  const fields = settingsPanel.querySelector("form");
  const preview = settingsPanel.querySelector("#bubble-preview");
  const fontPicker = fields.elements.namedItem("font");
  const interOption = new Option("Inter", "inter");
  const visibleAppearance = () => normalizeAppearance(savedAppearance(), playerRole ?? null);

  let previewRevision = 0;
  async function drawPreview(style) {
    const revision = ++previewRevision;
    await prepareBubbleFont(style);
    if (revision !== previewRevision) return;
    const { canvas: bubble } = drawBubble("see you in the tavern!", style);
    bubble.setAttribute("aria-label", "speech bubble preview");
    preview.replaceChildren(bubble);
  }

  function showAppearance(style) {
    for (const [key, value] of Object.entries(style)) fields.elements.namedItem(key).value = value;
    drawPreview(style);
  }

  function updateFontRole(role) {
    const gm = role === "GM";
    if (gm === (interOption.parentElement === fontPicker)) return;
    if (gm) fontPicker.add(interOption);
    else interOption.remove();
    const style = visibleAppearance();
    fontPicker.value = style.font;
    drawPreview(style);
  }

  showAppearance(visibleAppearance());
  window.addEventListener("storage", ({ key }) => {
    if (key === playerKeys.appearance || key === null) showAppearance(visibleAppearance());
    if (labels && (key === playerKeys.labels || key === null)) labels.checked = hotbarShowsLabels(OBR);
  });
  settingsPanel.querySelector("#reset-appearance").addEventListener("click", () => {
    showAppearance(saveAppearance());
  });
  settingsPanel.querySelector("#export-appearance").addEventListener("click", () => {
    const { border, fill, color, font, size } = visibleAppearance();
    const json = JSON.stringify({ border, fill, color, font, size }, null, 2) + "\n";
    const url = URL.createObjectURL(new Blob([json], { type: "application/json" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = "overhead-chat-colors.json";
    settingsPanel.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  });

  const views = [
    { tab: chatTab, panel: chatPanel },
    { tab: settingsTab, panel: settingsPanel },
    { tab: document.querySelector("#gm-tab"), panel: document.querySelector("#gm-panel") },
    { tab: playerTab, panel: playerPanel },
    { tab: tokenTab, panel: tokenPanel },
  ];

  const refreshGMCombat = setupGMCombatSettings();
  function select(index) {
    tutorialPanel.hidden = true;
    if (index !== 0) pendingChatShortcut = undefined;
    views.forEach(({ tab, panel }, view) => {
      tab.setAttribute("aria-pressed", String(index === view));
      panel.hidden = index !== view;
    });
    if (tokenPanel.hidden && actionMenu.matches(":popover-open")) actionMenu.hidePopover();
    if (index === 0) scrollToLatest();
    if (index === 2) refreshGMCombat();
    if (index === 3) selectPlayerView(playerView);
    if (index === 4) selectTokenView(tokenView);
  }

  function showTutorial() {
    select(-1);
    for (const label of tutorialPanel.querySelectorAll("[data-binding]")) {
      label.textContent = shortcutLabel(label.dataset.binding);
    }
    tutorialPanel.hidden = false;
    tutorialPanel.querySelector("h2").focus();
  }
  tutorialButton.addEventListener("click", showTutorial);
  doneButton.addEventListener("click", () => {
    select(0);
    if (!input.disabled) input.focus();
  });
  const welcome = new URLSearchParams(location.search).has("welcome");
  if (welcome) showTutorial();

  chatTab.addEventListener("click", () => select(0));
  settingsTab.addEventListener("click", () => select(1));
  playerTab.addEventListener("click", () => select(3));
  tokenTab.addEventListener("click", () => select(4));
  let focusIntent = 0;
  function openFromShortcut(mode) {
    if (mode === "talk-next" || mode === "talk-prev") {
      battleChat?.cycleTalkList(mode === "talk-next" ? 1 : -1, "move");
      return;
    }
    if (mode === "resume-move") {
      if (tokenControl) {
        const intent = focusIntent;
        void focusHudMove(tokenControl.tokenId, () => focusIntent === intent && Boolean(tokenControl));
      }
      return;
    }
    focusIntent++;
    if (mode === "toggle-move") mode = tokenControl ? "chat" : "move";
    if (mode === "gm-speech") {
      void OBR.player.getRole().then(role => {
        if (role !== "GM") return;
        playerRole = role;
        updateConditionOfferButtons();
        setGMSpeech(!gmSpeechSelected());
        if (combatRoomSelected()) {
          chatRoom.value = GENERAL_CHAT_ROOM;
          chatRoom.dispatchEvent(new Event("change"));
        }
        openFromShortcut("chat");
      }).catch(console.error);
      return;
    }
    if (mode === "chat" || mode === "chat-command") {
      select(0);
      tokenFocusHandoff = undefined;
      stopTokenControl();
      setControlsInactive(false);
      if (mode === "chat-command") {
        if (combatRoomSelected()) {
          chatRoom.value = GENERAL_CHAT_ROOM;
          chatRoom.dispatchEvent(new Event("change"));
        }
        if (focusChatCommand()) return;
      }
    }
    pendingChatShortcut = mode;
    void refresh();
  }
  setupPanelKeys(cameraFollow, openFromShortcut);
  let barWork = Promise.resolve();
  function queueBarAction({ tokenId, actionId, variant }) {
    const intent = focusIntent;
    const version = rollSceneVersion;
    const current = () => intent === focusIntent && version === rollSceneVersion;
    barWork = barWork.then(async () => {
      if (!current()) return;
      select(0);
      if (avatar?.id !== tokenId) await refresh();
      if (!current() || avatar?.id !== tokenId || avatar.locked || !await focusHudMove(tokenId, current)) return;
      const mode = tokenControl;
      keyboardProfile(OBR, avatar);
      let action = KEY_ACTIONS[actionId];
      if (!action || action.skill || action.weapon || action.digit || action.condition) {
        await skillPanel.whenLoadoutReady();
        if (!current() || tokenControl !== mode || avatar?.id !== tokenId || avatar.locked) return;
        const { bindings } = keyboardProfile(OBR, avatar);
        action = KEY_ACTIONS[actionId];
        if (!action?.digit && !bindings[actionId]) return;
      }
      if (!action) return;
      const skill = boundSkill(action);
      if (variant !== "default") {
        if (!barAlternateCasts(skill).some(option => option.id === variant)) return;
        action = { id: "bar-cast", skill, aim: variant !== "upcast", upcast: variant !== "aim" };
      }
      if (skill && !tokenControl?.projectilePrompt && !tokenControl?.upcast && !skillPanel.hasSkill(skill)) {
        status.textContent = "This avatar doesn’t have that action available.";
        return;
      }
      if (current() && tokenControl === mode) handleControlKeyDown({ preventDefault() {} }, action);
    }).catch(console.error);
  }
  if (!welcome && !combatWindow) {
    listenForChatShortcut(OBR, openFromShortcut);
    listenForBarActions(OBR, queueBarAction);
  }
  setupGMTab(() => select(0), () => select(2), RUNNING_VERSION);
  for (const button of document.querySelectorAll("#gm-panel .gm-help-toggle, .bar-settings .gm-help-toggle")) {
    const help = document.getElementById(button.getAttribute("aria-controls"));
    button.addEventListener("click", () => {
      help.hidden = !help.hidden;
      button.setAttribute("aria-expanded", String(!help.hidden));
    });
  }
  fields.addEventListener("submit", (event) => event.preventDefault());
  fields.addEventListener("input", (event) => {
    if (!event.target.name) return;
    const values = Object.fromEntries(new FormData(fields));
    values.size = Number(values.size);
    drawPreview(saveAppearance(normalizeAppearance(values, playerRole ?? null)));
  });
  return updateFontRole;
}

OBR.onReady(() => {
  if (!combatWindow) {
    let gotPartyUpdate = false;
    const updateDuelNames = players => {
      duelPlayerNames = [...new Set(players.filter(player => player.id !== OBR.player.id)
        .map(player => player.name?.trim()).filter(name => name && name.toLowerCase() !== "self"))]
        .sort((a, b) => a.localeCompare(b));
      refreshRollCompletion();
    };
    OBR.party.onChange(players => { gotPartyUpdate = true; updateDuelNames(players); });
    void OBR.party.getPlayers().then(players => { if (!gotPartyUpdate) updateDuelNames(players); }).catch(console.error);
    setCombatSpeakerId(undefined);
    battleChat=setupBattleChat(OBR,{
      action:controlAction,
      onSpeakersChanged: () => { if (combatSpeakerId) updateSpeaker(); },
      blocked:e=>playerRole!=="GM" || targeting?.editing() || tokenControl?.upcast || tokenControl?.projectilePrompt ||
        e.target.closest?.("dialog, [popover]:popover-open") || (e.target===input ? !input.readOnly : editableTarget(e.target)),
      talkListMode(event) {
        if (playerRole !== "GM" || targeting?.editing() || tokenControl?.upcast || tokenControl?.projectilePrompt ||
            event.target.closest?.("dialog, [popover]:popover-open")) return;
        if (event.target === input && !input.readOnly) {
          if (!input.disabled && !input.value.trimStart().startsWith("/")) return "chat";
        } else if (tokenControl && (event.target === input || !editableTarget(event.target))) return "move";
      },
      async activate(token, { talkList = false, move = true } = {}) {
        if (talkList) setGMSpeech(false);
        stopTokenControl();
        setControlsInactive(false);
        await refresh();
        if (talkList && !move) return;
        if(token && avatar?.id===token.id) await focusHudMove(token.id,()=>avatar?.id===token.id);
        else focusTokenControls();
      }
    });
    setHudMoveActive(OBR, false);
    try { controlsInactive = sessionStorage.getItem(inactiveKey()) === "1"; } catch {}
    window.addEventListener("storage", (event) => {
      if (event.storageArea !== sessionStorage) return;
      if (event.key === talkListKey(OBR)) updateSpeaker();
      if (event.key !== combatFocusKey() || !event.newValue || !tokenFocusHandoff) return;
      tokenFocusHandoff = undefined;
      setControlsInactive(false);
    });
    updateControls();
  }
  const updateFontRole = startChat(OBR, {
    startRolls() {
      rollInboxView = setupRollInboxView(OBR, document.querySelector("#roll-inbox"), executeInboxRoll, previewInboxRoll,
        () => { if (tokenControl && !combatWindow) focusTokenControls(); },
        error => { status.textContent = error.message || "Couldn’t roll."; void OBR.notification.show(status.textContent).catch(console.error); },
        updateOfferButtons);
      targeting = setupTargeting(OBR, updateMoveModeLabel);
    },
    setupSettings, combatWindow, openCombatPanel, combatOpenButton, openPanelDialog,
    setupRoomSetting, configureCombinedCombat, setupHabboScale, setupClearHistory, setupCharacterButton, connectTranscript,
  });
  let mapSelection;
  let shortcutTokenId;
  let selectionRevision = 0;
  void OBR.player.getSelection().then((selection) => {
    if (mapSelection !== undefined) return;
    mapSelection = JSON.stringify(selection ?? []);
    shortcutTokenId = selection?.length === 1 ? selection[0] : undefined;
  }).catch(console.error);

  function updateMapSelection(selection) {
    const next = JSON.stringify(selection);
    if (next === mapSelection) return;
    mapSelection = next;
    shortcutTokenId = selection.length === 1 ? selection[0] : undefined;
    const revision = ++selectionRevision;
    const mode = tokenControl ?? tokenFocusHandoff?.mode;
    if (combatWindow || !mode) return;
    // Owlbear can clear the map selection while transferring focus from the bar to chat.
    const transferringHudFocus = () => hudFocusRequest || recentHudInteraction(OBR);
    if (transferringHudFocus()) return;
    if (!selection.length) {
      tokenFocusHandoff = undefined;
      suspendTokenControl();
      return;
    }
    void OBR.scene.items.getItems(selection).then((items) => {
      if (revision !== selectionRevision || transferringHudFocus()) return;
      const handoff = tokenFocusHandoff;
      if (tokenControl !== mode && !(handoff?.mode === mode && handoff.until >= Date.now())) return;
      if (items.length !== selection.length || !items.every(isPublicToken)) {
        tokenFocusHandoff = undefined;
        suspendTokenControl();
        return;
      }
      if (avatar?.id === mode.tokenId && !mode.switching) startTokenControl();
    }).catch(() => {
      if (revision === selectionRevision && tokenControl === mode && !transferringHudFocus()) suspendTokenControl();
    });
  }

  document.addEventListener("keydown", event => {
    if (combatWindow || !shortcutTokenId || event.key?.toLowerCase() !== "g" || event.defaultPrevented ||
        event.isComposing || event.keyCode === 229 || modifierMask(event) ||
        event.target.closest?.("dialog, [popover]:popover-open") ||
        (editableTarget(event.target) && !event.target.readOnly)) return;
    event.preventDefault();
    event.stopPropagation();
    if (!event.repeat) void requestTokenAction(OBR, "set-avatar", shortcutTokenId).catch(console.error);
  }, true);

  OBR.player.onChange(({ metadata, role, selection }) => {
    updateMapSelection(selection ?? []);
    if (role !== playerRole) {
      playerRole = role;
      updateConditionOfferButtons();
    }
    updateControls();
    updateFontRole(role);
    const state = JSON.stringify([metadata[AVATAR]?.tokenId, role]);
    if (state === avatarState) return;
    avatarState = state;
    movementAccess = undefined;
    void refresh();
    void refreshAvatarPanel();
  });
  void OBR.player.getRole().then((role) => {
    if (playerRole !== undefined) return;
    playerRole = role;
    updateConditionOfferButtons();
    updateControls();
    updateFontRole(role);
    return refreshAvatarPanel();
  }).catch(console.error);
  OBR.scene.grid.onChange(() => {
    if (tokenControl) tokenControl.movementGrid = undefined;
  });
  const loadCommandTargets = () => {
    const version = ++rosterRevision;
    void OBR.scene.items.getItems().then(items => {
      if (version === rosterRevision) setCommandTargets(items);
    }).catch(console.error);
  };
  OBR.scene.onReadyChange((ready) => {
    movementAccess = undefined;
    if (ready) loadCommandTargets();
    else {
      setCommandTargets([]);
      shortcutTokenId = undefined;
      rollSceneVersion++;
      combatAvatarId = undefined;
      tokenFocusHandoff = undefined;
      suspendTokenControl();
      showPlayerStats?.();
      showPlayerActions?.();
    }
    void refresh();
    void refreshAvatarPanel();
  });
  OBR.scene.items.onChange((items) => {
    if (setCommandTargets(items)) void refreshAvatarPanel(items);
    if (!selectedAvatarId) return;
    const next = items.find((item) => item.id === selectedAvatarId) ?? null;
    const change = avatarChanges(observedToken, next);
    if (change.identity) {
      observedToken = next;
      showPlayerStats?.();
      showPlayerActions?.();
      void refresh();
    } else if (next && avatar?.id === next.id) {
      setAvatar(next);
      observedToken = next;
      if (change.slots || change.movement || change.skills) updateQuickbarToken?.(next);
      if (change.skills) skillPanel?.refresh(next);
      if (change.stats) showPlayerStats?.(next);
      if (change.actions) showPlayerActions?.(next);
    }
  });
  OBR.room.onPermissionsChange(() => {
    movementAccess = undefined;
    void refresh();
    void refreshAvatarPanel();
  });
  void OBR.scene.isReady().then(ready => { if (ready) loadCommandTargets(); }).catch(console.error);
  void refresh();
});
