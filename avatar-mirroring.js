import { artworkFacingAngle, turnToHeading } from "./skills.js?v=3.6.23";

export function movementFacing(token, offset, facing, { x, y }) {
  const [dx, dy] = offset ?? [];
  const axis = dx && x ? "x" : dy && y ? "y" : undefined;
  if (!axis) return;
  const next = { ...token, scale: { ...token.scale } };
  if (axis === "x") {
    turnToHeading(next, facing, dx < 0 ? 180 : 0);
  } else {
    const direction = Math.sin((next.rotation + artworkFacingAngle(next, facing)) * Math.PI / 180);
    if (Math.abs(direction) >= 1e-7 && direction * dy < 0) next.scale.y = -next.scale.y;
    const heading = dy < 0 ? 270 : 90;
    next.rotation = ((heading - artworkFacingAngle(next, facing)) % 360 + 360) % 360;
  }
  const mirrored = next.scale[axis] !== token.scale[axis];
  if (mirrored || next.rotation !== token.rotation) return { rotation: next.rotation, scale: next.scale, mirrored };
}
