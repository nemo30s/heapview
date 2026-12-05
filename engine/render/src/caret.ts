import { type Label, metrics, type Point, type Rect } from "./geometry";
import type { Role } from "./roles";

/** A variable or iterator such as `i`, `lo` or `it`, pointing at the cell `target`. */
export interface CaretSpec {
  readonly key: string;
  readonly label: string;
  readonly target: Rect;
  readonly side?: "above" | "below";
  readonly role?: Role;
}

export interface CaretLayout {
  readonly key: string;
  readonly role: Role;
  /** Triangle, tip first, pointing at the target. */
  readonly head: readonly [Point, Point, Point];
  readonly label: Label;
}

/**
 * Small labelled carets above or below the cells they point at. Carets on the same side of the
 * same cell stack outward in the order given, so `i == j` shows both names.
 * @param belowGap Space left under a target before the first caret below it; the default clears
 *   a cell row's index line.
 */
export function carets(
  specs: readonly CaretSpec[],
  belowGap: number = metrics.indexHeight,
): CaretLayout[] {
  const levels = new Map<string, number>();
  return specs.map((spec) => {
    const side = spec.side ?? "above";
    const slot = `${side} ${spec.target.x} ${spec.target.y} ${spec.target.width}`;
    const level = levels.get(slot) ?? 0;
    levels.set(slot, level + 1);
    const dir = side === "above" ? -1 : 1;
    const edge = side === "above" ? spec.target.y : spec.target.y + spec.target.height + belowGap;
    const tipY = edge + dir * (2 + level * metrics.caretStep);
    const baseY = tipY + dir * metrics.caretHeight;
    const cx = spec.target.x + spec.target.width / 2;
    const half = metrics.caretWidth / 2;
    return {
      key: spec.key,
      role: spec.role ?? "neutral",
      head: [
        { x: cx, y: tipY },
        { x: cx - half, y: baseY },
        { x: cx + half, y: baseY },
      ],
      label: {
        text: spec.label,
        at: { x: cx, y: baseY + (dir * metrics.labelHeight) / 2 },
        anchor: "middle",
        size: "small",
      },
    };
  });
}
