import { type Label, metrics, type Rect, textWidth } from "./geometry";
import type { Role } from "./roles";
import type { Tip } from "./tip";

/** `value` holds an element, `spare` is capacity not yet in use, `padding` is unused bytes. */
export type CellKind = "value" | "spare" | "padding";

/** One cell to lay out. `key` names the element, so it keeps its box from step to step. */
export interface CellSpec {
  readonly key: string;
  readonly value?: string;
  readonly role?: Role;
  readonly kind?: CellKind;
  /** What the cell says when pointed at or focused. */
  readonly tip?: Tip;
}

export interface CellBox {
  readonly key: string;
  readonly kind: CellKind;
  readonly role: Role;
  readonly rect: Rect;
  readonly value?: Label;
  readonly index?: Label;
  readonly tip?: Tip;
}

export interface CellRowLayout {
  readonly cells: readonly CellBox[];
  readonly bounds: Rect;
}

export interface CellRowOptions {
  readonly x?: number;
  readonly y?: number;
  /** Index under each value and spare cell, counted from 0; padding cells have none. */
  readonly indices?: boolean;
  /**
   * Where the indices go: under the cells, or above them when arrows leave the cells downward
   * and would cross an index underneath.
   */
  readonly indexAt?: "below" | "above";
  /** Width of every cell, at least the square, so cells can line up with shapes under them. */
  readonly width?: number;
}

/**
 * Contiguous memory: cells touching in one row, in address order. Every cell in a row has the
 * same width, which grows past a square only when a value would not fit or `width` asks for more.
 * @throws RangeError if two cells share a key.
 */
export function cellRow(cells: readonly CellSpec[], options: CellRowOptions = {}): CellRowLayout {
  const { x = 0, y = 0, indices = true, indexAt = "below", width: least = metrics.cell } = options;
  const top = indices && indexAt === "above" ? y + metrics.indexHeight : y;
  const indexY =
    indexAt === "above"
      ? y + metrics.indexHeight / 2
      : top + metrics.cell + metrics.indexHeight / 2;
  if (new Set(cells.map((c) => c.key)).size !== cells.length) {
    throw new RangeError("cell keys must be unique within a row");
  }
  const widest = Math.max(0, ...cells.map((c) => textWidth(c.value ?? "")));
  const width = Math.max(metrics.cell, least, Math.ceil(widest + 2 * metrics.textPadding));
  let index = 0;
  const boxes = cells.map((spec, i): CellBox => {
    const kind = spec.kind ?? "value";
    const rect = { x: x + i * width, y: top, width, height: metrics.cell };
    const cx = rect.x + width / 2;
    const box: CellBox = {
      key: spec.key,
      kind,
      role: spec.role ?? "neutral",
      rect,
      ...(spec.tip === undefined ? {} : { tip: spec.tip }),
    };
    const value: Label | undefined =
      spec.value === undefined
        ? undefined
        : {
            text: spec.value,
            at: { x: cx, y: top + metrics.cell / 2 },
            anchor: "middle",
            size: "value",
          };
    const indexLabel: Label | undefined =
      indices && kind !== "padding"
        ? {
            text: String(index++),
            at: { x: cx, y: indexY },
            anchor: "middle",
            size: "small",
          }
        : undefined;
    return {
      ...box,
      ...(value === undefined ? {} : { value }),
      ...(indexLabel === undefined ? {} : { index: indexLabel }),
    };
  });
  const height = metrics.cell + (indices ? metrics.indexHeight : 0);
  return { cells: boxes, bounds: { x, y, width: width * cells.length, height } };
}
