import { center, edgePoint, metrics, type Point, type Rect } from "./geometry";
import type { Role } from "./roles";

export interface PointerLayout {
  readonly key: string;
  readonly role: Role;
  readonly from: Point;
  /** The shape the pointer points at, so the arrow can follow it when it moves. */
  readonly target: Rect;
  /** The tip, in the middle of the target's edge that faces `from`; the line ends here. */
  readonly to: Point;
  /**
   * Control points of the cubic curve from `from` to `to`, or none for a straight line. The curve
   * leaves and arrives square to the edge it meets, like a pen stroke between two boxes.
   */
  readonly bend?: readonly [Point, Point];
  /** The open head drawn over the tip: one wing, the tip, the other wing. */
  readonly head: readonly [Point, Point, Point];
}

/** Ends closer than this, across the direction of travel, count as lined up. */
const aligned = 0.5;

/**
 * A pointer, drawn as a pen arrow: from `from`, usually a field slot's centre, to the middle of the
 * edge of `target` that faces it, so the head never covers the target's contents. When the two
 * ends are not lined up the line bends into an S instead of crossing at an angle.
 */
export function pointer(
  key: string,
  from: Point,
  target: Rect,
  role: Role = "neutral",
): PointerLayout {
  const inside =
    from.x >= target.x &&
    from.x <= target.x + target.width &&
    from.y >= target.y &&
    from.y <= target.y + target.height;
  if (inside) throw new RangeError(`pointer ${key} starts inside its target`);

  // The edge the straight line from `from` would cross decides which way the arrow arrives.
  const crossing = edgePoint(target, from);
  const c = center(target);
  const vertical =
    Math.abs(crossing.y - target.y) < aligned ||
    Math.abs(crossing.y - (target.y + target.height)) < aligned;
  const to = vertical ? { x: c.x, y: crossing.y } : { x: crossing.x, y: c.y };

  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const length = Math.hypot(dx, dy);
  if (length <= metrics.arrowLength) {
    throw new RangeError(`pointer ${key} starts at its target's edge`);
  }

  const straight = Math.abs(vertical ? dx : dy) < aligned;
  const bend: readonly [Point, Point] | undefined = straight
    ? undefined
    : vertical
      ? [
          { x: from.x, y: from.y + dy / 2 },
          { x: to.x, y: to.y - dy / 2 },
        ]
      : [
          { x: from.x + dx / 2, y: from.y },
          { x: to.x - dx / 2, y: to.y },
        ];

  // A curve arrives square to the edge; a straight line along itself.
  const u = straight
    ? { x: dx / length, y: dy / length }
    : vertical
      ? { x: 0, y: Math.sign(dy) }
      : { x: Math.sign(dx), y: 0 };
  const base = { x: to.x - u.x * metrics.arrowLength, y: to.y - u.y * metrics.arrowLength };
  const side = { x: -u.y * metrics.arrowHalfWidth, y: u.x * metrics.arrowHalfWidth };
  return {
    key,
    role,
    from,
    target,
    to,
    ...(bend === undefined ? {} : { bend }),
    head: [
      { x: base.x + side.x, y: base.y + side.y },
      to,
      { x: base.x - side.x, y: base.y - side.y },
    ],
  };
}

/** The SVG path data of a pointer's line. */
export function pointerPath(p: PointerLayout): string {
  const at = (q: Point) => `${q.x} ${q.y}`;
  return p.bend === undefined
    ? `M${at(p.from)}L${at(p.to)}`
    : `M${at(p.from)}C${at(p.bend[0])} ${at(p.bend[1])} ${at(p.to)}`;
}
