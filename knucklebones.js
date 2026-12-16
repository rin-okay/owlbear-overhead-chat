import { AVATAR } from "./rules.js?v=4.8.22";
import { normalizeAppearance } from "./appearance.js?v=4.8.22";

export const DUEL = "chat.overhead.knucklebones";
export const DUEL_NETWORK = DUEL + "/match-v2";
export const DUEL_COMMAND = DUEL + "/command";
export const DUEL_VIEW = DUEL + "/view";
export const DUEL_PLACEMENT = {
  placementChannel: DUEL + "/placement",
  outlineChannel: DUEL + "/outline",
  errorChannel: DUEL + "/placement-error",
};
export const LANES = 3;
export const SLOTS = 3;
export const isDiceDuelCommand = text => /^\/knucklebones(?:\s|$)/i.test(text);
export const sendDiceDuelCommand = (obr, command, data, window) =>
  obr.broadcast.sendMessage(DUEL_COMMAND, { command, data, window }, { destination: "LOCAL" });

const folded = name => String(name ?? "").trim().replace(/\s+/gu, " ").toLowerCase();
export const duelName = name => String(name ?? "").trim().slice(0, 80) || "Player";

export function duelOpponent(name, players, tokens, self) {
  const sought = folded(name);
  if (!sought) throw Error("Use /knucklebones followed by a connected player’s name.");
  const byToken = new Map(tokens.map(token => [token.id, token]));
  const peers = players.filter(player => player.id !== self);
  const byPlayerName = peers.filter(player => folded(player.name) === sought);
  const matches = byPlayerName.length ? byPlayerName : peers.filter(player =>
    folded(byToken.get(player.metadata?.[AVATAR]?.tokenId)?.name) === sought);
  if (matches.length !== 1) throw Error(matches.length
    ? "More than one connected player has that name. Use their Owlbear display name."
    : "No other connected player has that name.");
  return matches[0];
}

export function newDiceDuel(id, connections, names) {
  return {
    id, connections, names, phase: "invited", turn: 0, revision: 0, capturePoints: [0, 0],
    boards: connections.map(() => Array.from({ length: LANES }, () => Array(SLOTS).fill(null))),
  };
}

export function diceDuelScores(game) {
  return game.boards.map((board, side) => {
    const lanes = board.map(slots => {
      const counts = Array(7).fill(0);
      for (const die of slots) if (die) counts[die.face]++;
      return counts.reduce((score, count, face) => score + face * count * count, 0);
    });
    const captures = game.capturePoints[side];
    return { lanes, captures, total: captures + lanes.reduce((sum, score) => sum + score, 0) };
  });
}

export function diceDuelStep(game, actor, action) {
  const side = game.connections.indexOf(actor);
  if (side < 0 || game.phase === "finished" || game.phase === "closed") return;
  const revision = game.revision + 1;
  if (action.type === "leave") return { ...game, revision, phase: "closed", left: side };
  if (action.revision !== game.revision) return;
  if (game.phase === "invited") {
    if (side === 1 && action.type === "accept") return { ...game, revision, phase: "playing" };
    return;
  }
  if (side !== game.turn) return;
  if (action.type === "roll" && !game.die && Number.isInteger(action.face) && action.face >= 1 && action.face <= 6) {
    const { border, fill, color } = normalizeAppearance(action.colors);
    const replay = typeof action.replay === "string" && action.replay.length <= 748 ? action.replay : "";
    const duration = Math.min(3600, Math.max(600, Number.isFinite(action.duration) ? action.duration : 600));
    return { ...game, revision, die: { face: action.face, colors: { border, fill, color } }, replay, duration };
  }
  const { lane, slot } = action;
  if (action.type !== "place" || !game.die || !Number.isInteger(lane) || !Number.isInteger(slot) ||
      game.boards[side][lane]?.[slot] !== null) return;
  const opponent = 1 - side;
  const face = game.die.face;
  const captureSlot = game.boards[opponent][lane].findIndex(die => die?.face === face);
  const boards = game.boards.map((board, player) => board.map((slots, column) => {
    if (column !== lane) return slots;
    return slots.map((die, index) => {
      if (player === side && index === slot) return game.die;
      if (player === opponent && index === captureSlot) return null;
      return die;
    });
  }));
  const capturePoints = game.capturePoints.map((points, player) =>
    points + (player === side && captureSlot >= 0 ? face : 0));
  const lastCapture = captureSlot >= 0 ? { side, face } : undefined;
  const next = { ...game, revision, boards, capturePoints, lastCapture,
    die: undefined, replay: undefined, duration: undefined, turn: opponent };
  if (boards[side].every(slots => slots.every(Boolean))) {
    const scores = diceDuelScores(next);
    next.phase = "finished";
    next.winner = scores[side].total === scores[opponent].total ? null
      : scores[side].total > scores[opponent].total ? side : opponent;
  }
  return next;
}
