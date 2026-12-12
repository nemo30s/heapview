import {
  type BlockSlots,
  blockFrame,
  blockRoom,
  blockRow,
  type CellSpec,
  cellRow,
  metrics,
  node,
  pointer,
  type Rect,
  type Role,
  region,
  type Scene,
  type Tip,
} from "@heapview/render";
import type { TraceEvent } from "@heapview/trace";
import { callsIn, int, operationsFrom, programOn, statementOf } from "../../calls";
import type { TopicVisual } from "../../types";

/**
 * Draws the trace of content/ds/string/examples/calls.cpp running the reader's program: a `call`
 * constructs `s = "Hello, heap"` in the buffer inside the object, block 0, then each statement is
 * a `call` followed by its work. A push_back is a `push` of the char and the '\0' after it,
 * preceded, when it does not fit, by a move to a bigger heap block: `alloc`, a `copy` per char,
 * `free` of an old heap block, `link`. reserve and shrink_to_fit move the same way, copying the
 * '\0' too, and shrink_to_fit can move a short string back into block 0. pop_back and clear are a
 * `pop`, `s[i] = c` a `write` and `s[i]` a `visit`. Chars are their codes.
 */

/** The buffer inside the object, _M_local_buf; heap blocks are numbered from 1. */
const local = 0;

interface Block {
  readonly id: number;
  readonly capacity: number;
  /** The capacity plus one byte for the terminator; a char's code, or undefined when unused. */
  readonly cells: (number | undefined)[];
}

/** The string after some events, rebuilt from the trace alone. */
export interface StringState {
  /** Live storage: block 0 while chars are in it, then heap blocks in the order allocated. */
  readonly blocks: readonly Block[];
  /** The block _M_p points at. */
  readonly current: number;
  readonly size: number;
}

/** What the trace's first `call` says: the object's bytes, the local capacity, the start text. */
export function sizes(events: readonly TraceEvent[]): {
  object: number;
  local: number;
  text: string;
} {
  const call = events.find((e) => e.kind === "call");
  return call === undefined
    ? { object: 0, local: 0, text: "" }
    : {
        object: int(call, "object_bytes"),
        local: int(call, "local_capacity"),
        text: String(call.data["text"] ?? ""),
      };
}

/** A char as the page draws it: '\0' as \0, a space as ␣ so it is not mistaken for no char. */
export function glyph(code: number): string {
  if (code === 0) return "\\0";
  if (code === 32) return "␣";
  return String.fromCharCode(code);
}

/** A char as C++ writes it, such as 'h' or '\0'. */
const quoted = (code: number) => (code === 32 ? "' '" : `'${glyph(code)}'`);

/**
 * Replays the first `step` events. Like the page's declaration, it starts from the constructed
 * string: the start text inside s with '\0' after it.
 */
export function replay(events: readonly TraceEvent[], step: number): StringState {
  const { local: capacity, text } = sizes(events);
  const inside = (): Block => ({
    id: local,
    capacity,
    cells: Array(capacity + 1).fill(undefined),
  });
  const blocks = new Map<number, Block>();
  let current = local;
  let size = text.length;
  if (events.length > 0) {
    const b = inside();
    [...text].forEach((c, i) => {
      b.cells[i] = c.charCodeAt(0);
    });
    b.cells[size] = 0;
    blocks.set(local, b);
  }
  for (const e of events.slice(0, step)) {
    switch (e.kind) {
      case "push": {
        const cells = blocks.get(int(e, "block"))?.cells;
        cells?.splice(int(e, "index"), 2, int(e, "value"), 0);
        size = int(e, "index") + 1;
        break;
      }
      case "pop": {
        // '\0' goes where the first removed char was; the bytes after it are spare again.
        const index = int(e, "index");
        const cells = blocks.get(int(e, "block"))?.cells;
        cells?.fill(undefined, index + 1, index + int(e, "count") + 1);
        cells?.splice(index, 1, 0);
        size = index;
        break;
      }
      case "write":
        blocks.get(int(e, "block"))?.cells.splice(int(e, "index"), 1, int(e, "value"));
        break;
      case "alloc": {
        const n = int(e, "capacity");
        blocks.set(int(e, "block"), {
          id: int(e, "block"),
          capacity: n,
          cells: Array(n + 1).fill(undefined),
        });
        break;
      }
      case "copy": {
        // Copying back into the object writes over the capacity the union held.
        const to = int(e, "to_block");
        if (to === local && !blocks.has(local)) blocks.set(local, inside());
        blocks.get(to)?.cells.splice(int(e, "index"), 1, int(e, "value"));
        break;
      }
      case "free":
        blocks.delete(int(e, "block"));
        break;
      case "link":
        current = int(e, "block");
        size = int(e, "size");
        // On the heap, the union holds the capacity: the local buffer is gone.
        if (current !== local) blocks.delete(local);
        break;
      default:
        break;
    }
  }
  const order = [...blocks.values()].sort((a, b) => a.id - b.id);
  return { blocks: order, current, size };
}

const cellKey = (block: number, index: number) => `b${block}-${index}`;

/** What the step's event wrote (changed) or read (active), and the block it allocated. */
function roles(last: TraceEvent | undefined): {
  cells: Map<string, Role>;
  block: number | undefined;
} {
  const cells = new Map<string, Role>();
  const at = (e: TraceEvent, role: Role, block = int(e, "block")) =>
    cells.set(cellKey(block, int(e, "index")), role);
  if (last?.kind === "push") {
    at(last, "changed");
    cells.set(cellKey(int(last, "block"), int(last, "index") + 1), "changed");
  }
  if (last?.kind === "pop" || last?.kind === "write") at(last, "changed");
  if (last?.kind === "visit") at(last, "active");
  if (last?.kind === "copy") {
    at(last, "active", int(last, "from_block"));
    at(last, "changed", int(last, "to_block"));
  }
  return { cells, block: last?.kind === "alloc" ? int(last, "block") : undefined };
}

/** A char: what it is, and the byte it takes. */
export function charTip(index: number, code: number, size: number): Tip {
  return {
    title: index === size ? `s[${index}]: '\\0', the terminator` : `s[${index}]: ${quoted(code)}`,
    detail:
      index === size
        ? "1 byte after the last char, so C functions can find the end"
        : `1 byte, code ${code}, next to its neighbours`,
    bytes: [{ kind: "value", bytes: 1, label: "char" }],
  };
}

/** A block's cells: chars, the '\0' after them, then spare bytes dashed. */
function cellsOf(b: Block, state: StringState, last: TraceEvent | undefined): CellSpec[] {
  const r = roles(last);
  // Only the block _M_p points at has a size; a block being filled shows what it holds so far.
  const size = b.id === state.current ? state.size : -1;
  return b.cells.map((v, i) => {
    const key = cellKey(b.id, i);
    const role = r.cells.get(key) ?? (r.block === b.id ? "active" : "neutral");
    return v === undefined
      ? { key, kind: "spare" as const, role }
      : { key, value: glyph(v), role, tip: charTip(i, v, size) };
  });
}

/** The local buffer's row, at `x`, `y`. */
function localRow(state: StringState, last: TraceEvent | undefined, x: number, y: number) {
  const b = state.blocks.find((b) => b.id === local);
  return b === undefined ? undefined : cellRow(cellsOf(b, state, last), { x, y });
}

/** The heap blocks' rows, in their slots. */
function heapRows(state: StringState, last: TraceEvent | undefined, slots: BlockSlots) {
  return state.blocks
    .filter((b) => b.id !== local)
    .map((b) => ({ block: b, row: blockRow(slots, b.id, cellsOf(b, state, last)) }));
}

/** The largest heap block of the run, in chars, so the heap frame never changes size. */
const largest = (events: readonly TraceEvent[]) =>
  Math.max(0, ...events.filter((e) => e.kind === "alloc").map((e) => int(e, "capacity") + 1));

/** Height of a frame around one row of cells with indices. */
const rowFrame = metrics.regionLabelHeight + 2 * metrics.regionPadding + metrics.cell;

/**
 * Picture view: the chars in one row with '\0' after them and spare bytes dashed: inside s on
 * top, and on the heap below it once they move there.
 */
export function conceptScene(events: readonly TraceEvent[], step: number): Scene {
  const state = replay(events, step);
  const last = events[step - 1];
  const { local: capacity } = sizes(events);
  const top = metrics.regionLabelHeight + metrics.regionPadding;
  const inside = localRow(state, last, metrics.regionPadding, top);
  const slots = { origin: { x: 0, y: rowFrame + metrics.indexHeight + 24 }, gap: 24 };
  const heap = heapRows(state, last, slots);
  const label = (id: number, n: number) =>
    id === state.current
      ? `s: size ${state.size}, capacity ${n}, ${id === local ? "inside s" : "on the heap"}`
      : `${id === local ? "back inside s" : id > state.current ? "new block" : "old block"}: capacity ${n}`;
  return {
    regions: [
      ...(inside === undefined ? [] : [region("inside", label(local, capacity), [inside.bounds])]),
      ...heap.map(({ block, row }) =>
        blockFrame(slots, block.id, label(block.id, block.capacity), row),
      ),
    ],
    rows: [...(inside === undefined ? [] : [inside]), ...heap.map((h) => h.row)],
  };
}

/** Room between the header and the chars, so an arrow from _M_p bends outside the header. */
const headerGap = 56;

/**
 * Memory view: s on the stack, 32 bytes: the pointer _M_p, the size, and 16 bytes that hold the
 * chars themselves while they fit, drawn beside it, or the capacity once they live in a heap
 * block, drawn below in the family's two block slots.
 */
export function memoryScene(events: readonly TraceEvent[], step: number): Scene {
  const state = replay(events, step);
  const last = events[step - 1];
  const bytes = sizes(events);
  const top = metrics.regionLabelHeight + metrics.regionPadding;
  const heap = state.blocks.find((b) => b.id === state.current && b.id !== local);
  const changed = (yes: boolean): Role => (yes ? "changed" : "neutral");
  const header = node(
    "s",
    [
      { name: "_M_p", value: { to: "data" }, role: last?.kind === "link" ? "active" : "neutral" },
      {
        name: "_M_string_length",
        value: String(state.size),
        role: changed(last?.kind === "push" || last?.kind === "pop"),
      },
      heap === undefined
        ? { name: "_M_local_buf", value: `${bytes.local + 1} B` }
        : {
            name: "_M_allocated_capacity",
            value: String(heap.capacity),
            role: changed(last?.kind === "link"),
          },
    ],
    { x: metrics.regionPadding, y: top },
  );
  // The union's 16 bytes, in line with its field, in room kept for them all run: past the
  // header at its widest, as it is once the union holds a capacity, so nothing beside it moves.
  const widest = node("widest", [
    { name: "_M_allocated_capacity", value: String(Math.max(largest(events), bytes.local)) },
  ]);
  const x = header.rect.x + Math.max(header.rect.width, widest.rect.width) + headerGap;
  const room: Rect = {
    x,
    y: header.fields[2]?.slot.y ?? top,
    width: (bytes.local + 1) * metrics.cell,
    height: metrics.cell + metrics.indexHeight + metrics.labelHeight + metrics.shadePadding,
  };
  const inside = localRow(state, last, room.x, room.y);
  const stack = region("stack", `stack: s, ${bytes.object} B`, [header.rect, room]);
  const slots = {
    origin: {
      x: x - metrics.regionPadding,
      y: stack.rect.y + stack.rect.height + 24 + metrics.regionLabelHeight + metrics.regionPadding,
    },
    gap: 24,
  };
  const placed = heapRows(state, last, slots);
  const capacity = largest(events);
  const heapFrame =
    capacity === 0
      ? region("heap", "heap: nothing allocated", [{ ...slots.origin, width: 0, height: 0 }])
      : region("heap", "heap", [blockRoom(slots, capacity)]);
  // _M_p leads to the first char, arriving at the left edge of its row.
  const row = placed.find((p) => p.block.id === state.current)?.row ?? inside;
  const slot = header.fields[0]?.slot;
  return {
    regions: [
      stack,
      heapFrame,
      ...(inside === undefined
        ? []
        : [
            region("local", `_M_local_buf: ${bytes.local + 1} B inside s`, [inside.bounds], {
              variant: "shade",
            }),
          ]),
      ...placed.map(({ block, row }) =>
        blockFrame(slots, block.id, `block ${block.id}: ${block.capacity + 1} B`, row),
      ),
    ],
    rows: [...(inside === undefined ? [] : [inside]), ...placed.map((p) => p.row)],
    nodes: [header],
    pointers:
      slot === undefined || row === undefined
        ? []
        : [
            pointer(
              "data",
              { x: slot.x + slot.width / 2, y: slot.y + slot.height / 2 },
              { x: row.bounds.x, y: row.bounds.y + metrics.cell / 2, width: 0, height: 0 },
              last?.kind === "link" ? "active" : "neutral",
            ),
          ],
  };
}

/** The member function the statement running at `events[i]` calls, such as `reserve`. */
function functionAt(events: readonly TraceEvent[], i: number): string | undefined {
  const name = statementOf(events, i)?.data["function"];
  return typeof name === "string" ? name : undefined;
}

/** The constructor, then one operation per statement, from its `call` to the next. */
export const operations = operationsFrom("s");

/** The caption of a statement's `call`, and why nothing follows it when nothing does. */
function intro(e: TraceEvent, state: StringState, idle: boolean): string {
  const argument = String(e.data["argument"] ?? "");
  const capacity = state.blocks.find((b) => b.id === state.current)?.capacity ?? 0;
  switch (String(e.data["function"])) {
    case "push_back":
      return `s.push_back(${argument}): add ${argument} at the end.`;
    case "pop_back":
      return "s.pop_back(): remove the last char.";
    case "operator[]":
      return e.data["value"] === undefined
        ? `s[${argument}]: read char ${argument}. [] does not check the index.`
        : `s[${argument}] = ${String(e.data["value"])}: write into char ${argument}. [] does not check the index.`;
    case "reserve":
      return `s.reserve(${argument}): make room for ${argument} chars without changing the size.${idle ? ` s already has capacity ${capacity}, so nothing changes.` : ""}`;
    case "clear":
      return `s.clear(): remove every char and keep the capacity.${idle ? " s is already empty, so nothing changes." : ""}`;
    default: {
      const why =
        state.current === local
          ? " s is inside the object already, so nothing changes."
          : " s has no spare capacity, so nothing changes.";
      return `s.shrink_to_fit(): give back the spare capacity.${idle ? why : ""}`;
    }
  }
}

/** Where block `id` is, for captions. */
const where = (id: number) => (id === local ? "the buffer inside s" : `block ${id}`);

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
        return `s is constructed from "${bytes.text}": ${bytes.object} bytes on the stack. Its ${bytes.text.length} chars and the '\\0' after them fit in the ${bytes.local + 1}-byte buffer inside s, so nothing is allocated.`;
      }
      const next = events[i + 1];
      return intro(e, before, next === undefined || next.kind === "call");
    }
    case "push": {
      const value = int(e, "value");
      const index = int(e, "index");
      const head =
        int(e, "block") === local
          ? `Room to spare inside s: write ${quoted(value)} at index ${index} and '\\0' after it. Size ${index + 1} of ${room}.`
          : `Write ${quoted(value)} at index ${index} of block ${int(e, "block")} and '\\0' after it. Size ${index + 1}, capacity ${room}.`;
      return int(e, "block") === local && index + 1 === room
        ? `${head} The buffer is full: the next char will not fit.`
        : head;
    }
    case "alloc": {
      const capacity = int(e, "capacity");
      const block = `block ${int(e, "block")} on the heap: capacity ${capacity}, plus 1 byte for '\\0', ${int(e, "bytes")} bytes`;
      const doubled = capacity === 2 * room ? `, twice the old ${room}` : "";
      const n = statementOf(events, i)?.data["argument"];
      if (function_ === "reserve") {
        return `Capacity ${room} is less than ${String(n)}, so reserve(${String(n)}) allocates ${block}${capacity > Number(n) ? `: _M_create rounds ${String(n)} up to twice the old capacity` : ""}.`;
      }
      if (function_ === "shrink_to_fit") {
        return `shrink_to_fit() allocates ${block}: exactly the size, ${before.size}.`;
      }
      return before.current === local
        ? `A char at index ${before.size} would not fit in the ${room} chars inside s, so push_back allocates ${block}${doubled}.`
        : `s is full (size ${before.size} = capacity ${room}), so push_back allocates ${block}${doubled}.`;
    }
    case "copy": {
      const value = int(e, "value");
      const what = value === 0 ? "the '\\0'" : quoted(value);
      const to = int(e, "to_block");
      return to === local
        ? `Copy ${what} back into the buffer inside s, at index ${int(e, "index")}.`
        : `Copy ${what} from ${where(int(e, "from_block"))} to index ${int(e, "index")} of block ${to}.`;
    }
    case "free":
      return `Free block ${int(e, "block")} (${int(e, "bytes")} bytes). Pointers into it are now dangling.`;
    case "link": {
      const block = int(e, "block");
      return block === local
        ? `_M_p points back into s, at its own buffer: size ${int(e, "size")}, capacity ${int(e, "capacity")}, nothing on the heap.`
        : `_M_p now points at block ${block}, and the 16 bytes inside s hold the capacity, ${int(e, "capacity")}, instead of chars. Size ${int(e, "size")}.`;
    }
    case "pop": {
      const index = int(e, "index");
      if (function_ === "pop_back") {
        return `Remove ${quoted(int(e, "value"))} at index ${index}: '\\0' takes its place, so the size drops to ${index}. The capacity stays ${room}.`;
      }
      return `clear() writes '\\0' at index 0 and sets the size to 0 in one step. The capacity stays ${room}: nothing is freed.`;
    }
    case "write":
      return `Char ${int(e, "index")} is now ${quoted(int(e, "value"))}: one byte at the start of the chars plus ${int(e, "index")}.`;
    case "visit": {
      const index = int(e, "index");
      return index === before.size
        ? `s[${index}] is the '\\0' after the last char. Reading it is allowed: it is how C functions such as strlen find the end.`
        : `Char ${index} holds ${quoted(int(e, "value"))}. Nothing checked that ${index} < ${before.size}.`;
    }
    default:
      throw new TypeError(`the string example does not emit ${e.kind} events`);
  }
}

const program = programOn("s");

/** What a program does, for captions and titles: the chars when it only pushes. */
function summary(input: string): { verb: string; what: string } {
  const calls = callsIn(input);
  const chars = calls.map((c) => /^push_back\((.*)\)$/.exec(c)?.[1]);
  return chars.every((c) => c !== undefined)
    ? { verb: "pushing", what: chars.join(", ") }
    : { verb: "running", what: calls.join(", ") };
}

const declared = 'std::string s = "Hello, heap"';

/** The string topic's visual: Picture and Memory views of a program's calls. */
export const visual: TopicVisual = {
  entry: "hv_string_calls",
  defaultInput: program(
    "push_back('v') push_back('i') push_back('e') push_back('w') push_back('!') pop_back() shrink_to_fit()",
  ),
  source: "content/ds/string/impl.hpp",
  views: [
    { id: "concept", label: "Picture" },
    { id: "memory", label: "Memory" },
  ],
  startCaption: (input) => {
    const { verb, what } = summary(input);
    return verb === "pushing" ? `Push ${what} onto ${declared}.` : `Run ${what} on ${declared}.`;
  },
  caption,
  presets: [
    {
      label: "Outgrow the buffer",
      input: program(
        "push_back('v') push_back('i') push_back('e') push_back('w') push_back('!') pop_back() shrink_to_fit()",
      ),
    },
    {
      label: "Exactly full",
      input: program("push_back('v') push_back('i') push_back('e') push_back('w')"),
    },
    {
      label: "Reserve first",
      input: program("reserve(20) [0]='J' [0] [11] clear() shrink_to_fit()"),
    },
  ],
  // The first allocation moves the chars out of the object; later ones grow or shrink the heap
  // block, and shrink_to_fit can bring a short string back inside.
  moment: (events, i) => {
    const e = events[i];
    if (e?.kind === "link" && int(e, "block") === local) return "back inside";
    if (e?.kind !== "alloc") return undefined;
    if (functionAt(events, i) === "shrink_to_fit") return "shrink";
    return replay(events, i).current === local ? "to the heap" : "grow";
  },
  operations,
  declaration: `${declared};`,
  call: "push_back",
  scene: (view, events, step) =>
    view === "memory" ? memoryScene(events, step) : conceptScene(events, step),
  title: (view, input) => {
    const { verb, what } = summary(input);
    return `${view === "memory" ? "Memory view" : "Picture view"} of ${declared} after ${verb} ${what}`;
  },
};
