import { AVATAR } from "./rules.js?v=4.8.37";
import { normalizeAppearance } from "./appearance.js?v=4.8.37";

export const DUEL = "chat.overhead.knucklebones";
export const DUEL_NETWORK = DUEL + "/match-v7";
export const DUEL_COMMAND = DUEL + "/command";
export const DUEL_VIEW = DUEL + "/view";
export const DUEL_PLACEMENT = {
  placementChannel: DUEL + "/placement",
  outlineChannel: DUEL + "/outline",
  errorChannel: DUEL + "/placement-error",
};
export const LANES = 3;
export const SLOTS = 3;
export const DICE_DUEL_COMMAND = "/diceduel";
export const isDiceDuelCommand = text => /^\/diceduel(?:\s|$)/i.test(text);
export const sendDiceDuelCommand = (obr, command, data, window) =>
  obr.broadcast.sendMessage(DUEL_COMMAND, { command, data, window }, { destination: "LOCAL" });

const folded = name => String(name ?? "").trim().replace(/\s+/gu, " ").toLowerCase();
export const duelName = name => String(name ?? "").trim().slice(0, 80) || "Player";

export function duelOpponent(name, players, tokens, self) {
  const sought = folded(name);
  if (!sought) throw Error("Use /diceduel followed by a connected player’s name.");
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
    id, connections, names, phase: "invited", turn: 0, revision: 0, round: 1,
    boards: connections.map(() => Array.from({ length: LANES }, () => Array(SLOTS).fill(null))),
  };
}

export function diceDuelLaneGroups(slots) {
  const first = slots.find(die => die && !die.star);
  const groups = new Map();
  slots.forEach((die, index) => {
    if (!die) return;
    const face = die.star && first ? first.face : die.face;
    const group = groups.get(face) ?? [];
    group.push(index);
    groups.set(face, group);
  });
  return [...groups.values()];
}

export function diceDuelScores(game) {
  return game.boards.map(board => {
    const lanes = board.map(slots => diceDuelLaneGroups(slots).reduce((score, group) => {
      const sum = group.reduce((sum, index) => sum + slots[index].face, 0);
      return score + sum * group.length;
    }, 0));
    return { lanes, total: lanes.reduce((sum, score) => sum + score, 0) };
  });
}

export function diceDuelStep(game, actor, action) {
  const side = game.connections.indexOf(actor);
  if (side < 0 || game.phase === "closed") return;
  const revision = game.revision + 1;
  if (game.phase === "finished") {
    if (game.departed !== undefined) return;
    if (action.type === "leave") return { ...game, revision, departed: side };
    if (action.type !== "rematch" || action.round !== game.round || game.rematch?.includes(side)) return;
    if (!game.testing && !game.rematch?.length) return { ...game, revision, rematch: [side] };
    return { ...newDiceDuel(game.id, game.connections, game.names), phase: "playing",
      testing: game.testing, revision, round: game.round + 1 };
  }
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
  const wild = face === 1 && game.boards[side][lane].every((die, index) => index === slot || die?.face === 1);
  const canCapture = die => die?.face === face && !die.star;
  const captured = game.boards[opponent][lane].filter(canCapture).length;
  const placed = game.die;
  const boards = game.boards.map((board, player) => board.map((slots, column) => {
    if (column !== lane) return slots;
    if (player === side && wild) {
      return slots.map((_, index) => index === 0 ? { ...placed, face: 6, star: true } : null);
    }
    const stack = slots.filter(die => die && (player === side || !canCapture(die)));
    if (player === side) stack.push(placed);
    return Array.from({ length: SLOTS }, (_, index) => stack[index] ?? null);
  }));
  const next = { ...game, revision, boards, lastStar: wild ? side : undefined,
    lastCapture: captured ? { side, face, count: captured } : undefined,
    die: undefined, replay: undefined, duration: undefined, turn: opponent };
  if (!captured && boards.some(board => board.every(slots => slots.every(Boolean)))) {
    const scores = diceDuelScores(next);
    next.phase = "finished";
    next.winner = scores[side].total === scores[opponent].total ? null
      : scores[side].total > scores[opponent].total ? side : opponent;
  }
  return next;
}
