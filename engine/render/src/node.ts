import { type Label, metrics, type Rect, textWidth } from "./geometry";
import type { Role } from "./roles";
import type { Tip } from "./tip";

/** A field's content: a value, or a pointer to the shape keyed `to`, or null. */
export type FieldValue = string | { readonly to: string | null };

export interface FieldSpec {
  readonly name: string;
  readonly value: FieldValue;
  readonly role?: Role;
}

export interface FieldBox {
  readonly name: Label;
  /** The slot holding the value; a pointer's arrow starts at its centre. */
  readonly slot: Rect;
  readonly role: Role;
  readonly value: Label;
  /** The key of the shape a non-null pointer points at. */
  readonly to?: string;
}

export interface NodeLayout {
  readonly key: string;
  readonly role: Role;
  readonly rect: Rect;
  readonly fields: readonly FieldBox[];
  /** What the node says when pointed at or focused. */
  readonly tip?: Tip;
}

/** Null is drawn as ⌀ inside the pointer field (blueprint, visual vocabulary). */
export const nullLabel = "⌀";

/**
 * A separate heap allocation: a rounded box of named fields, one per row, names on the left and
 * value slots on the right. When no field has a name, as for a key in a Concept view, the box holds
 * the slots alone. Callers keep nodes `metrics.nodeGap` apart so boxes never touch.
 */
export function node(
  key: string,
  fields: readonly FieldSpec[],
  options: {
    readonly x?: number;
    readonly y?: number;
    readonly role?: Role;
    readonly tip?: Tip;
  } = {},
): NodeLayout {
  const { x = 0, y = 0, role = "neutral", tip } = options;
  const pad = metrics.textPadding;
  const text = (v: FieldValue) => (typeof v === "string" ? v : v.to === null ? nullLabel : "");
  const nameWidth = Math.ceil(Math.max(0, ...fields.map((f) => textWidth(f.name, "small"))));
  const slotWidth = Math.max(
    metrics.cell,
    Math.ceil(Math.max(0, ...fields.map((f) => textWidth(text(f.value)))) + 2 * pad),
  );
  const slotX = nameWidth === 0 ? x + pad : x + pad + nameWidth + pad;
  const boxes = fields.map((f, i): FieldBox => {
    const slot = {
      x: slotX,
      y: y + pad + i * metrics.cell,
      width: slotWidth,
      height: metrics.cell,
    };
    const mid = slot.y + metrics.cell / 2;
    const box: FieldBox = {
      name: { text: f.name, at: { x: x + pad, y: mid }, anchor: "start", size: "small" },
      slot,
      role: f.role ?? "neutral",
      value: {
        text: text(f.value),
        at: { x: slot.x + slotWidth / 2, y: mid },
        anchor: "middle",
        size: "value",
      },
    };
    return typeof f.value !== "string" && f.value.to !== null ? { ...box, to: f.value.to } : box;
  });
  const rect = {
    x,
    y,
    width: slotX - x + slotWidth + pad,
    height: 2 * pad + fields.length * metrics.cell,
  };
  return { key, role, rect, fields: boxes, ...(tip === undefined ? {} : { tip }) };
}
