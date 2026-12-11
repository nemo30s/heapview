import {
  type CaretSpec,
  type CellRowLayout,
  carets,
  cellRow,
  metrics,
  node,
  type Rect,
  type Role,
  region,
  type Scene,
  type Tip,
} from "@heapview/render";
import type { TraceEvent } from "@heapview/trace";
import type { Operation, TopicVisual } from "../../types";

/**
 * Draws the trace of content/ds/ring-buffer/examples/calls.cpp running the reader's program: a
 * `call` constructs the ring buffer, then each statement is a `call` followed by its work, a
 * `write` for push and a `pop` for pop. Nothing is ever allocated or moved.
 */

/** The ring buffer after some events, rebuilt from the trace alone. */
export interface RingState {
  readonly capacity: number;
  /** Every cell's bytes, live or not: a pop leaves its value behind until a push overwrites it. */
  readonly cells: readonly number[];
  /** The cell of the oldest element. */
  readonly head: number;
  readonly size: number;
}

function int(event: TraceEvent, name: string): number {
  const v = event.data[name];
  if (typeof v !== "number") throw new TypeError(`${event.kind} event has no integer ${name}`);
  return v;
}

/** Sizes the model computed for the reference platform, from the trace's first `call` event. */
export function sizes(events: readonly TraceEvent[]): {
  capacity: number;
  element: number;
  object: number;
} {
  const call = events.find((e) => e.kind === "call");
  return call === undefined
    ? { capacity: 0, element: 0, object: 0 }
    : {
        capacity: int(call, "capacity"),
        element: int(call, "element_bytes"),
        object: int(call, "object_bytes"),
      };
}

/** Replays the first `step` events. */
export function replay(events: readonly TraceEvent[], step: number): RingState {
  const { capacity } = sizes(events);
  // std::array<int, N> cells_{} starts as zeros.
  const cells: number[] = Array(capacity).fill(0);
  let head = 0;
  let size = 0;
  for (const e of events.slice(0, step)) {
    if (e.kind === "write") {
      cells[int(e, "index")] = int(e, "value");
      size += 1;
    } else if (e.kind === "pop") {
      head = (int(e, "index") + 1) % capacity;
      size -= 1;
    }
  }
  return { capacity, cells, head, size };
}

/** Whether cell `i` holds one of the elements, between the head and the tail, wrapping. */
export const live = (state: RingState, i: number) =>
  (i - state.head + state.capacity) % state.capacity < state.size;

/** The cell the next push writes: the head plus the count, wrapped past the last cell. */
export const tail = (state: RingState) => (state.head + state.size) % state.capacity;

/** An element: its value and place in the queue, in the bytes the model sized. */
export function cellTip(state: RingState, i: number, bytes: number): Tip {
  const value = state.cells[i] ?? 0;
  const order = (i - state.head + state.capacity) % state.capacity;
  return live(state, i)
    ? {
        title: `Cell ${i}: ${value}`,
        detail: `${bytes} bytes. ${order === 0 ? "The oldest element, next to pop" : `${order} element${order === 1 ? "" : "s"} ahead of it in the queue`}`,
        bytes: [{ kind: "value", bytes, label: "int" }],
      }
    : {
        title: `Cell ${i}: free`,
        detail: `${bytes} bytes still holding ${value}, until a push writes over it`,
        bytes: [{ kind: "value", bytes, label: "int" }],
      };
}

/** The cell the step's event wrote or popped. */
function touched(last: TraceEvent | undefined): { index: number; role: Role } | undefined {
  if (last?.kind === "write") return { index: int(last, "index"), role: "changed" };
  if (last?.kind === "pop") return { index: int(last, "index"), role: "changed" };
  return undefined;
}

/**
 * The eight cells in address order. Live cells hold their values; free ones are dashed, empty in
 * the Picture view and with their stale bytes in the Memory view.
 */
function row(
  state: RingState,
  last: TraceEvent | undefined,
  at: { x: number; y: number },
  element: number,
  stale: boolean,
): CellRowLayout {
  const t = touched(last);
  return cellRow(
    state.cells.map((v, i) => {
      const role = t?.index === i ? t.role : "neutral";
      const tip = cellTip(state, i, element);
      if (live(state, i)) return { key: `c${i}`, value: String(v), role, tip };
      return stale
        ? { key: `c${i}`, kind: "spare" as const, value: String(v), role, tip }
        : { key: `c${i}`, kind: "spare" as const, role, tip };
    }),
    at,
  );
}

/** The head and tail carets under the row, past its indices. */
function markers(state: RingState, r: CellRowLayout, last: TraceEvent | undefined): CaretSpec[] {
  const cell = (i: number): Rect => r.cells[i]?.rect ?? r.bounds;
  return [
    {
      key: "head",
      label: "head",
      target: cell(state.head),
      side: "below",
      role: last?.kind === "pop" ? "active" : "neutral",
    },
    {
      key: "tail",
      label: "tail",
      target: cell(tail(state)),
      side: "below",
      role: last?.kind === "write" ? "active" : "neutral",
    },
  ];
}

/** Room under the row for two stacked carets and their labels. */
const caretRoom = metrics.indexHeight + 2 * metrics.caretStep;

/** Picture view: the cells in one row, the elements between the head and the tail. */
export function conceptScene(events: readonly TraceEvent[], step: number): Scene {
  const state = replay(events, step);
  const last = events[step - 1];
  const top = metrics.regionLabelHeight + metrics.regionPadding;
  const r = row(state, last, { x: metrics.regionPadding, y: top }, sizes(events).element, false);
  const room = { ...r.bounds, height: r.bounds.height + caretRoom };
  return {
    regions: [region("q", `q: size ${state.size}, capacity ${state.capacity}`, [room])],
    rows: [r],
    carets: carets(markers(state, r, last)),
  };
}

/**
 * Memory view: the whole object on the stack, 48 bytes in one piece: the cells, then the head
 * index and the count. Freed cells keep their old bytes.
 */
export function memoryScene(events: readonly TraceEvent[], step: number): Scene {
  const state = replay(events, step);
  const last = events[step - 1];
  const bytes = sizes(events);
  const top = 2 * metrics.regionLabelHeight + 2 * metrics.regionPadding;
  const r = row(state, last, { x: 2 * metrics.regionPadding, y: top }, bytes.element, true);
  const room = { ...r.bounds, height: r.bounds.height + caretRoom };
  const cells = region("cells", `cells_: ${state.capacity * bytes.element} B`, [room]);
  const fields = node(
    "q",
    [
      {
        name: "head_",
        value: String(state.head),
        role: last?.kind === "pop" ? "changed" : "neutral",
      },
      { name: "count_", value: String(state.size), role: touched(last) ? "changed" : "neutral" },
    ],
    { x: cells.rect.x + cells.rect.width + 24, y: cells.rect.y },
  );
  return {
    regions: [region("stack", `stack: q, ${bytes.object} B`, [cells.rect, fields.rect]), cells],
    rows: [r],
    nodes: [fields],
    carets: carets(markers(state, r, last)),
  };
}

/** The calls a program makes, such as `push(3)`, as written; the parser in C++ checks them. */
function callsIn(program: string): string[] {
  return [...program.matchAll(/\.\s*(\w+)\s*\(\s*([^)]*?)\s*\)/g)].map((m) => `${m[1]}(${m[2]})`);
}

/** The constructor, then one operation per statement, from its `call` to the next. */
export function operations(events: readonly TraceEvent[]): Operation[] {
  const starts = events.flatMap((e, i) => {
    if (e.kind !== "call") return [];
    if (e.data["statement"] === undefined) return [{ name: "q", first: i + 1 }];
    const argument = e.data["argument"];
    return [{ name: `${String(e.data["function"])}(${argument ?? ""})`, first: i + 1 }];
  });
  return starts.map((s, j) => ({ ...s, last: (starts[j + 1]?.first ?? events.length + 1) - 1 }));
}

/** Whether the write `events[i]` takes the tail past the last cell, back to cell 0. */
function wraps(events: readonly TraceEvent[], i: number): boolean {
  const e = events[i];
  if (e?.kind === "write") {
    const before = replay(events, i);
    return int(e, "index") === 0 && before.head + before.size === before.capacity;
  }
  return e?.kind === "pop" && int(e, "index") === sizes(events).capacity - 1;
}

/** The caption of the step that ends with `events[i]`. */
export function caption(events: readonly TraceEvent[], i: number): string {
  const e = events[i];
  if (e === undefined) throw new RangeError(`no event ${i}`);
  const before = replay(events, i);
  const bytes = sizes(events);
  const last = before.capacity - 1;
  switch (e.kind) {
    case "call": {
      if (e.data["statement"] === undefined) {
        return `q is constructed: ${bytes.object} bytes on the stack, ${bytes.capacity} cells of ${bytes.element} bytes, then the head and the count, both 0. Nothing is allocated, now or later.`;
      }
      return e.data["function"] === "push"
        ? `q.push(${String(e.data["argument"])}): add ${String(e.data["argument"])} after the newest element.`
        : "q.pop(): remove the oldest element.";
    }
    case "write": {
      const index = int(e, "index");
      const sum = before.head + before.size;
      const full = before.size + 1 === before.capacity ? " Every cell is in use: q is full." : "";
      if (wraps(events, i)) {
        return `The tail passes the last cell, ${last}, and wraps to cell 0: head ${before.head} + count ${before.size} = ${sum}, and ${sum} − ${before.capacity} = 0. Write ${int(e, "value")} there; nothing moves.${full}`;
      }
      const where =
        sum >= before.capacity
          ? `head ${before.head} + count ${before.size} = ${sum}, minus ${before.capacity}`
          : `head ${before.head} + count ${before.size}`;
      return `Write ${int(e, "value")} at cell ${index}, the tail (${where}). The count becomes ${before.size + 1}.${full}`;
    }
    case "pop": {
      const index = int(e, "index");
      const next = (index + 1) % before.capacity;
      const moved = wraps(events, i)
        ? `The head passes the last cell and wraps to cell 0`
        : `The head moves on to cell ${next}`;
      return `Remove ${int(e, "value")}, the oldest, from cell ${index}. ${moved}, and the count drops to ${before.size - 1}. The cell keeps its bytes until a push writes over them.`;
    }
    default:
      throw new TypeError(`the ring buffer example does not emit ${e.kind} events`);
  }
}

const program = (calls: string) =>
  calls
    .split(" ")
    .map((c) => `q.${c};`)
    .join("\n");

/** What a program does, for captions and titles. */
function summary(input: string): string {
  return callsIn(input).join(", ");
}

/** The ring buffer topic's visual: Picture and Memory views of a program's calls. */
export const visual: TopicVisual = {
  entry: "hv_ring_buffer_calls",
  defaultInput: program(
    "push(3) push(1) push(4) push(1) push(5) push(9) pop() pop() push(2) push(6) push(5)",
  ),
  source: "content/ds/ring-buffer/impl.hpp",
  views: [
    { id: "concept", label: "Picture" },
    { id: "memory", label: "Memory" },
  ],
  startCaption: (input) => `Run ${summary(input)} on an empty ring buffer q of 8 ints.`,
  caption,
  presets: [
    {
      label: "Wrap around",
      input: program(
        "push(3) push(1) push(4) push(1) push(5) push(9) pop() pop() push(2) push(6) push(5)",
      ),
    },
    {
      label: "Fill, then reuse a cell",
      input: program(
        "push(1) push(2) push(3) push(4) push(5) push(6) push(7) push(8) pop() push(9)",
      ),
    },
    { label: "Push then pop", input: program("push(4) push(2) pop() pop()") },
  ],
  moment: (events, i) => {
    if (wraps(events, i)) return "wrap";
    const e = events[i];
    if (e?.kind === "write" && replay(events, i + 1).size === sizes(events).capacity) return "full";
    return undefined;
  },
  operations,
  declaration: "hv::ring_buffer<int, 8> q;",
  call: "push",
  scene: (view, events, step) =>
    view === "memory" ? memoryScene(events, step) : conceptScene(events, step),
  title: (view, input) =>
    `${view === "memory" ? "Memory view" : "Picture view"} of a ring buffer of 8 ints after ${summary(input)}`,
};
