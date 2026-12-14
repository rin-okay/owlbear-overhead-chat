import assert from "node:assert/strict";
import test from "node:test";
import { readSavedChat, setupChatRecovery, writeSavedChat } from "../chat-recovery.js";

test("clearing chat rejects older in-flight recovery but accepts new history", async t => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const listeners = new Map(), requests = [], output = [];
  const gm = { role: "GM", connectionId: "host" };
  const obr = {
    player: { id: "player", async getConnectionId() { return "player-connection"; } },
    party: { async getPlayers() { return [gm]; }, onChange() {} },
    broadcast: {
      onMessage(topic, fn) { listeners.set(topic, fn); },
      async sendMessage(topic, data) { if (topic.includes("request")) requests.push(data); },
    },
  };
  let revision = null;
  setupChatRecovery(obr, () => [], entries => output.push(...entries), () => revision);
  await new Promise(resolve => setImmediate(resolve));
  const reply = listeners.get("chat.overhead.recovery-response.v1");
  const send = (request, text) => {
    const now = Date.now();
    reply({ connectionId: "host", data: {
      target: "player-connection", requestId: request.requestId, revision: request.revision, index: 0, count: 1, sentAt: now,
      entries: [{ id: "message", senderId: "host", roomId: "general", receivedAt: now, name: "Host", text, parts: [text] }],
    } });
  };
  revision = crypto.randomUUID();
  send(requests[0], "Before the clear");
  assert.deepEqual(output, []);
  t.mock.timers.tick(2500);
  await new Promise(resolve => setImmediate(resolve));
  send(requests[1], "After the clear");
  assert.deepEqual(output.map(entry => entry.text), ["After the clear"]);
});

test("the browser keeps only the latest 20 completed chat entries for this GM and room", () => {
  const data = new Map();
  const storage = { getItem: key => data.get(key) ?? null, setItem: (key, value) => data.set(key, value) };
  const gm = { room: { id: "room" }, player: { id: "gm" } };
  const entries = Array.from({ length: 23 }, (_, id) => ({
    id: String(id), name: "Character", text: String(id), parts: [String(id)], receivedAt: id,
    roomId: id % 2 ? "general" : "rin",
  }));
  const roll = { ...entries[22], rollPhase: "resolved", parts: [{ notation: "1d20", total: 12, detail: "12" }] };
  writeSavedChat(gm, null, [...entries.slice(0, -1), roll, { ...entries[22], rolling: true },
    { ...entries[22], localNotice: true }, { ...entries[22], rollError: "Failed" }], storage);
  const afterRefresh = readSavedChat({ ...gm }, null, storage);
  assert.equal(afterRefresh.length, 20);
  assert.equal(afterRefresh[0].id, "3");
  assert.deepEqual(afterRefresh.at(-1), roll);
  assert.deepEqual(readSavedChat({ ...gm, room: { id: "different" } }, null, storage), []);
  assert.deepEqual(readSavedChat({ ...gm, player: { id: "different" } }, null, storage), []);
  const cleared = crypto.randomUUID();
  assert.deepEqual(readSavedChat(gm, cleared, storage), []);
  writeSavedChat(gm, cleared, [], storage);
  assert.deepEqual(readSavedChat(gm, null, storage), []);
  assert.deepEqual(readSavedChat(gm, cleared, storage), []);
});

test("tokenless GM speech can be recovered and does not accept a supplied bubble token", async () => {
  const { parseSpeech } = await import("../rules.js");
  const { recoveryPackets } = await import("../chat-recovery.js");
  const speech = parseSpeech({ gmSpeech: true, text: "  The door opens.  " });
  assert.deepEqual(speech, { gmSpeech: true, text: "The door opens.", roomId: "general" });
  assert.equal(parseSpeech({ text: "No token" }), null);
  assert.equal(parseSpeech({ gmSpeech: true, tokenId: "other-token", text: "Wrong speaker" }), null);
  const now = 1000;
  const [snapshot] = recoveryPackets([{
    id: "message", name: "GM", senderId: "gm", roomId: speech.roomId,
    text: speech.text, parts: [speech.text], receivedAt: now,
  }], {}, now);
  assert.equal(snapshot.entries[0].name, "GM");
  assert.equal(snapshot.entries[0].tokenId, undefined);
});
