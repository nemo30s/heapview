import { edgePoint, metrics, type Point, type Rect } from "./geometry";
import type { Role } from "./roles";

export interface PointerLayout {
  readonly key: string;
  readonly role: Role;
  readonly from: Point;
  /** Where the line stops: the base of the arrowhead. */
  readonly to: Point;
  /** Arrowhead triangle, tip first; the tip sits on the target's edge. */
  readonly head: readonly [Point, Point, Point];
}

/**
 * A pointer: a straight arrow from `from`, usually a field slot's centre, to the edge of the
 * target shape, so the head never covers the target's contents.
 */
export function pointer(
  key: string,
  from: Point,
  target: Rect,
  role: Role = "neutral",
): PointerLayout {
  const tip = edgePoint(target, from);
  const dx = tip.x - from.x;
  const dy = tip.y - from.y;
  const length = Math.hypot(dx, dy);
  if (length <= metrics.arrowLength) {
    throw new RangeError(`pointer ${key} starts at or inside its target`);
  }
  const ux = dx / length;
  const uy = dy / length;
  const base = { x: tip.x - ux * metrics.arrowLength, y: tip.y - uy * metrics.arrowLength };
  const side = { x: -uy * metrics.arrowHalfWidth, y: ux * metrics.arrowHalfWidth };
  return {
    key,
    role,
    from,
    to: base,
    head: [
      tip,
      { x: base.x + side.x, y: base.y + side.y },
      { x: base.x - side.x, y: base.y - side.y },
    ],
  };
}
