import type { Label, Point, Rect } from "./geometry";
import { pointer } from "./pointer";
import type { Scene } from "./scene";

/**
 * How shapes travel between steps (blueprint, rule 3): about 500 ms, on a slight arc, settling
 * with a small overshoot.
 */
export const motion = {
  /** One step's motion, in milliseconds. */
  duration: 500,
  /** Height of the arc as a share of the distance travelled… */
  lift: 0.2,
  /** …but never more than this many pixels, so a long move stays a slight arc. */
  maxLift: 32,
  /** Share of the step after which the arc has landed, so the overshoot settles on the level. */
  landing: 0.85,
} as const;

/** Eases out from 0 to 1, passing 1 by about 2 % near the end and settling back, flat, at 1. */
export function settle(t: number): number {
  const u = t - 1;
  return 1 + 1.7 * u ** 3 + 0.7 * u ** 2;
}

/** Eases out from 0 to 1 with no overshoot. */
export function ease(t: number): number {
  return 1 - (1 - t) ** 3;
}

/** A view `t` of the way from `a` to `b`, eased so the camera never wobbles. */
export function glide(a: Rect, b: Rect, t: number): Rect {
  const e = ease(t);
  const mix = (p: number, q: number) => p + (q - p) * e;
  return {
    x: mix(a.x, b.x),
    y: mix(a.y, b.y),
    width: mix(a.width, b.width),
    height: mix(a.height, b.height),
  };
}

const still: Point = { x: 0, y: 0 };
const move = (p: Point, by: Point): Point => ({ x: p.x + by.x, y: p.y + by.y });
const moveRect = (r: Rect, by: Point): Rect => ({ ...r, x: r.x + by.x, y: r.y + by.y });
const moveLabel = (l: Label, by: Point): Label => ({ ...l, at: move(l.at, by) });

/**
 * Where a shape that goes from `a` to `b` is `t` of the way through a step, as an offset from
 * `b`. Shapes that `arc` bow to the left of their direction of travel, so two that swap pass on
 * opposite sides instead of through each other.
 */
function offset(a: Point | undefined, b: Point, t: number, arc: boolean): Point {
  if (a === undefined) return still;
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const distance = Math.hypot(dx, dy);
  if (distance === 0) return still;
  const behind = settle(t) - 1;
  const lift = arc
    ? Math.min(motion.maxLift, distance * motion.lift) *
      Math.sin(Math.PI * Math.min(1, t / motion.landing))
    : 0;
  return {
    x: dx * behind + (dy / distance) * lift,
    y: dy * behind - (dx / distance) * lift,
  };
}

/**
 * The picture `t` (0 to 1) of the way from `from` to `to`. A node, cell or caret whose key is in
 * both scenes travels between its two places, nodes and cells on an arc; everything else is
 * drawn where `to` puts it, since only data that moved may move. Pointers stay attached to the
 * shapes they join, and are left out while their ends overlap.
 */
export function tween(from: Scene, to: Scene, t: number): Scene {
  if (t >= 1) return to;
  const rects = (s: Scene) =>
    new Map<string, Rect>([
      ...(s.nodes ?? []).map((n) => [`node ${n.key}`, n.rect] as const),
      ...(s.rows ?? []).flatMap((r) => r.cells.map((c) => [`cell ${c.key}`, c.rect] as const)),
    ]);
  const before = rects(from);
  const after = rects(to);
  const moved = new Map([...after].map(([key, r]) => [key, offset(before.get(key), r, t, true)]));
  const shift = (key: string) => moved.get(key) ?? still;
  const tips = new Map((from.carets ?? []).map((c) => [c.key, c.head[0]]));

  const nodes = (to.nodes ?? []).map((n) => {
    const by = shift(`node ${n.key}`);
    return {
      ...n,
      rect: moveRect(n.rect, by),
      fields: n.fields.map((f) => ({
        ...f,
        name: moveLabel(f.name, by),
        slot: moveRect(f.slot, by),
        value: moveLabel(f.value, by),
      })),
    };
  });
  const rows = (to.rows ?? []).map((row) => ({
    ...row,
    cells: row.cells.map((c) => {
      const by = shift(`cell ${c.key}`);
      return {
        ...c,
        rect: moveRect(c.rect, by),
        ...(c.value === undefined ? {} : { value: moveLabel(c.value, by) }),
        ...(c.index === undefined ? {} : { index: moveLabel(c.index, by) }),
      };
    }),
  }));
  const carets = (to.carets ?? []).map((c) => {
    const by = offset(tips.get(c.key), c.head[0], t, false);
    const [a, b, d] = c.head;
    return {
      ...c,
      head: [move(a, by), move(b, by), move(d, by)] as const,
      label: moveLabel(c.label, by),
    };
  });

  const inside = (r: Rect, p: Point) =>
    p.x >= r.x && p.x <= r.x + r.width && p.y >= r.y && p.y <= r.y + r.height;
  const same = (r: Rect, q: Rect) =>
    r.x === q.x && r.y === q.y && r.width === q.width && r.height === q.height;
  const shapes = [...after];
  const pointers = (to.pointers ?? []).flatMap((p) => {
    const source = shift(shapes.find(([, r]) => inside(r, p.from))?.[0] ?? "");
    const target = shift(shapes.find(([, r]) => same(r, p.target))?.[0] ?? "");
    if (source === still && target === still) return [p];
    try {
      return [pointer(p.key, move(p.from, source), moveRect(p.target, target), p.role)];
    } catch {
      return [];
    }
  });

  return { ...to, nodes, rows, carets, pointers };
}
