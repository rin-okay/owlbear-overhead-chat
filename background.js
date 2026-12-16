import { setupDiceDuel } from "./knucklebones-window.js?v=4.8.28";
import { setupInitiativeWindow } from "./initiative-window.js?v=4.8.28";
import { setupPlannerStorage } from "./planner-storage.js?v=4.8.28";
import { recordInitiative } from "./encounter-host.js?v=4.8.28";
import { setupBattleMap } from "./battle-map.js?v=4.8.28";
import { isCharacter as battleCharacter } from "./token-profile.js?v=4.8.28";
import { buildShape as battleShape } from "./obr.js";
import { normalizeChatWindowSize } from "./chat-window-size.js?v=4.8.28";
import { setupTokenLibrarySync } from "./token-library.js?v=4.8.28";
import { canRollOffer, CANCEL_ROLL_OFFER, ROLL_OFFER, conditionOfferDetails, isOfferTarget, offerLabel, validOfferedRoll } from "./roll-offers.js?v=4.8.28";
import { resetGenericActionWindows, setupActionPanelPlacement } from "./generic-window.js?v=4.8.28";
import { setupTokenMenu } from "./token-menu.js?v=4.8.28";
import { rollBubbleText, combatRollAction, rollNotationLabel, savingThrowBubbleText } from "./roll-presentation.js?v=4.8.28";
import { createGameplayRelay, setupGameplayRelay } from "./gameplay-relay.js?v=4.8.28";
import { setupGameplayHosting } from "./gameplay.js?v=4.8.28";
import { setupFallbackAudio } from "./gameplay-audio.js?v=4.8.28";
import { setupCloudBackup } from "./cloud-backup.js?v=4.8.28";
import { CONDITION_MODES, conditionChatChanges } from "./conditions.js?v=4.8.28";
import { setupConcentration } from "./concentration.js?v=4.8.28";
import { checkNotation, savingThrowNotation } from "./saving-throws.js?v=4.8.28";
import { registerRoomTools } from "./room-tools.js?v=4.8.28";
import { setupConditionVisuals } from "./condition-visuals.js?v=4.8.28";
import { setupGMActions } from "./gm-actions.js?v=4.8.28";
import { setupHosting } from "./hosting.js?v=4.8.28";
import { observeRoomActivity } from "./room-activity.js?v=4.8.28";
import { setupCharacterPlacement } from "./player-characters.js?v=4.8.28";
import { setupPlayerProfiles } from "./player-profiles.js?v=4.8.28";
import { openAssignment } from "./assignment-window.js?v=4.8.28";
import OBR, { buildImage, buildLabel, buildPath, buildShape, Command } from "./obr.js";
import {
  ABOVE_FOG, AVATAR, GM_AVATAR, HABBO_MODE, HABBO_SCALE, SPEECH, BUBBLE_MS, GENERAL_CHAT_ROOM,
  canSpeak, isChatRoom, isPublicToken, normalizeHabboScale, parseSpeech, roomToggle,
} from "./rules.js?v=4.8.28";

import { BUBBLE_LINE_HEIGHT, drawBubble, drawFloatingBubble, fonts, normalizeAppearance, prepareBubbleFont } from "./appearance.js?v=4.8.28";
import { canvasPaths } from "./bubble-paths.js?v=4.8.28";
import { FLOAT_LINE, placeFloatingBubbles } from "./floating-layout.js?v=4.8.28";
import { ABILITIES, checkLabel, isCheck } from "./stats.js?v=4.8.28";
import { openSessionChannel, saveAvatar } from "./session.js?v=4.8.28";
import { chatParts, concentrationBatchSize, isRollCommand, rollSpans } from "./dice.js?v=4.8.28";
import { queueDiscord } from "./discord.js?v=4.8.28";
import { parseTray } from "./dice-replay.js?v=4.8.28";
import { queueDicePopup, resetDicePopups } from "./dice-popup.js?v=4.8.28";
import { setupSkillHost } from "./skill-host.js?v=4.8.28";
import { setupProjectilePlayback } from "./projectile-playback.js?v=4.8.28";
import { setupHotbar } from "./hotbar.js?v=4.8.28";
import { resetCombatLogPopover, setupCombatLog } from "./combat-log.js?v=4.8.28";
import { SKILL_CHANGED, skillConnections, skillGrantLabel } from "./skills.js?v=4.8.28";
import { EMOTE, floatEmote, parseEmote } from "./emotes.js?v=4.8.28";
import { setupHeartProjectiles } from "./heart-spells.js?v=4.8.28";
import { setupHitMarkers } from "./hit-markers.js?v=4.8.28";
import { syncKeyboardLayout } from "./key-bindings.js?v=4.8.28";
import { listenForMoveAfterClose, requestChatShortcut } from "./chat-shortcut.js?v=4.8.28";
import { canSaveChat, chatClearRevision, readSavedChat, SAVED_CHAT_LIMIT, setupChatRecovery, writeSavedChat } from "./chat-recovery.js?v=4.8.28";
import { setupCameraFollow } from "./avatar-viewport.js?v=4.8.28";
import { hiddenRollText, MONSTER_ROLL, readDiceSizes, validRollTotal } from "./monster-rolls.js?v=4.8.28";

const HISTORY_LIMIT = 1000;
const HISTORY_PAGE_SIZE = 100;
const ROLL_TIMEOUT_MS = 70_000;
const transcript = new Map();
let clearRevision = null;
let chatClearedAt = -Infinity;
let savedChatReady = false;
const visibleChatEntry = entry => entry.receivedAt > chatClearedAt;

function* visibleTranscript() {
  for (const entry of transcript.values()) if (visibleChatEntry(entry)) yield entry;
}

let savedChatTail = [];
function saveChatHistory(entry) {
  if (!savedChatReady || role !== "GM") return;
  if (entry) {
    if (!canSaveChat(entry)) return;
    savedChatTail = savedChatTail.filter(previous => previous.id !== entry.id);
    savedChatTail.push(entry);
    savedChatTail.sort((a, b) => a.sequence - b.sequence);
  } else {
    savedChatTail = [...visibleTranscript()].filter(canSaveChat);
  }
  savedChatTail = savedChatTail.slice(-SAVED_CHAT_LIMIT);
  writeSavedChat(OBR, clearRevision, savedChatTail);
}

function restoreChatHistory() {
  if (savedChatReady || !roomMetadata || role !== "GM") return;
  savedChatReady = true;
  mergeRecoveredEntries(readSavedChat(OBR, clearRevision));
  saveChatHistory();
}

function syncChatClear(metadata, initial = false) {
  const revision = chatClearRevision(metadata);
  if (!revision || revision === clearRevision) return;
  clearRevision = revision;
  if (initial) return;
  chatClearedAt = Date.now();
  // Keep pending rolls until combat has consumed their results.
  for (const [id, entry] of transcript) if (!entry.rolling) transcript.delete(id);
  syncRollOffers();
  saveChatHistory();
  transcriptChannel?.postMessage({ type: "chat-cleared" });
}

const rollingEntries = new Map();
const settledRolls = new Map();
const rollBarriers = new Map();
const animatingRolls = new Set();

function releaseRollBarrier(id) {
  rollBarriers.get(id)?.release();
  rollBarriers.delete(id);
}

function startRollBarrier(id) {
  let release;
  const promise = new Promise(resolve => { release = resolve; });
  rollBarriers.set(id, { promise, release });
}

async function waitForRollReveal(id) {
  await pendingSpeech;
  await rollBarriers.get(id)?.promise;
}
let sequence = 0;
let transcriptChannel;

const active = new Map();
const queuedBubbles = new Map();
let floating = [];
let floatingTimer;
let pendingBubbles = Promise.resolve();
let pendingSpeech = Promise.resolve();
let sceneVersion = 0;
let sceneReady;
let sceneItems;
let permissions;
let role;
let party;
let roomMetadata;
let connectionId;
let initialState;
let combatLog;

async function removeBubble(tokenId, bubble) {
  if (active.get(tokenId) !== bubble) return;

  clearTimeout(bubble.timer);
  active.delete(tokenId);
  await OBR.scene.local.deleteItems(bubble.ids);
}

function report(error) {
  console.error("Overhead Chat background", error);
}

function queueScene(task) {
  const version = sceneVersion;
  pendingBubbles = pendingBubbles.then(() => {
    if (version === sceneVersion) return task(version);
  }).catch(report);
}

function scheduleFloatingStep() {
  if (!floating.length || floatingTimer !== undefined) return;
  floatingTimer = setTimeout(() => {
    floatingTimer = undefined;
    queueScene(async (version) => {
      try {
        await updateFloating(placeFloatingBubbles(floating, FLOAT_LINE), version);
      } finally {
        if (version === sceneVersion) scheduleFloatingStep();
      }
    });
  }, 720);
}

async function updateFloating(next, version) {
  const targets = new Map(next.map((bubble) => [bubble.id, bubble]));
  const removed = floating.filter(({ id }) => !targets.has(id)).flatMap(({ ids }) => ids);
  const moved = new Map();
  for (const { id, ids, y } of floating) {
    const newY = targets.get(id)?.y;
    if (newY === undefined || newY === y) continue;
    for (const itemId of ids) moved.set(itemId, newY);
  }
  if (removed.length) await OBR.scene.local.deleteItems(removed);
  if (version !== sceneVersion) return;
  if (moved.size) {
    await OBR.scene.local.updateItems([...moved.keys()], (items) => {
      for (const item of items) item.position.y = moved.get(item.id);
    });
  }
  if (version === sceneVersion) floating = next;
}

async function showFloating(text, appearance, tokenId, position, layer, version, current) {
  const scale = normalizeHabboScale(roomMetadata?.[HABBO_SCALE]);
  const drawing = drawFloatingBubble(text, appearance);
  const ids = await addBubbleDrawing(drawing, appearance, position, layer, undefined, scale, current);
  if (!ids.length) return;
  const bubble = {
    id: ids[0], ids, tokenId, scale, width: drawing.width * scale, height: drawing.height * scale,
    x: position.x, y: position.y, originY: position.y,
  };
  const placed = placeFloatingBubbles([bubble, ...floating]);
  try {
    await updateFloating(placed.slice(1), version);
  } catch (error) {
    if (await OBR.scene.isReady()) await OBR.scene.local.deleteItems(ids);
    throw error;
  }
  if (!current()) {
    if (await OBR.scene.isReady()) await OBR.scene.local.deleteItems(ids);
    return;
  }
  floating.unshift(bubble);
  scheduleFloatingStep();
}

async function addBubbleDrawing(drawing, appearance, position, layer, tokenId, scale, current) {
  const attach = (builder) => {
    builder.position(position).layer(layer).locked(true);
    if (tokenId) builder.attachedTo(tokenId);
    const item = builder.build();
    item.disableHit = true;
    if (tokenId) item.disableAttachmentBehavior = ["COPY", "ROTATION", "SCALE", "LOCKED"];
    return item;
  };
  const colors = drawing.colors ?? [appearance.border, appearance.fill, appearance.color];
  try {
    const paths = canvasPaths(drawing.canvas, colors, Command).map(({ color, commands }) =>
      attach(buildPath().commands(commands).fillColor(color).strokeOpacity(0).scale({ x: scale, y: scale })));
    if (paths.length) {
      await OBR.scene.local.addItems(paths);
      return paths.map(({ id }) => id);
    }
  } catch (error) {
    console.warn("Overhead Chat could not draw the bubble paths", error);
  }
  if (!current()) return [];
  const labelScale = tokenId ? 1 : scale;
  const font = fonts[appearance.font];
  const nativeLabel = (borderWidth = 0) => buildLabel()
    .plainText(drawing.lines.join("\n")).width(tokenId ? drawing.width + borderWidth : "AUTO")
    .fontFamily(font.nativeFace ?? font.face)
    .fontSize(appearance.size * labelScale)
    .lineHeight(BUBBLE_LINE_HEIGHT).textAlign("CENTER").pointerDirection("DOWN");
  const labels = [
    attach(nativeLabel(4).padding(10 * labelScale).fillColor(colors[0]).backgroundColor(colors[0])
      .cornerRadius(tokenId ? 10 : 2).pointerWidth(16 * labelScale).pointerHeight(7 * labelScale)),
    attach(nativeLabel().padding(8 * labelScale).fillColor(colors.at(-1)).backgroundColor(colors[1])
      .cornerRadius(tokenId ? 8 : 0).pointerWidth(12 * labelScale).pointerHeight(9 * labelScale)),
  ];
  labels.forEach((item, index) => {
    item.zIndex = index;
    item.disableAutoZIndex = true;
  });
  await OBR.scene.local.addItems(labels);
  return labels.map(({ id }) => id);
}

function storeEntry(entry, type) {
  if (!visibleChatEntry(entry) && !entry.rolling) {
    transcript.delete(entry.id);
    if (entry.rollPhase === "resolved") transcriptChannel?.postMessage({ type: "roll-cleared", entry });
    return;
  }
  transcript.set(entry.id, entry);
  if (transcript.size > HISTORY_LIMIT) {
    const oldest = transcript.keys().next().value;
    clearTimeout(rollingEntries.get(oldest));
    rollingEntries.delete(oldest);
    releaseRollBarrier(oldest);
    const removed = transcript.get(oldest);
    transcript.delete(oldest);
    if (removed?.rollOffer) syncRollOffers();
  }
  if (!entry.rolling && visibleChatEntry(entry)) saveChatHistory(entry);
  if (visibleChatEntry(entry)) transcriptChannel?.postMessage({
    type, entry, oldestSequence: transcript.values().next().value.sequence,
  });
}

function syncRollOffers() {
  const offers = [...transcript.values()].map(entry => entry.rollOffer).filter(canRollOffer);
  combatLog?.updateOffers([...offers.filter(offer => offer.status).slice(-30),
    ...offers.filter(offer => !offer.status).slice(-30)]);
}

const conditionOfferIds = new Set();
function resolveConditionOffer(offer, items, token = items?.find(item => item.id === offer.tokenId)) {
  if (!isPublicToken(token) && !(offer.privateOffer && role === "GM" && battleCharacter(token))) return;
  return conditionOfferDetails(offer.effect, token, items?.find(item => item.id === offer.effect.casterId), offer.kind, offer.key);
}

function updateConditionOffers(items) {
  let changed = false;
  for (const id of conditionOfferIds) {
    const entry = transcript.get(id);
    if (!entry || entry.rollOffer.status === "expired") {
      conditionOfferIds.delete(id);
      continue;
    }
    const { rollOffer } = entry;
    const live = resolveConditionOffer(rollOffer, items);
    if (!live) {
      conditionOfferIds.delete(id);
      if (!rollOffer.status) endRollOffer(id, { status: "expired" });
      else if (!rollOffer.closed) {
        storeEntry({ ...entry, rollOffer: { ...rollOffer, closed: true } }, "replace");
        changed = true;
      }
    } else if (live.purpose === "entangle-save" && (rollOffer.closed || live.applied !== rollOffer.effect.applied)) {
      storeEntry({ ...entry, rollOffer: { ...rollOffer, effect: live, closed: false } }, "replace");
      changed = true;
    }
  }
  if (changed) syncRollOffers();
}

function recoverEntangleOffers(entries) {
  if (!sceneReady || !sceneItems) return;
  for (const entry of entries) {
    if (entry.rollOffer?.effect?.purpose === "entangle-save" && entry.rollOffer.status !== "expired") {
      conditionOfferIds.add(entry.id);
    }
  }
  updateConditionOffers(sceneItems);
  syncRollOffers();
}

async function acceptRollOffer(event, version, receivedAt) {
  await initialState;
  const sender = event.connectionId === connectionId ? { id: OBR.player.id, role } : party?.get(event.connectionId);
  const { requestId, tokenId, kind, key } = event.data ?? {};
  if (version !== sceneVersion || !sceneReady || sender?.role !== "GM" ||
      typeof requestId !== "string" || !/^[a-f0-9-]{36}$/i.test(requestId) ||
      typeof tokenId !== "string" || !tokenId || tokenId.length > 128 || !validOfferedRoll(kind, key)) return;
  const supplied = event.data.effect;
  const privateOffer = event.data.privateOffer === true && (key === "initiative" || Boolean(supplied));
  const found = await OBR.scene.items.getItems(typeof supplied?.casterId === "string" ? [tokenId, supplied.casterId] : [tokenId]);
  const token = found.find(item => item.id === tokenId);
  const effect = supplied && resolveConditionOffer({ effect: supplied, tokenId, kind, key, privateOffer }, found, token);
  const id = "offer:" + requestId;
  if (version !== sceneVersion || transcript.has(id) || supplied && !effect || (privateOffer
    ? role !== "GM" || event.connectionId !== connectionId || !battleCharacter(token)
    : !effect && !isOfferTarget(token))) return;
  if (key === "initiative") {
    for (const old of transcript.values()) if (old.rollOffer?.tokenId === tokenId && old.rollOffer.key === key && !old.rollOffer.status)
      endRollOffer(old.id,{status:"expired"});
  }
  const label = offerLabel(kind, key);
  const name = token.name || "Character";
  const text = effect?.purpose === "entangle-escape" ? `${name} is restrained!`
    : effect?.purpose === "entangle-save" ? `${name} must roll a ${label} against Entangle.`
    : effect ? `${name} must roll a ${label} against ${effect.name}.`
    : name + " must roll " + (/^[aeiou]/i.test(label) ? "an " : "a ") + label + ".";
  if (effect) {
    if (effect.purpose === "entangle-escape") for (const previous of conditionOfferIds) {
      const offer = transcript.get(previous)?.rollOffer;
      if (offer?.effect?.instance === effect.instance && offer.effect.purpose === effect.purpose) {
        endRollOffer(previous, { status: "expired" });
      }
    }
    conditionOfferIds.add(id);
  }
  storeEntry({ id, text, parts: [text], sequence: ++sequence, receivedAt, roomId: GENERAL_CHAT_ROOM,
    senderId: sender.id, name: "GM", privateRoll:privateOffer,
    rollOffer: { id, tokenId, kind, key, privateOffer, name, ...(effect ? { effect } : {}) } }, "line");
  syncRollOffers();
}

function endRollOffer(id, result) {
  const entry = transcript.get(id);
  if (!entry?.rollOffer || entry.rollOffer.status && !(result.status === "rolled" && canRollOffer(entry.rollOffer))) return;
  storeEntry({ ...entry, rollOffer: { ...entry.rollOffer, ...result } }, "replace");
  syncRollOffers();
}

function publishHistory({ requestId, roomId = GENERAL_CHAT_ROOM, before = Infinity }) {
  if (!isChatRoom(roomId)) return;
  const entries = [];
  for (const entry of transcript.values()) {
    if (entry.sequence >= before) break;
    if (entry.roomId === roomId && visibleChatEntry(entry)) entries.push(entry);
  }
  transcriptChannel.postMessage({
    type: "history", requestId, entries: entries.slice(-HISTORY_PAGE_SIZE),
    hasOlder: entries.length > HISTORY_PAGE_SIZE,
  });
}

function mergeRecoveredEntries(entries) {
  let changed = false;
  for (let entry of entries) {
    if (!visibleChatEntry(entry)) continue;
    if (entry.rollOffer && !entry.rollOffer.status && entry.rollOffer.effect?.purpose !== "entangle-save") {
      entry = { ...entry, rollOffer: { ...entry.rollOffer, status: "expired" } };
    }
    const previous = transcript.get(entry.id);
    if (animatingRolls.has(entry.id) || previous && !previous.rolling) continue;
    clearTimeout(rollingEntries.get(entry.id));
    rollingEntries.delete(entry.id);
    releaseRollBarrier(entry.id);
    transcript.set(entry.id, previous ? { ...entry, receivedAt: previous.receivedAt } : entry);
    if (entry.rollPhase) settledRolls.set(entry.id, Date.now() + ROLL_TIMEOUT_MS);
    changed = true;
  }
  if (!changed) return;

  const ordered = [...transcript.values()].sort((a, b) => a.receivedAt - b.receivedAt).slice(-HISTORY_LIMIT);
  transcript.clear();
  for (const entry of ordered) {
    // Keep the stored object so an existing pending-roll timer can still recognize it.
    entry.sequence = ++sequence;
    transcript.set(entry.id, entry);
  }
  for (const [id, timer] of rollingEntries) {
    if (transcript.has(id)) continue;
    clearTimeout(timer);
    rollingEntries.delete(id);
  }
  while (settledRolls.size > HISTORY_LIMIT) settledRolls.delete(settledRolls.keys().next().value);
  recoverEntangleOffers(ordered);
  saveChatHistory();
  transcriptChannel?.postMessage({ type: "resync" });
}

async function acceptSpeech(event, speech, version, receivedAt, masked = false) {
  await initialState;
  if (version !== sceneVersion) return;
  const sender = event.connectionId === connectionId
    ? { id: OBR.player.id, role }
    : party?.get(event.connectionId);
  if (speech.gmSpeech) {
    if (sender?.role !== "GM" || masked || event.data.rollPhase || event.data.privateRoll) return;
    const messageId = event.data.messageId;
    if (typeof messageId !== "string" || !/^[a-f0-9-]{36}$/i.test(messageId)) return;
    const id = `${event.connectionId}:message:${messageId}`;
    if (transcript.has(id)) return;
    const appearance = normalizeAppearance(event.data.appearance, "GM");
    const entry = {
      id, senderId: sender.id, name: "GM", text: speech.text, parts: [speech.text],
      roomId: speech.roomId, receivedAt, sequence: ++sequence, own: event.connectionId === connectionId,
    };
    storeEntry(entry, "line");
    if (!visibleChatEntry(entry)) return;
    queueDiscord(entry, role, message => transcriptChannel?.postMessage({ type: "discord-status", message }));
    const bubbleToken = roomMetadata?.[GM_AVATAR];
    if (sceneReady && typeof bubbleToken === "string" &&
        sceneItems?.some(item => item.id === bubbleToken && isPublicToken(item))) {
      queueBubble({ tokenId: bubbleToken, text: speech.text, appearance, itemsAtValidation: sceneItems });
    }
    return;
  }
  if (!sceneReady) return;

  const itemsBeforeLookup = sceneItems;
  const [fetchedToken] = await OBR.scene.items.getItems([speech.tokenId]);
  const token = sceneItems === itemsBeforeLookup ? fetchedToken : sceneItems?.find((item) => item.id === speech.tokenId);
  const requestedPrivateOffer = typeof event.data.offerId === "string" && transcript.get(event.data.offerId)?.rollOffer;
  const hiddenInitiative = !token?.visible && battleCharacter(token) && sender?.role === "GM" &&
    event.connectionId === connectionId && event.data.privateRoll && (event.data.abilityCheck === "initiative" ||
      requestedPrivateOffer?.privateOffer && requestedPrivateOffer.tokenId === token.id);
  if (version !== sceneVersion || !hiddenInitiative && !canSpeak(sender, token, permissions ?? [])) return;
  if (masked) return acceptHiddenRoll(event, speech, sender, token, version, receivedAt);
  const privateRoll = event.data.privateRoll === true;
  if (privateRoll && (sender.role !== "GM" || event.connectionId !== connectionId)) return;

  const { tokenId, roomId } = speech;
  const phase = event.data.rollPhase;
  const rollId = event.data.rollId;
  if (phase && (typeof rollId !== "string" || !/^[a-f0-9-]{36}$/i.test(rollId) ||
      !["pending", "resolved", "failed"].includes(phase) || !rollSpans(speech.text).length)) return;
  const messageId = typeof event.data.messageId === "string" && /^[a-f0-9-]{36}$/i.test(event.data.messageId)
    ? event.data.messageId : undefined;
  const id = phase ? `${event.connectionId}:${rollId}`
    : messageId ? `${event.connectionId}:message:${messageId}` : `message:${sequence + 1}`;
  if (!phase && transcript.has(id)) return;
  const previousRoll = phase ? transcript.get(id) : undefined;
  while (settledRolls.size && settledRolls.values().next().value <= receivedAt) {
    settledRolls.delete(settledRolls.keys().next().value);
  }
  if (settledRolls.has(id) || animatingRolls.has(id) || (previousRoll &&
      (phase === "pending" || previousRoll.rollPhase !== "pending" ||
       previousRoll.tokenId !== tokenId || previousRoll.roomId !== roomId))) return;
  const combatRoll = phase === "pending" ? event.data.combatRoll : previousRoll?.combatRoll;
  const count = concentrationBatchSize(combatRoll);
  const parts = chatParts(speech.text, event.data.rolls, combatRoll?.kind === "damage" && combatRoll.mode === "critical", count);
  const saveAbility = previousRoll?.saveAbility ?? (phase === "pending" && Object.hasOwn(ABILITIES, event.data.saveAbility)
    ? event.data.saveAbility : undefined);
  const abilityCheck = previousRoll?.abilityCheck ?? (phase === "pending" && isCheck(event.data.abilityCheck)
    ? event.data.abilityCheck : undefined);
  const requestedOfferId = phase === "pending" ? event.data.offerId : previousRoll?.offerId;
  const offer = typeof requestedOfferId === "string" && transcript.get(requestedOfferId)?.rollOffer;
  const saveMode = phase === "pending" ? event.data.saveMode : previousRoll?.saveMode;
  let offerId;
  if (canRollOffer(offer) && offer.tokenId === tokenId && (offer.effect ? resolveConditionOffer(offer, sceneItems, token)
    : isOfferTarget(token) || offer.privateOffer && sender.role === "GM")) {
    const mode = event.data.offerMode;
    const matches = offer.kind === "save" ? saveAbility === offer.key : abilityCheck === offer.key;
    if (matches && phase === "pending" && !combatRoll && roomId === GENERAL_CHAT_ROOM && CONDITION_MODES.includes(mode)) {
      const expected = offer.kind === "save" ? savingThrowNotation(token, offer.key, mode) : checkNotation(token, offer.key, mode);
      if (speech.text === "/r " + expected) offerId = requestedOfferId;
    } else if (matches && previousRoll?.offerId) offerId = previousRoll.offerId;
  }
  const standaloneSave = phase === "pending" ? event.data.standaloneSave === true && !combatRoll : previousRoll?.standaloneSave;
  const saveNotation = previousRoll?.saveNotation ?? (phase === "pending" &&
    (combatRoll?.kind === "save" || combatRoll?.kind === "concentration" || standaloneSave) &&
    saveAbility && CONDITION_MODES.includes(saveMode) ? savingThrowNotation(token, saveAbility, saveMode) : undefined);
  const combatAction = combatRollAction(combatRoll);
  const text = parts.map(part => typeof part === "string" ? part
    : `${combatAction ? "rolled " : ""}${rollNotationLabel(part.notation, combatAction)}: ${part.total}`).join("");
  const appearance = normalizeAppearance(event.data.appearance, sender.role ?? null);
  const entry = {
    name: appearance.name || token.name || "Character",
    text,
    parts,
    id,
    senderId: (phase || messageId) ? sender.id : undefined,
    tokenId,
    roomId,
    rollPhase: phase,
    sequence: previousRoll?.sequence ?? ++sequence,
    rolling: phase === "pending",
    saveAbility,
    abilityCheck,
    combatRoll,
    combatAction,
    saveNotation,
    saveMode,
    standaloneSave,
    offerId,
    privateRoll,
    hiddenInitiative,
    rollError: phase === "failed" ? String(event.data.rollError || "Roll failed.").slice(0, 200) : undefined,
    standaloneRoll: isRollCommand(speech.text) && typeof parts[0] === "object",
    receivedAt: previousRoll?.receivedAt ?? receivedAt,
    own: event.connectionId === connectionId,
  };
  const reveal = async () => {
    if (version !== sceneVersion || !sceneReady) return;
    clearTimeout(rollingEntries.get(id));
    rollingEntries.delete(id);
    storeEntry(entry, previousRoll ? "replace" : "line");
    if (entry.rolling) {
      if (combatRoll) {
        startRollBarrier(id);
      }
      const timer = setTimeout(() => {
        rollingEntries.delete(id);
        releaseRollBarrier(id);
        if (transcript.get(id) !== entry) return;
        const expired = { ...entry, rolling: false, rollError: "The roll timed out." };
        storeEntry(expired, "replace");
      }, ROLL_TIMEOUT_MS);
      rollingEntries.set(id, timer);
    } else if (phase) {
      releaseRollBarrier(id);
      settledRolls.set(id, receivedAt + ROLL_TIMEOUT_MS);
      if (settledRolls.size > HISTORY_LIMIT) settledRolls.delete(settledRolls.keys().next().value);
    }
    if (offerId && phase === "resolved" && Number.isFinite(parts[0]?.total)) {
      endRollOffer(offer.id, { status: "rolled", total: parts[0].total });
    }
    if (abilityCheck === "initiative" && phase === "resolved" && Number.isSafeInteger(parts[0]?.total)) {
      if (role === "GM")
        void recordInitiative(OBR, token, parts[0].total, () => version === sceneVersion && sceneReady, entry.receivedAt).catch(report);
      for (const other of transcript.values()) if (other.rollOffer?.key === "initiative" && other.rollOffer.tokenId === tokenId && !other.rollOffer.status)
        endRollOffer(other.id,{status:"rolled",total:parts[0].total});
    }
    if (standaloneSave && phase === "resolved") {
      combatLog?.recordSave({ id, token, ability: saveAbility, expectedNotation: saveNotation, roll: parts[0] });
    }
    if (combatRoll) {
      await combatLog?.acceptRoll({
        id: combatRoll.id, kind: combatRoll.kind, mode: combatRoll.mode, concentrationIndex: combatRoll.concentrationIndex,
        concentrationCount: combatRoll.concentrationCount, appearance, token, tokenId,
        notation: rollSpans(speech.text)[0]?.notation,
        roll: parts[0], ...(count > 1 ? { rolls: parts.filter(part => typeof part === "object") } : {}),
        phase, chatId: id, saveAbility, expectedNotation: saveNotation, sender: event.connectionId, privateRoll,
      }).catch(report);
      if (version !== sceneVersion) return;
    }
    if (hiddenInitiative || entry.rolling || entry.rollError || !visibleChatEntry(entry)) return;
    const discordStatus = (message) => transcriptChannel?.postMessage({ type: "discord-status", message });
    const totals = saveAbility || privateRoll ? parts.filter(part => typeof part === "object").map(part => part.total) : [];
    if (role === "PLAYER") relayPublicChat(entry, discordStatus);
    else queueDiscord(privateRoll ? publicChatResult(entry, totals) : entry, role, discordStatus);
    const bubbleText = savingThrowBubbleText(saveAbility, totals) ??
      rollBubbleText(parts[0], { check: abilityCheck, combatRoll }) ?? text;
    queueBubble({ tokenId, text: bubbleText, appearance, itemsAtValidation: sceneItems });
  };
  const tray = phase === "resolved" && parts.some(part => typeof part === "object") && parseTray(event.data.tray);
  if (!tray) return reveal();

  clearTimeout(rollingEntries.get(id));
  rollingEntries.delete(id);
  animatingRolls.add(id);
  void queueDicePopup(entry, tray, appearance).then(() => {
    if (version !== sceneVersion) return;
    pendingSpeech = pendingSpeech.then(async () => {
      animatingRolls.delete(id);
      await reveal();
    }).catch(report);
  }).catch(report);
}

function publicChatResult({ id, name, tokenId, senderId, roomId, receivedAt, sequence, own, saveAbility, abilityCheck }, totals) {
  const text = Object.hasOwn(ABILITIES, saveAbility) ? "Rolled a " + ABILITIES[saveAbility] + " save: " + totals.join(" · ")
    : abilityCheck ? "Rolled " + checkLabel(abilityCheck) + ": " + totals.join(" · ") : hiddenRollText(totals);
  return { id, name, tokenId, senderId, roomId, receivedAt, sequence, own, saveAbility, abilityCheck, text, parts: [text], rollPhase: "resolved" };
}

function acceptHiddenRoll(event, speech, sender, token, version, receivedAt) {
  const { totals, rollId, saveAbility, saveCastId, standaloneSave, concentration, offerId,
    concentrationIndex, concentrationCount, abilityCheck } = event.data;
  const id = `${event.connectionId}:${rollId}`;
  if (transcript.has(id) || animatingRolls.has(id) || settledRolls.has(id)) return;
  if (role==="GM" && abilityCheck==="initiative" && Number.isSafeInteger(totals[0]))
    void recordInitiative(OBR,token,totals[0],()=>version===sceneVersion && sceneReady,receivedAt).catch(report);
  const appearance = normalizeAppearance(event.data.appearance, sender.role ?? null);
  const ability = Object.hasOwn(ABILITIES, saveAbility) ? saveAbility : undefined;
  const entry = publicChatResult({
    id, name: appearance.name || token.name || "Character", tokenId: token.id, senderId: sender.id,
    roomId: speech.roomId, receivedAt, sequence: ++sequence, own: event.connectionId === connectionId, saveAbility: ability,
    abilityCheck: isCheck(abilityCheck) ? abilityCheck : undefined,
  }, totals);
  animatingRolls.add(id);
  startRollBarrier(id);
  storeEntry({ ...entry, rollPhase: "pending", rolling: true }, "line");
  void queueDicePopup(entry, { hidden: true, totals, diceSizes: readDiceSizes(event.data.diceSizes) }, appearance).then(() => {
    pendingSpeech = pendingSpeech.then(() => {
      if (version !== sceneVersion || !sceneReady) return;
      animatingRolls.delete(id);
      releaseRollBarrier(id);
      storeEntry(entry, "replace");
      const offer = typeof offerId === "string" && transcript.get(offerId)?.rollOffer;
      if (offer?.effect && canRollOffer(offer) && offer.tokenId === token.id && totals.length === 1 &&
          (offer.kind === "save" ? saveAbility : abilityCheck) === offer.key && resolveConditionOffer(offer, sceneItems, token)) {
        endRollOffer(offer.id, { status: "rolled", total: totals[0] });
      }
      if (ability) {
        if (standaloneSave === true && totals.length === 1) {
          combatLog?.recordPublicSave({ id, token, ability, total: totals[0] });
        } else if (typeof saveCastId === "string") {
          combatLog?.acceptPublicSave({
            id: saveCastId, tokenId: token.id, ability, concentration: concentration === true, concentrationIndex, concentrationCount,
            ...(totals.length === 1 ? { total: totals[0] } : { totals }),
          });
        }
      }
      if (!visibleChatEntry(entry)) return;
      const bubbleText = savingThrowBubbleText(ability, totals) ?? entry.text;
      queueBubble({ tokenId: token.id, text: bubbleText, appearance, itemsAtValidation: sceneItems });
      const discordStatus = (message) => transcriptChannel?.postMessage({ type: "discord-status", message });
      if (role === "PLAYER") relayPublicChat(entry, discordStatus);
      else queueDiscord(entry, role, discordStatus);
    }).catch(report);
  }).catch(report);
}

function queueBubble(message) {
  if (roomMetadata?.[HABBO_MODE] === true) {
    queueScene((version) => showBubble(message, version, true));
    return;
  }
  const { tokenId } = message;
  const alreadyQueued = queuedBubbles.has(tokenId);
  queuedBubbles.set(tokenId, message);
  if (alreadyQueued) return;
  queueScene((version) => {
    const latest = queuedBubbles.get(tokenId);
    queuedBubbles.delete(tokenId);
    return showBubble(latest, version, false);
  });
}

async function showBubble({ tokenId, text, appearance, itemsAtValidation }, version, floatingMode) {
  const current = () => version === sceneVersion &&
    floatingMode === (roomMetadata?.[HABBO_MODE] === true) &&
    (floatingMode || !queuedBubbles.has(tokenId)) &&
    (sceneItems === itemsAtValidation || sceneItems?.some((item) => item.id === tokenId && isPublicToken(item)));
  if (!current()) return;
  const [bounds] = await Promise.all([
    OBR.scene.items.getItemBounds([tokenId]), prepareBubbleFont(appearance),
  ]);
  const layer = roomToggle(roomMetadata, ABOVE_FOG) ? "CONTROL" : "TEXT";
  if (!current() || !Number.isFinite(bounds?.min?.y) ||
      !Number.isFinite(bounds?.max?.y) ||
      !Number.isFinite(bounds?.center?.x)) return;

  const gap = Math.min(16, Math.max(4, (bounds.max.y - bounds.min.y) * 0.07));
  const position = { x: bounds.center.x, y: bounds.min.y - gap };
  if (floatingMode) {
    if (active.size) await Promise.all([...active].map(([id, bubble]) => removeBubble(id, bubble)));
    if (current()) await showFloating(text, appearance, tokenId, position, layer, version, current);
    return;
  }
  if (floating.length) await updateFloating([], version);
  const previous = active.get(tokenId);
  if (previous) await removeBubble(tokenId, previous);
  if (!current()) return;

  const zoom = await OBR.viewport.getScale().catch(() => 1);
  if (!current()) return;
  const scale = Number.isFinite(zoom) && zoom > 0 ? 1 / zoom : 1;
  const ids = await addBubbleDrawing(drawBubble(text, appearance), appearance, position, layer, tokenId, scale, current);
  if (!ids.length) return;
  if (!current()) {
    if (await OBR.scene.isReady()) await OBR.scene.local.deleteItems(ids);
    return;
  }

  const bubble = { ids, timer: null };
  active.set(tokenId, bubble);
  bubble.timer = setTimeout(() => {
    removeBubble(tokenId, bubble).catch(report);
  }, BUBBLE_MS);
}

function queueSpeech(event) {
  const speech = parseSpeech(event.data);
  if (!speech) return;
  const receivedAt = Date.now();
  const version = sceneVersion;

  // Validate messages in receive order so the transcript reads in order.
  pendingSpeech = pendingSpeech.then(() => acceptSpeech(event, speech, version, receivedAt)).catch(report);
}

function queueHiddenRoll(event) {
  const { tokenId, roomId, rollId, totals } = event.data ?? {};
  if (typeof rollId !== "string" || !/^[a-f0-9-]{36}$/i.test(rollId) || !isChatRoom(roomId) ||
      !Array.isArray(totals) || !totals.length || totals.length > 20 || !totals.every(validRollTotal)) return;
  const speech = parseSpeech({ tokenId, roomId, text: hiddenRollText(totals) });
  if (!speech) return;
  const version = sceneVersion;
  const receivedAt = Date.now();
  pendingSpeech = pendingSpeech.then(() => acceptSpeech(event, speech, version, receivedAt, true)).catch(report);
}

let relayPublicChat;
OBR.onReady(() => {
  const activity = observeRoomActivity(OBR);
  relayPublicChat = createGameplayRelay(OBR, activity);
  setupHosting(OBR, setupGMActions(OBR, buildImage, (...args) => combatLog.recordAdjustment(...args)), () => openAssignment(OBR, undefined, { reclaim: true }), activity);
  setupPlannerStorage(OBR, activity);
  setupCloudBackup(OBR, activity);
  setupGameplayHosting(OBR, activity);
  setupGameplayRelay(OBR, activity);
  setupFallbackAudio(OBR);
  setupPlayerProfiles(OBR, activity);
  setupCharacterPlacement(OBR, buildImage, async (tokenId) => {
    await OBR.player.setMetadata({ [AVATAR]: { tokenId } });
    saveAvatar(tokenId);
  }, activity);
  void syncKeyboardLayout(OBR);
  resetCombatLogPopover(OBR);
  resetGenericActionWindows(OBR);
  if (OBR.scene.local && OBR.contextMenu) setupBattleMap(OBR, battleShape, buildPath, Command, notice => {
    if (!transcript.has(notice.id)) storeEntry({ ...notice, sequence: ++sequence, roomId: GENERAL_CHAT_ROOM, receivedAt: Date.now(),
      senderId: "condition", parts:[notice.text], conditionNotice:true }, "line");
  });
  setupHitMarkers(OBR, buildLabel, buildPath, Command);
  setupHeartProjectiles(OBR);
  setupProjectilePlayback(OBR, buildImage);
  const cameraFollow = setupCameraFollow(OBR);
  const buildPlacementOutline = (position, width, height, stroke) => buildPath()
    .name("Panel placement").layer("POINTER").position(position).disableHit(true).locked(true)
    .strokeColor("#f1cf99").strokeWidth(stroke).fillOpacity(0)
    .commands([
      [Command.MOVE, 0, 0], [Command.LINE, width, 0], [Command.LINE, width, height],
      [Command.LINE, 0, height], [Command.LINE, 0, 0],
    ]).build();
  setupHotbar(OBR, buildPlacementOutline);
  setupActionPanelPlacement(OBR, buildPlacementOutline);
  setupInitiativeWindow(OBR, buildPlacementOutline);
  setupDiceDuel(OBR, buildPlacementOutline);
  let shortcutRevision = 0;
  async function openFromShortcut(mode) {
    const revision = ++shortcutRevision;
    await OBR.action.open();
    if (revision === shortcutRevision) requestChatShortcut(OBR, mode);
  }
  setupTokenLibrarySync(OBR, activity);
  void registerRoomTools(OBR, openFromShortcut, cameraFollow.toggle, report);
  combatLog = setupCombatLog(OBR, waitForRollReveal, (entry) => role !== "GM" &&
    queueDicePopup({ name: entry.actor }, { hidden: true, totals: [entry.damage.amount], diceSizes: readDiceSizes(entry.diceSizes) }));
  setupConditionVisuals(OBR, buildImage, buildShape);
  setupConcentration(OBR, buildImage, buildPath, Command);
  setupSkillHost(OBR, buildImage, combatLog.record);
  listenForMoveAfterClose(OBR, openFromShortcut);
  void setupTokenMenu(OBR, openFromShortcut).catch(report);
  openSessionChannel().then((channel) => {
    transcriptChannel = channel;
    channel.onmessage = ({ data }) => {
      if (data?.type === "request" && typeof data.requestId === "string") publishHistory(data);
      if (data?.type === "local-notice" && isChatRoom(data.roomId) && typeof data.text === "string" &&
          data.text.length > 0 && data.text.length <= 200) {
        storeEntry({
          id: crypto.randomUUID(), sequence: ++sequence, roomId: data.roomId,
          receivedAt: Date.now(), text: data.text, own: true, localNotice: true,
        }, "line");
      }
    };
    channel.postMessage({ type: "ready" });
  }).catch(report);
  function seedSceneItems() {
    const version = sceneVersion;
    void OBR.scene.items.getItems().then(items => {
      if (!sceneReady || version !== sceneVersion) return;
      sceneItems ??= items;
      recoverEntangleOffers(transcript.values());
    }).catch(report);
  }

  OBR.scene.onReadyChange((ready) => {
    sceneReady = ready;
    if (ready) { seedSceneItems(); return; }
    ++sceneVersion;
    conditionOfferIds.clear();
    for (const entry of transcript.values()) {
      if (entry.rollOffer && !entry.rollOffer.status) endRollOffer(entry.id, { status: "expired" });
    }
    animatingRolls.clear();
    for (const id of rollBarriers.keys()) releaseRollBarrier(id);
    resetDicePopups();
    for (const bubble of active.values()) clearTimeout(bubble.timer);
    active.clear();
    clearTimeout(floatingTimer);
    floatingTimer = undefined;
    floating = [];
    sceneItems = undefined;
    queuedBubbles.clear();
    pendingSpeech = Promise.resolve();
    pendingBubbles = Promise.resolve();
  });

  OBR.scene.items.onChange((items) => {
    if (!sceneReady) return;
    const previous = sceneItems;
    sceneItems = items;
    updateConditionOffers(items);
    for (const notice of conditionChatChanges(previous, items)) {
      if (transcript.has(notice.id)) continue;
      storeEntry({ ...notice, sequence: ++sequence, roomId: GENERAL_CHAT_ROOM, receivedAt: Date.now(),
        senderId: "condition", parts: [notice.text], conditionNotice: true }, "line");
    }
    if (!active.size && !floating.length) return;
    const publicTokens = new Set(items.filter(isPublicToken).map((item) => item.id));
    for (const [tokenId, bubble] of active) {
      if (!publicTokens.has(tokenId)) removeBubble(tokenId, bubble).catch(report);
    }
    if (floating.some(({ tokenId }) => !publicTokens.has(tokenId))) {
      queueScene((version) => updateFloating(floating.filter(({ tokenId }) => publicTokens.has(tokenId)), version));
    }
  });

  OBR.player.onChange((player) => {
    if (role === player.role) return;
    role = player.role;
    if (role !== "GM") savedChatReady = false;
    else if (initialState) void initialState.then(restoreChatHistory);
  });
  OBR.party.onChange((players) => {
    party = new Map(players.map((player) => [player.connectionId, player]));
  });
  OBR.room.onPermissionsChange((value) => { permissions = value; });
  OBR.room.onMetadataChange((metadata) => {
    syncChatClear(metadata, !roomMetadata);
    const wasFloating = roomMetadata?.[HABBO_MODE] === true;
    roomMetadata = metadata;
    if (initialState) void initialState.then(restoreChatHistory);
    const floatingMode = metadata[HABBO_MODE] === true;
    if (wasFloating === floatingMode) return;
    queueScene(async (version) => {
      if (floatingMode) {
        await Promise.all([...active].map(([id, bubble]) => removeBubble(id, bubble)));
      } else if (floating.length) {
        await updateFloating([], version);
      }
    });
  });
  initialState = Promise.allSettled([
    OBR.scene.isReady().then((ready) => {
      sceneReady ??= ready;
      if (sceneReady && !sceneItems) seedSceneItems();
    }),
    OBR.player.getConnectionId().then((value) => { connectionId = value; }),
    OBR.player.getRole().then((value) => { role ??= value; }),
    OBR.party.getPlayers().then((players) => {
      party ??= new Map(players.map((player) => [player.connectionId, player]));
    }),
    OBR.room.getPermissions().then((value) => { permissions ??= value; }),
    OBR.room.getMetadata().then((value) => {
      if (!roomMetadata) {
        roomMetadata = value;
        syncChatClear(value, true);
      }
    }),
  ]).then((results) => {
    for (const result of results) if (result.status === "rejected") report(result.reason);
    restoreChatHistory();
  });
  void initialState.then(() => {
    setupChatRecovery(OBR, function* () {
      for (const entry of transcript.values()) {
        if (entry.localNotice || entry.hiddenInitiative || !visibleChatEntry(entry)) continue;
        if (!entry.privateRoll) yield entry;
        else if (entry.rollPhase === "resolved") {
          const totals = entry.parts.filter(part => typeof part === "object").map(part => part.total);
          if (totals.length) yield publicChatResult(entry, totals);
        }
      }
    }, mergeRecoveredEntries, () => clearRevision);
  }).catch(report);
  OBR.broadcast.onMessage(ROLL_OFFER, event => { void acceptRollOffer(event, sceneVersion, Date.now()).catch(report); });
  OBR.broadcast.onMessage(CANCEL_ROLL_OFFER, ({ connectionId: senderId, data }) => {
    const senderRole = senderId === connectionId ? role : party?.get(senderId)?.role;
    if (senderRole !== "GM" || !Array.isArray(data?.ids)) return;
    for (const requestId of data.ids) {
      const id = "offer:" + requestId;
      if (conditionOfferIds.has(id)) endRollOffer(id, { status: "expired" });
    }
  });
  OBR.broadcast.onMessage(SPEECH, queueSpeech);
  OBR.broadcast.onMessage(MONSTER_ROLL, queueHiddenRoll);
  OBR.broadcast.onMessage(SKILL_CHANGED, async ({ connectionId: sender, data }) => {
    const grant = data?.grant;
    if (typeof grant?.id !== "string" || !/^[a-f0-9-]{36}$/i.test(grant.id) ||
        typeof grant.tokenId !== "string" || !grant.tokenId || grant.tokenId.length > 128) return;
    const label = skillGrantLabel(grant.kind, grant.variant, grant.name);
    if (!label) return;
    const id = "grant:" + grant.id;
    const version = sceneVersion;
    try {
      await initialState;
      if (!sceneReady || version !== sceneVersion || transcript.has(id)) return;
      const { gm } = await skillConnections(OBR);
      if (gm?.connectionId !== sender) return;
      const [token] = await OBR.scene.items.getItems([grant.tokenId]);
      if (!sceneReady || version !== sceneVersion || !isPublicToken(token) || transcript.has(id)) return;
      const name = String(token.name || "Character").slice(0, 80);
      const text = name + " has been granted " + label;
      storeEntry({
        id, sequence: ++sequence, roomId: GENERAL_CHAT_ROOM, receivedAt: Date.now(),
        senderId: gm.id, name, text, parts: [text], own: sender === connectionId, grantNotice: true,
      }, "line");
    } catch (error) {
      report(error);
    }
  });
  const lastEmote = new Map();
  OBR.scene.onReadyChange(() => lastEmote.clear());
  OBR.broadcast.onMessage(EMOTE, async (event) => {
    const emote = parseEmote(event.data?.emote);
    const tokenId = event.data?.tokenId;
    if (!emote || typeof tokenId !== "string" || !tokenId || tokenId.length > 128) return;
    const version = sceneVersion;
    const current = () => sceneReady && version === sceneVersion;
    try {
      await initialState;
      if (!current()) return;
      const sender = event.connectionId === connectionId ? { id: OBR.player.id, role } : party?.get(event.connectionId);
      if (!sender) return;
      const now = Date.now();
      for (const [id, time] of lastEmote) if (now - time >= 650) lastEmote.delete(id);
      if (lastEmote.has(event.connectionId)) return;
      const before = sceneItems;
      const [fetched] = await OBR.scene.items.getItems([tokenId]);
      const token = sceneItems === before ? fetched : sceneItems?.find((item) => item.id === tokenId);
      if (!current() || lastEmote.has(event.connectionId) || token?.locked || !canSpeak(sender, token, permissions ?? [])) return;
      lastEmote.set(event.connectionId, Date.now());
      await floatEmote(OBR, buildImage, buildLabel, tokenId, emote, current);
    } catch (error) {
      if (current()) report(error);
    }
  });
  OBR.broadcast.onMessage("chat.overhead.arrival-guide.v1", async ({ connectionId: sender, data }) => {
    try {
      if (typeof data?.tokenId !== "string" || sender !== await OBR.player.getConnectionId()) return;
      const [token] = await OBR.scene.items.getItems([data.tokenId]);
      if (!isPublicToken(token) || token.createdUserId !== OBR.player.id ||
          !token.metadata?.["chat.overhead.discord-arrivals/token"]) return;
      await OBR.popover.open({
        id: "chat.overhead.arrival-guide.v1",
        url: new URL("./index.html?v=4.8.28&welcome=1", import.meta.url).href,
        ...normalizeChatWindowSize(),
        anchorReference: "POSITION", anchorPosition: { left: 12, top: 76 },
        anchorOrigin: { horizontal: "LEFT", vertical: "TOP" },
        transformOrigin: { horizontal: "LEFT", vertical: "TOP" },
      });
      if (typeof data.requestId === "string") {
        await OBR.broadcast.sendMessage("chat.overhead.arrival-guide.opened.v1", {
          requestId: data.requestId,
        }, { destination: "LOCAL" });
      } else if (data.closeWelcome) {
        await OBR.modal.close("chat.overhead.discord-arrivals/welcome");
      }
    } catch (error) {
      report(error);
    }
  });

});
