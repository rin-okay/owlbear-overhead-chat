import { quickbarActions } from "./quickbar-actions.js?v=4.7.11";
import { genericActions } from "./generic-actions.js?v=4.7.11";
import { groupedActions, setActionLabel } from "./action-groups.js?v=4.7.11";
import { gameplayConnections, skillExecutor } from "./gameplay.js?v=4.7.11";
import { GAMEPLAY } from "./gameplay-format.js?v=4.7.11";
import { conditionCatalog, conditionGrants, toggleGrantedCondition, TOKEN_CONDITIONS } from "./conditions.js?v=4.7.11";
import { tokenEquipment, tokenProfile, updateTokenProfile } from "./token-profile.js?v=4.7.11";
import {
  KEY_ACTIONS, actionForChord, assignBinding, bindingLabel, bindingStorageKey,
  eventChord, keyboardProfile, keyIdentity, syncConditionActions, syncWeaponActions, weaponActionId, writeKeyboard,
} from "./key-bindings.js?v=4.7.11";
import { isProjectileToken } from "./projectile-collision.js?v=4.7.11";
import { eldritchBeamCount } from "./spell-damage.js?v=4.7.11";
import { readTokenStats } from "./stats.js?v=4.7.11";
import {
  DEFAULT_WEAPON, FACINGS, RANGED_WEAPONS, SKILLS, SKILL_CHANGED, SKILL_REQUEST, SKILL_RESULT, WEAPONS,
  aimsAtLocation, rememberCustomSkills, skillConnections, syncClientSkills,
} from "./skills.js?v=4.7.11";

function characterLabel(token) {
  return token.name || "unnamed character";
}

function facingFor(token) {
  const facing = tokenEquipment(token).facing;
  return FACINGS.some(([angle]) => angle === facing) ? facing : 0;
}

export function setupSkillPanel(obr, getAvatar, showActions, showChatNotice, onBindingsChanged) {
  const playerPanel = document.querySelector("#player-skills");
  const playerStatus = document.querySelector("#skill-settings-status");
  const castStatus = document.querySelector("#skill-cast-status");
  const facing = document.querySelector("#skill-facing");
  const weapon = document.querySelector("#skill-weapon");
  const rangedWeapon = document.querySelector("#skill-ranged-weapon");
  const preview = document.querySelector("#skill-avatar-preview");
  const portrait = preview.querySelector("img");
  const arrow = preview.querySelector("span");
  const bindingsList = playerPanel.querySelector("#skill-key-summary");
  const bindingStatus = playerPanel.querySelector("#skill-binding-status");
  const renderGroups = bindingsList && groupedActions(bindingsList);
  let capture;
  let capturedKey;
  const pending = new Map();
  let avatar;
  let available = [];
  let weapons = [];
  let rangedWeapons = [];
  let weaponLabels = {};
  let enabled = false;
  let castStatusTimer;
  let listRevision = 0;
  let loadoutReady = Promise.resolve(false);
  let finishLoadout;
  let effectCatalog = conditionCatalog();
  let effectInFlight = false;

  function selectedWeapon(tokenId) {
    const selected = tokenEquipment(avatar).weapon;
    return tokenId === avatar?.id && weapons.includes(selected) ? selected : DEFAULT_WEAPON;
  }

  function selectedRangedWeapon(tokenId) {
    if (tokenId !== avatar?.id) return;
    const selected = tokenEquipment(avatar).rangedWeapon;
    return rangedWeapons.includes(selected) ? selected : rangedWeapons[0];
  }

  function setCastStatus(text) {
    clearTimeout(castStatusTimer);
    castStatus.textContent = text;
    if (text) castStatusTimer = setTimeout(() => { castStatus.textContent = ""; }, 4200);
  }

  function setInteractStatus(text) {
    if (text && castStatus.closest("[hidden]")) {
      void obr.notification.show(text).catch(console.warn);
    } else setCastStatus(text);
  }

  function render() {
    facing.disabled = !avatar;
    facing.value = String(facingFor(avatar));
    arrow.style.transform = `rotate(${facing.value}deg)`;
    const options = weapons.length ? weapons : [DEFAULT_WEAPON];
    weapon.replaceChildren(...options.map((id) => new Option(weaponLabels[id] ?? WEAPONS[id], id)));
    weapon.value = selectedWeapon(avatar?.id);
    weapon.disabled = !enabled;
    rangedWeapon.replaceChildren(...rangedWeapons.map((id) => new Option(weaponLabels[id] ?? RANGED_WEAPONS[id], id)));
    rangedWeapon.value = selectedRangedWeapon(avatar?.id) ?? "";
    rangedWeapon.closest("label").hidden = !available.includes("ranged");
    rangedWeapon.disabled = !enabled || !rangedWeapons.length;
    renderBindings();
  }

  function showBindingStatus(message = "") {
    if (bindingStatus) bindingStatus.textContent = message;
  }

  function stopCapture(message) {
    if (!capture) return;
    const { action, button, key } = capture;
    capture = undefined;
    const { bindings, layout } = keyboardProfile(obr, avatar);
    button.setAttribute("aria-pressed", "false");
    key.textContent = bindingLabel(bindings[action], layout);
    showBindingStatus(message);
  }

  function renderBindings() {
    showActions(quickbarActions({ skills: available, weapons, rangedWeapons, weaponLabels }, avatar, effectCatalog));
    if (!bindingsList) return;
    const focusedSkill = document.activeElement?.dataset?.skillBinding;
    stopCapture();
    const { bindings, layout } = keyboardProfile(obr, avatar);
    const ids = [...available.map(id => "skill-" + id),
      ...weapons.map(id => weaponActionId("weapon", id)),
      ...rangedWeapons.map(id => weaponActionId("ranged-weapon", id)),
      ...conditionGrants(avatar, effectCatalog).map(({ id }) => "effect-" + id),
      ...Object.keys(genericActions(tokenProfile(avatar).genericActions))];
    const actions = ids.map(id => KEY_ACTIONS[id]).filter(Boolean);
    function bindingButton({ id: action, label }) {
      const button = document.createElement("button");
      button.type = "button";
      button.dataset.skillBinding = action;
      button.setAttribute("aria-pressed", "false");
      setActionLabel(button, label);
      const key = document.createElement("kbd");
      key.textContent = bindingLabel(bindings[action], layout);
      button.append(key);
      button.addEventListener("blur", () => {
        if (capture?.button === button) stopCapture();
      });
      button.addEventListener("click", () => {
        const cancel = capture?.button === button;
        stopCapture();
        if (cancel) return;
        capture = { action, button, key };
        button.focus({ preventScroll: true });
        button.setAttribute("aria-pressed", "true");
        key.textContent = "press a key";
        showBindingStatus("Press a key for " + label + ". Escape cancels.");
      });
      return button;
    }
    renderGroups(actions, bindingButton);
    if (focusedSkill) [...playerPanel.querySelectorAll("[data-skill-binding]")]
      .find(button => button.dataset.skillBinding === focusedSkill)?.focus({ preventScroll: true });
  }

  if (bindingsList) {
    window.addEventListener("storage", (event) => {
      if (event.key === null || event.key === bindingStorageKey(obr)) renderBindings();
    });
    window.addEventListener("blur", () => {
      capturedKey = undefined;
      stopCapture();
    });
    window.addEventListener("keydown", (event) => {
      const physicalKey = keyIdentity(event);
      if (physicalKey && physicalKey === capturedKey && event.repeat) {
        event.preventDefault();
        event.stopImmediatePropagation();
        return;
      }
      if (!capture || document.activeElement !== capture.button || capture.button.closest("[hidden]")) {
        stopCapture();
        return;
      }
      if (event.defaultPrevented || event.isComposing || event.keyCode === 229) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      if (event.repeat) return;
      if (physicalKey === "Escape") {
        capturedKey = physicalKey;
        stopCapture("Shortcut assignment canceled.");
        return;
      }
      const next = eventChord(event);
      if (!next || next.modifiers !== 0) {
        showBindingStatus("Press a base key without modifiers. Function keys are fixed.");
        return;
      }

      const { action } = capture;
      const { bindings, overrides, layout, unassignedSpells } = keyboardProfile(obr, avatar);
      const replaced = actionForChord(bindings, next);
      capturedKey = physicalKey;
      try {
        writeKeyboard(obr, { overrides: assignBinding(overrides, action, next, unassignedSpells) });
      } catch {
        stopCapture("Your browser couldn’t save the binding.");
        return;
      }
      renderBindings();
      const displacement = replaced && replaced.id !== action ? " " + replaced.label + " is now unassigned." : "";
      showBindingStatus(KEY_ACTIONS[action].label + " → " + bindingLabel(next, layout) + "." + displacement);
      onBindingsChanged?.();
    }, true);
    window.addEventListener("keyup", (event) => {
      if (!capturedKey || keyIdentity(event) !== capturedKey) return;
      capturedKey = undefined;
      event.preventDefault();
      event.stopImmediatePropagation();
    }, true);
  }

  for (const [angle, label] of FACINGS) facing.add(new Option(label, angle));
  facing.addEventListener("change", () => {
    if (avatar?.image?.url) void saveEquipment({ facing: Number(facing.value) });
  });
  weapon.addEventListener("change", () => {
    if (avatar && weapons.includes(weapon.value)) void saveEquipment({ weapon: weapon.value });
  });
  rangedWeapon.addEventListener("change", () => {
    if (avatar && rangedWeapons.includes(rangedWeapon.value)) void saveEquipment({ rangedWeapon: rangedWeapon.value });
  });
  async function saveEquipment(changes) {
    const token = avatar;
    const current = () => avatar?.id === token.id;
    try {
      await updateTokenProfile(obr, token.id, { current }, (profile, item) =>
        ({ ...profile, equipment: { ...tokenEquipment(item), ...changes } }));
      if (current()) {
        const [updated] = await obr.scene.items.getItems([token.id]);
        if (current() && updated) { avatar = updated; render(); }
      }
    } catch (error) {
      if (current()) {
        playerStatus.textContent = error.message || "Couldn’t save this token’s skills settings.";
        render();
      }
    }
  }

  function clearPending(type) {
    clearTimeout(pending.get(type)?.timeout);
    pending.delete(type);
  }

  async function request(type, token, id, revision, location, spellLevel, { chooseCounts, openTarget, weapon: directWeapon } = {}) {
    const [authority, selection] = await Promise.all([
      gameplayConnections(obr), type === "cast" ? obr.player.getSelection().catch(() => undefined) : undefined,
    ]);
    const { self, state } = authority;
    const gm = type === "interact" ? authority.gm : skillExecutor(authority, self, type);
    const candidates = selection?.filter((itemId) => itemId !== token.id);
    const skill = SKILLS[id];
    const nativeSpell = skill?.custom ? skill.nativeSpell : id;
    let targetIds = nativeSpell === "bless" ? selection?.slice(0, 100) : undefined;
    let projectileCounts;
    if ((nativeSpell === "eldritch-blast" || nativeSpell === "missile") && !location && candidates?.length > 1 && available.includes(id)) {
      const ids = new Set(candidates);
      const items = await obr.scene.items.getItems((item) => ids.has(item.id) && isProjectileToken(item));
      const byId = new Map(items.map((item) => [item.id, item]));
      const targets = [...ids].filter((id) => byId.has(id)).slice(0, 100).map((id) => byId.get(id));
      targetIds = targets.map(({ id }) => id);
      const level = spellLevel ?? skill.spellLevel;
      const count = nativeSpell === "missile" ? level + 2 : eldritchBeamCount(token);
      if (targets.length > 1 && targets.length < count &&
          (nativeSpell !== "missile" || level >= skill.spellLevel && level <= readTokenStats(token).details.spellLevel)) {
        projectileCounts = await chooseCounts(targets, count, nativeSpell === "missile" ? "missiles" : "beams");
        if (!projectileCounts) return;
      }
    }
    const targetId = candidates?.length === 1 ? candidates[0] : undefined;
    if (type === "list" && revision !== listRevision) return;
    const showStatus = type === "list" ? (text) => { playerStatus.textContent = text; }
      : type === "interact" ? setInteractStatus : setCastStatus;
    if (!gm) {
      showStatus(type === "interact" ? "A connected GM is needed to use doors." : "No gameplay host is available.");
      if (type === "list") finishLoadout?.(false);
      return;
    }
    const melee = id === "spear" || skill?.uses === "weapon";
    const ranged = id === "ranged" || skill?.uses === "ranged-weapon";
    const requestId = crypto.randomUUID();
    const facing = type === "cast" ? facingFor(token) : undefined;
    const expected = {
      requestId, gm: gm.connectionId, target: self.connectionId, tokenId: token.id, facing, openTarget,
      timeout: setTimeout(() => {
        if (pending.get(type)?.requestId !== requestId) return;
        clearPending(type);
        showStatus("No reply from the gameplay host. Check that Overhead Chat is up to date.");
        if (type === "list") finishLoadout?.(false);
      }, 3000),
    };
    clearPending(type);
    pending.set(type, expected);
    try {
      await obr.broadcast.sendMessage(SKILL_REQUEST, {
        requestId, tokenId: token.id, type, executor: gm.connectionId,
        ...(!authority.gm ? { gameplayRevision: state.revision } : {}),
        ...(type === "cast" ? { skill: id, facing } : {}),
        ...(melee ? { weapon: directWeapon ?? selectedWeapon(token.id) } : {}),
        ...(ranged ? { weapon: directWeapon ?? selectedRangedWeapon(token.id) } : {}),
        ...(SKILLS[id]?.upcast && spellLevel !== undefined ? { spellLevel } : {}),
        ...(targetIds ? { targetIds } : targetId ? { targetId } : {}),
        ...(projectileCounts ? { projectileCounts } : {}),
        ...(location && aimsAtLocation(id) ? { targetLocation: location } : {}),
      }, { destination: "ALL" });
    } catch (error) {
      if (pending.get(type) === expected) clearPending(type);
      throw error;
    }
  }

  function refresh(token = getAvatar(), force = false) {
    const changed = token?.id !== avatar?.id || token?.image?.url !== avatar?.image?.url;
    const equipmentChanged = JSON.stringify(tokenProfile(token).equipment) !==
      JSON.stringify(tokenProfile(avatar).equipment);
    if (!changed && !force) {
      const grantSettings = item => {
        const profile = tokenProfile(item);
        return JSON.stringify([profile.grants, profile.genericActions, profile.conditionDefinitions,
          item?.metadata?.[TOKEN_CONDITIONS]?.grants]);
      };
      const grantsChanged = grantSettings(token) !== grantSettings(avatar);
      avatar = token;
      if (equipmentChanged) render();
      else if (grantsChanged) renderBindings();
      return;
    }
    syncClientSkills(obr);
    avatar = token;
    const revision = ++listRevision;
    finishLoadout?.(false);
    finishLoadout = undefined;
    loadoutReady = avatar ? new Promise(resolve => { finishLoadout = resolve; }) : Promise.resolve(false);
    clearPending("list");
    if (changed) {
      available = [];
      weapons = [];
      rangedWeapons = [];
      weaponLabels = {};
      enabled = false;
    }
    const url = avatar?.image?.url;
    preview.hidden = !url;
    if (url && portrait.getAttribute("src") !== url) portrait.src = url;
    if (!url) portrait.removeAttribute("src");
    render();
    if (!avatar) {
      playerStatus.textContent = "Choose an avatar to view its skills.";
      return;
    }
    playerStatus.textContent = "Checking skills for " + characterLabel(avatar) + "…";
    void request("list", avatar, undefined, revision).catch(() => {
      if (revision === listRevision) {
        playerStatus.textContent = "Couldn’t load this avatar’s skills.";
        finishLoadout?.(false);
      }
    });
  }

  obr.broadcast.onMessage(SKILL_RESULT, ({ connectionId, data }) => {
    for (const [type, expected] of pending) {
      if (connectionId !== expected.gm || data?.requestId !== expected.requestId ||
          data.connectionId !== expected.target || data.tokenId !== expected.tokenId) continue;
      clearPending(type);
      if (type === "interact") {
        if (data.tokenId === avatar?.id) setInteractStatus(data.error || data.message || "");
        return;
      }
      const targetingRequested = type === "cast" && data.errorCode === "target-required" && expected.openTarget;
      if (type === "cast") {
        if (targetingRequested) {
          expected.openTarget(expected.facing);
          setCastStatus("");
        } else if (["spell-level", "too-many-targets"].includes(data.errorCode) &&
            typeof data.error === "string" && showChatNotice?.(data.error)) {
          setCastStatus("");
        } else {
          setCastStatus(data.error || "");
        }
      }
      if (data.tokenId !== avatar?.id || !Array.isArray(data.skills)) {
        if (type === "list") finishLoadout?.(false);
        return;
      }
      rememberCustomSkills(obr, data.customSkills);
      available = data.skills.filter((id) => Object.hasOwn(SKILLS, id));
      enabled = data.enabled === true;
      weaponLabels = data.weaponLabels ?? {};
      const isKnown = (catalog, id) => Object.hasOwn(catalog, id) || typeof weaponLabels[id] === "string";
      weapons = (data.weapons ?? []).filter((id) => isKnown(WEAPONS, id));
      rangedWeapons = (data.rangedWeapons ?? []).filter((id) => isKnown(RANGED_WEAPONS, id));
      syncWeaponActions(obr, weapons, rangedWeapons, weaponLabels);
      playerStatus.textContent = (!targetingRequested && data.error) || (enabled ? "" : "The GM hasn’t enabled skill hotkeys.");
      render();
      if (type === "list") finishLoadout?.(true);
    }
  });
  obr.broadcast.onMessage(SKILL_CHANGED, async ({ connectionId }) => {
    try {
      if ((await skillConnections(obr)).gm?.connectionId === connectionId) refresh(getAvatar(), true);
    } catch (error) {
      console.error("Overhead Chat skills", error);
    }
  });
  obr.party.onChange(() => {
    if (!playerPanel.closest("[hidden]")) refresh(getAvatar(), true);
  });

  async function cast(id, token, location, spellLevel, options) {
    if (pending.has("cast")) return;
    if (options?.weapon && (token.id !== avatar?.id || !hasWeapon(id, options.weapon))) {
      setCastStatus("This avatar hasn’t been granted that weapon.");
      return;
    }
    try {
      await request("cast", token, id, undefined, location, spellLevel, options);
    } catch {
      setCastStatus("Couldn’t send the cast.");
    }
  }

  async function interact(token) {
    if (pending.has("interact")) return;
    try {
      await request("interact", token);
    } catch {
      setInteractStatus("Couldn’t send the door interaction.");
    }
  }

  let gameplayVersion;
  const updateEffects = (metadata) => {
    const handoff = metadata?.[GAMEPLAY];
    const nextVersion = JSON.stringify([handoff?.enabled, handoff?.revision, metadata?.["chat.overhead.hosting.v1"]?.term]);
    if (gameplayVersion !== undefined && gameplayVersion !== nextVersion && !playerPanel.closest("[hidden]")) {
      refresh(getAvatar(), true);
    }
    gameplayVersion = nextVersion;
    const next = conditionCatalog(metadata);
    if (JSON.stringify(effectCatalog) === JSON.stringify(next)) return;
    effectCatalog = next;
    syncConditionActions(obr, effectCatalog);
    renderBindings();
  };
  obr.room?.onMetadataChange?.(updateEffects);
  void obr.room?.getMetadata?.().then(updateEffects).catch(console.error);

  async function toggleCondition(id, token) {
    if (!token || token.id !== avatar?.id || effectInFlight) return;
    if (!conditionGrants(avatar, effectCatalog).some(grant => grant.id === id)) {
      setCastStatus("This avatar hasn’t been granted that effect.");
      return;
    }
    effectInFlight = true;
    try {
      const result = await toggleGrantedCondition(obr, token.id, id, () => getAvatar()?.id === token.id);
      setCastStatus(result.name + (result.active ? " active." : " ended."));
    } catch (error) { setCastStatus(error.message || "Couldn’t change this effect."); }
    finally { effectInFlight = false; }
  }

  function hasWeapon(skill, id) {
    return (skill === "ranged" ? rangedWeapons : weapons).includes(id);
  }

  return {
    refresh, cast, interact, toggleCondition, hasWeapon, hasSkill: (id) => available.includes(id),
    whenLoadoutReady: () => loadoutReady,
    facingFor: (token) => facingFor(token),
  };
}
