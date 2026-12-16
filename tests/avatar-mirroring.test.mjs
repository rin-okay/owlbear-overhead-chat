import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { setImmediate as nextTurn } from "node:timers/promises";
import test from "node:test";
import { applyAvatarStep, movementFacing } from "../avatar-mirroring.js";
import { artworkFacingAngle, turnToHeading } from "../skills.js";
import { effectiveTokenMovement, TOKEN_PROFILE } from "../token-profile.js";
import { avatarMovementAction, turnAvatar, turnGridHeading } from "../movement.js";
import { AVATAR } from "../rules.js";

const hook = registerHooks({
  resolve(specifier, context, next) {
    if (specifier.startsWith("./session.js?")) {
      return { url: "data:text/javascript,export function savedAvatar() {}", shortCircuit: true };
    }
    return next(specifier, context);
  },
});
const { setupCameraFollow } = await import("../avatar-viewport.js");
hook.deregister();

test("X mirrors left and right with its existing first-press turn behavior", () => {
  const preferences = { x: true, y: false };
  const token = { rotation: 0, scale: { x: 2, y: 3 } };
  const turned = movementFacing(token, [-1, 0], 0, preferences);
  assert.deepEqual(turned, { rotation: 0, scale: { x: -2, y: 3 }, mirrored: true });
  assert.equal(movementFacing(turned, [-1, 0], 0, preferences), undefined);
  assert.equal(movementFacing(token, [0, 1], 0, preferences), undefined);
  assert.deepEqual(token.scale, { x: 2, y: 3 });
});

test("Y mirrors up and down independently and retains rotated art facing", () => {
  const preferences = { x: false, y: true };
  const token = { rotation: 0, scale: { x: 2, y: 3 } };
  const turned = movementFacing(token, [0, -1], 90, preferences);
  assert.deepEqual(turned, { rotation: 0, scale: { x: 2, y: -3 }, mirrored: true });
  assert.equal(movementFacing(turned, [0, -1], 90, preferences), undefined);
  assert.equal(movementFacing(token, [-1, 0], 90, preferences), undefined);
  assert.deepEqual(movementFacing(token, [0, 1], 0, preferences),
    { rotation: 90, scale: { x: 2, y: 3 }, mirrored: false });
});

const grid = { dpi: 100, origin: { x: 0, y: 0 } };
const both = { x: true, y: true };

test("the first directional press only turns even when switching axes without a flip", () => {
  for (const [offset, rotation, destination] of [
    [[0, -1], 270, { x: 0, y: -100 }],
    [[0, 1], 90, { x: 0, y: 100 }],
  ]) {
    const token = { rotation: 180, scale: { x: 1, y: 1 }, position: { x: 0, y: 0 } };
    assert.equal(applyAvatarStep(token, { offset }, grid, 0, both), undefined);
    assert.equal(token.rotation, rotation);
    assert.deepEqual(token.position, { x: 0, y: 0 });
    assert.deepEqual(applyAvatarStep(token, { offset }, grid, 0, both), destination);
    assert.deepEqual(token.position, destination);
  }
});

test("after aiming straight up or down, horizontal keys face upright before stepping", () => {
  for (const facing of [0, 180]) for (const heading of [90, 270]) for (const dx of [-1, 1]) {
    const token = { rotation: 0, scale: { x: 2, y: -3 }, position: { x: 0, y: 0 } };
    turnToHeading(token, facing, heading);
    assert.equal(applyAvatarStep(token, { offset: [dx, 0] }, grid, facing, both), undefined);
    assert.equal(token.rotation, 0);
    assert.equal(token.scale.y, 3);
    assert.equal(token.scale.x, dx * (facing === 0 ? 2 : -2));
    assert.deepEqual(applyAvatarStep(token, { offset: [dx, 0] }, grid, facing, both), { x: dx * 100, y: 0 });
  }
});

test("directional movement steps immediately when already facing its destination", () => {
  const token = { rotation: -90, scale: { x: 1, y: 1 }, position: { x: 0, y: 0 } };
  assert.deepEqual(applyAvatarStep(token, { offset: [0, -1] }, grid, 0, both), { x: 0, y: -100 });
  assert.equal(token.rotation, -90);
});

test("forward follows the mirrored artwork and steps diagonally without changing the fine heading", () => {
  const token = { rotation: 30, scale: { x: -1, y: 1 }, position: { x: 100, y: 100 } };
  assert.deepEqual(applyAvatarStep(token, { forward: 1 }, grid, 0, both), { x: -100, y: -100 });
  assert.deepEqual(token.position, { x: 0, y: 0 });
  assert.equal(token.rotation, 30);
  assert.deepEqual(token.scale, { x: -1, y: 1 });
  token.rotation = 165;
  token.scale.y = -1;
  assert.deepEqual(applyAvatarStep(token, { forward: .5 }, grid, 90, both), { x: 0, y: 50 });
});

test("forward mode maps movement keys to forward and 45-degree turns, leaving fine turns intact", () => {
  const forward = action => avatarMovementAction(action, "forward");
  assert.deepEqual(forward({ offset: [0, -1] }), { forward: 1 });
  assert.deepEqual(forward({ offset: [0, -.5] }), { forward: .5 });
  assert.deepEqual(forward({ offset: [-1, 0] }), { gridRotation: -45 });
  assert.deepEqual(forward({ offset: [.5, 0] }), { gridRotation: 45 });
  assert.deepEqual(forward({ offset: [0, 1] }), { forward: -1 });
  assert.deepEqual(forward({ rotation: 15 }), { rotation: 15 });
  assert.equal(turnGridHeading(turnAvatar(45, 15), 45), 90);
  assert.equal(turnGridHeading(15, -45), 315);
});

test("forward S backs away from the mirrored heading and directional S keeps its down action", () => {
  const token = { rotation: 45, scale: { x: -1, y: 1 }, position: { x: 0, y: 0 } };
  const down = { offset: [0, 1] };
  const back = avatarMovementAction(down, "forward");
  assert.deepEqual(applyAvatarStep(token, back, grid, 0, both), { x: 100, y: 100 });
  assert.equal(token.rotation, 45);
  assert.deepEqual(token.scale, { x: -1, y: 1 });
  assert.deepEqual(avatarMovementAction({ offset: [0, .5] }, "forward"), { forward: -.5 });
  assert.equal(avatarMovementAction(down, "directional"), down);
});

test("the active token can override both direction handling and first-press mirroring", () => {
  const player = { mode: "directional", style: "face" };
  const token = { rotation: 0, scale: { x: 1, y: 1 }, position: { x: 0, y: 0 },
    metadata: { [TOKEN_PROFILE]: { movement: { override: true, mode: "directional", style: "side-facing" } } } };
  const apply = action => {
    const settings = effectiveTokenMovement(token, player);
    return applyAvatarStep(token, avatarMovementAction(action, settings.mode), grid, 0, settings);
  };
  assert.equal(apply({ offset: [-1, 0] }), undefined);
  assert.equal(token.scale.x, -1);
  token.metadata[TOKEN_PROFILE].movement.mode = "forward";
  assert.deepEqual(apply({ offset: [0, -1] }), { x: -100, y: 0 });
  token.metadata[TOKEN_PROFILE].movement.override = false;
  assert.deepEqual(apply({ offset: [0, -1] }), { x: 0, y: -100 });
  player.style = "top-down";
  assert.equal(apply({ offset: [0, -1] }), undefined);
  assert.equal((360 + token.rotation + artworkFacingAngle(token, 0)) % 360, 270);
});

test("shifted turns use 45 degrees in directional mode and 90 degrees in forward mode", () => {
  for (const [id, rotation] of [["quarter-left", -90], ["quarter-right", 90]]) {
    const action = { id, rotation };
    assert.deepEqual(avatarMovementAction(action, "directional"), { gridRotation: rotation / 2 });
    assert.equal(avatarMovementAction(action, "forward"), action);
  }
});

test("camera follow coalesces rapid steps while a viewport write is pending", async context => {
  const data = new Map();
  for (const [key, value] of Object.entries({
    window: new EventTarget(),
    localStorage: { getItem: () => "true" },
    sessionStorage: { getItem: key => data.get(key), setItem: (key, value) => data.set(key, value), removeItem: key => data.delete(key) },
  })) {
    const previous = Object.getOwnPropertyDescriptor(globalThis, key);
    Object.defineProperty(globalThis, key, { value, configurable: true });
    context.after(() => previous ? Object.defineProperty(globalThis, key, previous) : delete globalThis[key]);
  }
  context.mock.timers.enable({ apis: ["setTimeout"] });
  const avatar = { id: "token", type: "IMAGE", layer: "CHARACTER", visible: true,
    rotation: 0, scale: { x: 1, y: 1 }, position: { x: 0, y: 0 } };
  const positions = [];
  let sceneChanged, moveCamera, boundsReads = 0, viewportReads = 0;
  const firstWrite = new Promise(resolve => { moveCamera = resolve; });
  const obr = {
    player: { id: "player", onChange() {}, getMetadata: async () => ({ [AVATAR]: { tokenId: "token" } }) },
    room: { id: "room" },
    scene: {
      isReady: async () => true,
      onReadyChange() {},
      items: {
        getItems: async () => [avatar],
        getItemBounds: async () => { boundsReads++; return { center: avatar.position }; },
        onChange(listener) { sceneChanged = listener; },
      },
    },
    viewport: {
      getWidth: async () => { viewportReads++; return 800; },
      getHeight: async () => 600, getScale: async () => 1,
      getPosition: async () => ({ x: 400, y: 300 }),
      async setPosition(position) {
        positions.push(position);
        if (positions.length === 1) await firstWrite;
      },
    },
  };
  setupCameraFollow(obr);
  await nextTurn();
  assert.deepEqual(positions, []);
  for (const x of [100, 200, 300]) sceneChanged([{ ...avatar, position: { x, y: 0 } }]);
  assert.deepEqual(positions, [{ x: 300, y: 300 }]);
  moveCamera();
  await nextTurn();
  assert.deepEqual(positions, [{ x: 300, y: 300 }, { x: 100, y: 300 }]);
  assert.equal(boundsReads, 1);
  assert.equal(viewportReads, 1);
});
