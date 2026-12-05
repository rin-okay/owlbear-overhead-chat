import assert from "node:assert/strict";
import test from "node:test";
import { setupChatRecovery } from "../chat-recovery.js";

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
