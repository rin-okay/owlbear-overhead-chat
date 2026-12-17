import { artworkFacingAngle, turnToHeading } from "./skills.js?v=4.9.10";
import { forwardOffset, stepAvatar } from "./movement.js?v=4.9.10";

export function movementFacing(token, offset, facing, { style, x = style === "top-down" || style === "side-facing", y = style === "top-down" }) {
  const [dx, dy] = offset ?? [];
  const axis = dx && x ? "x" : dy && y ? "y" : undefined;
  if (!axis) return;
  const next = { ...token, scale: { ...token.scale } };
  if (axis === "x") {
    if (next.scale.y < 0) next.scale.y = -next.scale.y;
    turnToHeading(next, facing, dx < 0 ? 180 : 0);
  } else {
    const direction = Math.sin((next.rotation + artworkFacingAngle(next, facing)) * Math.PI / 180);
    if (Math.abs(direction) >= 1e-7 && direction * dy < 0) next.scale.y = -next.scale.y;
    const heading = dy < 0 ? 270 : 90;
    next.rotation = ((heading - artworkFacingAngle(next, facing)) % 360 + 360) % 360;
  }
  const mirrored = next.scale.x !== token.scale.x || next.scale.y !== token.scale.y;
  const delta = ((next.rotation - token.rotation) % 360 + 360) % 360;
  if (mirrored || Math.min(delta, 360 - delta) > 1e-7) return { rotation: next.rotation, scale: next.scale, mirrored };
}

export function applyAvatarStep(token, { offset, forward }, grid, facing, mirrors) {
  if (forward !== undefined) {
    const heading = token.rotation + artworkFacingAngle(token, facing);
    offset = forwardOffset(heading, forward);
  } else {
    const turn = movementFacing(token, offset, facing, mirrors);
    if (turn) {
      token.rotation = turn.rotation;
      token.scale = turn.scale;
      return;
    }
  }
  const before = token.position;
  token.position = stepAvatar(before, offset, grid);
  return { x: token.position.x - before.x, y: token.position.y - before.y };
}
