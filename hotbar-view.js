import { activeHotbarEffects, boundEffectSlots } from "./hotbar-effects.js?v=4.0.3";
import { conditionCatalog, mayControlConditions } from "./conditions.js?v=4.0.3";
import { quickbarActionKey, quickbarActionName, quickbarActions } from "./quickbar-actions.js?v=4.0.3";
import { gameplayConnections, skillExecutor } from "./gameplay.js?v=4.0.10";
import { GAMEPLAY, GAMEPLAY_MEMBER } from "./gameplay-format.js?v=3.6.8";
import { openSavingThrow } from "./saving-throw-window.js?v=4.0.4";
import { tokenProfile } from "./token-profile.js?v=4.0.3";
import OBR from "./obr.js";
import { AVATAR, canSpeak, isPublicToken } from "./rules.js?v=4.0.0";
import { savedAvatar, savedAvatarMode, savedAvatarSlots, savedQuickbarSlots } from "./session.js?v=4.0.3";
import { SKILLS, SKILL_CHANGED, SKILL_REQUEST, SKILL_RESULT, rememberCustomSkills } from "./skills.js?v=4.0.0";
import { hotbarMode, MIN_HOTBAR_SLOTS, sendHotbarCommand } from "./hotbar.js?v=4.0.10";
import { setupHotbarPlacement } from "./hotbar-placement.js?v=4.0.10";
import { BUILTIN_EMOTES } from "./emotes.js?v=4.0.0";

import { bindingLabel, keyboardProfile, syncConditionActions } from "./key-bindings.js?v=4.0.3";
import { handleAssignmentShortcut, openSelectedAssignment } from "./assignment-window.js?v=4.0.10";
import { handleRoomKey, openKeyboard } from "./keyboard-shortcuts.js?v=4.0.10";

const PRIORITY = "fghjklxcvbnmtyuiop";
const ICONS = {
  spear: "⚔", ranged: "🏹", bless: "✧", shield: "🛡", heart: "♥",
  sleep: "💤", missile: "✴", "burning-hands": "♨", "fire-bolt": "🔥",
  "eldritch-blast": "✷", "misty-step": "☁", shatter: "💥", fireball: "☄",
};
const SHORT_NAMES = { spear: "melee attack", ranged: "ranged attack" };
const list = document.querySelector("#hotbar");
const placeBar = document.querySelector("#place-bar");
const params = new URLSearchParams(location.search);
const position = params.get("position") ?? "bottom";
const left = position === "left";
const compact = params.get("labels") === "off";
document.documentElement.classList.toggle("left", left);
document.documentElement.classList.toggle("compact", compact);

function skillSlot(key, id, unavailable = false) {
  return { key, name: SHORT_NAMES[id] ?? SKILLS[id].name, icon: ICONS[id] ?? "✦", unavailable };
}

function skillSlots(available, label, effects) {
  const slots = [{ key: label("target"), name: "target", icon: "⊕" }];
  const order = (id) => SKILLS[id].key ? PRIORITY.indexOf(SKILLS[id].key) : PRIORITY.length;
  const ordered = Object.keys(SKILLS).sort((leftId, rightId) => order(leftId) - order(rightId));
  for (const id of ordered) {
    const key = label("skill-" + id);
    if (key && available.includes(id)) slots.push(skillSlot(key, id));
  }
  slots.push(...effects);
  while (slots.length < MIN_HOTBAR_SLOTS) slots.push({});
  return slots;
}

function quickbarSlots(actions, talkIds, tokens, label, activeAvatar, active) {
  return savedQuickbarSlots(activeAvatar).map((slot, index) => {
    const key = label("slot-" + (index + 1) % 10);
    if (talkIds && index < 9) {
      const id = talkIds[index];
      const token = tokens.get(id);
      return id ? { key, name: token?.name || "avatar", icon: "♙", image: token?.image?.url, unavailable: !token } : { key };
    }
    const actionKey = quickbarActionKey(slot);
    if (actionKey) {
      const unavailable = !actions.some(entry => entry.key === actionKey);
      const icon = slot.kind === "effect" ? "✧" : slot.kind === "weapon" ? ICONS.spear
        : slot.kind === "ranged-weapon" ? ICONS.ranged : ICONS[slot.skill] ?? "✦";
      const name = SHORT_NAMES[slot.skill] ?? quickbarActionName(slot, actions);
      return { key, name, icon, unavailable, activeEffect: slot.kind === "effect" ? active.get(slot.effect) : undefined };
    }
    if (slot?.kind === "emote") {
      return { key, name: slot.name || slot.emote.id || "emote", icon: BUILTIN_EMOTES[slot.emote.id] || "☺",
        image: slot.emote.image?.url };
    }
    if (slot?.kind === "avatar") {
      return { key, name: slot.artwork.name, icon: "♙", image: slot.artwork.image.url };
    }
    return { key };
  });
}

let lastRender;
function render(loadout, role, tokens, activeAvatar, effects, permissions) {
  const quickbar = hotbarMode(OBR) === "quickbar";
  const talkIds = role === "GM" && savedAvatarMode() === "talk" ? savedAvatarSlots() : null;
  const { bindings, layout } = keyboardProfile(OBR, activeAvatar);
  const label = (id) => bindings[id] ? bindingLabel(bindings[id], layout) : "";
  const active = activeHotbarEffects(activeAvatar);
  const boundEffects = !quickbar && mayControlConditions({ id: OBR.player.id, role }, activeAvatar, permissions)
    ? boundEffectSlots(activeAvatar, effects, label, active) : [];
  const slots = quickbar ? quickbarSlots(quickbarActions(loadout, activeAvatar, effects), talkIds, tokens, label, activeAvatar, active)
    : skillSlots(loadout.skills, label, boundEffects);
  const signature = JSON.stringify([quickbar, slots]);
  if (signature === lastRender) return slots.length;
  lastRender = signature;
  list.style.setProperty("--slot-count", slots.length);
  list.setAttribute("aria-label", quickbar ? "Quickbar slots" : "Skill hotbar");
  list.replaceChildren(...slots.map(({ key, name, icon, image, unavailable, activeEffect }) => {
    const slot = document.createElement("li");
    slot.className = "slot" + (!name ? " empty" : unavailable ? " unavailable" : "");
    if (activeEffect) slot.dataset.activeEffect = activeEffect;
    slot.setAttribute("aria-label", name ? (key ? key + " " : "") + name + (activeEffect ? ", active " + activeEffect : "") +
      (unavailable ? ", unavailable" : "")
      : key ? key + " empty" : "empty");
    if (key) {
      const label = document.createElement("kbd");
      label.textContent = key;
      slot.append(label);
    }
    const graphic = document.createElement("span");
    graphic.className = "icon";
    graphic.setAttribute("aria-hidden", "true");
    if (image) {
      const img = document.createElement("img");
      img.alt = "";
      img.src = image;
      img.addEventListener("error", () => { graphic.textContent = icon; }, { once: true });
      graphic.append(img);
    } else graphic.textContent = icon || "";
    const title = document.createElement("span");
    title.className = "name";
    title.textContent = name || "";
    slot.append(graphic, title);
    return slot;
  }));
  return slots.length;
}

OBR.onReady(() => {
  let placement;
  try { placement = JSON.parse(params.get("placement")); } catch {}
  setupHotbarPlacement(OBR, placeBar, placement);

  let loadout = { skills: [] };
  let effects = conditionCatalog();
  let role;
  let permissions = [];
  let tokens = new Map();
  let expected;
  let avatarId;
  let activeGM;
  let partyGms;
  let revision = 0;
  let appliedLength = Number(params.get("slots")) || MIN_HOTBAR_SLOTS;
  let initialLoadout = params.has("slots");
  let resizing = Promise.resolve();
  let closed = false;
  const redraw = () => {
    const length = render(loadout, role, tokens, tokens.get(avatarId), effects, permissions);
    resizing = resizing.then(async () => {
      if (closed || initialLoadout || appliedLength === length) return;
      await sendHotbarCommand(OBR, "resize", { position, compact, slots: length });
      appliedLength = length;
    }).catch(console.error);
  };
  window.addEventListener("pagehide", () => { closed = true; }, { once: true });

  async function refresh() {
    const current = ++revision;
    expected = undefined;
    if (!await OBR.scene.isReady()) {
      if (current !== revision) return;
      initialLoadout = false;
      avatarId = undefined;
      activeGM = undefined;
      loadout = { skills: [] };
      tokens.clear();
      redraw();
      return;
    }
    const [metadata, nextPermissions, authority, items] = await Promise.all([
      OBR.player.getMetadata(), OBR.room.getPermissions(), gameplayConnections(OBR),
      OBR.scene.items.getItems(isPublicToken),
    ]);
    if (current !== revision) return;
    const { self } = authority;
    const gm = skillExecutor(authority, self, "list");
    role = self.role;
    permissions = nextPermissions;
    activeGM = gm?.connectionId;
    tokens = new Map(items.map((token) => [token.id, token]));
    const candidate = tokens.get(metadata[AVATAR]?.tokenId ?? savedAvatar());
    const avatar = canSpeak(self, candidate, permissions) && !candidate.locked ? candidate : undefined;
    if (avatarId !== avatar?.id || !gm) loadout = { skills: [] };
    avatarId = avatar?.id;
    if (!avatar || !gm) initialLoadout = false;
    redraw();
    if (!avatar || !gm) return;
    expected = { gm: gm.connectionId, requestId: crypto.randomUUID(), tokenId: avatar.id };
    await OBR.broadcast.sendMessage(SKILL_REQUEST, {
      type: "list", requestId: expected.requestId, tokenId: avatar.id, executor: gm.connectionId,
      ...(!authority.gm ? { gameplayRevision: authority.state.revision } : {}),
    }, { destination: "ALL" });
  }

  const reload = () => { void refresh().catch(console.error); };
  OBR.broadcast.onMessage(SKILL_RESULT, ({ connectionId, data }) => {
    if (!expected || connectionId !== expected.gm || data?.requestId !== expected.requestId ||
        data.tokenId !== expected.tokenId || !Array.isArray(data.skills)) return;
    expected = undefined;
    initialLoadout = false;
    rememberCustomSkills(OBR, data.customSkills);
    loadout = { ...data, skills: data.skills.filter((id) => Object.hasOwn(SKILLS, id)) };
    redraw();
  });
  OBR.broadcast.onMessage(SKILL_CHANGED, ({ connectionId }) => { if (connectionId === activeGM) reload(); });
  let playerState;
  OBR.player.onChange(({ metadata, role: nextRole }) => {
    const state = JSON.stringify([metadata[AVATAR]?.tokenId, nextRole]);
    if (state === playerState) return;
    playerState = state;
    reload();
  });
  OBR.party.onChange((players) => {
    const gm = players.filter(p => p.role === "GM" || p.metadata?.[GAMEPLAY_MEMBER] === p.connectionId).map(({ connectionId }) => connectionId).sort().join();
    if (gm === partyGms) return;
    partyGms = gm;
    reload();
  });
  let gameplayRevision;
  let effectsSignature;
  function readRoom(metadata) {
    const nextEffects = conditionCatalog(metadata);
    const signature = JSON.stringify(nextEffects);
    if (signature !== effectsSignature) {
      effectsSignature = signature;
      effects = nextEffects;
      syncConditionActions(OBR, effects);
      redraw();
    }
    const state = metadata[GAMEPLAY];
    const revision = state?.revision + "/" + metadata["chat.overhead.hosting.v1"]?.term;
    if (revision !== gameplayRevision) { gameplayRevision = revision; reload(); }
  }
  OBR.room.onMetadataChange(readRoom);
  void OBR.room.getMetadata().then(readRoom).catch(console.error);
  OBR.scene.onReadyChange(reload);
  OBR.room.onPermissionsChange(reload);
  OBR.scene.items.onChange((items) => {
    const next = new Map(items.filter(isPublicToken).map((token) => [token.id, token]));
    const before = tokens.get(avatarId);
    const after = next.get(avatarId);
    const previous = tokens;
    tokens = next;
    if (before?.locked !== after?.locked || Boolean(before) !== Boolean(after)) reload();
    else if (JSON.stringify(tokenProfile(before).grants) !== JSON.stringify(tokenProfile(after).grants)) reload();
    else if (JSON.stringify([tokenProfile(before).quickbar, quickbarActions(loadout, before, effects), [...activeHotbarEffects(before)]]) !==
        JSON.stringify([tokenProfile(after).quickbar, quickbarActions(loadout, after, effects), [...activeHotbarEffects(after)]])) redraw();
    else if (role === "GM" && hotbarMode(OBR) === "quickbar" && savedAvatarMode() === "talk" &&
      savedAvatarSlots().some((id) => previous.get(id)?.name !== next.get(id)?.name ||
        previous.get(id)?.image?.url !== next.get(id)?.image?.url)) redraw();
  });
  window.addEventListener("storage", redraw);
  const roomKeys = {
    "hotbar-toggle": () => sendHotbarCommand(OBR, "toggle"),
    "hotbar-mode": () => sendHotbarCommand(OBR, "mode"),
    keyboard: () => openKeyboard(OBR),
    "saving-throw": () => openSavingThrow(OBR),
  };
  document.addEventListener("keydown", (event) => {
    if (handleAssignmentShortcut(event, role, () => openSelectedAssignment(OBR))) return;
    handleRoomKey(OBR, event, roomKeys);
  });
  redraw();
  reload();
});
