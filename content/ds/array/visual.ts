import {
  type CaretSpec,
  type CellRowLayout,
  carets,
  cellRow,
  metrics,
  type Role,
  region,
  type Scene,
  type Tip,
} from "@heapview/render";
import type { TraceEvent } from "@heapview/trace";
import { int, operationsFrom, programOn, statementOf } from "../../calls";
import type { TopicVisual } from "../../types";

/**
 * Draws the trace of content/ds/array/examples/calls.cpp running the reader's program: a `call`
 * constructs the array, then each statement is a `call` followed by its work: a `write` for
 * `a[i] = v` and for each cell of `fill`, a `visit` for every read, and a `compare` for the bounds
 * check of `at`. Nothing is ever allocated or moved, and the size never changes.
 */

/** Sizes the model computed for the reference platform, from the trace's first `call` event. */
export function sizes(events: readonly TraceEvent[]): {
  size: number;
  element: number;
  object: number;
} {
  const call = events.find((e) => e.kind === "call");
  return call === undefined
    ? { size: 0, element: 0, object: 0 }
    : {
        size: int(call, "size"),
        element: int(call, "element_bytes"),
        object: int(call, "object_bytes"),
      };
}

/** Every cell's value after the first `step` events; `a{}` starts them all at 0. */
export function replay(events: readonly TraceEvent[], step: number): number[] {
  const cells: number[] = Array(sizes(events).size).fill(0);
  for (const e of events.slice(0, step)) {
    if (e.kind === "write") cells[int(e, "index")] = int(e, "value");
  }
  return cells;
}

/** The statement's function, such as `operator[]` or `fill`, for the step that ends with `events[i]`. */
const functionOf = (events: readonly TraceEvent[], i: number) =>
  String(statementOf(events, i)?.data["function"] ?? "");

/** The expression the reader wrote for the statement of `events[i]`, such as `a[2]` or `a.at(7)`. */
function expression(events: readonly TraceEvent[], i: number): string {
  const call = statementOf(events, i);
  if (call === undefined) return "a";
  const f = String(call.data["function"]);
  const argument = call.data["argument"];
  return f === "operator[]" ? `a[${String(argument)}]` : `a.${f}(${argument ?? ""})`;
}

/** The cell the step's event wrote, read or checked, and how it is coloured. */
function touched(last: TraceEvent | undefined): { index: number; role: Role } | undefined {
  if (last?.kind === "write") return { index: int(last, "index"), role: "changed" };
  if (last?.kind === "visit") return { index: int(last, "index"), role: "active" };
  if (last?.kind === "compare") {
    return { index: int(last, "index"), role: last.data["in_range"] === true ? "active" : "error" };
  }
  return undefined;
}

/** A cell: its value, and in the Memory view where its bytes sit inside a. */
export function cellTip(cells: readonly number[], i: number, bytes: number, memory: boolean): Tip {
  return {
    title: `a[${i}]: ${cells[i] ?? 0}`,
    detail: memory
      ? `Bytes ${i * bytes} to ${(i + 1) * bytes - 1} of a, at a + ${i} × ${bytes}`
      : `${bytes} bytes, inside a itself`,
    bytes: [{ kind: "value", bytes, label: "int" }],
  };
}

/** The cells in address order, the one the step touched coloured by what it did. */
function row(
  events: readonly TraceEvent[],
  step: number,
  at: { x: number; y: number },
  memory: boolean,
): CellRowLayout {
  const cells = replay(events, step);
  const t = touched(events[step - 1]);
  const bytes = sizes(events).element;
  return cellRow(
    cells.map((v, i) => ({
      key: `c${i}`,
      value: String(v),
      role: t?.index === i ? t.role : "neutral",
      tip: cellTip(cells, i, bytes, memory),
    })),
    at,
  );
}

/** A caret under the cell the step touched, named by the expression that touched it. */
function marker(events: readonly TraceEvent[], step: number, r: CellRowLayout): CaretSpec[] {
  const t = touched(events[step - 1]);
  const target = t === undefined ? undefined : r.cells[t.index]?.rect;
  return target === undefined || t === undefined
    ? []
    : [{ key: "access", label: expression(events, step - 1), target, side: "below", role: t.role }];
}

/** Room under the row for the indices and one caret with its label. */
const caretRoom = metrics.indexHeight + metrics.caretStep + metrics.regionPadding;

/** Picture view: the eight cells in one row, the index under each. */
export function conceptScene(events: readonly TraceEvent[], step: number): Scene {
  const top = metrics.regionLabelHeight + metrics.regionPadding;
  const r = row(events, step, { x: metrics.regionPadding, y: top }, false);
  const room = { ...r.bounds, height: r.bounds.height + caretRoom };
  return {
    regions: [region("a", `a: ${sizes(events).size} ints, a size that never changes`, [room])],
    rows: [r],
    carets: carets(marker(events, step, r)),
  };
}

/**
 * Memory view: the whole object on the stack, its 32 bytes the elements and nothing else, and an
 * empty heap beside it.
 */
export function memoryScene(events: readonly TraceEvent[], step: number): Scene {
  const bytes = sizes(events);
  const top = metrics.regionLabelHeight + metrics.regionPadding;
  const r = row(events, step, { x: metrics.regionPadding, y: top }, true);
  const room = { ...r.bounds, height: r.bounds.height + caretRoom };
  const stack = region("stack", `stack: a, ${bytes.object} B, all of it elements`, [room]);
  const heap = {
    x: stack.rect.x + stack.rect.width + 32 + metrics.regionPadding,
    y: top,
    width: 0,
    height: metrics.cell,
  };
  return {
    regions: [stack, region("heap", "heap: nothing allocated", [heap])],
    rows: [r],
    carets: carets(marker(events, step, r)),
  };
}

/** The constructor, then one operation per statement, from its `call` to the next. */
export const operations = operationsFrom("a");

/** The caption of the step that ends with `events[i]`. */
export function caption(events: readonly TraceEvent[], i: number): string {
  const e = events[i];
  if (e === undefined) throw new RangeError(`no event ${i}`);
  const bytes = sizes(events);
  const last = bytes.size - 1;
  switch (e.kind) {
    case "call": {
      if (e.data["statement"] === undefined) {
        return `a is constructed: ${bytes.size} ints of ${bytes.element} bytes, ${bytes.object} bytes in one piece on the stack, each set to 0 by the {}. Nothing is allocated, and the size never changes.`;
      }
      const argument = String(e.data["argument"] ?? "");
      switch (String(e.data["function"])) {
        case "operator[]":
          return e.data["value"] === undefined
            ? `a[${argument}]: read cell ${argument}. [] does not check the index.`
            : `a[${argument}] = ${String(e.data["value"])}: write into cell ${argument}. [] does not check the index.`;
        case "at":
          return `a.at(${argument}): read cell ${argument}, but check the index first.`;
        case "front":
          return "a.front(): read the first cell, a[0].";
        case "back":
          return `a.back(): read the last cell, a[${last}].`;
        default:
          return `a.fill(${argument}): write ${argument} into every cell, first to last.`;
      }
    }
    case "write": {
      const index = int(e, "index");
      const value = int(e, "value");
      if (functionOf(events, i) === "fill") {
        return `Write ${value} into cell ${index}${index === last ? `, the last of ${bytes.size}: every cell now holds ${value}` : ""}.`;
      }
      return `Cell ${index} now holds ${value}. It sits at a + ${index} × ${bytes.element} = byte ${index * bytes.element}: one multiply and one add find any cell, so this takes the same time for every index.`;
    }
    case "visit": {
      const index = int(e, "index");
      const value = int(e, "value");
      switch (functionOf(events, i)) {
        case "at":
          return `The check passed, so read cell ${index}: it holds ${value}.`;
        case "front":
          return `The first cell, 0, holds ${value}.`;
        case "back":
          return `The last cell, ${index}, holds ${value}: the size is ${bytes.size}, so the last index is ${last}.`;
        default:
          return `Cell ${index} holds ${value}. Nothing checked that ${index} < ${bytes.size}: past the end, [] would read bytes that are not a's.`;
      }
    }
    case "compare": {
      const index = int(e, "index");
      return e.data["in_range"] === true
        ? `The bounds check: ${index} < ${bytes.size}, so cell ${index} is part of a. Past the end, at would throw std::out_of_range instead of reading.`
        : `The bounds check fails: ${index} is not less than ${bytes.size}, so at throws std::out_of_range and reads nothing.`;
    }
    default:
      throw new TypeError(`the array example does not emit ${e.kind} events`);
  }
}

const program = programOn("a");

/** What a program does, for captions and titles: its statements as written, such as `a[2] = 7, a.at(2)`. */
function summary(input: string): string {
  return input
    .split(";")
    .map((s) => s.trim())
    .filter((s) => s !== "")
    .join(", ");
}

/** The array topic's visual: Picture and Memory views of a program's calls. */
export const visual: TopicVisual = {
  entry: "hv_array_calls",
  defaultInput: program("[0]=3 [1]=1 [2]=4 [7]=9 [2] at(7) fill(5)"),
  source: "content/ds/array/impl.hpp",
  views: [
    { id: "concept", label: "Picture" },
    { id: "memory", label: "Memory" },
  ],
  startCaption: (input) => `Run ${summary(input)} on a std::array of 8 ints, all 0.`,
  caption,
  presets: [
    { label: "Write, read, check", input: program("[0]=3 [1]=1 [2]=4 [7]=9 [2] at(7) fill(5)") },
    { label: "Both ends", input: program("fill(1) [3]=8 front() back() at(3)") },
    { label: "Past the end", input: program("[0]=3 [1]=1 [7]=9 at(8)") },
  ],
  moment: (events, i) => {
    const e = events[i];
    if (e?.kind === "compare") return "check";
    if (e?.kind === "write" && functionOf(events, i) === "fill" && int(e, "index") === 0) {
      return "fill";
    }
    return undefined;
  },
  operations,
  declaration: "std::array<int, 8> a{};",
  call: "at",
  scene: (view, events, step) =>
    view === "memory" ? memoryScene(events, step) : conceptScene(events, step),
  title: (view, input) =>
    `${view === "memory" ? "Memory view" : "Picture view"} of a std::array of 8 ints after ${summary(input)}`,
};
