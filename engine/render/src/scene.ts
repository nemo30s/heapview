import type { CaretLayout } from "./caret";
import type { CellRowLayout } from "./cell-row";
import { fontSize, type Label, metrics, type Rect, textWidth, union } from "./geometry";
import type { NodeLayout } from "./node";
import type { PointerLayout } from "./pointer";
import type { RegionLayout } from "./region";

/** Everything drawn in one frame, back to front: regions, rows, nodes, pointers, carets. */
export interface Scene {
  readonly regions?: readonly RegionLayout[];
  readonly rows?: readonly CellRowLayout[];
  readonly nodes?: readonly NodeLayout[];
  readonly pointers?: readonly PointerLayout[];
  readonly carets?: readonly CaretLayout[];
  /** Italic margin notes in open space, such as "5 buckets" beside a table; drawn last. */
  readonly notes?: readonly Label[];
}

/** The box a label occupies, from the same character-width estimate the layouts use. */
export function labelBox(label: Label): Rect {
  const width = textWidth(label.text, label.size);
  const height = fontSize(label.size);
  const offset = { start: 0, middle: width / 2, end: width }[label.anchor];
  return { x: label.at.x - offset, y: label.at.y - height / 2, width, height };
}

/**
 * The area a scene covers, labels included, for its SVG `viewBox`. An empty scene, such as a
 * container before its first allocation, covers only the origin.
 */
export function sceneBounds(scene: Scene): Rect {
  const point = (p: { x: number; y: number }): Rect => ({ x: p.x, y: p.y, width: 0, height: 0 });
  const rects = [
    ...(scene.regions ?? []).flatMap((r) => [r.rect, labelBox(r.label)]),
    ...(scene.rows ?? []).flatMap((r) => [r.bounds]),
    // A node's printed shadow sits down and to the right of its box.
    ...(scene.nodes ?? []).map((n) => ({
      ...n.rect,
      width: n.rect.width + metrics.shadowOffset,
      height: n.rect.height + metrics.shadowOffset,
    })),
    ...(scene.pointers ?? []).flatMap((p) => [point(p.from), ...p.head.map(point)]),
    ...(scene.carets ?? []).flatMap((c) => [labelBox(c.label), ...c.head.map(point)]),
    ...(scene.notes ?? []).map(labelBox),
  ];
  return rects.length === 0 ? point({ x: 0, y: 0 }) : union(rects);
}

/**
 * What a step is about: the box around every cell and node it touched or changed, or none. A
 * picture too wide for a phone keeps this part in view.
 */
export function focus(scene: Scene): Rect | undefined {
  const shapes = [...(scene.rows ?? []).flatMap((r) => r.cells), ...(scene.nodes ?? [])];
  const rects = shapes
    .filter((s) => s.role === "active" || s.role === "changed")
    .map((s) => s.rect);
  return rects.length === 0 ? undefined : union(rects);
}
