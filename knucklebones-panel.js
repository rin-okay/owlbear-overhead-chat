import OBR from "./obr.js";
import { hudMoveActive, markHudInteraction, restoreHudMoveFocus } from "./chat-shortcut.js?v=4.9.11";
import { d6Pips } from "./dice-faces.js?v=4.9.11";
import { decodeReplay } from "./dice-replay.js?v=4.9.11";
import { setupHotbarPlacement } from "./hotbar-placement.js?v=4.9.11";
import { diceDuelLaneGroups, diceDuelScores, DUEL_VIEW, DUEL_PLACEMENT, LANES, SLOTS, sendDiceDuelCommand } from "./knucklebones.js?v=4.9.11";

const params = new URLSearchParams(location.search);
const windowId = params.get("window");
let frame;
try { frame = JSON.parse(params.get("placement")); } catch {}
const header = document.querySelector("h1");
const boards = document.querySelector("#boards");
const views = [...boards.querySelectorAll(".board")].map(board => ({
  board,
  score: board.querySelector(".player-score"),
  lanes: board.querySelector(".lanes"),
  field: board.querySelector(".roll-field"),
  canvas: board.querySelector("canvas"),
  die: board.querySelector(".rolled-die"),
}));
const status = document.querySelector("#status");
const lobby = document.querySelector("#lobby");
const inviteMessage = document.querySelector("#invite-message");
const accept = document.querySelector("#accept");
const captureNotice = document.querySelector("#capture");
const move = document.querySelector("#move");
const rulesMenu = document.querySelector("#rules-menu");
const results = document.querySelector("#results");
const resultTitle = document.querySelector("#result-title");
const resultScore = document.querySelector("#result-score");
const rematch = document.querySelector("#rematch");
const rematchNote = document.querySelector("#rematch-note");
const send = (command, data) => sendDiceDuelCommand(OBR, command, data, windowId);
let current, ownSide, busy, animating;
let lastRoll, moveFocusFrame;

function resumeMovement() {
  if (frame || moveFocusFrame !== undefined || !hudMoveActive(OBR)) return;
  moveFocusFrame = requestAnimationFrame(() => {
    moveFocusFrame = undefined;
    if (rulesMenu.matches(":popover-open") || !hudMoveActive(OBR)) return;
    markHudInteraction(OBR);
    void restoreHudMoveFocus(OBR).catch(console.error);
  });
}

function shapedDie({ face, colors, star }) {
  const tile = document.createElement("span");
  tile.className = star ? "die wild-star" : "die";
  tile.setAttribute("aria-hidden", "true");
  tile.style.setProperty("--die-edge", colors.border);
  tile.style.setProperty("--die-fill", colors.fill);
  tile.style.setProperty("--die-ink", colors.color);
  if (star) {
    tile.textContent = "★";
    return tile;
  }
  for (const place of d6Pips[face]) {
    const pip = document.createElement("i");
    pip.style.gridArea = (Math.floor(place / 3) + 1) + " / " + (place % 3 + 1);
    tile.append(pip);
  }
  return tile;
}

function action(type, fields = {}) {
  if (!current || busy || frame || (type === "place" && animating)) return;
  busy = true;
  render();
  void send("action", { type, revision: current.revision, ...fields }).catch(error => {
    busy = false;
    render();
    const message = error.message || "Couldn’t update the dice duel.";
    if (current.phase === "invited") inviteMessage.textContent = message;
    else void OBR.notification.show(message).catch(console.error);
  });
}

function slot(side, lane, index, matchSize) {
  const placed = current.boards[side][lane][index];
  const button = document.createElement("button");
  button.className = placed ? "slot filled" : "slot";
  if (matchSize === 2) button.classList.add("matching-pair");
  button.type = "button";
  button.disabled = Boolean(placed || !current.die || ownSide !== side || current.turn !== side ||
    current.phase !== "playing" || busy || animating || frame);
  button.setAttribute("aria-label", `${current.names[side]}, lane ${lane + 1}, slot ${index + 1}` +
    (placed?.star ? ", Wild 1s star worth 6, protected from captures" : placed ? ", die " + placed.face : "") +
    (matchSize > 1 ? ", matching group of " + matchSize : ""));
  if (placed) button.append(shapedDie(placed));
  else if (!button.disabled) {
    const place = () => action("place", { lane, slot: index });
    button.onclick = place;
    button.ondragover = event => {
      if (!event.dataTransfer.types.includes("application/x-overhead-die")) return;
      event.preventDefault();
      button.classList.add("drop-target");
    };
    button.ondragleave = () => button.classList.remove("drop-target");
    button.ondrop = event => {
      if (event.dataTransfer.getData("application/x-overhead-die") !== String(current.revision)) return;
      event.preventDefault();
      place();
      resumeMovement();
    };
  }
  return button;
}

function render() {
  if (!current) return;
  const { phase, names, turn, testing } = current;
  boards.hidden = phase === "invited";
  lobby.hidden = phase !== "invited";
  if (phase !== "finished" && results.open) results.close();
  accept.hidden = phase !== "invited" || ownSide !== 1;
  accept.disabled = Boolean(busy || frame);
  header.textContent = frame ? "Drag to move" : phase === "closed" ? "Duel closed" : testing ? "GM test" : "Dice duel";
  header.title = phase === "closed" ? names[current.left] + " left the dice duel." : header.textContent;
  if (phase === "invited") {
    inviteMessage.textContent = ownSide === 0 ? `Waiting for ${names[1]} to accept…` : `${names[0]} invited you to a dice duel.`;
    return;
  }
  const scores = diceDuelScores(current);
  views.forEach((view, index) => {
    const side = index === 0 ? 1 - ownSide : ownSide;
    const name = names[side];
    const score = scores[side];
    const rolling = phase === "playing" && turn === side;
    view.board.setAttribute("aria-label", name + "’s board");
    const label = document.createElement("strong");
    label.className = "player-name";
    label.classList.toggle("active", rolling);
    label.textContent = name;
    label.title = name;
    const points = document.createElement("span");
    points.textContent = score.total + " pts";
    points.title = `Lanes: ${score.lanes.join(" + ")}`;
    view.score.replaceChildren(label, points);
    view.lanes.replaceChildren(...Array.from({ length: LANES }, (_, lane) => {
      const group = document.createElement("div");
      group.className = "lane";
      const match = diceDuelLaneGroups(current.boards[side][lane]).find(indices => indices.length > 1) ?? [];
      if (match.length === SLOTS) group.classList.add("matching-trio");
      group.append(...Array.from({ length: SLOTS }, (_, row) => {
        const index = side === ownSide ? row : SLOTS - 1 - row;
        return slot(side, lane, index, match.includes(index) ? match.length : 0);
      }));
      return group;
    }));
    view.field.hidden = phase === "closed";
    view.field.classList.toggle("active", rolling);
    view.field.setAttribute("aria-label", name + "’s roll field");
    view.canvas.hidden = !rolling || !animating;
    view.die.replaceChildren();
    if (rolling && current.die && !animating) {
      const tile = shapedDie(current.die);
      tile.draggable = ownSide === side && !frame;
      tile.addEventListener("dragstart", event => {
        event.dataTransfer.setData("application/x-overhead-die", String(current.revision));
        event.dataTransfer.effectAllowed = "move";
      });
      tile.addEventListener("dragend", resumeMovement);
      view.die.append(tile);
    }
  });
  const capture = current.lastCapture;
  const notices = [];
  if (current.lastStar !== undefined) notices.push(`${names[current.lastStar]} turned three 1s into a star.`);
  if (capture) notices.push(`${names[capture.side]} captured ${capture.count === 1 ? "a " + capture.face : capture.count + " × " + capture.face}.`);
  captureNotice.textContent = notices.join(" ");
  if (phase === "finished") {
    const { winner, departed } = current;
    const order = winner === 1 ? [1, 0] : [0, 1];
    resultTitle.textContent = winner === null ? "Draw" : names[winner] + " wins";
    resultScore.textContent = order.map(side => scores[side].total).join("–");
    const requested = current.rematch?.includes(ownSide);
    rematch.disabled = Boolean(busy || requested || departed !== undefined);
    rematchNote.textContent = departed !== undefined ? names[departed] + " left the dice duel."
      : requested ? "Waiting for your opponent…" : current.rematch?.length ? "Your opponent wants a rematch." : "";
    status.textContent = "";
    if (!results.open && !frame) {
      results.showModal();
      resumeMovement();
    }
  } else if (phase === "closed") status.textContent = names[current.left] + " left the dice duel.";
  else if (!current.die || animating) status.textContent = `${names[turn]} is rolling…`;
  else status.textContent = (testing ? names[turn] + " rolled " : ownSide === turn ? "You rolled " : names[turn] + " rolled ") +
    current.die.face + (ownSide === turn ? ". Choose an empty slot." : ".");
}

async function showRoll(game, key) {
  const frames = decodeReplay(game.replay, 1);
  if (!frames.length || frame) { render(); return; }
  const { canvas } = views[game.turn === ownSide ? 1 : 0];
  animating = key;
  render();
  const { border, fill, color } = game.die.colors;
  try {
    const { animateTray } = await import("./dice-render.js?v=4.9.11");
    if (animating === key) await animateTray(canvas, [{ sides: 6, kept: true }], frames, game.duration,
      { edge: border, fill, ink: color }, { background: "#181321", pips: true, zoom: 3 });
  } catch (error) { console.warn("Overhead Chat dice duel animation unavailable", error); }
  finally {
    if (animating === key) {
      animating = undefined;
      render();
    }
  }
}

OBR.onReady(() => {
  const own = OBR.player.getConnectionId();
  OBR.broadcast.onMessage(DUEL_VIEW, async ({ connectionId, data }) => {
    if (data?.window !== windowId || connectionId !== await own) return;
    const opening = !current;
    current = data.game;
    ownSide = current.connections.indexOf(data.self);
    busy = false;
    if (!current.die) animating = undefined;
    const key = current.id + "/" + current.revision;
    if (current.die && lastRoll !== key) {
      lastRoll = key;
      void showRoll(current, key);
    } else render();
    if (opening) resumeMovement();
  });
  setupHotbarPlacement(OBR, move, frame, {
    ...DUEL_PLACEMENT, moveLabel: "Move dice duel. Right-click for rules.",
    send: (command, data) => send(command === "place" ? "place-window" : command, data),
  });
  const openRules = event => {
    if (!current || frame) return;
    event.preventDefault();
    if (!rulesMenu.matches(":popover-open")) rulesMenu.showPopover();
  };
  move.addEventListener("contextmenu", openRules);
  move.addEventListener("keydown", event => {
    if (event.key === "ContextMenu" || (event.shiftKey && event.key === "F10")) openRules(event);
  });
  document.addEventListener("pointerdown", () => markHudInteraction(OBR), true);
  for (const type of ["pointerup", "click"]) document.addEventListener(type, event => {
    if (!event.target.closest("#move, #close, #exit, #rules-menu")) resumeMovement();
  });
  rulesMenu.addEventListener("toggle", event => {
    if (event.newState === "closed") resumeMovement();
  });
  const focusHeartbeat = setInterval(() => {
    if (hudMoveActive(OBR) && document.hasFocus() && (frame || rulesMenu.matches(":popover-open"))) markHudInteraction(OBR);
  }, 500);
  window.addEventListener("pagehide", () => {
    clearInterval(focusHeartbeat);
    if (moveFocusFrame !== undefined) cancelAnimationFrame(moveFocusFrame);
  }, { once: true });
  const dismiss = () => void send("dismiss").catch(console.error);
  document.querySelector("#close").onclick = dismiss;
  document.querySelector("#exit").onclick = dismiss;
  rematch.onclick = () => action("rematch");
  results.addEventListener("cancel", event => event.preventDefault());
  document.addEventListener("keydown", event => { if (!frame && !results.open && event.key === "Escape" && !rulesMenu.matches(":popover-open")) dismiss(); });
  accept.onclick = () => action("accept");
  void send("ready").catch(console.error);
});
