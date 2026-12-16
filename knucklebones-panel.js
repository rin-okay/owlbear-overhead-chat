import OBR from "./obr.js";
import { markHudInteraction } from "./chat-shortcut.js?v=4.8.26";
import { d6Pips } from "./dice-faces.js?v=4.8.26";
import { decodeReplay } from "./dice-replay.js?v=4.8.26";
import { setupHotbarPlacement } from "./hotbar-placement.js?v=4.8.26";
import { canEditDiceDuelRules, diceDuelRules, diceDuelScores, DUEL_VIEW, DUEL_PLACEMENT, LANES, SLOTS, sendDiceDuelCommand } from "./knucklebones.js?v=4.8.26";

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
const accept = document.querySelector("#accept");
const captureNotice = document.querySelector("#capture");
const move = document.querySelector("#move");
const rulesMenu = document.querySelector("#rules-menu");
const wildOnes = document.querySelector("#wild-ones");
const captureBonus = document.querySelector("#capture-bonus");
const rulesHelp = document.querySelector("#rules-help");
const send = (command, data) => sendDiceDuelCommand(OBR, command, data, windowId);
let current, ownSide, busy, animating;
let lastRoll;

function shapedDie({ face, colors }) {
  const tile = document.createElement("span");
  tile.className = "die";
  tile.setAttribute("aria-hidden", "true");
  tile.style.setProperty("--die-edge", colors.border);
  tile.style.setProperty("--die-fill", colors.fill);
  tile.style.setProperty("--die-ink", colors.color);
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

function renderRules() {
  const { rules } = current;
  const editable = !frame && canEditDiceDuelRules(current, ownSide);
  wildOnes.checked = rules.wildOnes;
  captureBonus.checked = rules.captureBonus;
  wildOnes.disabled = !editable || !rules.captureBonus;
  captureBonus.disabled = !editable || !rules.wildOnes;
  rulesHelp.textContent = editable ? "Keep at least one rule enabled."
    : current.phase === "invited" ? "The inviting player sets the rules before you accept." : "Rules are set for this match.";
}

function render() {
  if (!current) return;
  const { phase, names, turn, testing } = current;
  renderRules();
  boards.hidden = phase === "invited";
  accept.hidden = phase !== "invited" || ownSide !== 1;
  accept.disabled = Boolean(busy || frame);
  header.textContent = frame ? "Drag the frame to move" : testing ? "Dice duel · GM test" : "Dice duel";
  if (phase === "invited") {
    status.textContent = ownSide === 0 ? `Waiting for ${names[1]} to accept…` : `${names[0]} invited you to a dice duel.`;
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
    points.title = `Lanes: ${score.lanes.join(" + ")} · Capture bonus: ${score.captures}`;
    view.score.replaceChildren(label, points);
    view.lanes.replaceChildren(...Array.from({ length: LANES }, (_, lane) => {
      const group = document.createElement("div");
      group.className = "lane";
      group.append(...Array.from({ length: SLOTS }, (_, index) => slot(side, lane, index)));
      return group;
    }));
    view.field.hidden = phase !== "playing";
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
      view.die.append(tile);
    }
  });
  const capture = current.lastCapture;
  captureNotice.hidden = !capture;
  if (capture) {
    const event = capture.wild ? "cleared the opposing lane with three 1s"
      : "captured " + (capture.count === 1 ? "a " + capture.face : capture.count + " × " + capture.face);
    captureNotice.textContent = `${names[capture.side]} ${event}${capture.points ? " (+" + capture.points + " pts)" : ""}.`;
  } else captureNotice.textContent = "";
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
  if (!frames.length || frame) { render(); return; }
  const { canvas } = views[game.turn === ownSide ? 1 : 0];
  animating = key;
  render();
  const { border, fill, color } = game.die.colors;
  try {
    const { animateTray } = await import("./dice-render.js?v=4.8.26");
    if (animating === key) await animateTray(canvas, [{ sides: 6, kept: true }], frames, game.duration,
      { edge: border, fill, ink: color }, { background: "#181321", pips: true });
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
    current = data.game;
    ownSide = current.connections.indexOf(data.self);
    busy = false;
    if (!current.die) animating = undefined;
    const key = current.id + "/" + current.revision;
    if (current.die && lastRoll !== key) {
      lastRoll = key;
      void showRoll(current, key);
    } else render();
  });
  setupHotbarPlacement(OBR, move, frame, {
    ...DUEL_PLACEMENT, moveLabel: "Move dice duel. Right-click for rules.",
    send: (command, data) => send(command === "place" ? "place-window" : command, data),
  });
  const openRules = event => {
    if (!current || frame) return;
    event.preventDefault();
    renderRules();
    if (!rulesMenu.matches(":popover-open")) rulesMenu.showPopover();
  };
  move.addEventListener("contextmenu", openRules);
  move.addEventListener("keydown", event => {
    if (event.key === "ContextMenu" || (event.shiftKey && event.key === "F10")) openRules(event);
  });
  for (const input of [wildOnes, captureBonus]) input.onchange = () => {
    const rules = diceDuelRules({ wildOnes: wildOnes.checked, captureBonus: captureBonus.checked });
    if (!rules || !canEditDiceDuelRules(current, ownSide)) { renderRules(); return; }
    void send("rules", rules).catch(error => {
      renderRules();
      status.textContent = error.message || "Couldn’t update the dice duel rules.";
    });
  };
  document.addEventListener("pointerdown", () => markHudInteraction(OBR), true);
  const dismiss = () => void send("dismiss").catch(console.error);
  document.querySelector("#close").onclick = dismiss;
  document.addEventListener("keydown", event => { if (!frame && event.key === "Escape" && !rulesMenu.matches(":popover-open")) dismiss(); });
  accept.onclick = () => action("accept");
  void send("ready").catch(console.error);
});
