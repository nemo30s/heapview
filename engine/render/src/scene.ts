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
  /**
   * Area the picture keeps even when nothing is drawn there, such as room for a block that
   * appears later, so the frame does not resize and shapes do not seem to move between steps.
   */
  readonly extent?: Rect;
}

/** The box a label occupies, from the same character-width estimate the layouts use. */
export function labelBox(label: Label): Rect {
  const width = textWidth(label.text, label.size);
  const height = fontSize(label.size);
  const offset = { start: 0, middle: width / 2, end: width }[label.anchor];
  return { x: label.at.x - offset, y: label.at.y - height / 2, width, height };
}

/** The area a scene covers, labels included, for its SVG `viewBox`. */
export function sceneBounds(scene: Scene): Rect {
  const point = (p: { x: number; y: number }): Rect => ({ x: p.x, y: p.y, width: 0, height: 0 });
  return union([
    ...(scene.extent === undefined ? [] : [scene.extent]),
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
  ]);
}
