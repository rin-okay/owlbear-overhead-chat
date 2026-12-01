import { characterLibraryKey, CHARACTER_ENTRY, characterForItem, readCharacterLibrary, setPlayerCharacter, setSavedCharacterOwner } from "./player-characters.js?v=3.4.0";
import { skillConnections } from "./skills.js?v=3.2.15";

export function setupCharacterAssignment(obr, byId, currentItem, sceneVersion) {
  const registered = byId("register-character");
  const owner = byId("character-owner");
  const summary = byId("character-status");
  const list = byId("character-library");
  const entryStatus = byId("character-entry-status");
  const setEntry = byId("set-character-entry");
  const clearEntry = byId("clear-character-entry");
  let players = [];
  let busy = false;
  let allowed = false;
  let ownerOptions, listState;

  function render(item = currentItem(), enabled = allowed) {
    allowed = enabled;
    const library = readCharacterLibrary(obr);
    const entry = characterForItem(library, item);
    const known = new Map(players.map((p) => [p.id, p.name || (p.id === obr.player.id ? "You (GM)" : p.id)]));
    const existing = entry?.owner ?? (known.has(item?.createdUserId) && item.createdUserId !== obr.player.id ? item.createdUserId : "");
    if (existing && !known.has(existing)) known.set(existing, existing + " (offline)");
    const options = JSON.stringify([...known]);
    const fillOwners = (select) => select.replaceChildren(new Option("Unassigned", ""),
      ...[...known].map(([id, name]) => new Option(name, id)));
    if (ownerOptions !== options) {
      ownerOptions = options;
      fillOwners(owner);
    }
    owner.value = existing;
    registered.checked = Boolean(entry);
    registered.disabled = !item || !enabled || busy;
    owner.disabled = !entry || !enabled || busy;
    setEntry.disabled = clearEntry.disabled = !enabled || busy;
    const state = JSON.stringify([options, enabled, busy,
      library.characters.map((record) => [record.id, record.owner, record.art.token.name]).sort()]);
    if (state === listState) return;
    listState = state;
    const elements = library.characters.slice().sort((a, b) => a.art.token.name.localeCompare(b.art.token.name)).map((record) => {
      const row = document.createElement("li");
      const label = document.createElement("label");
      const select = document.createElement("select");
      label.append(record.art.token.name, select);
      row.append(label);
      fillOwners(select);
      if (record.owner && !known.has(record.owner)) select.add(new Option(record.owner + " (offline)", record.owner));
      select.value = record.owner;
      select.disabled = !enabled || busy;
      select.addEventListener("change", () => void save(() => {
        const version = sceneVersion();
        return setSavedCharacterOwner(obr, record.id, select.value, () => allowed && sceneVersion() === version);
      }, "Player owner saved."));
      return row;
    });
    if (!elements.length) {
      const empty = document.createElement("li");
      empty.textContent = "No registered player characters.";
      elements.push(empty);
    }
    list.replaceChildren(...elements);
  }

  async function refresh() {
    const version = sceneVersion();
    const { self, gm, players: party } = await skillConnections(obr);
    if (version !== sceneVersion()) return;
    players = [...new Map(party.map((p) => [p.id, p])).values()];
    render(currentItem(), self.role === "GM" && gm?.connectionId === self.connectionId && allowed);
  }

  async function save(action, message) {
    if (!allowed || busy) return;
    busy = true;
    summary.textContent = "";
    try {
      await action();
      summary.textContent = message;
    } catch (error) {
      summary.textContent = error.message;
    } finally {
      busy = false;
      render();
    }
  }

  function update() {
    const item = currentItem();
    if (!item) return;
    const version = sceneVersion();
    const current = () => allowed && sceneVersion() === version && currentItem()?.id === item.id;
    const enroll = registered.checked;
    const player = owner.value;
    return save(() => setPlayerCharacter(obr, item.id, { registered: enroll, owner: player, current }),
      enroll ? "Saved to the player character library." : "Removed from the player character library.");
  }

  function showEntry(metadata) {
    const point = Object.hasOwn(metadata, CHARACTER_ENTRY) ? metadata[CHARACTER_ENTRY]
      : metadata["chat.overhead.discord-arrivals/config"]?.spawn;
    entryStatus.textContent = point ? `Character entry · ${Math.round(point.x)}, ${Math.round(point.y)}`
      : "No character entry point set for this scene.";
  }

  async function writeEntry(useSelection) {
    const version = sceneVersion();
    const { self, gm } = await skillConnections(obr);
    if (!allowed || version !== sceneVersion() || self.role !== "GM" || self.connectionId !== gm?.connectionId) return;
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

  registered.addEventListener("change", () => void update());
  owner.addEventListener("change", () => void update());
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
