import {
  type CellBox,
  carets,
  cellRow,
  metrics,
  region,
  type Scene,
  union,
} from "@heapview/render";
import type { TraceEvent } from "@heapview/trace";

/**
 * Captions and pictures for the linear search example (engine/wasm/examples/linear_search.cpp).
 * Its trace has a `compare` per value checked, with `index`, `value`, `target` and `equal`, then one
 * `return` with the index found, or -1.
 */

function integer(event: TraceEvent, name: string): number {
  const v = event.data[name];
  if (typeof v !== "number") throw new TypeError(`${event.kind} event has no integer ${name}`);
  return v;
}

/** The values as the C++ parsed them: integers separated by commas or whitespace. */
export function parseValues(text: string): number[] {
  return text
    .split(/[\s,]+/)
    .filter((t) => t !== "")
    .map(Number);
}

/** What step 0 shows, before the first comparison. */
export function startCaption(values: readonly number[], target: number): string {
  return `Look for ${target} in ${values.length} values, from left to right.`;
}

/** The caption of the step that ends with `events[i]`. */
export function caption(events: readonly TraceEvent[], i: number): string {
  const event = events[i];
  if (event === undefined) throw new RangeError(`no event ${i}`);
  const compares = events.slice(0, i + 1).filter((e) => e.kind === "compare");
  if (event.kind === "compare") {
    const index = integer(event, "index");
    const value = integer(event, "value");
    const target = integer(event, "target");
    return event.data["equal"] === true
      ? `values[${index}] = ${value} equals the target.`
      : `values[${index}] = ${value} is not ${target}, so move on.`;
  }
  const index = integer(event, "index");
  const checks = `${compares.length} comparison${compares.length === 1 ? "" : "s"}`;
  return index >= 0
    ? `Return ${index}: found after ${checks}.`
    : `Return -1: not found after ${checks}, one per value.`;
}

/** Steps worth jumping to: the match and the return. */
export function moment(events: readonly TraceEvent[], i: number): string | undefined {
  const e = events[i];
  if (e?.kind === "return") return "return";
  return e?.data["equal"] === true ? "found" : undefined;
}

/**
 * The picture after `step` events: the value being compared is active with the caret `i` on it,
 * a match is done, and the values already ruled out are shaded as the invariant.
 */
export function scene(
  values: readonly number[],
  events: readonly TraceEvent[],
  step: number,
): Scene {
  const last = step > 0 ? events[step - 1] : undefined;
  const compares = events.slice(0, step).filter((e) => e.kind === "compare");
  const target = compares[0] === undefined ? undefined : integer(compares[0], "target");
  const found =
    last?.kind === "return" && integer(last, "index") >= 0 ? integer(last, "index") : -1;
  const current = last?.kind === "compare" ? integer(last, "index") : found;
  const ruledOut = compares.filter((e) => e.data["equal"] === false).length;
  const row = cellRow(
    values.map((v, i) => ({
      key: `v${i}`,
      value: String(v),
      ...(i === found
        ? { role: "done" as const }
        : i === current
          ? { role: "active" as const }
          : {}),
    })),
  );
  const column = (c: CellBox) => ({ ...c.rect, height: c.rect.height + metrics.indexHeight });
  const shaded = row.cells.slice(0, ruledOut).map(column);
  const pointedAt = row.cells[current];
  return {
    rows: [row],
    regions:
      shaded.length > 0
        ? [region("ruled-out", `≠ ${target}`, [union(shaded)], { variant: "shade" })]
        : [],
    carets:
      pointedAt === undefined
        ? []
        : carets([{ key: "i", label: "i", target: pointedAt.rect, role: "active" }]),
  };
}
