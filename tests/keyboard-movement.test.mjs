import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { setImmediate as nextTurn } from "node:timers/promises";
import { runInNewContext } from "node:vm";
import test from "node:test";
import { applyAvatarStep } from "../avatar-mirroring.js";
import { avatarMovementAction, readMovementGrid } from "../movement.js";
import { canSpeak, isPublicToken } from "../rules.js";

const chat = readFileSync(new URL("../chat.js", import.meta.url), "utf8");
function functionSource(start, end) {
  return chat.slice(chat.indexOf(start), chat.indexOf(end));
}
const movementCode = [
  functionSource("function queueAvatarAction(", "function queueSkill("),
  functionSource("async function moveAvatar(", "async function switchAvatarSlot("),
  functionSource("function handleControlKeyDown(", "async function focusChatFromCombat("),
].join("\n");

function movementFixture({ beforeRead = async () => {}, afterWrite = async () => {} } = {}) {
  const token = { id: "token", type: "IMAGE", layer: "CHARACTER", visible: true, createdUserId: "player",
    rotation: 0, scale: { x: 1, y: 1 }, position: { x: 0, y: 0 } };
  const counts = { reads: 0, writes: 0, grid: 0, warnings: 0 };
  const movement = { offset: [1, 0] };
  const playerMovement = { mode: "directional", style: "face" };
  const context = {
    tokenControl: { tokenId: token.id, actions: [] },
    movementAccess: { tokenId: token.id, role: "PLAYER", permissions: ["CHARACTER_UPDATE", "CHARACTER_OWNER_ONLY"] },
    movingAvatar: false, avatar: token, modeExitKey: undefined, targeting: undefined, skillPanel: undefined,
    status: {}, playerMovement, isPublicToken, canSpeak, avatarMovementAction, applyAvatarStep, readMovementGrid,
    effectiveTokenMovement: () => playerMovement, activeConditions: () => [],
    getAvatar() { assert.fail("A keyboard step should use the SDK updater's token read."); },
    controlAction: () => movement, keyIdentity: event => event.code,
    handleProjectileCount: () => false, handleSpellLevelKey: () => false,
    handleAimKey: () => false, handleTargetKey: () => false, choiceDigit: () => false,
    stopRotation() {}, warnMoveFailed() { counts.warnings++; }, console: { error() {} },
    OBR: {
      player: { id: "player" },
      scene: {
        grid: {
          async getDpi() { counts.grid++; return 100; },
          async getType() { return "SQUARE"; },
          async snapPosition() { return { x: 0, y: 0 }; },
        },
        items: {
          async updateItems(ids, update) {
            assert.deepEqual([...ids], [token.id]);
            counts.reads++;
            await beforeRead();
            const draft = structuredClone(token);
            update([draft]);
            if (JSON.stringify(draft) === JSON.stringify(token)) return;
            Object.assign(token, draft);
            counts.writes++;
            await afterWrite();
          },
        },
      },
    },
  };
  runInNewContext(movementCode + "\nglobalThis.press = handleControlKeyDown;", context);
  const press = (repeat = false) => context.press({ code: "KeyD", repeat, preventDefault() {} });
  return { token, counts, context, press };
}

test("rapid keyboard taps use one SDK token read and one write per step", async () => {
  const { token, counts, press } = movementFixture();
  for (let i = 0; i < 20; i++) press();
  await nextTurn();
  assert.deepEqual(counts, { reads: 20, writes: 20, grid: 1, warnings: 0 });
  assert.equal(token.position.x, 2000);
});

test("keyboard movement rechecks ownership, locking and permission changes before the write", async () => {
  for (const change of [
    ({ token }) => { token.createdUserId = "another-player"; },
    ({ token }) => { token.locked = true; },
    ({ context }) => { context.movementAccess = undefined; },
    ({ context }) => { context.tokenControl = undefined; },
  ]) {
    let release;
    const read = new Promise(resolve => { release = resolve; });
    const fixture = movementFixture({ beforeRead: () => read });
    fixture.press();
    fixture.press();
    await nextTurn();
    assert.equal(fixture.counts.reads, 1);
    change(fixture);
    release();
    await nextTurn();
    assert.equal(fixture.counts.reads, 1);
    assert.equal(fixture.counts.writes, 0);
    assert.equal(fixture.token.position.x, 0);
  }
});

test("rapid repeats at a 15 ms SDK delay complete without dropping input", async () => {
  let tick = 0;
  const scheduled = [];
  const waitForOwlbear = () => new Promise(resolve => {
    scheduled.push({ at: tick + 15, run: resolve });
  });
  const { press, counts, token } = movementFixture({ beforeRead: waitForOwlbear, afterWrite: waitForOwlbear });
  for (let i = 0; i < 20; i++) scheduled.push({ at: i * 25, run: () => press(i !== 0) });
  while (scheduled.length) {
    scheduled.sort((a, b) => a.at - b.at);
    const event = scheduled.shift();
    tick = event.at;
    event.run();
    await nextTurn();
  }
  assert.equal(counts.writes, 20);
  assert.equal(token.position.x, 2000);
  assert.equal(tick - 475, 125);
});
