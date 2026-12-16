import { changeEncounter } from "./encounter-host.js?v=4.8.36";
import { COMBAT_HISTORY_CLEAR, COMBAT_HISTORY_SCENE } from "./combat-log.js?v=4.8.36";
import { CHAT_CLEAR } from "./chat-recovery.js?v=4.8.36";
import { writeGenericActions } from "./generic-action-profile.js?v=4.8.36";
import { conditionCatalog } from "./conditions.js?v=4.8.36";
import { gmQuickbarActions, quickbarActionKey } from "./quickbar-actions.js?v=4.8.36";
import { ABOVE_FOG, COMBINE_COMBAT_CHAT, HABBO_MODE, HABBO_SCALE, HIDE_MONSTER_ROLLS, HIT_CONFIRM_MODES, REQUIRE_HIT_CONFIRM, ROLL_DAMAGE_FROM_COMBAT_LOG, normalizeHabboScale } from "./rules.js?v=4.8.36";
import { catalogSnapshot, importCatalog } from "./assignment-backup.js?v=4.8.36";
import { catalogEntries, updateGrant } from "./gm-combat.js?v=4.8.36";
import { chronicleTokenTag, readChronicleToken } from "./chronicle-source.js?v=4.8.36";
import { CHARACTER_ENTRY, placeSavedCharacter, readCharacterLibrary, setPlayerCharacter, setSavedCharacterOwner } from "./player-characters.js?v=4.8.36";
import { DEFAULT_WEAPON, FACINGS, FRIENDLY_FIRE_MODES, friendlyFireMode, readSkills, skillConnections, SKILL_CHANGED, TEAMS, validSpellParameter,
  writeSkills } from "./skills.js?v=4.8.36";
import { writeTokenStats } from "./stats.js?v=4.8.36";
import { addedQuickbarGrants, fillQuickbar, isCharacter, normalizeQuickbar, quickbarSlots, roomCombatSettings, tokenEquipment, tokenGrants, tokenProfile,
  updateTokenProfile, withTokenGrants } from "./token-profile.js?v=4.8.36";

const checked = (ok, message = "That GM action is unavailable.") => { if (!ok) throw Error(message); };
const record = (value) => value && typeof value === "object" && !Array.isArray(value);
const id = (value) => typeof value === "string" && value.length > 0 && value.length <= 128;
const equal = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const sceneKey = "chat.overhead.hosting.v1/scene";

export async function gmScene(obr) {
  if (!await obr.scene.isReady()) return undefined;
  return (await obr.scene.getMetadata())[sceneKey];
}

export function setupGMActions(obr, buildImage, recordAdjustment) {
  let epoch = 0;
  let stamped;
  obr.scene.onReadyChange(() => epoch++);
  return async (authority, actor, action, data) => {
    const version = epoch;
    const current = () => version === epoch;
    const room = roomCombatSettings(readSkills(obr, "gm"));
    if (action === "combat-settings") return { enabled: room.enabled !== false, friendlyFire: friendlyFireMode(room) };
    if (action === "edit-view") {
      const ready = await obr.scene.isReady();
      let scene = ready ? await gmScene(obr) : undefined;
      if (ready && stamped !== version) {
        scene = crypto.randomUUID();
        await obr.scene.setMetadata({ [sceneKey]: scene });
        stamped = version;
      }
      checked(current(), "The scene changed. Open GM Assign again.");
      return { scene, config: catalogSnapshot(room),
        characters: readCharacterLibrary(obr).characters.map(({ id, owner, kind, art }) =>
          ({ id, owner, ...(kind ? { kind } : {}), art: { token: { name: art.token.name } } })) };
    }
    checked(record(data), "Invalid GM action.");
    if (action === "encounter") {
      checked(actor.role === "GM");
      return changeEncounter(obr,data,current);
    }
    if (action === "combat-adjustment") {
      checked(actor.role === "GM" && recordAdjustment, "Only a GM can offer damage or healing.");
      checked(await obr.scene.isReady(), "Open a scene before offering damage or healing.");
      const latest = await skillConnections(obr);
      const stillHost = () => current() && latest.gm?.connectionId === authority.self.connectionId &&
        latest.hosting?.term === authority.hosting?.term;
      checked(stillHost() && latest.players.some(player => player.role === "GM" &&
        player.connectionId === actor.connectionId), "GM access or the active host changed. Try again.");
      return recordAdjustment(data, stillHost);
    }
    if (action === "clear-chat-history") {
      checked(actor.role === "GM" && actor.connectionId === authority.self.connectionId, "Only the host can clear chat history.");
      return obr.room.setMetadata({ [CHAT_CLEAR]: crypto.randomUUID() });
    }
    if (action === "clear-combat-history") {
      checked(actor.role === "GM" && actor.connectionId === authority.self.connectionId, "Only the host can clear combat log history.");
      checked(await obr.scene.isReady(), "Open the scene you want to clear.");
      const scene = (await obr.scene.getMetadata())[COMBAT_HISTORY_SCENE];
      checked(typeof scene === "string" && /^[a-f0-9-]{36}$/i.test(scene) && scene === data.scene && current(),
        "The scene or combat history changed. Open the confirmation again.");
      return obr.scene.setMetadata({ [COMBAT_HISTORY_SCENE]: crypto.randomUUID(), [COMBAT_HISTORY_CLEAR]: scene });
    }
    const tokenAction = ["generic-actions", "grant", "token-definition", "team", "stats", "equipment", "quickbar", "register-character", "set-entry"].includes(action);
    const roomAction = ["definition", "spell-sounds", "combat", "room-setting"].includes(action);
    const sceneAction = tokenAction || ["character-owner", "place-character", "disable-entry"].includes(action);
    checked(roomAction || sceneAction);
    if (sceneAction) {
      const scene = await gmScene(obr);
      checked(id(scene) && scene === data.scene && current(), "The host is in a different scene. Reopen GM Assign.");
    }
    if (["disable-entry"].includes(action)) checked(actor.connectionId === authority.self.connectionId, "Only the host can disable placement.");
    const [item] = tokenAction && id(data.tokenId) ? await obr.scene.items.getItems([data.tokenId]) : [];
    if (tokenAction) checked(item && (action === "set-entry" || isCharacter(item)), "Choose a token in the host’s scene.");
    const latest = await skillConnections(obr);
    checked(latest.gm?.connectionId === authority.self.connectionId && latest.hosting?.term === authority.hosting.term &&
      latest.players.some(p => p.role === "GM" && p.connectionId === actor.connectionId) && current(),
    "GM access or the active host changed. Try again.");
    if (action === "register-character") {
      checked(data.owner === "" || id(data.owner), "Choose a player owner.");
      checked(data.kind === undefined || ["pc", "npc"].includes(data.kind), "Choose a valid character type.");
      return setPlayerCharacter(obr, item.id, { registered: true, owner: data.owner, kind: data.kind, current });
    }
    if (action === "character-owner") {
      checked(id(data.id) && (data.owner === "" || id(data.owner)), "Choose a saved character and owner.");
      return setSavedCharacterOwner(obr, data.id, data.owner, current);
    }
    if (action === "place-character") {
      checked(id(data.id), "Choose a saved character.");
      return placeSavedCharacter(obr, buildImage, data.id, current);
    }
    if (action === "set-entry" || action === "disable-entry") {
      const position = item ? { x: item.position?.x, y: item.position?.y } : null;
      checked(!position || Number.isFinite(position.x) && Number.isFinite(position.y), "Choose a map item at the entry point.");
      return obr.scene.setMetadata({ [CHARACTER_ENTRY]: position });
    }
    if (action === "generic-actions") {
      return writeGenericActions(obr, item.id, data.changes, {
        gm: true, current, order: data.order, allowDelete: actor.connectionId === authority.self.connectionId,
      });
    }
    if (action === "stats") {
      checked(typeof data.expected === "string" && data.expected.length <= 4000 && typeof data.editable === "boolean", "Invalid token stats.");
      return writeTokenStats(obr, item.id, data.scores, { gm: true, editable: data.editable, expected: data.expected,
        current, details: data.details, armorClass: data.armorClass, saves: data.saves, skillBonuses: data.skillBonuses });
    }
    if (action === "room-setting") {
      const { key, value } = data;
      const toggles = [ABOVE_FOG, COMBINE_COMBAT_CHAT, HABBO_MODE, HIDE_MONSTER_ROLLS, ROLL_DAMAGE_FROM_COMBAT_LOG];
      checked(toggles.includes(key) && typeof value === "boolean" ||
        key === REQUIRE_HIT_CONFIRM && HIT_CONFIRM_MODES.includes(value) ||
        key === HABBO_SCALE && typeof value === "number" && normalizeHabboScale(value) === value,
      "This room setting is unavailable.");
      return obr.room.setMetadata({ [key]: value });
    }
    if (roomAction) {
      const draft = catalogSnapshot(room);
      if (action === "definition") {
        checked(id(data.id) && record(data.definition), "Invalid combat definition.");
        if (room.catalog?.[data.id]) checked(room.catalog[data.id].kind === data.definition.kind, "This definition changed. Reopen it.");
        draft.catalog = { [data.id]: data.definition };
        draft.spellSounds = {};
      } else if (action === "spell-sounds") {
        checked(id(data.id) && record(data.sounds), "Invalid spell sounds.");
        draft.catalog = {};
        draft.spellSounds = { [data.id]: data.sounds };
      } else {
        if (typeof data.enabled === "boolean") draft.enabled = data.enabled;
        else {
          checked(FRIENDLY_FIRE_MODES.includes(data.friendlyFire), "Choose a friendly fire setting.");
          draft.friendlyFire = data.friendlyFire;
        }
        draft.catalog = {};
        draft.spellSounds = {};
      }
      const next = { ...room };
      importCatalog(next, draft);
      writeSkills(obr, "gm", next);
      await obr.broadcast.sendMessage(SKILL_CHANGED, {}, { destination: "ALL" }).catch(console.error);
      return;
    }
    const before = tokenProfile(item);
    const next = withTokenGrants(room, [item]);
    let patch, grant;
    if (action === "token-definition") {
      const previous = before.combatDefinitions?.[data.id] ?? room.catalog?.[data.id];
      const source = readChronicleToken(previous?.chronicleToken);
      checked(source?.id === item.id && previous?.kind === data.definition?.kind, "Choose a definition owned by this token.");
      const definition = { ...data.definition, chronicleToken: source };
      importCatalog({ ...room }, { ...catalogSnapshot(room), spellSounds: {}, catalog: { [data.id]: definition } });
      patch = { combatDefinitions: { ...before.combatDefinitions, [data.id]: definition } };
    } else if (action === "grant") {
      let imported;
      if (data.granted && id(data.sourceId) && !Object.hasOwn(before.combatDefinitions ?? {}, data.id)) {
        const [source] = await obr.scene.items.getItems([data.sourceId]);
        const previous = tokenProfile(source).combatDefinitions?.[data.id] ?? room.catalog?.[data.id];
        const tag = readChronicleToken(previous?.chronicleToken);
        if (isCharacter(source) && tag?.id === source.id) {
          imported = { ...previous, chronicleToken: chronicleTokenTag(item, tag.source) };
          next.catalog = { ...next.catalog, [data.id]: imported };
        }
      }
      const entry = catalogEntries(next).find(entry => entry.id === data.id && entry.kind === data.kind);
      checked(entry && !entry.always && entry.id !== DEFAULT_WEAPON && typeof data.granted === "boolean", "Choose a grant to change.");
      checked(data.parameters === undefined || record(data.parameters) && Object.entries(data.parameters).every(([key, value]) =>
        entry.fields?.includes(key) && validSpellParameter(entry.id, value, key)), "Invalid spell parameters.");
      grant = updateGrant(next, item.id, entry, data.granted, data.parameters);
      patch = { grants: tokenGrants(next, item.id), ...(imported ? {
        combatDefinitions: { ...before.combatDefinitions, [data.id]: imported },
      } : {}) };
    } else if (action === "team") {
      checked(TEAMS.includes(data.team) && typeof data.assigned === "boolean", "Choose a valid team.");
      const teams = (tokenGrants(next, item.id).teams ?? []).filter(value => value !== data.team);
      if (data.assigned) teams.push(data.team);
      patch = { grants: { ...tokenGrants(next, item.id), teams } };
    } else if (action === "equipment") {
      const { field, value } = data;
      const equipment = tokenEquipment(item);
      if (field === "facing") {
        checked(FACINGS.some(([angle]) => angle === value), "Choose a valid facing direction.");
        equipment.facing = value;
      } else {
        checked(["weapon", "rangedWeapon"].includes(field) && (value === "" || id(value)), "Choose an equipment slot.");
        const kind = field === "weapon" ? "weapon" : "ranged-weapon";
        const grants = tokenGrants(next, item.id)[field === "weapon" ? "weapons" : "rangedWeapons"] ?? [];
        checked(!value || field === "weapon" && value === DEFAULT_WEAPON ||
          grants.includes(value) && catalogEntries(next).some(entry => entry.id === value && entry.kind === kind), "This equipment is unavailable.");
        if (value) equipment[field] = value;
        else delete equipment[field];
      }
      patch = { equipment };
    } else {
      checked(Number.isInteger(data.index) && data.index >= 0 && data.index < 10, "Choose a quickbar slot.");
      const slot = normalizeQuickbar(data.value);
      checked(data.value === null || slot, "This quickbar action is unavailable.");
      const actionKey = quickbarActionKey(slot);
      if (actionKey) {
        const effects = slot.kind === "effect" ? conditionCatalog(await obr.room.getMetadata()) : {};
        checked(gmQuickbarActions(next, item, effects).some(entry => entry.key === actionKey),
          "This action isn’t granted to the token.");
      }
      const quickbar = quickbarSlots(before.quickbar);
      quickbar[data.index] = slot;
      patch = { quickbar };
    }
    await updateTokenProfile(obr, item.id, { gm: true, current }, profile => {
      checked(Object.keys(patch).every(key => equal(profile[key], before[key])), "The token changed. Review it and try again.");
      if (grant?.id) {
        const quickbar = fillQuickbar(profile.quickbar, addedQuickbarGrants(profile.grants, patch.grants));
        if (quickbar !== profile.quickbar) return { ...profile, ...patch, quickbar };
      }
      return { ...profile, ...patch };
    });
    await obr.broadcast.sendMessage(SKILL_CHANGED, grant?.id ? { grant } : {}, { destination: "ALL" }).catch(console.error);
  };
}
