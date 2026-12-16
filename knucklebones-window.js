import { randomFace } from "./dice.js?v=4.8.26";
import { markHudInteraction, restoreHudMoveFocus } from "./chat-shortcut.js?v=4.8.26";
import { cleanHotbarPlacement } from "./hotbar.js?v=4.8.26";
import { openHotbarOutline } from "./hotbar-outline.js?v=4.8.26";
import { normalizeAppearance, readAppearanceStorage } from "./appearance.js?v=4.8.26";
import { canEditDiceDuelRules, duelName, diceDuelRules, diceDuelStep, newDiceDuel, DUEL, DEFAULT_DUEL_RULES, DUEL_COMMAND, DUEL_NETWORK, DUEL_PLACEMENT, DUEL_VIEW } from "./knucklebones.js?v=4.8.26";

export function setupDiceDuel(obr, buildOutline) {
  const connection = obr.player.getConnectionId();
  const storageKey = JSON.stringify([DUEL, obr.room.id, obr.player.id]);
  let game, view, placement, pending = Promise.resolve();
  let position;
  let preferredRules = DEFAULT_DUEL_RULES;
  try {
    position = cleanHotbarPlacement(JSON.parse(localStorage.getItem(storageKey)));
    preferredRules = diceDuelRules(JSON.parse(localStorage.getItem(storageKey + "/rules"))) ?? preferredRules;
  } catch {}
  const send = (topic, data, destination) => obr.broadcast.sendMessage(topic, data, { destination });
  const publish = async () => {
    if (view && game) await send(DUEL_VIEW, { window: view.id, game, self: game.testing ? game.connections[game.turn] : await connection }, "LOCAL");
  };
  const run = operation => {
    const result = pending.then(operation);
    pending = result.catch(error => {
      console.warn("Overhead Chat dice duel", error);
      void obr.notification.show(error.message || "Couldn’t update the dice duel.").catch(console.error);
    });
  };
  const clearPlacement = () => {
    placement?.dispose();
    placement = undefined;
  };

  async function show(frame, fixed) {
    const [width, height] = await Promise.all([obr.viewport.getWidth(), obr.viewport.getHeight()]);
    const size = fixed?.size ?? { width: Math.min(372, width), height: Math.min(532, height) };
    const travelX = Math.max(0, width - size.width), travelY = Math.max(0, height - size.height);
    const geometry = fixed ?? {
      size, travelX, travelY, left: position ? travelX * position.x : Math.max(0, travelX - 12),
      top: position ? travelY * position.y : Math.min(72, travelY),
    };
    const previous = view;
    const id = crypto.randomUUID();
    const url = new URL("./knucklebones.html?v=4.8.26", import.meta.url);
    url.searchParams.set("window", id);
    if (frame) url.searchParams.set("placement", JSON.stringify(frame));
    markHudInteraction(obr);
    view = { id, geometry };
    try {
      await obr.popover.open({ id: DUEL + "/" + id, url: url.href, ...size, marginThreshold: 0,
        hidePaper: true, disableClickAway: true, anchorReference: "POSITION",
        anchorPosition: { left: geometry.left, top: geometry.top },
        anchorOrigin: { horizontal: "LEFT", vertical: "TOP" }, transformOrigin: { horizontal: "LEFT", vertical: "TOP" } });
    } catch (error) {
      view = previous;
      throw error;
    }
    if (previous) await obr.popover.close(DUEL + "/" + previous.id).catch(console.error);
  }

  async function close() {
    clearPlacement();
    const closing = view;
    view = undefined;
    if (closing) await obr.popover.close(DUEL + "/" + closing.id);
  }

  async function play(action) {
    if (!game) return;
    const self = game.testing ? game.connections[game.turn] : await connection;
    action = { ...action, revision: game.revision };
    if (action.type === "roll") {
      if (game.phase !== "playing" || game.die || game.connections[game.turn] !== self) return;
      let settings;
      try { settings = JSON.parse(readAppearanceStorage(obr)); } catch {}
      try {
        const { simulateTray } = await import("./native-dice.js?v=4.8.26");
        const { values, replay, duration } = await simulateTray([6]);
        Object.assign(action, { face: values[0], replay, duration });
      } catch (error) {
        console.warn("Overhead Chat dice duel physics unavailable", error);
        action.face = randomFace(6);
      }
      action.colors = normalizeAppearance(settings, await obr.player.getRole());
    }
    const next = diceDuelStep(game, self, action);
    if (!next) return;
    const peer = game.connections.find(id => id !== self);
    if (!game.testing) await send(DUEL_NETWORK, { id: game.id, to: peer, ...action }, "REMOTE");
    game = next;
    await publish();
    if (action.type === "accept" || action.type === "place") scheduleRoll();
  }

  function scheduleRoll() {
    if (game?.phase === "playing" && !game.die) run(() => play({ type: "roll" }));
  }

  async function local({ command, data, window }) {
    if (command === "self") {
      if (await obr.player.getRole() !== "GM") throw Error("Only the GM can test both sides.");
      if (game && !["closed", "finished"].includes(game.phase)) throw Error("Close your current dice duel first.");
      const self = await connection;
      const previous = game;
      game = { ...newDiceDuel(crypto.randomUUID(), [self, self + "/test"], ["Side 1", "Side 2"], preferredRules),
        phase: "playing", testing: true };
      try { await show(); }
      catch (error) { game = previous; throw error; }
      await publish();
      scheduleRoll();
      return;
    }
    if (command === "invite") {
      if (game && !["closed", "finished"].includes(game.phase)) throw Error("Close your current dice duel first.");
      const self = await connection;
      const opponent = (await obr.party.getPlayers()).find(player => player.connectionId === data?.opponent);
      if (!opponent || opponent.id === obr.player.id) throw Error("That player is no longer connected.");
      const id = crypto.randomUUID();
      const names = [duelName(await obr.player.getName()), duelName(opponent.name)];
      const next = newDiceDuel(id, [self, opponent.connectionId], names, preferredRules);
      const previous = game;
      game = next;
      try {
        await show();
        await send(DUEL_NETWORK, { id, to: opponent.connectionId, type: "invite", rules: next.rules }, "REMOTE");
      } catch (error) {
        game = previous;
        await close();
        throw error;
      }
      return publish();
    }
    if (!view || window !== view.id || !game) return;
    if (command === "ready") return publish();
    if (command === "rules") {
      const rules = diceDuelRules(data);
      if (!rules) throw Error("Keep at least one dice duel rule enabled.");
      if (placement || !canEditDiceDuelRules(game, game.connections.indexOf(await connection))) return;
      if (game.testing) {
        game = { ...game, rules };
      } else {
        const revision = game.revision + 1;
        await send(DUEL_NETWORK, { id: game.id, to: game.connections[1], type: "rules", rules, revision }, "REMOTE");
        game = { ...game, rules, revision };
      }
      preferredRules = rules;
      try { localStorage.setItem(storageKey + "/rules", JSON.stringify(rules)); } catch {}
      return publish();
    }
    if (command === "dismiss") {
      try { await play({ type: "leave" }); }
      finally { game = undefined; await close(); await restoreHudMoveFocus(obr); }
      return;
    }
    if (command === "place-window" && !placement) {
      if (!await obr.scene.isReady()) throw Error("Open a scene to move the dice duel.");
      const { size, ...frame } = view.geometry;
      frame.id = crypto.randomUUID();
      placement = { id: frame.id, dispose: openHotbarOutline(obr, DUEL_PLACEMENT.outlineChannel + "/" + frame.id, size, buildOutline) };
      try { await show(frame, view.geometry); }
      catch (error) { clearPlacement(); throw error; }
      return;
    }
    if (placement && data?.id === placement.id && ["move", "cancel-placement"].includes(command)) {
      const old = position;
      if (command === "move") {
        const next = cleanHotbarPlacement(data);
        if (!next) return;
        position = next;
      }
      try { await show(undefined, command === "cancel-placement" ? view.geometry : undefined); }
      catch (error) {
        position = old;
        await send(DUEL_PLACEMENT.errorChannel, data.id, "LOCAL");
        throw error;
      }
      clearPlacement();
      try { localStorage.setItem(storageKey, JSON.stringify(position)); } catch {}
      return;
    }
    if (command === "action" && !placement && data?.revision === game.revision && ["accept", "place"].includes(data.type)) {
      try {
        if (data.type === "accept" && game.phase === "invited" && game.connections[1] === await connection) {
          await send(DUEL_NETWORK, { id: game.id, to: game.connections[0], type: "accept-request", revision: game.revision }, "REMOTE");
        } else if (data.type === "place") await play({ type: "place", lane: data.lane, slot: data.slot });
      } finally { await publish(); }
    }
  }

  async function remote(sender, packet) {
    const self = await connection;
    if (sender === self || packet?.to !== self || !/^[0-9a-f-]{36}$/i.test(packet.id ?? "")) return;
    if (packet.type === "invite") {
      const challenger = (await obr.party.getPlayers()).find(player => player.connectionId === sender && player.id !== obr.player.id);
      const rules = diceDuelRules(packet.rules);
      if (!challenger || !rules || game?.id === packet.id) return;
      if (game && !["closed", "finished"].includes(game.phase)) {
        await send(DUEL_NETWORK, { id: packet.id, to: sender, type: "leave", revision: 0 }, "REMOTE");
        return;
      }
      game = newDiceDuel(packet.id, [sender, self], [duelName(challenger.name), duelName(await obr.player.getName())], rules);
      try { await show(); }
      catch (error) {
        await play({ type: "leave" }).catch(console.error);
        game = undefined;
        throw error;
      }
      return publish();
    }
    if (game?.id !== packet.id || game.testing) return;
    const [inviter, invitee] = game.connections;
    if (game.phase === "invited" && packet.type === "rules" && sender === inviter && self === invitee) {
      const rules = diceDuelRules(packet.rules);
      if (!rules || !Number.isSafeInteger(packet.revision) || packet.revision <= game.revision) return;
      game = { ...game, rules, revision: packet.revision };
      return publish();
    }
    if (game.phase === "invited" && packet.type === "accept-request" && sender === invitee && self === inviter) {
      if (packet.revision !== game.revision) return;
      const acceptance = { type: "accept", revision: game.revision };
      const next = diceDuelStep(game, invitee, acceptance);
      await send(DUEL_NETWORK, { id: game.id, to: invitee, ...acceptance }, "REMOTE");
      game = next;
      await publish();
      scheduleRoll();
      return;
    }
    if (packet.type === "accept" && (sender !== inviter || self !== invitee)) return;
    const next = diceDuelStep(game, packet.type === "accept" ? self : sender, packet);
    if (!next) return;
    game = next;
    await publish();
    if (packet.type === "accept" || packet.type === "place") scheduleRoll();
  }

  obr.broadcast.onMessage(DUEL_COMMAND, async ({ connectionId, data }) => {
    if (connectionId === await connection && data) run(() => local(data));
  });
  obr.broadcast.onMessage(DUEL_NETWORK, ({ connectionId, data }) => run(() => remote(connectionId, data)));
  obr.party.onChange(players => run(async () => {
    if (!game || game.testing || ["closed", "finished"].includes(game.phase)) return;
    const self = await connection;
    const peer = game.connections.find(id => id !== self);
    if (!players.some(player => player.connectionId === peer)) {
      game = diceDuelStep(game, peer, { type: "leave", revision: game.revision });
      await publish();
    }
  }));
}
