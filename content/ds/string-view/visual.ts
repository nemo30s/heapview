import {
  type BlockSlots,
  blockEdge,
  blockFrame,
  blockFrameHeight,
  blockRoom,
  blockRow,
  type CellRowLayout,
  type CellSpec,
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
 * Draws the trace of content/ds/string-view/examples/calls.cpp running the reader's program on
 * `std::string s = "Hello, heapview!"` and `std::string_view sv = s`. The string's `call` is
 * followed by the `alloc` of its first heap block, which holds the 16 chars; the view's `call`
 * says where it starts and how long it is. Then each statement is a `call` naming its object,
 * followed by its work. On sv, remove_prefix and remove_suffix are a `link` with the view's new
 * start and size, and `sv[i]` a `visit` of the string's cell. On s, the events are the string
 * model's: `push`, `write`, `visit`, and a move to a new block as `alloc`, a `copy` per char,
 * `free` and `link`. Chars are their codes.
 */

interface Block {
  readonly id: number;
  readonly capacity: number;
  /** The capacity plus one byte for the terminator; a char's code, or undefined when unused. */
  readonly cells: (number | undefined)[];
  /** Freed by s while sv still points into it: drawn only so the danger shows. */
  readonly freed: boolean;
}

/** What sv holds: _M_str, as the block and index it points at, and _M_len. */
export interface View {
  readonly block: number;
  readonly start: number;
  readonly size: number;
}

/** The string and the view after some events, rebuilt from the trace alone. */
export interface ViewState {
  /** s's live blocks, and the freed block sv points into, if it does, in the order allocated. */
  readonly blocks: readonly Block[];
  /** The block s's _M_p points at. */
  readonly current: number;
  /** s's size. */
  readonly size: number;
  readonly view: View;
}

/** What the constructors' events say: the objects' bytes and the start text. */
export function sizes(events: readonly TraceEvent[]): {
  string: number;
  view: number;
  text: string;
} {
  const made = (name: string) =>
    events.find((e) => e.kind === "call" && e.data["function"] === name);
  const s = made("string");
  const sv = made("string_view");
  return {
    string: s === undefined ? 0 : int(s, "object_bytes"),
    view: sv === undefined ? 0 : int(sv, "object_bytes"),
    text: String(s?.data["text"] ?? ""),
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

/** Index of the view's `call`: the events before it construct s, those after it run the program. */
const declared = (events: readonly TraceEvent[]) =>
  events.findIndex((e) => e.kind === "call" && e.data["function"] === "string_view");

/**
 * Replays the first `step` events. Like the page's declaration, it starts from the constructed
 * objects: the 16 chars and '\0' in s's first block, and sv over all of them.
 */
export function replay(events: readonly TraceEvent[], step: number): ViewState {
  const blocks = new Map<number, Block>();
  const made = declared(events);
  const first = events.slice(0, Math.max(made, 0)).find((e) => e.kind === "alloc");
  const sv = events[made];
  const { text } = sizes(events);
  let current = 0;
  let size = text.length;
  let view: View = { block: 0, start: 0, size: 0 };
  if (first !== undefined && sv !== undefined) {
    const id = int(first, "block");
    const cells: (number | undefined)[] = Array(int(first, "capacity") + 1).fill(undefined);
    [...text].forEach((c, i) => {
      cells[i] = c.charCodeAt(0);
    });
    cells[size] = 0;
    blocks.set(id, { id, capacity: int(first, "capacity"), cells, freed: false });
    current = id;
    view = { block: int(sv, "block"), start: int(sv, "index"), size: int(sv, "size") };
  }
  let object = "";
  events.slice(0, step).forEach((e, i) => {
    if (i <= made) return;
    const cells = () => blocks.get(int(e, "block"))?.cells;
    switch (e.kind) {
      case "call":
        object = String(e.data["object"] ?? "");
        break;
      case "push":
        cells()?.splice(int(e, "index"), 2, int(e, "value"), 0);
        size = int(e, "index") + 1;
        break;
      case "write":
        cells()?.splice(int(e, "index"), 1, int(e, "value"));
        break;
      case "alloc": {
        const n = int(e, "capacity");
        const id = int(e, "block");
        blocks.set(id, { id, capacity: n, cells: Array(n + 1).fill(undefined), freed: false });
        break;
      }
      case "copy":
        blocks.get(int(e, "to_block"))?.cells.splice(int(e, "index"), 1, int(e, "value"));
        break;
      case "free": {
        const id = int(e, "block");
        const b = blocks.get(id);
        if (b !== undefined && id === view.block) blocks.set(id, { ...b, freed: true });
        else blocks.delete(id);
        break;
      }
      case "link":
        if (object === "sv") {
          view = { ...view, start: int(e, "index"), size: int(e, "size") };
        } else {
          current = int(e, "block");
          size = int(e, "size");
        }
        break;
      default:
        break;
    }
  });
  const order = [...blocks.values()].sort((a, b) => a.id - b.id);
  return { blocks: order, current, size, view };
}

/** Whether sv points into a block s has freed. */
export const dangles = (state: ViewState) =>
  state.blocks.find((b) => b.id === state.view.block)?.freed !== false;

/** The chars sv covers, as a string. */
export function viewText(state: ViewState): string {
  const cells = state.blocks.find((b) => b.id === state.view.block)?.cells ?? [];
  const { start, size } = state.view;
  return String.fromCharCode(...cells.slice(start, start + size).map((c) => c ?? 0));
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
  if (last?.kind === "write") at(last, "changed");
  if (last?.kind === "visit") at(last, "active");
  if (last?.kind === "copy") {
    at(last, "active", int(last, "from_block"));
    at(last, "changed", int(last, "to_block"));
  }
  return { cells, block: last?.kind === "alloc" ? int(last, "block") : undefined };
}

/** A char of s: what it is, where sv sees it, and the byte it takes. */
export function charTip(index: number, code: number, state: ViewState, block: number): Tip {
  const { start, size } = state.view;
  const seen = block === state.view.block && index >= start && index < start + size;
  const title =
    block === state.current && index === state.size
      ? `s[${index}]: '\\0', the terminator`
      : `s[${index}]: ${quoted(code)}`;
  return {
    title: seen ? `${title}, also sv[${index - start}]` : title,
    detail: seen
      ? "1 byte that s owns; sv reads the same byte, not a copy"
      : `1 byte, code ${code}, next to its neighbours`,
    bytes: [{ kind: "value", bytes: 1, label: "char" }],
  };
}

/** A block's cells: chars, the '\0' after them, then spare bytes dashed; a freed block in red. */
function cellsOf(b: Block, state: ViewState, last: TraceEvent | undefined): CellSpec[] {
  const r = roles(last);
  return b.cells.map((v, i) => {
    const key = cellKey(b.id, i);
    const role = b.freed
      ? "error"
      : (r.cells.get(key) ?? (r.block === b.id ? "active" : "neutral"));
    return v === undefined
      ? { key, kind: "spare" as const, role }
      : { key, value: glyph(v), role, tip: charTip(i, v, state, b.id) };
  });
}

/** The slot a block is drawn in: blocks alternate between two, numbered from 1. */
const slotOf = (id: number) => (id - 1) % 2;

/**
 * The blocks' rows, in their slots. A freed block keeps its place until a newer block of s needs
 * the slot, so nothing moves unless data moved.
 */
function rows(state: ViewState, last: TraceEvent | undefined, slots: BlockSlots) {
  const live = state.blocks.filter((b) => !b.freed);
  return state.blocks
    .filter((b) => !b.freed || !live.some((l) => slotOf(l.id) === slotOf(b.id)))
    .map((b) => ({ block: b, row: blockRow(slots, b.id, cellsOf(b, state, last)) }));
}

/** The largest block of the run, in bytes, so the heap frame never changes size. */
const largest = (events: readonly TraceEvent[]) =>
  Math.max(0, ...events.filter((e) => e.kind === "alloc").map((e) => int(e, "capacity") + 1));

/** The cells sv covers, as a rectangle over `row`; zero wide at its start when sv is empty. */
function windowOver(row: CellRowLayout, view: View): Rect {
  const width = row.cells[0]?.rect.width ?? metrics.cell;
  return {
    x: row.bounds.x + view.start * width,
    y: row.bounds.y,
    width: view.size * width,
    height: metrics.cell,
  };
}

/** Space between sv's outline and the cells it covers. */
const windowPadding = 3;

/** The frame label of a block in the Picture view. */
function pictureLabel(b: Block, state: ViewState): string {
  if (b.freed) return `block ${b.id}, freed: sv still points into it`;
  const own =
    b.id === state.current
      ? `s: size ${state.size}, capacity ${b.capacity}`
      : `${b.id > state.current ? "new" : "old"} block: capacity ${b.capacity}`;
  return b.id === state.view.block ? `${own} · sv: ${state.view.size} chars` : own;
}

/**
 * Picture view: s's chars in one row with '\0' after them and spare bytes dashed, and sv as an
 * outline labelled sv around the chars it covers. When s moves, the old block stays, in red,
 * while sv still points into it.
 */
export function conceptScene(events: readonly TraceEvent[], step: number): Scene {
  const state = replay(events, step);
  const last = events[step - 1];
  // sv's label sits above its outline, so the block it is in has its own label underneath, in
  // the gap between the slots.
  const slots = {
    origin: { x: 0, y: 0 },
    gap: metrics.regionLabelHeight + 16,
    facing: true,
  };
  const placed = rows(state, last, slots);
  return {
    regions: placed.flatMap(({ block, row }) => {
      const label = pictureLabel(block, state);
      if (block.id !== state.view.block) return [blockFrame(slots, block.id, label, row)];
      const sv = region("sv", "sv", [windowOver(row, state.view)], { padding: windowPadding });
      return [region(`block${block.id}`, label, [row.bounds, sv.rect], { labelAt: "bottom" }), sv];
    }),
    rows: placed.map((p) => p.row),
  };
}

/**
 * Memory view: s and sv on the stack, s's 32 bytes holding the pointer _M_p, the size and the
 * capacity, sv's 16 the length _M_len and the pointer _M_str. Both pointers lead into the heap
 * blocks drawn in the family's two slots, sv's to the char it starts at.
 */
export function memoryScene(events: readonly TraceEvent[], step: number): Scene {
  const state = replay(events, step);
  const last = events[step - 1];
  const bytes = sizes(events);
  const top = metrics.regionLabelHeight + metrics.regionPadding;
  const statement = String(statementOf(events, step - 1)?.data["object"] ?? "");
  const linked = last?.kind === "link";
  const own = state.blocks.find((b) => b.id === state.current);
  const changed = (yes: boolean): Role => (yes ? "changed" : "neutral");
  const header = (x: number, y: number) =>
    node(
      "s",
      [
        {
          name: "_M_p",
          value: { to: "data" },
          role: linked && statement === "s" ? "active" : "neutral",
        },
        {
          name: "_M_string_length",
          value: String(state.size),
          role: changed(last?.kind === "push" || (linked && statement === "s")),
        },
        {
          name: "_M_allocated_capacity",
          value: String(own?.capacity ?? 0),
          role: changed(linked && statement === "s"),
        },
      ],
      { x, y },
    );
  // The headers sit in the gap between the two block slots, so their arrows reach the upper block
  // from below and the lower one from above, and never cross the other block.
  const s = header(metrics.regionPadding, top + blockFrameHeight + 8);
  const sv = node(
    "sv",
    [
      {
        name: "_M_len",
        value: String(state.view.size),
        role: changed(linked && statement === "sv"),
      },
      {
        name: "_M_str",
        value: { to: "str" },
        role: dangles(state) ? "error" : linked && statement === "sv" ? "active" : "neutral",
      },
    ],
    { x: metrics.regionPadding, y: s.rect.y + s.rect.height + 2 * metrics.nodeGap },
  );
  const stack = region("stack", `stack: s, ${bytes.string} B · sv, ${bytes.view} B`, [
    s.rect,
    sv.rect,
  ]);
  const slots = {
    origin: { x: stack.rect.x + stack.rect.width + 32 + metrics.regionPadding, y: top },
    gap: sv.rect.y + sv.rect.height - s.rect.y + 16,
    facing: true,
  };
  const placed = rows(state, last, slots);
  const frames = placed.map(({ block, row }) =>
    blockFrame(
      slots,
      block.id,
      block.freed ? `block ${block.id}: freed` : `block ${block.id}: ${block.capacity + 1} B`,
      row,
    ),
  );
  const mine = placed.find((p) => p.block.id === state.current);
  const seen = placed.find((p) => p.block.id === state.view.block);
  const from = (n: typeof s, i: number) => {
    const slot = n.fields[i]?.slot;
    return slot === undefined
      ? undefined
      : { x: slot.x + slot.width / 2, y: slot.y + slot.height / 2 };
  };
  const pS = from(s, 0);
  const pSv = from(sv, 1);
  return {
    regions: [stack, region("heap", "heap", [blockRoom(slots, largest(events))]), ...frames],
    rows: placed.map((p) => p.row),
    nodes: [s, sv],
    pointers: [
      ...(mine === undefined || pS === undefined
        ? []
        : [
            pointer(
              "data",
              pS,
              blockEdge(mine.row, mine.block.id, 0),
              linked && statement === "s" ? "active" : "neutral",
            ),
          ]),
      ...(seen === undefined || pSv === undefined
        ? []
        : [
            pointer(
              "str",
              pSv,
              blockEdge(seen.row, seen.block.id, state.view.start),
              dangles(state) ? "error" : linked && statement === "sv" ? "active" : "neutral",
            ),
          ]),
    ],
  };
}

/** The object and member function the statement running at `events[i]` calls. */
function callAt(events: readonly TraceEvent[], i: number): { object: string; function_: string } {
  const call = statementOf(events, i);
  return {
    object: String(call?.data["object"] ?? ""),
    function_: String(call?.data["function"] ?? ""),
  };
}

/** The constructors, then one operation per statement, each named with its object. */
export const operations = operationsFrom(["s", "sv"]);

/** The caption of a statement's `call`, and why nothing follows it when nothing does. */
function intro(e: TraceEvent, state: ViewState, idle: boolean): string {
  const argument = String(e.data["argument"] ?? "");
  const value = e.data["value"];
  const capacity = state.blocks.find((b) => b.id === state.current)?.capacity ?? 0;
  const object = String(e.data["object"]);
  switch (`${object}.${String(e.data["function"])}`) {
    case "sv.remove_prefix":
      return `sv.remove_prefix(${argument}): move the start of sv ${argument} chars forward.`;
    case "sv.remove_suffix":
      return `sv.remove_suffix(${argument}): move the end of sv ${argument} chars back.`;
    case "sv.operator[]":
      return `sv[${argument}]: read char ${argument} of the view. [] does not check the index.`;
    case "s.operator[]":
      return value === undefined
        ? `s[${argument}]: read char ${argument} of s.`
        : `s[${argument}] = ${String(value)}: write into char ${argument} of s.`;
    case "s.push_back":
      return `s.push_back(${argument}): add ${argument} at the end of s.`;
    case "s.reserve":
      return `s.reserve(${argument}): make room for ${argument} chars.${idle ? ` s already has capacity ${capacity}, so nothing changes.` : ""}`;
    default:
      return `s.shrink_to_fit(): give back the spare capacity.${idle ? " s has none, so nothing changes." : ""}`;
  }
}

/** The caption of the step that ends with `events[i]`. */
export function caption(events: readonly TraceEvent[], i: number): string {
  const e = events[i];
  if (e === undefined) throw new RangeError(`no event ${i}`);
  const before = replay(events, i);
  const after = replay(events, i + 1);
  const bytes = sizes(events);
  const { object, function_ } = callAt(events, i);
  const room = before.blocks.find((b) => b.id === before.current)?.capacity ?? 0;
  const made = declared(events);
  switch (e.kind) {
    case "call": {
      if (e.data["function"] === "string") {
        return `s is constructed from "${bytes.text}": ${bytes.text.length} chars, one more than the 15 that fit inside the ${bytes.string}-byte object.`;
      }
      if (e.data["function"] === "string_view") {
        return `sv = s copies no char. sv is ${bytes.view} bytes on the stack: a length, ${int(e, "size")}, and a pointer to the first char of s, in block ${int(e, "block")}.`;
      }
      const next = events[i + 1];
      return intro(e, before, next === undefined || next.kind === "call");
    }
    case "alloc": {
      const capacity = int(e, "capacity");
      const block = `block ${int(e, "block")}: capacity ${capacity}, plus 1 byte for '\\0', ${int(e, "bytes")} bytes`;
      if (i < made) return `So s allocates ${block}, and copies the chars there.`;
      if (function_ === "reserve")
        return `Capacity ${room} is too small, so reserve allocates ${block}.`;
      if (function_ === "shrink_to_fit") {
        return `shrink_to_fit() allocates ${block}: exactly the size, ${before.size}.`;
      }
      const doubled = capacity === 2 * room ? `, twice the old ${room}` : "";
      return `s is full (size ${before.size} = capacity ${room}), so push_back allocates ${block}${doubled}.`;
    }
    case "copy": {
      const value = int(e, "value");
      const what = value === 0 ? "the '\\0'" : quoted(value);
      return `Copy ${what} from block ${int(e, "from_block")} to index ${int(e, "index")} of block ${int(e, "to_block")}.`;
    }
    case "free": {
      const id = int(e, "block");
      return id === before.view.block
        ? `Free block ${id} (${int(e, "bytes")} bytes). sv still points into it: sv dangles. Reading sv[0] now would read freed memory, which is undefined behaviour.`
        : `Free block ${id} (${int(e, "bytes")} bytes).`;
    }
    case "link": {
      if (object === "sv") {
        const text = dangles(after)
          ? `${after.view.size} chars of freed block ${after.view.block}`
          : `"${viewText(after)}"`;
        return function_ === "remove_prefix"
          ? `_M_str moves ${after.view.start - before.view.start} chars forward and _M_len drops to ${after.view.size}: sv is now ${text}. Nothing is copied.`
          : `_M_len drops to ${after.view.size}: sv is now ${text}. The pointer stays, and nothing is copied.`;
      }
      const block = int(e, "block");
      const stale =
        before.view.block !== block &&
        !before.blocks.some((b) => b.id === before.view.block && !b.freed)
          ? ` sv was not told: it still points into block ${before.view.block}.`
          : "";
      return `_M_p now points at block ${block}: size ${int(e, "size")}, capacity ${int(e, "capacity")}.${stale}`;
    }
    case "push": {
      const index = int(e, "index");
      return `Write ${quoted(int(e, "value"))} at index ${index} of block ${int(e, "block")} and '\\0' after it. Size ${index + 1}, capacity ${room}.`;
    }
    case "write": {
      const index = int(e, "index");
      const { block, start, size } = before.view;
      const seen = int(e, "block") === block && index >= start && index < start + size;
      return seen
        ? `Char ${index} of s is now ${quoted(int(e, "value"))}. sv covers it as sv[${index - start}], so sv sees the change: it holds no copy.`
        : `Char ${index} of s is now ${quoted(int(e, "value"))}.`;
    }
    case "visit": {
      const index = int(e, "index");
      const value = quoted(int(e, "value"));
      if (object === "sv") {
        return `sv[${index - before.view.start}] reads ${value} at index ${index} of block ${int(e, "block")}: the same byte as s[${index}], not a copy.`;
      }
      return index === before.size
        ? `s[${index}] is the '\\0' after the last char of s.`
        : `Char ${index} of s holds ${value}.`;
    }
    default:
      throw new TypeError(`the string_view example does not emit ${e.kind} events`);
  }
}

const program = programOn();

const declaration = 'std::string s = "Hello, heapview!";\nstd::string_view sv = s;';

/** The calls of a program, each with its object, for captions and titles. */
const summary = (input: string) => callsIn(input, true).join(", ");

/** The string_view topic's visual: Picture and Memory views of a program's calls. */
export const visual: TopicVisual = {
  entry: "hv_string_view_calls",
  defaultInput: program(
    "sv.remove_prefix(7) sv.remove_suffix(1) sv[0] s[7]='H' sv[0] s.push_back('?')",
  ),
  source: "content/ds/string-view/impl.hpp",
  views: [
    { id: "concept", label: "Picture" },
    { id: "memory", label: "Memory" },
  ],
  startCaption: (input) => `Run ${summary(input)} on std::string_view sv = s.`,
  caption,
  presets: [
    {
      label: "Narrow, then dangle",
      input: program(
        "sv.remove_prefix(7) sv.remove_suffix(1) sv[0] s[7]='H' sv[0] s.push_back('?')",
      ),
    },
    { label: "Read a dangling view", input: program("sv.remove_prefix(7) s.push_back('?') sv[0]") },
    { label: "No '\\0' at the end", input: program("sv.remove_suffix(1) sv[14] sv[15]") },
  ],
  // A write by s that sv sees shows the view holds no copy; freeing the block sv points into is
  // the moment the view dangles.
  moment: (events, i) => {
    const e = events[i];
    const before = replay(events, i);
    if (e?.kind === "free" && int(e, "block") === before.view.block) return "dangles";
    if (e?.kind === "write" && callAt(events, i).object === "s") {
      const { block, start, size } = before.view;
      const index = int(e, "index");
      if (int(e, "block") === block && index >= start && index < start + size) return "no copy";
    }
    return undefined;
  },
  operations,
  declaration,
  call: "remove_prefix",
  scene: (view, events, step) =>
    view === "memory" ? memoryScene(events, step) : conceptScene(events, step),
  title: (view, input) =>
    `${view === "memory" ? "Memory view" : "Picture view"} of std::string_view sv over std::string s = "Hello, heapview!" after running ${summary(input)}`,
};
