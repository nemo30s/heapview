import { inset, type Label, metrics, type Rect, union } from "./geometry";

/**
 * `frame` outlines an area such as the stack or the heap, its label inside the top-left corner.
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

/** A labelled area around `around`, drawn behind the shapes it contains. */
export function region(
  key: string,
  label: string,
  around: readonly Rect[],
  options: { readonly variant?: RegionVariant; readonly padding?: number } = {},
): RegionLayout {
  const {
    variant = "frame",
    padding = variant === "frame" ? metrics.regionPadding : metrics.shadePadding,
  } = options;
  const box = inset(union(around), -padding);
  if (variant === "frame") {
    const rect = {
      ...box,
      y: box.y - metrics.regionLabelHeight,
      height: box.height + metrics.regionLabelHeight,
    };
    const at = { x: rect.x + metrics.textPadding, y: rect.y + metrics.regionLabelHeight / 2 + 2 };
    return { key, variant, rect, label: { text: label, at, anchor: "start", size: "small" } };
  }
  const at = { x: box.x + box.width / 2, y: box.y + box.height + metrics.labelHeight / 2 };
  return { key, variant, rect: box, label: { text: label, at, anchor: "middle", size: "small" } };
}
