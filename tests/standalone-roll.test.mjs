import assert from "node:assert/strict";
import test from "node:test";
import { createStandaloneRoll } from "../standalone-roll.js";

test("F3 publishes checks and saves immediately, with the chosen roll mode", async () => {
  const token = { id: "caster" };
  const calls = [];
  const runRoll = () => createStandaloneRoll({
    selected: () => token,
    buttons: () => [],
    status: {},
    currentToken: async () => ({ token, role: "PLAYER" }),
    OBR: {},
    SPEECH: "speech",
    GENERAL_CHAT_ROOM: "general",
    normalizeAppearance: () => ({}),
    savedAppearance: () => ({}),
    savingThrowNotation: (_token, key, mode) => {
      assert.equal(key, "con");
      assert.equal(mode, "advantage");
      return "2d20kh1+2";
    },
    checkNotation: (_token, key, mode) => {
      assert.equal(key, "perception");
      assert.equal(mode, "disadvantage");
      return "2d20kl1+3";
    },
    beginRoll: async (_obr, _channel, fields) => {
      calls.push(fields);
      return fields;
    },
    resolveRoll: async (message, [{ notation }]) => {
      assert.equal(message.text, "/r " + notation);
      return { rollPhase: "resolved" };
    },
    publishRollResult: async () => { calls.push("published"); },
    close: async () => { calls.push("closed"); },
  }).roll;

  await runRoll()({ kind: "save", key: "con" }, "advantage");
  assert.equal(calls[0].roomId, "general");
  assert.equal(calls[0].saveMode, "advantage");
  assert.equal(calls[0].standaloneSave, true);
  assert.deepEqual(calls.slice(1), ["published", "closed"]);

  calls.length = 0;
  await runRoll()({ kind: "check", key: "perception" }, "disadvantage");
  assert.equal(calls[0].roomId, "general");
  assert.equal(calls[0].abilityCheck, "perception");
  assert.equal(calls[0].text, "/r 2d20kl1+3");
  assert.deepEqual(calls.slice(1), ["published", "closed"]);
});
