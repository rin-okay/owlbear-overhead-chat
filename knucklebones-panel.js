import OBR from "./obr.js";
import { markHudInteraction } from "./chat-shortcut.js?v=4.8.23";
import { decodeReplay } from "./dice-replay.js?v=4.8.23";
import { setupHotbarPlacement } from "./hotbar-placement.js?v=4.8.23";
import { diceDuelScores, DUEL_VIEW, DUEL_PLACEMENT, LANES, SLOTS, sendDiceDuelCommand } from "./knucklebones.js?v=4.8.23";

const params = new URLSearchParams(location.search);
const windowId = params.get("window");
let frame;
try { frame = JSON.parse(params.get("placement")); } catch {}
const header = document.querySelector("h1");
const players = document.querySelector("#players");
const lanes = document.querySelector("#lanes");
const margin = document.querySelector("#margin");
const canvas = margin.querySelector("canvas");
const die = document.querySelector("#die");
const status = document.querySelector("#status");
const accept = document.querySelector("#accept");
const captureNotice = document.querySelector("#capture");
const send = (command, data) => sendDiceDuelCommand(OBR, command, data, windowId);
const pips = [[], [4], [0, 8], [0, 4, 8], [0, 2, 6, 8], [0, 2, 4, 6, 8], [0, 2, 3, 5, 6, 8]];
let current, ownSide, busy, animating;
let lastRoll;

function shapedDie({ face, colors }) {
  const tile = document.createElement("span");
  tile.className = "die";
  tile.setAttribute("aria-hidden", "true");
  tile.style.setProperty("--die-edge", colors.border);
  tile.style.setProperty("--die-fill", colors.fill);
  tile.style.setProperty("--die-ink", colors.color);
  for (const place of pips[face]) {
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
    status.textContent = error.message || "Couldn’t update the dice duel.";
  });
}

function slot(side, lane, index) {
  const placed = current.boards[side][lane][index];
  const button = document.createElement("button");
  button.className = placed ? "slot filled" : "slot";
  button.type = "button";
  button.disabled = Boolean(placed || !current.die || ownSide !== side || current.turn !== side ||
    current.phase !== "playing" || busy || animating || frame);
  button.setAttribute("aria-label", `${current.names[side]}, lane ${lane + 1}, slot ${index + 1}` +
    (placed ? ", die " + placed.face : ""));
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
    };
  }
  return button;
}

function render() {
  if (!current) return;
  const { phase, names, turn, testing } = current;
  const showBoard = phase !== "invited";
  players.hidden = lanes.hidden = !showBoard;
  margin.hidden = phase !== "playing";
  accept.hidden = phase !== "invited" || ownSide !== 1;
  accept.disabled = Boolean(busy || frame);
  header.textContent = frame ? "Drag the frame to move" : testing ? "Dice duel · GM test" : "Dice duel";
  if (phase === "invited") {
    status.textContent = ownSide === 0 ? `Waiting for ${names[1]} to accept…` : `${names[0]} invited you to a dice duel.`;
    return;
  }
  const scores = diceDuelScores(current);
  players.replaceChildren(...names.map((name, index) => {
    const score = scores[index];
    const display = document.createElement("div");
    display.className = "player-score";
    const label = document.createElement("strong");
    label.className = "player-name";
    label.classList.toggle("active", phase === "playing" && turn === index);
    label.textContent = name;
    label.title = name;
    const points = document.createElement("span");
    points.textContent = score.total + " pts";
    points.title = `Lanes: ${score.lanes.join(" + ")} · Capture bonus: ${score.captures}`;
    display.append(label, points);
    return display;
  }));
  const capture = current.lastCapture;
  captureNotice.hidden = !capture;
  captureNotice.textContent = capture
    ? `${names[capture.side]} captured ${capture.count === 1 ? "a " + capture.face : capture.count + " × " + capture.face} (+${capture.face} pts).`
    : "";
  lanes.replaceChildren(...Array.from({ length: LANES }, (_, lane) => {
    const row = document.createElement("div");
    row.className = "lane";
    const number = document.createElement("span");
    number.className = "lane-number";
    number.textContent = lane + 1;
    for (let side = 0; side < 2; side++) {
      const group = document.createElement("div");
      group.className = "slots";
      group.append(...Array.from({ length: SLOTS }, (_, index) => slot(side, lane, index)));
      if (side === 1) row.append(number);
      row.append(group);
    }
    return row;
  }));
  die.replaceChildren();
  if (phase === "playing" && current.die && !animating) {
    const tile = shapedDie(current.die);
    tile.draggable = ownSide === turn && !frame;
    tile.addEventListener("dragstart", event => {
      event.dataTransfer.setData("application/x-overhead-die", String(current.revision));
      event.dataTransfer.effectAllowed = "move";
    });
    die.append(tile);
  }
  if (phase === "finished") status.textContent = current.winner === null
    ? `Draw at ${scores[0].total} points.`
    : `${names[current.winner]} wins ${scores[current.winner].total}–${scores[1 - current.winner].total}.`;
  else if (phase === "closed") status.textContent = names[current.left] + " left the dice duel.";
  else if (!current.die || animating) status.textContent = `${names[turn]} is rolling…`;
  else status.textContent = (testing ? names[turn] + " rolled " : ownSide === turn ? "You rolled " : names[turn] + " rolled ") +
    current.die.face + (ownSide === turn ? ". Choose an empty slot." : ".");
}

async function showRoll(game, key) {
  const frames = decodeReplay(game.replay, 1);
  if (!frames.length || frame) { canvas.hidden = true; render(); return; }
  animating = key;
  canvas.hidden = false;
  render();
  const { border, fill, color } = game.die.colors;
  try {
    const { animateTray } = await import("./dice-render.js?v=4.8.23");
    if (animating === key) await animateTray(canvas, [{ sides: 6, kept: true }], frames, game.duration,
      { edge: border, fill, ink: color });
  } catch (error) { console.warn("Overhead Chat dice duel animation unavailable", error); }
  finally {
    if (animating === key) {
      animating = undefined;
      canvas.hidden = true;
      render();
    }
  }
}

OBR.onReady(() => {
  const own = OBR.player.getConnectionId();
  OBR.broadcast.onMessage(DUEL_VIEW, async ({ connectionId, data }) => {
    if (data?.window !== windowId || connectionId !== await own) return;
    current = data.game;
    ownSide = current.connections.indexOf(data.self);
    busy = false;
    if (!current.die) {
      animating = undefined;
      canvas.hidden = true;
    }
    const key = current.id + "/" + current.revision;
    if (current.die && lastRoll !== key) {
      lastRoll = key;
      void showRoll(current, key);
    } else render();
  });
  setupHotbarPlacement(OBR, document.querySelector("#move"), frame, {
    ...DUEL_PLACEMENT, moveLabel: "Move dice duel",
    send: (command, data) => send(command === "place" ? "place-window" : command, data),
  });
  document.addEventListener("pointerdown", () => markHudInteraction(OBR), true);
  const dismiss = () => void send("dismiss").catch(console.error);
  document.querySelector("#close").onclick = dismiss;
  document.addEventListener("keydown", event => { if (!frame && event.key === "Escape") dismiss(); });
  accept.onclick = () => action("accept");
  void send("ready").catch(console.error);
});
