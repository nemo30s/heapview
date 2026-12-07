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
 * Draws the trace of content/ds/vector/examples/basic.cpp: `call` constructs the vector, then each
 * push_back is a `write`, or a reallocation: `alloc`, `write`, a `move` per element, `free`, `link`.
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
  /** The block the header points at, once linked. */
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
        break;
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
  if (last?.kind === "write") cells.set(cellKey(int(last, "block"), int(last, "index")), "changed");
  if (last?.kind === "move") {
    cells.set(cellKey(int(last, "from_block"), int(last, "index")), "active");
    cells.set(cellKey(int(last, "to_block"), int(last, "index")), "changed");
  }
  return {
    cells,
    block: last?.kind === "alloc" ? int(last, "block") : undefined,
    header: last?.kind === "call" || last?.kind === "link" ? "active" : "neutral",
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
                : `new block: capacity ${block.capacity}`,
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
  const role: Role = last?.kind === "link" ? "active" : "neutral";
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
              role,
            ),
          ];
    }),
  };
}

function values(input: string): string[] {
  return input.split(/[\s,]+/).filter((t) => t !== "");
}

/**
 * The constructor, then one push_back per value. A push_back starts by allocating a bigger block
 * when the vector is full, or else by writing the value into spare capacity; either way it writes
 * the value it was called with.
 */
export function operations(events: readonly TraceEvent[]): Operation[] {
  const starts = events.flatMap((e, i) => {
    if (e.kind === "call") return [{ first: i + 1 }];
    const begins = e.kind === "alloc" || (e.kind === "write" && events[i - 1]?.kind !== "alloc");
    return begins ? [{ first: i + 1 }] : [];
  });
  return starts.map((s, j) => {
    const last = (starts[j + 1]?.first ?? events.length + 1) - 1;
    const written = events.slice(s.first - 1, last).find((e) => e.kind === "write");
    const name = written === undefined ? "v" : `push_back(${int(written, "value")})`;
    return { name, first: s.first, last };
  });
}

/** The vector topic's visual: Picture and Memory views of push_back. */
export const visual: TopicVisual = {
  entry: "hv_vector_push_back",
  defaultInput: "3, 1, 4, 1, 5",
  source: "content/ds/vector/impl.hpp",
  views: [
    { id: "concept", label: "Picture" },
    { id: "memory", label: "Memory" },
  ],
  startCaption: (input) => `Push ${values(input).join(", ")} onto an empty std::vector<int> v.`,
  caption,
  presets: [
    { label: "Grow from empty", input: "3, 1, 4, 1, 5" },
    { label: "Exactly full", input: "1, 2, 3, 4" },
    { label: "Grow four times", input: "1, 2, 3, 4, 5, 6, 7, 8, 9" },
  ],
  // Every allocation after the first is the vector growing into a bigger block.
  moment: (events, i) => {
    if (events[i]?.kind !== "alloc") return undefined;
    return events.slice(0, i).some((e) => e.kind === "alloc") ? "grow" : "allocate";
  },
  operations,
  statement: (name) => (name === "v" ? "std::vector<int> v;" : `v.${name};`),
  call: "push_back",
  scene: (view, events, step) =>
    view === "memory" ? memoryScene(events, step) : conceptScene(events, step),
  title: (view, input) =>
    `${view === "memory" ? "Memory view" : "Picture view"} of std::vector<int> after pushing ${values(input).join(", ")}`,
};

/** The caption of the step that ends with `events[i]`. */
export function caption(events: readonly TraceEvent[], i: number): string {
  const e = events[i];
  if (e === undefined) throw new RangeError(`no event ${i}`);
  const before = replay(events, i);
  const bytes = sizes(events);
  switch (e.kind) {
    case "call":
      return `v is constructed: ${bytes.header} bytes on the stack, three null pointers, no heap block yet.`;
    case "alloc": {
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
      return int(e, "block") === before.current
        ? `Room to spare: write ${value} at index ${index}. No allocation, no copy.`
        : `Construct ${value} at index ${index} of block ${int(e, "block")} first, before the old elements move.`;
    }
    case "move":
      return `Move ${int(e, "value")} from block ${int(e, "from_block")} to index ${int(e, "index")} of block ${int(e, "to_block")}.`;
    case "free":
      return `Free block ${int(e, "block")} (${int(e, "bytes")} bytes). Pointers into it are now dangling.`;
    case "link":
      return `v now points at block ${int(e, "block")}: size ${int(e, "size")}, capacity ${int(e, "capacity")}.`;
    default:
      throw new TypeError(`the vector example does not emit ${e.kind} events`);
  }
}
