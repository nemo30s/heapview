import {
  type CellRowLayout,
  cellRow,
  metrics,
  node,
  type Point,
  pointer,
  type Rect,
  type Role,
  region,
  type Scene,
  type Tip,
} from "@heapview/render";
import type { TraceEvent } from "@heapview/trace";
import type { Operation, TopicVisual } from "../../types";

/**
 * Draws the trace of content/ds/vector/examples/calls.cpp running the reader's program: a `call`
 * constructs the vector, then each statement is a `call` followed by its work. A push_back is a
 * `write`, or a reallocation: `alloc`, `write`, a `move` per element, `free`, `link`. reserve
 * reallocates without the write; resize writes zeros, reallocating first if they do not fit, or
 * `pop`s from the end; pop_back and clear are a `pop`; shrink_to_fit is `alloc`, the `move`s,
 * `link`, then the `free` of the old block.
 */

interface Block {
  readonly id: number;
  readonly capacity: number;
  readonly cells: (number | undefined)[];
}

/** The vector after some events, rebuilt from the trace alone. */
export interface VectorState {
  /** Live blocks in the order they were allocated. */
  readonly blocks: readonly Block[];
  /** The block the header points at, once linked; undefined again once that block is freed. */
  readonly current: number | undefined;
  readonly size: number;
}

function int(event: TraceEvent, name: string): number {
  const v = event.data[name];
  if (typeof v !== "number") throw new TypeError(`${event.kind} event has no integer ${name}`);
  return v;
}

/** Sizes the model computed for the reference platform, from the trace's `call` event. */
export function sizes(events: readonly TraceEvent[]): { header: number; element: number } {
  const call = events.find((e) => e.kind === "call");
  return call === undefined
    ? { header: 0, element: 0 }
    : { header: int(call, "header_bytes"), element: int(call, "element_bytes") };
}

/** Replays the first `step` events. */
export function replay(events: readonly TraceEvent[], step: number): VectorState {
  const blocks = new Map<number, Block>();
  let current: number | undefined;
  let size = 0;
  for (const e of events.slice(0, step)) {
    switch (e.kind) {
      case "alloc": {
        const capacity = int(e, "capacity");
        blocks.set(int(e, "block"), {
          id: int(e, "block"),
          capacity,
          cells: Array(capacity).fill(undefined),
        });
        break;
      }
      case "write":
        blocks.get(int(e, "block"))?.cells.splice(int(e, "index"), 1, int(e, "value"));
        // A write into the block the header points at grows the size; one into a new block waits
        // for the link.
        if (int(e, "block") === current) size = Math.max(size, int(e, "index") + 1);
        break;
      case "move":
        blocks.get(int(e, "to_block"))?.cells.splice(int(e, "index"), 1, int(e, "value"));
        break;
      case "free":
        blocks.delete(int(e, "block"));
        // A reallocation frees the current block too, but the link to the new one follows. Only
        // shrink_to_fit of an empty vector frees its only block and leaves it with none.
        if (int(e, "block") === current && blocks.size === 0) {
          current = undefined;
          size = 0;
        }
        break;
      case "pop": {
        // _M_finish moves back: the cells after it are spare capacity again.
        const index = int(e, "index");
        blocks.get(int(e, "block"))?.cells.fill(undefined, index, index + int(e, "count"));
        size = index;
        break;
      }
      case "link":
        current = int(e, "block");
        size = int(e, "size");
        break;
      default:
        break;
    }
  }
  return { blocks: [...blocks.values()], current, size };
}

const cellKey = (block: number, index: number) => `b${block}-${index}`;

/** What the step's event touched (active) and wrote (changed). */
function roles(last: TraceEvent | undefined): {
  cells: Map<string, Role>;
  block: number | undefined;
  header: Role;
} {
  const cells = new Map<string, Role>();
  if (last?.kind === "pop") {
    for (let i = int(last, "index"); i < int(last, "index") + int(last, "count"); i++) {
      cells.set(cellKey(int(last, "block"), i), "changed");
    }
  }
  if (last?.kind === "write") cells.set(cellKey(int(last, "block"), int(last, "index")), "changed");
  if (last?.kind === "move") {
    cells.set(cellKey(int(last, "from_block"), int(last, "index")), "active");
    cells.set(cellKey(int(last, "to_block"), int(last, "index")), "changed");
  }
  return {
    cells,
    block: last?.kind === "alloc" ? int(last, "block") : undefined,
    header:
      last?.kind === "call" || last?.kind === "link" || last?.kind === "pop" ? "active" : "neutral",
  };
}

/** Height of a block's frame: its label, padding, the cells and their indices. */
const frameHeight =
  metrics.regionLabelHeight + 2 * metrics.regionPadding + metrics.cell + metrics.indexHeight;

/**
 * Two places a block can be drawn, one above the other with `gap` between them. Blocks alternate
 * between them, so a new block appears beside the old one and stays where it is when the old one
 * is freed: nothing moves unless data moved. With `facing`, the lower block's label goes under its
 * cells, so the edges that face the gap are clear for arrows.
 */
interface Slots {
  readonly origin: Point;
  readonly gap: number;
  readonly facing?: boolean;
}

const slotOf = (block: number) => (block - 1) % 2;

const labelAt = (slots: Slots, block: number) =>
  slots.facing === true && slotOf(block) === 1 ? "bottom" : "top";

/** An element: its value, in the bytes the model sized for the reference platform. */
export function elementTip(index: number, value: number, bytes: number): Tip {
  return {
    title: `Element ${index}: ${value}`,
    detail: `${bytes} bytes, next to its neighbours in the block`,
    bytes: [{ kind: "value", bytes, label: "int" }],
  };
}

function rows(state: VectorState, last: TraceEvent | undefined, slots: Slots, element: number) {
  const r = roles(last);
  return state.blocks.map((b) => {
    const top = slots.origin.y + slotOf(b.id) * (frameHeight + slots.gap);
    const label = labelAt(slots, b.id) === "top" ? metrics.regionLabelHeight : 0;
    const row = cellRow(
      b.cells.map((v, i) => {
        const role = r.cells.get(cellKey(b.id, i)) ?? (r.block === b.id ? "active" : "neutral");
        return v === undefined
          ? { key: cellKey(b.id, i), kind: "spare" as const, role }
          : { key: cellKey(b.id, i), value: String(v), role, tip: elementTip(i, v, element) };
      }),
      {
        x: slots.origin.x + metrics.regionPadding,
        y: top + label + metrics.regionPadding,
      },
    );
    return { block: b, row };
  });
}

/**
 * Room for both slots at the run's largest capacity. The heap frame keeps it, so it never
 * changes size.
 */
function extent(events: readonly TraceEvent[], slots: Slots): Rect {
  const capacity = Math.max(
    0,
    ...events.filter((e) => e.kind === "alloc").map((e) => int(e, "capacity")),
  );
  return {
    ...slots.origin,
    width: 2 * metrics.regionPadding + capacity * metrics.cell,
    height: 2 * frameHeight + slots.gap,
  };
}

function blockFrame(
  key: string,
  label: string,
  row: CellRowLayout,
  labelAt: "top" | "bottom" = "top",
) {
  return region(key, label, [row.bounds], { labelAt });
}

/** Picture view: the elements as one row with spare capacity dashed, and a new block beside it. */
export function conceptScene(events: readonly TraceEvent[], step: number): Scene {
  const state = replay(events, step);
  const slots = { origin: { x: 0, y: 0 }, gap: 24 };
  const placed = rows(state, events[step - 1], slots, sizes(events).element);
  const empty = {
    x: metrics.regionPadding,
    y: metrics.regionLabelHeight + metrics.regionPadding,
    width: 0,
    height: metrics.cell,
  };
  return {
    regions:
      placed.length === 0
        ? [region("v", "v: size 0, capacity 0", [empty])]
        : placed.map(({ block, row }) =>
            blockFrame(
              `block${block.id}`,
              block.id === state.current
                ? `v: size ${state.size}, capacity ${block.capacity}`
                : `${state.current === undefined || block.id > state.current ? "new" : "old"} block: capacity ${block.capacity}`,
              row,
            ),
          ),
    rows: placed.map((p) => p.row),
  };
}

/**
 * Where a pointer into a block lands: the boundary before `index`, at the edge that faces the
 * header, which sits between the two slots.
 */
function boundary(row: CellRowLayout, block: number, index: number): Rect {
  const width = row.cells[0]?.rect.width ?? metrics.cell;
  const y = slotOf(block) === 0 ? row.bounds.y + metrics.cell : row.bounds.y;
  return { x: row.bounds.x + index * width, y, width: 0, height: 0 };
}

/**
 * Memory view: the vector object on the stack, three pointers as libstdc++ stores them, into one
 * heap block, with sizes in bytes.
 */
export function memoryScene(events: readonly TraceEvent[], step: number): Scene {
  const state = replay(events, step);
  const last = events[step - 1];
  const bytes = sizes(events);
  const linked = state.blocks.find((b) => b.id === state.current);
  const to = (target: string) => (linked === undefined ? { to: null } : { to: target });
  // The header sits in the gap between the two block slots, so its arrows reach the upper block
  // from below and the lower one from above, and never cross the other block.
  const top = metrics.regionLabelHeight + metrics.regionPadding;
  const header = node(
    "v",
    [
      { name: "_M_start", value: to("start") },
      { name: "_M_finish", value: to("finish") },
      { name: "_M_end_of_storage", value: to("end") },
    ],
    { x: metrics.regionPadding, y: top + frameHeight + 8, role: roles(last).header },
  );
  const stack = region("stack", `stack: v, ${bytes.header} B`, [header.rect]);
  const slots = {
    origin: { x: stack.rect.x + stack.rect.width + 32 + metrics.regionPadding, y: top },
    gap: header.rect.height + 16,
    facing: true,
  };
  const room = extent(events, slots);
  const placed = rows(state, last, slots, sizes(events).element);
  const frames = placed.map(({ block, row }) =>
    blockFrame(
      `block${block.id}`,
      `block ${block.id}: ${block.capacity * bytes.element} B`,
      row,
      labelAt(slots, block.id),
    ),
  );
  const current = placed.find((p) => p.block.id === state.current);
  // A link moves all three pointers; a pop moves only _M_finish.
  const moved = (i: number): Role =>
    last?.kind === "link" || (last?.kind === "pop" && i === 1) ? "active" : "neutral";
  const fields = header.fields;
  const targets =
    current === undefined
      ? []
      : [
          boundary(current.row, current.block.id, 0),
          boundary(current.row, current.block.id, state.size),
          boundary(current.row, current.block.id, current.block.capacity),
        ];
  return {
    regions: [stack, region("heap", "heap", [room]), ...frames],
    rows: placed.map((p) => p.row),
    nodes: [header],
    pointers: targets.flatMap((target, i) => {
      const slot = fields[i]?.slot;
      return slot === undefined
        ? []
        : [
            pointer(
              ["start", "finish", "end"][i] ?? "",
              { x: slot.x + slot.width / 2, y: slot.y + slot.height / 2 },
              target,
              moved(i),
            ),
          ];
    }),
  };
}

/** The calls a program makes, such as `push_back(3)`, as written; the parser in C++ checks them. */
function callsIn(program: string): string[] {
  return [...program.matchAll(/\.\s*(\w+)\s*\(\s*([^)]*?)\s*\)/g)].map((m) => `${m[1]}(${m[2]})`);
}

/** What a program does, for captions and titles: the values when it only pushes. */
function summary(program: string): { verb: string; what: string } {
  const calls = callsIn(program);
  const values = calls.map((c) => /^push_back\((.*)\)$/.exec(c)?.[1]);
  return values.every((v) => v !== undefined)
    ? { verb: "pushing", what: values.join(", ") }
    : { verb: "running", what: calls.join(", ") };
}

/** The statement call whose work includes `events[i]`. */
function statementOf(events: readonly TraceEvent[], i: number): TraceEvent | undefined {
  return events
    .slice(0, i + 1)
    .findLast((e) => e.kind === "call" && e.data["statement"] !== undefined);
}

/** The member function the statement running at `events[i]` calls, such as `resize`. */
function functionAt(events: readonly TraceEvent[], i: number): string | undefined {
  const call = statementOf(events, i);
  const name = call?.data["function"];
  return typeof name === "string" ? name : undefined;
}

/** The constructor, then one operation per statement, from its `call` to the next. */
export function operations(events: readonly TraceEvent[]): Operation[] {
  const starts = events.flatMap((e, i) => {
    if (e.kind !== "call") return [];
    if (e.data["statement"] === undefined) return [{ name: "v", first: i + 1 }];
    const argument = e.data["argument"];
    return [{ name: `${String(e.data["function"])}(${argument ?? ""})`, first: i + 1 }];
  });
  return starts.map((s, j) => ({ ...s, last: (starts[j + 1]?.first ?? events.length + 1) - 1 }));
}

/** The caption of a statement's `call`, and why nothing follows it when nothing does. */
function intro(function_: string, argument: unknown, state: VectorState, idle: boolean): string {
  const capacity = state.blocks.find((b) => b.id === state.current)?.capacity ?? 0;
  switch (function_) {
    case "push_back":
      return `v.push_back(${argument}): add ${argument} at the end.`;
    case "pop_back":
      return "v.pop_back(): remove the last element.";
    case "reserve":
      return `v.reserve(${argument}): make room for ${argument} elements without changing the size.${idle ? ` v already has capacity ${capacity}, so nothing changes.` : ""}`;
    case "resize":
      return `v.resize(${argument}): make the size ${argument}, adding zeros at the end or removing elements from it.${idle ? ` v already has size ${argument}, so nothing changes.` : ""}`;
    case "clear":
      return `v.clear(): remove every element and keep the block.${idle ? " v is already empty, so nothing changes." : ""}`;
    default:
      return `v.shrink_to_fit(): give back the spare capacity. libstdc++ copies the elements into a block of exactly the size.${idle ? " v has no spare capacity, so nothing changes." : ""}`;
  }
}

const program = (calls: string) =>
  calls
    .split(" ")
    .map((c) => `v.${c};`)
    .join(" ");

/** The vector topic's visual: Picture and Memory views of a program's calls. */
export const visual: TopicVisual = {
  entry: "hv_vector_calls",
  defaultInput: program("push_back(3) push_back(1) push_back(4) push_back(1) push_back(5)"),
  source: "content/ds/vector/impl.hpp",
  views: [
    { id: "concept", label: "Picture" },
    { id: "memory", label: "Memory" },
  ],
  startCaption: (input) => {
    const { verb, what } = summary(input);
    return verb === "pushing"
      ? `Push ${what} onto an empty std::vector<int> v.`
      : `Run ${what} on an empty std::vector<int> v.`;
  },
  caption,
  presets: [
    {
      label: "Grow from empty",
      input: program("push_back(3) push_back(1) push_back(4) push_back(1) push_back(5)"),
    },
    {
      label: "Exactly full",
      input: program("push_back(1) push_back(2) push_back(3) push_back(4)"),
    },
    {
      label: "Grow four times",
      input: program(Array.from({ length: 9 }, (_, k) => `push_back(${k + 1})`).join(" ")),
    },
    // The same five values with one allocation and no moves.
    {
      label: "Reserve first",
      input: program("reserve(5) push_back(3) push_back(1) push_back(4) push_back(1) push_back(5)"),
    },
    // shrink_to_fit copies into an exact block, then resize(5) more than doubles it.
    {
      label: "Shrink and resize",
      input: program(
        "push_back(3) push_back(1) push_back(4) pop_back() shrink_to_fit() resize(5) clear()",
      ),
    },
  ],
  // Every allocation after the first is the vector moving to another block: a bigger one, or for
  // shrink_to_fit a smaller one.
  moment: (events, i) => {
    if (events[i]?.kind !== "alloc") return undefined;
    if (functionAt(events, i) === "shrink_to_fit") return "shrink";
    return events.slice(0, i).some((e) => e.kind === "alloc") ? "grow" : "allocate";
  },
  operations,
  statement: (name) => (name === "v" ? "std::vector<int> v;" : `v.${name};`),
  call: "push_back",
  scene: (view, events, step) =>
    view === "memory" ? memoryScene(events, step) : conceptScene(events, step),
  title: (view, input) => {
    const { verb, what } = summary(input);
    return `${view === "memory" ? "Memory view" : "Picture view"} of std::vector<int> after ${verb} ${what}`;
  },
};

/** The caption of the step that ends with `events[i]`. */
export function caption(events: readonly TraceEvent[], i: number): string {
  const e = events[i];
  if (e === undefined) throw new RangeError(`no event ${i}`);
  const before = replay(events, i);
  const bytes = sizes(events);
  const function_ = functionAt(events, i);
  const room = before.blocks.find((b) => b.id === before.current)?.capacity ?? 0;
  switch (e.kind) {
    case "call": {
      if (e.data["statement"] === undefined) {
        return `v is constructed: ${bytes.header} bytes on the stack, three null pointers, no heap block yet.`;
      }
      const next = events[i + 1];
      return intro(
        String(e.data["function"]),
        e.data["argument"],
        before,
        next === undefined || next.kind === "call",
      );
    }
    case "alloc": {
      const block = `block ${int(e, "block")} with capacity ${int(e, "capacity")} (${int(e, "bytes")} bytes)`;
      const n = statementOf(events, i)?.data["argument"];
      if (function_ === "reserve") {
        return before.current === undefined
          ? `reserve(${n}) allocates ${block}.`
          : `Capacity ${room} is less than ${n}, so reserve(${n}) allocates ${block}.`;
      }
      if (function_ === "resize" && typeof n === "number") {
        const added = n - before.size;
        return `${n} elements do not fit in capacity ${room}, so resize(${n}) allocates ${block}: the size plus the larger of the size and the ${added} added, ${before.size} + ${Math.max(before.size, added)}.`;
      }
      if (function_ === "shrink_to_fit") {
        return `shrink_to_fit() allocates ${block}: exactly the size, ${before.size}.`;
      }
      const capacity = int(e, "capacity");
      const pushed =
        events[i + 1]?.kind === "write" ? int(events[i + 1] as TraceEvent, "value") : undefined;
      const what = pushed === undefined ? "Allocate" : `push_back(${pushed}) allocates`;
      const full =
        before.current === undefined
          ? ""
          : `v is full (size ${before.size} = capacity ${before.size}), so `;
      const doubled =
        before.current !== undefined && capacity === 2 * before.size ? ": twice the size" : "";
      const sentence = `${what} block ${int(e, "block")} with capacity ${capacity} (${int(e, "bytes")} bytes)${doubled}.`;
      return full === ""
        ? sentence
        : `${full}${sentence.charAt(0).toLowerCase()}${sentence.slice(1)}`;
    }
    case "write": {
      const value = int(e, "value");
      const index = int(e, "index");
      if (function_ === "resize") {
        return int(e, "block") === before.current
          ? `Room to spare: write ${value} at index ${index}, a value-initialised int. No allocation, no copy.`
          : `Write ${value} at index ${index} of block ${int(e, "block")} first, before the old elements move.`;
      }
      return int(e, "block") === before.current
        ? `Room to spare: write ${value} at index ${index}. No allocation, no copy.`
        : `Construct ${value} at index ${index} of block ${int(e, "block")} first, before the old elements move.`;
    }
    case "move":
      return `Move ${int(e, "value")} from block ${int(e, "from_block")} to index ${int(e, "index")} of block ${int(e, "to_block")}.`;
    case "free": {
      const freed = `Free block ${int(e, "block")} (${int(e, "bytes")} bytes). Pointers into it are now dangling.`;
      return int(e, "block") === before.current && before.blocks.length === 1
        ? `${freed} v has no block now: size 0, capacity 0.`
        : freed;
    }
    case "pop": {
      const index = int(e, "index");
      const count = int(e, "count");
      const kept = `the size drops to ${index}, and the capacity stays ${room}. Nothing is freed.`;
      if (function_ === "pop_back") return `Remove ${int(e, "value")} at index ${index}: ${kept}`;
      const call =
        function_ === "clear" ? "clear()" : `resize(${statementOf(events, i)?.data["argument"]})`;
      return `${call} removes ${count} element${count === 1 ? "" : "s"} in one step, since an int needs no destructor: ${kept}`;
    }
    case "link":
      return `v now points at block ${int(e, "block")}: size ${int(e, "size")}, capacity ${int(e, "capacity")}.`;
    default:
      throw new TypeError(`the vector example does not emit ${e.kind} events`);
  }
}
