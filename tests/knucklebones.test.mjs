import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { DUEL_COMMAND, DUEL_NETWORK, DUEL_VIEW, diceDuelLaneGroups, diceDuelScores, diceDuelStep, duelOpponent, newDiceDuel } from "../knucklebones.js";
import { setupDiceDuel } from "../knucklebones-window.js";
import { decodeReplay } from "../dice-replay.js";
import initWasm from "../vendor/dicesuki/dicesuki_wasm.js";

test("a connected opponent can be selected by display name or active avatar", () => {
  const other = { id: "b", name: "Other", metadata: { "chat.overhead.avatar.v1": { tokenId: "token" } } };
  const players = [{ id: "a", name: "Me" }, other];
  const items = [{ id: "token", name: "Other Character" }];
  assert.equal(duelOpponent("other character", players, items, "a"), other);
  assert.equal(duelOpponent(" OTHER ", players, items, "a"), other);
  assert.throws(() => duelOpponent("Me", players, items, "a"), /No other connected player/);
});

test("placement validates the turn and slot without touching the other board", () => {
  let game = newDiceDuel("game", ["a", "b"], ["A", "B"]);
  assert.equal(diceDuelStep(game, "a", { type: "accept", revision: 0 }), undefined);
  game = diceDuelStep(game, "b", { type: "accept", revision: 0 });
  assert.equal(diceDuelStep(game, "b", { type: "roll", face: 6, revision: 1 }), undefined);
  game = diceDuelStep(game, "a", { type: "roll", face: 6, revision: 1 });
  assert.equal(diceDuelStep(game, "a", { type: "place", revision: 2, lane: 3, slot: 1 }), undefined);
  assert.equal(diceDuelStep(game, "a", { type: "place", revision: 1, lane: 0, slot: 1 }), undefined);
  const next = diceDuelStep(game, "a", { type: "place", revision: 2, lane: 0, slot: 1 });
  assert.equal(next.boards[0][0][0].face, 6);
  assert.equal(next.boards[1][0][1], null);
  assert.equal(game.boards[0][0][1], null);
  assert.equal(next.turn, 1);
  assert.equal(next.die, undefined);
});

test("matching dice multiply by group, captures compact the lane and award no points", () => {
  const die = face => ({ face });
  const game = {
    ...newDiceDuel("game", ["a", "b"], ["A", "B"]), phase: "playing", die: die(4),
    boards: [
      [[die(4), null, die(2)], [die(3), die(3), die(3)], [null, null, null]],
      [[die(4), die(5), die(4)], [die(4), null, null], [null, null, null]],
    ],
  };
  const next = diceDuelStep(game, "a", { type: "place", revision: 0, lane: 0, slot: 1 });
  assert.deepEqual(next.boards[1][0], [die(5), null, null]);
  assert.deepEqual(next.boards[1][1], game.boards[1][1]);
  assert.deepEqual(diceDuelLaneGroups(next.boards[0][0]), [[0, 2], [1]]);
  assert.deepEqual(diceDuelLaneGroups(next.boards[0][1]), [[0, 1, 2]]);
  assert.deepEqual(next.lastCapture, { side: 0, face: 4, count: 2 });
  assert.deepEqual(diceDuelScores(next), [
    { lanes: [18, 27, 0], total: 45 },
    { lanes: [5, 4, 0], total: 9 },
  ]);
  assert.equal(game.boards[1][0].filter(Boolean).length, 3);
  assert.equal(next.phase, "playing");
});

test("Wild 1s make a six-point star that joins the first remaining die’s multiplier group", () => {
  const die = face => ({ face });
  const game = {
    ...newDiceDuel("game", ["a", "b"], ["A", "B"]), phase: "playing", die: die(1),
    boards: [
      [[die(1), die(1), null], [null, null, null], [null, null, null]],
      [[die(1), die(2), die(5)], [die(3), null, null], [null, null, null]],
    ],
  };
  const next = diceDuelStep(game, "a", { type: "place", revision: 0, lane: 0, slot: 2 });
  const [star] = next.boards[0][0];
  assert.deepEqual(next.boards[0][0], [{ face: 6, star: true }, null, null]);
  assert.deepEqual(diceDuelLaneGroups([star, die(5), die(6)]), [[0, 1], [2]]);
  assert.deepEqual(diceDuelLaneGroups([star, die(5), die(5)]), [[0, 1, 2]]);
  assert.deepEqual(next.boards[1][0], [die(2), die(5), null]);
  assert.equal(next.lastStar, 0);
  for (const [slots, score] of [
    [[star, null, null], 6], [[star, die(5), null], 22], [[star, die(5), die(3)], 25],
    [[star, die(5), die(5)], 48], [[star, die(5), die(6)], 28],
  ]) {
    assert.equal(diceDuelScores({ boards: [[slots]] })[0].total, score);
  }
  const move = { type: "place", revision: 1, lane: 0, slot: 2 };
  const protectedStar = diceDuelStep({ ...next, die: die(6) }, "b", move);
  assert.deepEqual(protectedStar.boards[0][0], [star, null, null]);
  assert.equal(protectedStar.lastCapture, undefined);

  const mixedLane = [[star, die(6), die(6)], ...next.boards[0].slice(1)];
  const capture = diceDuelStep({ ...next, die: die(6), boards: [mixedLane, next.boards[1]] }, "b", move);
  assert.deepEqual(capture.boards[0][0], [star, null, null]);
  assert.deepEqual(capture.lastCapture, { side: 1, face: 6, count: 2 });
});

test("filling one board freezes the result until both players vote for a rematch", () => {
  const die = face => ({ face });
  const game = {
    ...newDiceDuel("game", ["a", "b"], ["A", "B"]), phase: "playing", die: die(2),
    boards: [
      [[die(2), die(2), null], [die(2), die(2), die(2)], [die(2), die(2), die(2)]],
      [[die(6), die(6), die(6)], [die(3), null, null], [null, null, null]],
    ],
  };
  const move = { type: "place", revision: 0, lane: 0, slot: 2 };
  const next = diceDuelStep(game, "a", move);
  assert.equal(next.phase, "finished");
  assert.equal(next.winner, 1);
  assert.equal(diceDuelStep(next, "b", { type: "roll", revision: 1, face: 6 }), undefined);
  const draw = diceDuelStep({ ...game, boards: [game.boards[0],
    [[die(6), die(6), die(6)], [null, null, null], [null, null, null]],
  ] }, "a", move);
  assert.equal(draw.winner, null);

  const vote = { type: "rematch", round: 1 };
  const waiting = diceDuelStep(next, "b", vote);
  assert.equal(waiting.boards, next.boards);
  assert.equal(waiting.phase, "finished");
  assert.equal(diceDuelStep(waiting, "b", vote), undefined);
  const newMatch = diceDuelStep(waiting, "a", vote);
  assert.equal(newMatch.phase, "playing");
  assert.equal(newMatch.round, 2);
  assert.deepEqual(newMatch.boards, newDiceDuel("game", ["a", "b"], ["A", "B"]).boards);

  const left = diceDuelStep(next, "a", { type: "leave" });
  assert.equal(left.winner, 1);
  assert.equal(left.phase, "finished");
  assert.equal(diceDuelStep(left, "b", vote), undefined);
});

test("a capture on the final slot gives the opponent a reply before the game can end", () => {
  const die = face => ({ face });
  const game = {
    ...newDiceDuel("game", ["a", "b"], ["A", "B"]), phase: "playing", die: die(2),
    boards: [
      [[die(3), die(4), null], [die(2), die(2), die(2)], [die(2), die(2), die(2)]],
      [[die(2), die(5), null], [null, null, null], [null, null, null]],
    ],
  };
  const reply = diceDuelStep(game, "a", { type: "place", revision: 0, lane: 0, slot: 2 });
  assert.equal(reply.phase, "playing");
  assert.equal(reply.winner, undefined);
  assert.equal(reply.turn, 1);
  assert.deepEqual(reply.boards[0][0], [die(3), die(4), die(2)]);
  assert.deepEqual(reply.boards[1][0], [die(5), null, null]);

  const move = { type: "place", revision: 1, lane: 0, slot: 1 };
  const counter = diceDuelStep({ ...reply, die: die(4) }, "b", move);
  assert.equal(counter.phase, "playing");
  assert.deepEqual(counter.boards[0][0], [die(3), die(2), null]);
  const noCapture = diceDuelStep({ ...reply, die: die(6) }, "b", move);
  assert.equal(noCapture.phase, "finished");
  assert.equal(noCapture.winner, 0);
});

function harness() {
  const all = [], network = [];
  function client(id, role) {
    const handler = new Map(), windows = [], views = [], errors = [];
    const player = { id, role, connectionId: id, name: id.toUpperCase() };
    const obr = {
      player: { id, getConnectionId: async () => id, getName: async () => player.name, getRole: async () => role },
      party: { getPlayers: async () => all.filter(client => client.player.id !== id).map(client => client.player), onChange() {} },
      room: { id: "room" },
      viewport: { getWidth: async () => 900, getHeight: async () => 650 },
      popover: { open: async view => windows.push(view), close: async () => {} },
      notification: { show: async error => errors.push(error) },
      broadcast: {
        onMessage(topic, fn) { handler.set(topic, fn); },
        async sendMessage(topic, data, { destination }) {
          if (topic === DUEL_VIEW) views.push(data);
          if (destination === "REMOTE") {
            network.push(data);
            for (const client of all) if (client.player.id !== id) client.handler.get(topic)?.({ connectionId: id, data });
          }
        },
      },
    };
    setupDiceDuel(obr);
    const command = (command, data) => handler.get(DUEL_COMMAND)({ connectionId: id, data: {
      command, data, window: windows.at(-1) && new URL(windows.at(-1).url).searchParams.get("window"),
    } });
    const state = () => views.at(-1)?.game;
    const result = { player, handler, command, errors, state };
    all.push(result);
    return result;
  }
  return { client, network };
}

async function waitFor(predicate) {
  for (let attempt = 0; attempt < 200; attempt++) {
    if (predicate()) return;
    await new Promise(resolve => setTimeout(resolve, 5));
  }
  assert.fail("Dice duel did not reach the expected state");
}

test("two players automatically roll the same physics replay as turns change, and GM self-play stays local", async () => {
  await initWasm({ module_or_path: await readFile(new URL("../vendor/dicesuki/dicesuki_wasm_bg.wasm", import.meta.url)) });
  const { client, network } = harness();
  const a = client("a", "PLAYER"), b = client("b", "PLAYER"), gm = client("g", "GM");
  await a.command("invite", { opponent: "b" });
  await waitFor(() => b.state()?.phase === "invited");
  await b.command("action", { type: "accept", revision: 0 });
  await waitFor(() => Boolean(b.state()?.die));
  const roll = a.state();
  assert.equal(roll.turn, 0);
  assert.deepEqual(roll, b.state());
  assert.ok(decodeReplay(roll.replay, 1).length > 1);
  await a.command("action", { type: "place", revision: roll.revision, lane: 2, slot: 0 });
  await waitFor(() => a.state()?.turn === 1 && a.state()?.die);
  assert.equal(b.state().boards[0][2][0].face, roll.die.face);
  assert.deepEqual(a.state(), b.state());
  assert.equal(gm.state(), undefined);
  const sent = network.length;
  await gm.command("self");
  await waitFor(() => Boolean(gm.state()?.die));
  assert.equal(gm.state().testing, true);
  await gm.command("action", { type: "place", revision: gm.state().revision, lane: 0, slot: 0 });
  await waitFor(() => gm.state()?.turn === 1 && gm.state()?.die);
  assert.equal(network.length, sent);
  assert.deepEqual(gm.errors, []);
  assert.equal(typeof a.handler.get(DUEL_NETWORK), "function");
});
