import { inset, type Label, metrics, type Rect, textWidth, union } from "./geometry";

/**
 * `frame` outlines an area such as the stack or the heap, its label inside the top-left corner, or
 * the bottom-left one when arrows arrive from above and would cross a label at the top.
 * `shade` fills the part of a structure where an invariant holds, such as a sorted prefix, its
 * label underneath.
 */
export type RegionVariant = "frame" | "shade";

export interface RegionLayout {
  readonly key: string;
  readonly variant: RegionVariant;
  readonly rect: Rect;
  readonly label: Label;
}

/**
 * A labelled area around `around`, drawn behind the shapes it contains. A frame is at least as
 * wide as its label, so the label never crosses its border; it grows to the right.
 */
export function region(
  key: string,
  label: string,
  around: readonly Rect[],
  options: {
    readonly variant?: RegionVariant;
    readonly padding?: number;
    readonly labelAt?: "top" | "bottom";
  } = {},
): RegionLayout {
  const {
    variant = "frame",
    padding = variant === "frame" ? metrics.regionPadding : metrics.shadePadding,
    labelAt = "top",
  } = options;
  const box = inset(union(around), -padding);
  if (variant === "frame") {
    const rect = {
      ...box,
      width: Math.max(box.width, textWidth(label, "small") + 2 * metrics.textPadding),
      y: labelAt === "top" ? box.y - metrics.regionLabelHeight : box.y,
      height: box.height + metrics.regionLabelHeight,
    };
    const band = labelAt === "top" ? rect.y : box.y + box.height;
    const at = { x: rect.x + metrics.textPadding, y: band + metrics.regionLabelHeight / 2 + 2 };
    return { key, variant, rect, label: { text: label, at, anchor: "start", size: "small" } };
  }
  const at = { x: box.x + box.width / 2, y: box.y + box.height + metrics.labelHeight / 2 };
  return { key, variant, rect: box, label: { text: label, at, anchor: "middle", size: "small" } };
}
