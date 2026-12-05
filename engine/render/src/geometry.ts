/** A position in SVG user units, y growing downward. */
export interface Point {
  readonly x: number;
  readonly y: number;
}

/** An axis-aligned rectangle; `x` and `y` are its top-left corner. */
export interface Rect {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

/**
 * A line of text. `at` is the centre of the line vertically and, depending on `anchor`, its start,
 * middle or end horizontally, matching SVG `text-anchor` with `dominant-baseline: central`.
 */
export interface Label {
  readonly text: string;
  readonly at: Point;
  readonly anchor: "start" | "middle" | "end";
  /** `value` and `small` are monospace; `note` is an italic margin note in the display face. */
  readonly size: "value" | "small" | "note";
}

/**
 * Sizes shared by every primitive, in SVG user units (1 unit = 1 CSS pixel at 100 % zoom).
 * Layout cannot measure text, so it assumes a monospace font advancing 0.6 em per character,
 * which holds for the common monospace system fonts closely enough for padding to absorb. Notes
 * are set in a proportional italic, estimated at 0.45 em per character; they sit in open space,
 * so the estimate only sizes the picture's bounds.
 */
export const metrics = {
  cell: 36,
  fontSize: 14,
  smallFontSize: 12,
  noteFontSize: 16,
  charWidth: 0.6,
  noteCharWidth: 0.45,
  textPadding: 6,
  indexHeight: 18,
  radius: 7,
  shadowOffset: 3,
  nodeGap: 8,
  caretWidth: 10,
  caretHeight: 7,
  caretStep: 24,
  labelHeight: 16,
  arrowLength: 8,
  arrowHalfWidth: 4,
  regionPadding: 12,
  shadePadding: 6,
  regionLabelHeight: 20,
} as const;

/** Width of `text` in user units at the given label size. */
export function textWidth(text: string, size: Label["size"] = "value"): number {
  if (size === "note") return [...text].length * metrics.noteFontSize * metrics.noteCharWidth;
  const font = size === "value" ? metrics.fontSize : metrics.smallFontSize;
  return [...text].length * font * metrics.charWidth;
}

/** Font size of a label, in user units. */
export function fontSize(size: Label["size"]): number {
  return { value: metrics.fontSize, small: metrics.smallFontSize, note: metrics.noteFontSize }[
    size
  ];
}

/** The centre of a rectangle. */
export function center(r: Rect): Point {
  return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
}

/** The smallest rectangle containing every rectangle in `rects`. */
export function union(rects: readonly Rect[]): Rect {
  const [first] = rects;
  if (first === undefined) {
    throw new RangeError("union of no rectangles");
  }
  let left = first.x;
  let top = first.y;
  let right = first.x + first.width;
  let bottom = first.y + first.height;
  for (const r of rects) {
    left = Math.min(left, r.x);
    top = Math.min(top, r.y);
    right = Math.max(right, r.x + r.width);
    bottom = Math.max(bottom, r.y + r.height);
  }
  return { x: left, y: top, width: right - left, height: bottom - top };
}

/** `r` shrunk by `by` on every side; a negative `by` grows it. */
export function inset(r: Rect, by: number): Rect {
  return { x: r.x + by, y: r.y + by, width: r.width - 2 * by, height: r.height - 2 * by };
}

/**
 * Where the line from the centre of `r` toward `toward` crosses the border of `r`. Pointers end
 * here, so an arrow meets the edge of its target instead of running into its middle.
 */
export function edgePoint(r: Rect, toward: Point): Point {
  const c = center(r);
  const dx = toward.x - c.x;
  const dy = toward.y - c.y;
  if (dx === 0 && dy === 0) {
    return c;
  }
  const scale = Math.min(
    dx === 0 ? Number.POSITIVE_INFINITY : r.width / 2 / Math.abs(dx),
    dy === 0 ? Number.POSITIVE_INFINITY : r.height / 2 / Math.abs(dy),
  );
  return { x: c.x + dx * scale, y: c.y + dy * scale };
}

/** An SVG `viewBox` value that shows `rects` with `margin` units around them. */
export function viewBox(rects: readonly Rect[], margin = 4): string {
  const r = inset(union(rects), -margin);
  return `${r.x} ${r.y} ${r.width} ${r.height}`;
}
