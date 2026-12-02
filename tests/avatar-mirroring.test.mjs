import assert from "node:assert/strict";
import test from "node:test";
import { movementFacing } from "../avatar-mirroring.js";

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
