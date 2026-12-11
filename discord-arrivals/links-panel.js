import { ARRIVAL, character } from "./model.mjs?v=0.1.12";
import { canLinkToken, linkedToken, savedLinks, updatePlayerLink } from "./links.mjs?v=0.1.12";

const byId = id => document.getElementById(id);
const shortId = id => id.slice(-8);
const tokenLabel = token => (token.name || "Unnamed token") + " · " + shortId(token.id);

export function setupLinkManager(obr) {
  const panel = byId("gm-links");
  const list = byId("link-list");
  const form = byId("edit-link");
  const target = byId("link-target");
  const restore = byId("restore-link-token");
  const feedback = byId("link-status");
  const search = byId("find-link");
  let subscriptions;
  let room;
  let party = [];
  let tokens = new Map();
  let sceneReady = false;
  let tokenEvent = 0;
  let sceneEpoch = 0;
  let selected;
  let busy = false;

  const playerLabel = (id, fallback) => party.find(player => player.id === id)?.name ||
    (fallback ? fallback + " · offline" : "Offline player · " + shortId(id));

  function render() {
    const links = savedLinks(room);
    const owners = new Set(links.map(({ playerId }) => playerId));
    const claimed = new Set(links.map(({ link }) => link.tokenId));
    const profiles = new Set(links.map(({ link }) => link.profile));
    const records = links.map(({ playerId, link }) => {
      const token = tokens.get(link.tokenId);
      const player = playerLabel(playerId, token?.name);
      const description = token ? tokenLabel(token) : "Token outside this scene or missing · " + shortId(link.tokenId);
      const mismatch = token && !linkedToken([token], link, playerId);
      return { playerId, link, player, description: mismatch ? description + " · ownership or profile mismatch" : description };
    }).sort((a, b) => a.player.localeCompare(b.player) || a.playerId.localeCompare(b.playerId));
    const query = search.value.trim().toLocaleLowerCase();
    const visible = records.filter(({ player, description }) => (player + " " + description).toLocaleLowerCase().includes(query));
    list.replaceChildren(...visible.map(({ playerId, player, description }) => {
      const row = document.createElement("li");
      const button = document.createElement("button");
      button.type = "button";
      button.setAttribute("aria-pressed", String(selected === playerId));
      const name = document.createElement("strong");
      name.textContent = player;
      const info = document.createElement("small");
      info.textContent = description;
      button.append(name, info);
      button.onclick = () => {
        selected = playerId;
        feedback.textContent = "";
        target.replaceChildren();
        render();
        (target.disabled ? byId("unlink-player") : target).focus();
      };
      button.disabled = busy;
      row.append(button);
      return row;
    }));
    byId("empty-links").textContent = !room ? "Loading saved links…" :
      links.length ? "No matching links." : "No players are linked yet.";
    byId("empty-links").hidden = visible.length > 0;
    const row = records.find(record => record.playerId === selected);
    form.hidden = !row;
    if (row) {
      byId("edit-link-title").textContent = row.player;
      const prior = target.value;
      const candidates = [...tokens.values()].filter(token => canLinkToken(token, row.playerId, row.link.profile) &&
        (token.id === row.link.tokenId || !claimed.has(token.id)));
      target.replaceChildren(new Option(sceneReady ? "Choose an owned token" : "Open a scene to choose a token", ""),
        ...candidates.map(token => new Option(tokenLabel(token), token.id)));
      target.value = candidates.some(token => token.id === prior) ? prior :
        candidates.some(token => token.id === row.link.tokenId) ? row.link.tokenId : "";
      target.disabled = busy || !sceneReady || !candidates.length;
      byId("save-player-link").disabled = target.disabled || !target.value || target.value === row.link.tokenId;
      byId("unlink-player").disabled = busy;
      byId("link-target-help").textContent = sceneReady && !candidates.length ?
        "No eligible tokens for this player are in the scene." : "";
    }
    const restored = restore.value;
    const orphans = [...tokens.values()].filter(token => {
      const profile = token.metadata?.[ARRIVAL]?.profile;
      return token.createdUserId && profile && !owners.has(token.createdUserId) && !claimed.has(token.id) && !profiles.has(profile);
    });
    byId("restore-link").hidden = !orphans.length;
    restore.replaceChildren(new Option("Choose a verified arrival token", ""),
      ...orphans.map(token => new Option(tokenLabel(token) + " · " + playerLabel(token.createdUserId, token.name), token.id)));
    if (orphans.some(token => token.id === restored)) restore.value = restored;
    restore.disabled = busy;
    byId("restore-player-link").disabled = busy || !restore.value;
  }

  async function change(playerId, tokenId) {
    if (busy || !subscriptions) return;
    const scope = subscriptions;
    const epoch = sceneEpoch;
    const expected = savedLinks(room).find(row => row.playerId === playerId)?.link;
    const current = () => subscriptions === scope && (tokenId === null || epoch === sceneEpoch);
    busy = true;
    feedback.textContent = "";
    render();
    try {
      await updatePlayerLink(obr, { playerId, tokenId, expected, current });
      if (subscriptions !== scope) return;
      const latest = await obr.room.getMetadata();
      if (subscriptions !== scope) return;
      room = latest;
      if (tokenId === null && selected === playerId) selected = undefined;
      else if (tokenId !== null) selected = playerId;
      feedback.textContent = tokenId === null ? "Player link removed." : "Player link saved.";
    } catch (error) {
      if (subscriptions === scope) feedback.textContent = error.message || "Couldn’t update the player link.";
    } finally {
      if (subscriptions === scope) { busy = false; render(); }
    }
  }

  target.onchange = render;
  restore.onchange = render;
  search.oninput = render;
  form.onsubmit = event => {
    event.preventDefault();
    if (selected && target.value) void change(selected, target.value);
  };
  byId("unlink-player").onclick = () => { if (selected) void change(selected, null); };
  byId("restore-link").onsubmit = event => {
    event.preventDefault();
    const token = tokens.get(restore.value);
    if (token) void change(token.createdUserId, token.id);
  };

  function setTokens(items) {
    const next = new Map();
    let changed = false;
    for (const item of items) {
      if (!character(item)) continue;
      next.set(item.id, item);
      const previous = tokens.get(item.id);
      if (!previous || item.name !== previous.name || item.createdUserId !== previous.createdUserId ||
          item.metadata?.[ARRIVAL]?.profile !== previous.metadata?.[ARRIVAL]?.profile) changed = true;
    }
    if (!changed && tokens.size === next.size) return;
    tokens = next;
    render();
  }

  function close() {
    panel.hidden = true;
    const previous = subscriptions;
    subscriptions = undefined;
    previous?.forEach(stop => stop());
    ++sceneEpoch;
    selected = room = undefined;
    party = [];
    tokens.clear();
    sceneReady = busy = false;
    target.replaceChildren();
  }

  function open() {
    if (subscriptions) return;
    panel.hidden = false;
    feedback.textContent = "";
    render();
    const scope = subscriptions = [];
    const current = () => subscriptions === scope;
    let roomEvent = false;
    let partyEvent = false;
    let readyEvent = false;
    const fail = error => { if (current()) feedback.textContent = error.message || "Couldn’t load player links."; };

    function readScene(ready) {
      const epoch = ++sceneEpoch;
      const version = tokenEvent;
      sceneReady = ready;
      tokens.clear();
      target.replaceChildren();
      render();
      if (ready) void obr.scene.items.getItems().then(items => {
        if (current() && epoch === sceneEpoch && version === tokenEvent) setTokens(items);
      }).catch(fail);
    }
    scope.push(
      obr.room.onMetadataChange(next => {
        roomEvent = true;
        if (room && JSON.stringify(savedLinks(room)) === JSON.stringify(savedLinks(next))) return;
        room = next;
        render();
      }),
      obr.party.onChange(next => {
        partyEvent = true;
        if (party.length === next.length && next.every(player =>
          party.some(previous => previous.id === player.id && previous.name === player.name))) return;
        party = next;
        render();
      }),
      obr.scene.onReadyChange(ready => { readyEvent = true; readScene(ready); }),
      obr.scene.items.onChange(items => { if (sceneReady) { ++tokenEvent; setTokens(items); } }),
    );
    void obr.room.getMetadata().then(next => { if (current() && !roomEvent) { room = next; render(); } }).catch(fail);
    void obr.party.getPlayers().then(next => { if (current() && !partyEvent) { party = next; render(); } }).catch(fail);
    void obr.scene.isReady().then(ready => { if (current() && !readyEvent) readScene(ready); }).catch(fail);
  }

  window.addEventListener("pagehide", close, { once: true });
  return { open, close };
}
