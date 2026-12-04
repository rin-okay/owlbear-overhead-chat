import { characterEntry, characterLibraryKey, CHARACTER_ENTRY, characterForItem, readCharacterLibrary, requestGMCharacterPlacement, setPlayerCharacter, setSavedCharacterOwner } from "./player-characters.js?v=4.3.7";
import { skillConnections } from "./skills.js?v=4.3.6";

export function setupCharacterAssignment(obr, byId, currentItem, sceneVersion, access = {}) {
  const isHost = access.isHost ?? (() => true);
  const registered = byId("register-character");
  const playerCharacter = byId("token-player-character");
  const recurringNpc = byId("token-recurring-npc");
  const registrationStatus = byId("token-registration-status");
  const owner = byId("character-owner");
  const summary = byId("character-status");
  const savedCharacter = byId("character-library");
  const savedOwnerField = byId("library-owner-field");
  const savedOwner = byId("library-character-owner");
  const libraryStatus = byId("character-library-status");
  const placeToken = byId("place-saved-character");
  const entryStatus = byId("character-entry-status");
  const setEntry = byId("set-character-entry");
  const clearEntry = byId("clear-character-entry");
  let players = [];
  let busy = false;
  let allowed = false;
  let pendingRegistration;
  let displayedToken;
  const renderedOptions = new Map();

  function fillChoices(select, entries, selected) {
    const options = JSON.stringify(entries);
    if (renderedOptions.get(select) !== options) {
      select.replaceChildren(...entries.map(([label, id]) => new Option(label, id)));
      renderedOptions.set(select, options);
    }
    if (select.value !== selected) select.value = selected;
  }

  function render(item = currentItem(), enabled = allowed) {
    allowed = enabled;
    if (displayedToken !== item?.id) {
      displayedToken = item?.id;
      summary.textContent = registrationStatus.textContent = "";
    }
    const library = isHost() ? readCharacterLibrary(obr) : access.library();
    const entry = characterForItem(library, item);
    const kind = pendingRegistration && pendingRegistration.id === item?.id
      ? pendingRegistration.kind : entry ? entry.kind ?? "pc" : undefined;
    const known = new Map(players.map((p) => [p.id, p.name || (p.id === obr.player.id ? "You (GM)" : p.id)]));
    const existing = (entry?.kind === "npc" ? undefined : entry?.owner) ??
      (known.has(item?.createdUserId) && item.createdUserId !== obr.player.id ? item.createdUserId : "");
    const owners = (id) => [
      ["Unassigned", ""], ...[...known].map(([value, label]) => [label, value]),
      ...(id && !known.has(id) ? [[id + " (offline)", id]] : []),
    ];
    fillChoices(owner, owners(existing), existing);
    registered.checked = playerCharacter.checked = kind === "pc";
    recurringNpc.checked = kind === "npc";
    for (const box of [registered, playerCharacter, recurringNpc]) {
      box.disabled = !item || !enabled || busy || box.checked && !isHost();
    }
    owner.disabled = kind !== "pc" || !enabled || busy;
    setEntry.disabled = !enabled || busy;
    clearEntry.disabled = !enabled || busy || !isHost();

    const records = library.characters.slice().sort((a, b) => a.art.token.name.localeCompare(b.art.token.name));
    const selected = records.find(({ id }) => savedCharacter.value === id);
    fillChoices(savedCharacter, [
      [records.length ? "Choose a saved character" : "No saved characters", ""],
      ...records.map(({ id, art, kind }) => [art.token.name + (kind === "npc" ? " (NPC)" : ""), id]),
    ], selected?.id ?? "");
    savedCharacter.disabled = !records.length || !enabled || busy;
    savedOwnerField.hidden = !selected || selected.kind === "npc";
    placeToken.disabled = !selected || !enabled || busy;
    savedOwner.disabled = placeToken.disabled || savedOwnerField.hidden;
    if (!savedOwnerField.hidden) fillChoices(savedOwner, owners(selected.owner), selected.owner);
  }

  async function refresh() {
    const version = sceneVersion();
    const { self, gm, players: party } = await skillConnections(obr);
    if (version !== sceneVersion()) return;
    players = [...new Map(party.map((p) => [p.id, p])).values()];
    render(currentItem(), self.role === "GM" && Boolean(gm) && allowed);
  }

  async function save(action, message, feedback = summary) {
    if (!allowed || busy) return;
    busy = true;
    feedback.textContent = "";
    try {
      const result = await action();
      feedback.textContent = typeof message === "function" ? message(result) : message;
    } catch (error) {
      feedback.textContent = error.message;
    } finally {
      pendingRegistration = undefined;
      busy = false;
      render();
    }
  }

  function update(kind, enroll, feedback = summary) {
    const item = currentItem();
    if (!item || !allowed || busy) { render(); return; }
    const version = sceneVersion();
    const current = () => allowed && sceneVersion() === version && currentItem()?.id === item.id;
    const player = kind === "pc" ? owner.value : "";
    pendingRegistration = { id: item.id, kind: enroll ? kind : undefined };
    registered.checked = playerCharacter.checked = enroll && kind === "pc";
    recurringNpc.checked = enroll && kind === "npc";
    registered.disabled = playerCharacter.disabled = recurringNpc.disabled = owner.disabled = true;
    return save(async () => {
      if (isHost()) return setPlayerCharacter(obr, item.id, { registered: enroll, owner: player, kind, current });
      if (!enroll) throw Error("Only the host can unregister a character.");
      await access.delegate("register-character", { tokenId: item.id, owner: player, kind });
      await access.refreshed();
    },
      enroll ? (kind === "npc" ? "Saved as a recurring NPC." : "Saved as a player character.") : "Removed from the character library.",
      feedback);
  }

  function showEntry(metadata) {
    const point = characterEntry(metadata);
    entryStatus.textContent = point ? `Character entry · ${Math.round(point.x)}, ${Math.round(point.y)}`
      : "Character placement is disabled for this scene.";
  }

  async function writeEntry(useSelection) {
    const version = sceneVersion();
    const { self, gm } = await skillConnections(obr);
    if (!allowed || version !== sceneVersion() || self.role !== "GM" || !gm) return;
    if (!isHost()) {
      if (!useSelection) throw Error("Only the host can disable placement.");
      const selection = await obr.player.getSelection();
      if (selection?.length !== 1) throw Error("Select one item at the desired entry point on the map first.");
      await access.delegate("set-entry", { tokenId: selection[0] });
      return;
    }
    let entry = null;
    if (useSelection) {
      const selection = await obr.player.getSelection();
      const [item] = selection?.length === 1 ? await obr.scene.items.getItems(selection) : [];
      if (!Number.isFinite(item?.position?.x) || !Number.isFinite(item?.position?.y)) {
        throw Error("Select one item at the desired entry point on the map first.");
      }
      entry = { x: item.position.x, y: item.position.y };
    }
    if (version !== sceneVersion()) throw Error("The scene changed. Set the entry point again.");
    await obr.scene.setMetadata({ [CHARACTER_ENTRY]: entry });
    if (version === sceneVersion()) showEntry({ [CHARACTER_ENTRY]: entry });
  }

  registered.addEventListener("change", () => void update("pc", registered.checked));
  playerCharacter.addEventListener("change", () => void update("pc", playerCharacter.checked, registrationStatus));
  recurringNpc.addEventListener("change", () => void update("npc", recurringNpc.checked, registrationStatus));
  owner.addEventListener("change", () => void update("pc", true));
  savedCharacter.addEventListener("change", () => {
    libraryStatus.textContent = "";
    render();
  });
  placeToken.addEventListener("click", () => {
    const id = savedCharacter.value;
    if (!id) return;
    const version = sceneVersion();
    void save(async () => {
      placeToken.disabled = true;
      const result = isHost() ? await requestGMCharacterPlacement(obr, id) : await access.delegate("place-character", { id });
      if (version !== sceneVersion()) throw Error("The scene changed. Check the original scene for the token.");
      return result;
    }, ({ name, existing }) => existing ? name + " is already in this scene." : "Placed " + name + ".", libraryStatus);
  });
  savedOwner.addEventListener("change", () => {
    const id = savedCharacter.value;
    const ownerId = savedOwner.value;
    if (!id) return;
    const version = sceneVersion();
    void save(async () => {
      if (isHost()) return setSavedCharacterOwner(obr, id, ownerId, () => allowed && sceneVersion() === version);
      await access.delegate("character-owner", { id, owner: ownerId });
      await access.refreshed();
    },
      "Player owner saved.", libraryStatus);
  });
  for (const [button, useSelection] of [[setEntry, true], [clearEntry, false]]) {
    button.addEventListener("click", () => void writeEntry(useSelection).catch((error) => { entryStatus.textContent = error.message; }));
  }
  const reloadEntry = () => {
    const version = sceneVersion();
    void obr.scene.getMetadata().then((metadata) => {
      if (version === sceneVersion()) showEntry(metadata);
    }).catch(console.error);
  };
  obr.scene.onMetadataChange(showEntry);
  obr.scene.onReadyChange((ready) => { if (ready) reloadEntry(); });
  obr.party.onChange(() => void refresh().catch(console.error));
  window.addEventListener("storage", (event) => {
    if (event.key === characterLibraryKey(obr)) render();
  });
  reloadEntry();
  return { render, refresh };
}
