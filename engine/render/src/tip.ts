import { type Label, type Rect, textWidth } from "./geometry";

/** What a run of bytes holds. Padding is hatched, as everywhere else (blueprint, rule 1). */
export type ByteKind = "pointer" | "value" | "padding";

/** A run of bytes inside a shape, such as the 8-byte `next` pointer of a node. */
export interface ByteSpan {
  readonly kind: ByteKind;
  readonly bytes: number;
  /** What the run is, such as `next` or `key`. */
  readonly label: string;
}

/**
 * What a shape says when it is pointed at or focused: what it is and, from the model's sizes, its
 * bytes on the reference platform (blueprint, rule 11).
 */
export interface Tip {
  readonly title: string;
  readonly detail?: string;
  readonly bytes?: readonly ByteSpan[];
}

/** One run of the byte strip, as wide as its bytes, with a tick between each two of them. */
export interface ByteSegment {
  readonly kind: ByteKind;
  readonly rect: Rect;
  readonly ticks: readonly number[];
}

export interface TipLayout {
  readonly rect: Rect;
  readonly title: Label;
  readonly detail?: Label;
  readonly segments: readonly ByteSegment[];
  /** The runs by name and size, in strip order, under the strip. */
  readonly legend?: Label;
}

/** Width of one byte in the strip, and the strip's height. */
const byteWidth = 7;
const stripHeight = 14;
const pad = 10;
const line = 18;
/** Space between the shape and the tip. */
const offset = 8;

const runs = (bytes: readonly ByteSpan[]) => bytes.map((b) => `${b.label} ${b.bytes} B`);

/** The tip as one sentence, for a screen reader or a focused shape's name. */
export function tipText(tip: Tip): string {
  const strip = tip.bytes === undefined ? undefined : runs(tip.bytes).join(", ");
  return [tip.title, tip.detail, strip].filter((part) => part !== undefined).join(". ");
}

/**
 * Lays a tip out below `anchor`, or above it when there is no room below, kept inside `area`, the
 * part of the picture in view.
 */
export function tipLayout(tip: Tip, anchor: Rect, area: Rect): TipLayout {
  const bytes = tip.bytes ?? [];
  const strip = bytes.reduce((sum, b) => sum + b.bytes * byteWidth, 0);
  const legendText = runs(bytes).join(" · ");
  const text = Math.max(
    textWidth(tip.title, "small"),
    tip.detail === undefined ? 0 : textWidth(tip.detail, "small"),
  );
  const width = Math.max(text, strip, textWidth(legendText, "small")) + 2 * pad;
  const rows = 1 + (tip.detail === undefined ? 0 : 1);
  const height = 2 * pad + rows * line + (bytes.length === 0 ? 0 : stripHeight + 6 + line);

  const [bottom, right] = [area.y + area.height, area.x + area.width];
  const below = anchor.y + anchor.height + offset;
  const above = anchor.y - offset - height;
  const clampX = (x: number) => Math.min(Math.max(x, area.x), right - width);
  const clampY = (y: number) => Math.max(Math.min(y, bottom - height), area.y);
  // A picture too short for the card above or below the shape gets it beside the shape, on the
  // side with more room, so the card never leaves the picture and gets clipped.
  const roomRight = right - (anchor.x + anchor.width);
  const [x, y] =
    below + height <= bottom
      ? [clampX(anchor.x + anchor.width / 2 - width / 2), below]
      : above >= area.y
        ? [clampX(anchor.x + anchor.width / 2 - width / 2), above]
        : [
            clampX(
              roomRight >= anchor.x - area.x
                ? anchor.x + anchor.width + offset
                : anchor.x - offset - width,
            ),
            clampY(anchor.y),
          ];

  const title: Label = {
    text: tip.title,
    at: { x: x + pad, y: y + pad + line / 2 },
    anchor: "start",
    size: "small",
  };
  const detail: Label | undefined =
    tip.detail === undefined
      ? undefined
      : {
          text: tip.detail,
          at: { x: x + pad, y: y + pad + line * 1.5 },
          anchor: "start",
          size: "small",
        };

  const stripY = y + pad + rows * line + 4;
  let at = x + pad;
  const segments = bytes.map((b) => {
    const rect = { x: at, y: stripY, width: b.bytes * byteWidth, height: stripHeight };
    at += rect.width;
    const ticks = Array.from({ length: b.bytes - 1 }, (_, i) => rect.x + (i + 1) * byteWidth);
    return { kind: b.kind, rect, ticks };
  });
  const legend: Label | undefined =
    bytes.length === 0
      ? undefined
      : {
          text: legendText,
          at: { x: x + pad, y: stripY + stripHeight + 2 + line / 2 },
          anchor: "start",
          size: "small",
        };

  return {
    rect: { x, y, width, height },
    title,
    ...(detail === undefined ? {} : { detail }),
    segments,
    ...(legend === undefined ? {} : { legend }),
  };
}
