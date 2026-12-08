import {
  type CellRowLayout,
  cellRow,
  metrics,
  type NodeLayout,
  node,
  type Point,
  type PointerLayout,
  pointer,
  type Rect,
  type RegionLayout,
  type Role,
  region,
  type Scene,
  type Tip,
} from "@heapview/render";
import type { TraceEvent } from "@heapview/trace";
import type { CostTable, Counter, Operation, TopicVisual } from "../../types";

/**
 * Draws the trace of content/ds/hash-set/examples/calls.cpp running the reader's program: a `call`
 * constructs the set and `alloc` its bucket array, then each statement is a `call` followed by its
 * work. A lookup or an erase is a `hash` and a `compare` per key in the bucket; an insert adds an
 * `alloc` of the node and a `link`; an erase that finds its key an `unlink` and a `free`; a rehash
 * is `rehash`, `alloc`, a `link` per node and `free`.
 */

function int(event: TraceEvent, name: string): number {
  const v = event.data[name];
  if (typeof v !== "number") throw new TypeError(`${event.kind} event has no integer ${name}`);
  return v;
}

function text(event: TraceEvent, name: string): string {
  const v = event.data[name];
  if (typeof v !== "string") throw new TypeError(`${event.kind} event has no string ${name}`);
  return v;
}

/** `before_begin` in a bucket: the bucket's first node is the list's first node. */
const beforeBegin = 0;

interface HashNode {
  readonly id: number;
  readonly key: number;
  /** The next node in the list, or null at its end. */
  next: number | null;
  /** The node's bucket in the array it was last linked into; undefined while in no list. */
  bucket: number | undefined;
}

/** A bucket array. Each head is the node before the bucket's first node, `beforeBegin`, or null. */
interface Table {
  readonly id: number;
  readonly count: number;
  /** How many rehashes came before it, which picks where it is drawn. */
  readonly generation: number;
  readonly heads: (number | null)[];
}

/** The set after some events, rebuilt from the trace alone. */
export interface HashSetState {
  /** Every node allocated and not yet freed, in allocation order, by id. */
  readonly nodes: ReadonlyMap<number, HashNode>;
  /** _M_before_begin._M_nxt: the list's first node. */
  readonly head: number | null;
  /** Live bucket arrays in allocation order; id 0 is _M_single_bucket, inside the object. */
  readonly tables: readonly Table[];
  /** The array the set uses: _M_buckets. */
  readonly current: number;
  /**
   * During a rehash, the old array, the new one once allocated, and the nodes still to relink in
   * old list order. libstdc++ empties the list when the new array exists, so until then the old
   * list is whole.
   */
  readonly rehash:
    | {
        readonly from: number;
        readonly to: number | undefined;
        readonly pending: readonly number[];
      }
    | undefined;
  /** _M_element_count. */
  readonly size: number;
}

function listOrder(nodes: ReadonlyMap<number, HashNode>, head: number | null): number[] {
  const ids: number[] = [];
  for (let id = head; id !== null; id = nodes.get(id)?.next ?? null) ids.push(id);
  return ids;
}

/**
 * Replays the first `step` events the way libstdc++ links nodes, calling `visit` after each, so a
 * caller can measure every state of the run in one pass.
 */
export function replay(
  events: readonly TraceEvent[],
  step: number,
  visit?: (state: HashSetState) => void,
): HashSetState {
  const nodes = new Map<number, HashNode>();
  let tables: Table[] = [];
  let head: number | null = null;
  let current = 0;
  let size = 0;
  let generation = 0;
  let rehash:
    | { from: number; to: number | undefined; pending: number[]; front: number }
    | undefined;

  const get = (id: number): HashNode => {
    const n = nodes.get(id);
    if (n === undefined) throw new RangeError(`no node ${id}`);
    return n;
  };
  const table = (id: number | undefined): Table => {
    const t = tables.find((x) => x.id === id);
    if (t === undefined) throw new RangeError(`no bucket array ${id}`);
    return t;
  };
  const nextOf = (before: number) => (before === beforeBegin ? head : get(before).next);
  // The trace says which node the new one follows; a mismatch means this replay and the C++
  // model disagree, and the picture would be wrong.
  const check = (e: TraceEvent, before: number | null) => {
    if (int(e, "after") !== (before ?? beforeBegin)) {
      throw new RangeError(`link of node ${int(e, "block")} does not follow ${before}`);
    }
  };
  const setNext = (before: number, id: number | null) => {
    if (before === beforeBegin) head = id;
    else get(before).next = id;
  };
  // libstdc++ points the set at the new array once the old one is freed, or at once when the old
  // one was _M_single_bucket, which is never freed.
  const finish = () => {
    if (rehash?.to === undefined) return;
    current = rehash.to;
    if (rehash.from === 0) tables = tables.filter((t) => t.id !== 0);
    rehash = undefined;
  };

  for (const e of events.slice(0, step)) {
    switch (e.kind) {
      case "call":
        // Only the constructor has no statement; a statement's call changes nothing by itself.
        if (e.data["statement"] === undefined) {
          tables = [{ id: 0, count: 1, generation, heads: [null] }];
        }
        break;
      case "alloc": {
        const id = int(e, "block");
        if (e.data["buckets"] === undefined) {
          nodes.set(id, { id, key: int(e, "value"), next: null, bucket: undefined });
          break;
        }
        const count = int(e, "buckets");
        tables.push({ id, count, generation, heads: Array<number | null>(count).fill(null) });
        if (rehash === undefined) {
          // The constructor's array replaces _M_single_bucket.
          tables = tables.filter((t) => t.id !== 0);
          current = id;
        } else {
          rehash.to = id;
          head = null;
          if (rehash.pending.length === 0 && rehash.from === 0) finish();
        }
        break;
      }
      case "rehash":
        generation += 1;
        rehash = { from: current, to: undefined, pending: listOrder(nodes, head), front: 0 };
        break;
      case "link": {
        const n = get(int(e, "block"));
        const bucket = int(e, "bucket");
        if (rehash?.to !== undefined && rehash.pending.length > 0) {
          // _M_rehash: an empty bucket's node goes to the front of the new list, and the bucket
          // that was in front now starts after it.
          const heads = table(rehash.to).heads;
          const before = heads[bucket] ?? null;
          check(e, before);
          if (before === null) {
            n.next = head;
            head = n.id;
            heads[bucket] = beforeBegin;
            if (n.next !== null) heads[rehash.front] = n.id;
            rehash.front = bucket;
          } else {
            n.next = nextOf(before);
            setNext(before, n.id);
          }
          n.bucket = bucket;
          rehash.pending.shift();
          if (rehash.pending.length === 0 && rehash.from === 0) finish();
          break;
        }
        // _M_insert_bucket_begin.
        const heads = table(current).heads;
        const before = heads[bucket] ?? null;
        check(e, before);
        if (before === null) {
          n.next = head;
          head = n.id;
          const second = n.next === null ? undefined : get(n.next).bucket;
          if (second !== undefined) heads[second] = n.id;
          heads[bucket] = beforeBegin;
        } else {
          n.next = nextOf(before);
          setNext(before, n.id);
        }
        n.bucket = bucket;
        size += 1;
        break;
      }
      case "unlink": {
        // _M_erase: the node before points past the node, and a bucket that started at it or
        // after it moves to the node before.
        const n = get(int(e, "block"));
        const bucket = int(e, "bucket");
        const before = int(e, "after");
        if (nextOf(before) !== n.id || int(e, "next") !== (n.next ?? 0)) {
          throw new RangeError(`unlink of node ${n.id} does not follow ${before}`);
        }
        const heads = table(current).heads;
        const nextBucket = n.next === null ? bucket : get(n.next).bucket;
        if (heads[bucket] === before) {
          if (n.next === null) heads[bucket] = null;
          else if (nextBucket !== undefined && nextBucket !== bucket) {
            heads[nextBucket] = before;
            heads[bucket] = null;
          }
        } else if (nextBucket !== undefined && nextBucket !== bucket) {
          heads[nextBucket] = before;
        }
        setNext(before, n.next);
        n.next = null;
        n.bucket = undefined;
        break;
      }
      case "free":
        if (e.data["buckets"] === undefined) {
          nodes.delete(int(e, "block"));
          size -= 1;
          break;
        }
        tables = tables.filter((t) => t.id !== int(e, "block"));
        if (rehash?.from === int(e, "block")) finish();
        break;
      default:
        break;
    }
    visit?.({ nodes, head, tables, current, rehash, size });
  }
  return { nodes, head, tables, current, rehash, size };
}

/** Node ids per bucket of `table`, each chain in list order. */
function chains(state: HashSetState, table: Table): number[][] {
  const out = Array.from({ length: table.count }, (): number[] => []);
  const old = state.rehash?.from === table.id && state.rehash.to !== undefined;
  const ids = old ? (state.rehash?.pending ?? []) : listOrder(state.nodes, state.head);
  for (const id of ids) {
    const bucket = state.nodes.get(id)?.bucket;
    if (bucket !== undefined) out[bucket]?.push(id);
  }
  return out;
}

/** Nodes in no list: the one an insert is about to link, or the one an erase is about to free. */
function unlinked(state: HashSetState): number[] {
  return [...state.nodes.values()].filter((n) => n.bucket === undefined).map((n) => n.id);
}

/** Sizes the model computed for the reference platform, from the trace's `call` event. */
export function sizes(events: readonly TraceEvent[]): Sizes {
  const call = events.find((e) => e.kind === "call");
  return call === undefined
    ? { header: 0, node: 0, key: 0, pointer: 0 }
    : {
        header: int(call, "header_bytes"),
        node: int(call, "node_bytes"),
        key: int(call, "key_bytes"),
        pointer: int(call, "pointer_bytes"),
      };
}

interface Sizes {
  readonly header: number;
  readonly node: number;
  readonly key: number;
  readonly pointer: number;
}

/** A bucket: one pointer, null while the bucket is empty. */
export function bucketTip(bucket: number, empty: boolean, bytes: Sizes): Tip {
  return {
    title: `Bucket ${bucket}`,
    detail: empty ? "Empty: a null pointer" : "A pointer into the list of keys",
    bytes: [{ kind: "pointer", bytes: bytes.pointer, label: "pointer" }],
  };
}

/** A key's node: the next pointer, then the key, then padding up to the pointer's alignment. */
export function nodeTip(key: number, bytes: Sizes): Tip {
  const padding = bytes.node - bytes.pointer - bytes.key;
  return {
    title: `Node holding ${key}`,
    detail: `${bytes.node} bytes on the heap`,
    bytes: [
      { kind: "pointer", bytes: bytes.pointer, label: "next" },
      { kind: "value", bytes: bytes.key, label: "key" },
      ...(padding > 0 ? [{ kind: "padding" as const, bytes: padding, label: "padding" }] : []),
    ],
  };
}

/** What the step's event touched (active) and wrote (changed). */
function roles(state: HashSetState, last: TraceEvent | undefined) {
  const nodes = new Map<number, Role>();
  const cells = new Map<string, Role>();
  const tables = new Map<number, Role>();
  switch (last?.kind) {
    case "hash":
      cells.set(cellKey(state.current, int(last, "bucket")), "active");
      break;
    case "compare": {
      const match = [...state.nodes.values()].find(
        (n) => n.key === int(last, "rhs") && n.bucket !== undefined,
      );
      if (match !== undefined) nodes.set(match.id, "active");
      break;
    }
    case "alloc":
      if (last.data["buckets"] === undefined) nodes.set(int(last, "block"), "changed");
      else tables.set(int(last, "block"), "active");
      break;
    case "rehash":
      tables.set(state.current, "active");
      break;
    case "link":
      nodes.set(int(last, "block"), "changed");
      break;
    case "unlink":
      nodes.set(int(last, "block"), "active");
      if (int(last, "after") !== beforeBegin) nodes.set(int(last, "after"), "changed");
      break;
    default:
      break;
  }
  return { nodes, cells, tables };
}

const cellKey = (table: number, bucket: number) => `t${table}-${bucket}`;
const nodeKey = (id: number) => `n${id}`;

/** Gap between a chain's boxes, and between a bucket and its first box. */
const chainGap = 20;

/** Height of a table's frame: label, padding, the indices above the cells, the cells, padding. */
const frameHeight =
  metrics.regionLabelHeight + 2 * metrics.regionPadding + metrics.indexHeight + metrics.cell;

function keyNode(n: HashNode, role: Role, at: Point, tip?: Tip): NodeLayout {
  return node(nodeKey(n.id), [{ name: "", value: String(n.key) }], {
    ...at,
    role,
    ...(tip === undefined ? {} : { tip }),
  });
}

/** What every state of the run needs room for, so the picture never changes size. */
function measure(events: readonly TraceEvent[]) {
  const counts = [0, 0];
  let depth = 1;
  let widest: number = metrics.cell;
  let nodes = 0;
  replay(events, events.length, (state) => {
    for (const t of state.tables) {
      const slot = t.generation % 2;
      counts[slot] = Math.max(counts[slot] ?? 0, t.count);
      depth = Math.max(depth, ...chains(state, t).map((c) => c.length));
    }
    nodes = Math.max(nodes, state.nodes.size);
    // An erased key is gone by the end, so every state counts.
    for (const n of state.nodes.values()) {
      widest = Math.max(widest, keyNode(n, "neutral", { x: 0, y: 0 }).rect.width);
    }
  });
  return { counts: [counts[0] ?? 0, counts[1] ?? 0] as const, depth, widest, nodes };
}

function tableLabel(state: HashSetState, t: Table): string {
  const buckets = `${t.count} bucket${t.count === 1 ? "" : "s"}`;
  if (state.rehash?.to === t.id) return `new array: ${buckets}`;
  if (state.rehash?.from === t.id) return `old array: ${buckets}`;
  return `s: ${state.size} key${state.size === 1 ? "" : "s"}, ${buckets}`;
}

/** Picture view: a row of buckets, each key in a box hanging under its bucket. */
export function conceptScene(events: readonly TraceEvent[], step: number): Scene {
  const state = replay(events, step);
  const bytes = sizes(events);
  const r = roles(state, events[step - 1]);
  const room = measure(events);
  const pitch = room.widest + 12;
  const slotHeight =
    frameHeight + chainGap + room.depth * (2 * metrics.textPadding + metrics.cell + chainGap);
  const widest = Math.max(...room.counts) * pitch + 2 * metrics.regionPadding;
  const regions: RegionLayout[] = [];
  const rows: CellRowLayout[] = [];
  const nodes: NodeLayout[] = [];
  const pointers: PointerLayout[] = [];

  for (const t of state.tables) {
    const top = (t.generation % 2) * slotHeight;
    const chain = chains(state, t);
    const tableRole = r.tables.get(t.id);
    const row = cellRow(
      chain.map((c, b) => ({
        key: cellKey(t.id, b),
        value: c.length === 0 ? "⌀" : "",
        role: r.cells.get(cellKey(t.id, b)) ?? tableRole ?? "neutral",
        tip: bucketTip(b, c.length === 0, bytes),
      })),
      {
        x: metrics.regionPadding,
        y: top + metrics.regionLabelHeight + metrics.regionPadding,
        indexAt: "above",
        width: pitch,
      },
    );
    rows.push(row);
    regions.push(region(`table${t.id}`, tableLabel(state, t), [row.bounds]));
    chain.forEach((ids, b) => {
      const cell = row.cells[b];
      if (cell === undefined) return;
      let from: Point = { x: cell.rect.x + pitch / 2, y: cell.rect.y + metrics.cell / 2 };
      ids.forEach((id, j) => {
        const n = state.nodes.get(id);
        if (n === undefined) return;
        const y =
          top + frameHeight + chainGap + j * (2 * metrics.textPadding + metrics.cell + chainGap);
        const box = keyNode(n, r.nodes.get(id) ?? "neutral", { x: 0, y });
        const placed = keyNode(
          n,
          r.nodes.get(id) ?? "neutral",
          { x: cell.rect.x + (pitch - box.rect.width) / 2, y },
          nodeTip(n.key, bytes),
        );
        nodes.push(placed);
        pointers.push(
          pointer(
            `${j === 0 ? cellKey(t.id, b) : nodeKey(ids[j - 1] ?? 0)}.next`,
            from,
            placed.rect,
          ),
        );
        from = { x: placed.rect.x + placed.rect.width / 2, y: placed.rect.y + placed.rect.height };
      });
    });
  }
  // A node waiting to be linked sits beside the buckets until the link puts it in its chain.
  for (const id of unlinked(state)) {
    const n = state.nodes.get(id);
    if (n === undefined) continue;
    nodes.push(
      keyNode(
        n,
        r.nodes.get(id) ?? "neutral",
        {
          x: widest + 24,
          y: metrics.regionLabelHeight + metrics.regionPadding + metrics.indexHeight,
        },
        nodeTip(n.key, bytes),
      ),
    );
  }
  return {
    regions,
    rows,
    nodes,
    pointers,
  };
}

/**
 * Memory view: the set object on the stack, bucket arrays of pointers on the heap, and the one
 * singly linked list of 16-byte nodes, drawn in list order. A bucket points at the node before its
 * first node, or at _M_before_begin in the object.
 */
export function memoryScene(events: readonly TraceEvent[], step: number): Scene {
  const state = replay(events, step);
  const last = events[step - 1];
  const r = roles(state, last);
  const room = measure(events);
  const bytes = sizes(events);
  const current = state.tables.find((t) => t.id === state.current);
  // What this step wrote into the object itself.
  const previous = replay(events, Math.max(0, step - 1));
  const changed = (written: boolean): Role => (step > 0 && written ? "changed" : "neutral");
  const switched = step > 1 && previous.current !== state.current;
  const header = node(
    "s",
    [
      {
        name: "_M_buckets",
        value: { to: state.current === 0 ? "s.single" : `table${state.current}` },
        role: changed(switched),
      },
      { name: "_M_single_bucket", value: { to: null } },
      { name: "_M_bucket_count", value: String(current?.count ?? 1), role: changed(switched) },
      {
        name: "_M_before_begin",
        value: { to: state.head === null ? null : nodeKey(state.head) },
        role: changed(previous.head !== state.head),
      },
      {
        name: "_M_element_count",
        value: String(state.size),
        role: changed(previous.size !== state.size),
      },
    ],
    {
      x: metrics.regionPadding,
      y: metrics.regionLabelHeight + metrics.regionPadding,
      role: last?.kind === "call" ? "active" : "neutral",
    },
  );
  const stack = region("stack", `stack: s, ${bytes.header} B`, [header.rect]);
  const heapX = stack.rect.x + stack.rect.width + 32 + metrics.regionPadding;
  const top = metrics.regionLabelHeight + metrics.regionPadding;
  const slotWidth = room.counts.map((c) => c * metrics.cell + 2 * metrics.regionPadding);
  const slotX = [heapX, heapX + (slotWidth[0] ?? 0) + 24];

  const regions: RegionLayout[] = [stack];
  const rows: CellRowLayout[] = [];
  const pointers: PointerLayout[] = [];
  const frames = new Map<number, Rect>();
  const arrays = state.tables.filter((t) => t.id !== 0);
  for (const t of arrays) {
    const row = cellRow(
      t.heads.map((h, b) => ({
        key: cellKey(t.id, b),
        value: h === null ? "⌀" : "",
        role: r.cells.get(cellKey(t.id, b)) ?? r.tables.get(t.id) ?? "neutral",
        tip: bucketTip(b, h === null, bytes),
      })),
      {
        x: (slotX[t.generation % 2] ?? heapX) + metrics.regionPadding,
        y: top + metrics.regionLabelHeight + metrics.regionPadding,
        indexAt: "above",
      },
    );
    rows.push(row);
    frames.set(t.id, row.bounds);
    regions.push(
      region(`table${t.id}`, `block ${t.id}: ${t.count * bytes.pointer} B`, [row.bounds]),
    );
  }

  // The list in list order on one line; during a rehash, the nodes not yet relinked below it,
  // still chained in their old order; a node about to be linked waits there too.
  const listTop = top + frameHeight + 48;
  const nodeHeight = 2 * metrics.textPadding + 2 * metrics.cell;
  const nodeWidth = room.widest;
  const linesOf = [
    listOrder(state.nodes, state.head),
    [...(state.rehash?.to === undefined ? [] : state.rehash.pending), ...unlinked(state)],
  ];
  const boxes = new Map<number, NodeLayout>();
  linesOf.forEach((ids, line) => {
    ids.forEach((id, i) => {
      const n = state.nodes.get(id);
      if (n === undefined) return;
      boxes.set(
        id,
        node(
          nodeKey(id),
          [
            { name: "", value: String(n.key) },
            { name: "", value: { to: n.next === null ? null : nodeKey(n.next) } },
          ],
          {
            x: heapX + metrics.regionPadding + i * (nodeWidth + 24),
            y: listTop + line * (nodeHeight + 32),
            role: r.nodes.get(id) ?? "neutral",
            tip: nodeTip(n.key, bytes),
          },
        ),
      );
    });
  });
  const nodes = [...boxes.values()];
  const heapWidth = Math.max(
    (slotX[1] ?? heapX) + (slotWidth[1] ?? 0) - heapX,
    room.nodes * (nodeWidth + 24) - 24 + 2 * metrics.regionPadding,
  );
  const heapRoom: Rect = {
    x: heapX + metrics.regionPadding,
    y: top,
    width: heapWidth - 2 * metrics.regionPadding,
    height: listTop + 2 * nodeHeight + 32 - top,
  };
  regions.splice(1, 0, region("heap", `heap: nodes of ${bytes.node} B`, [heapRoom]));

  const field = (name: string) => header.fields.find((f) => f.name.text === name)?.slot;
  const slotCentre = (s: Rect): Point => ({ x: s.x + s.width / 2, y: s.y + s.height / 2 });
  const buckets = field("_M_buckets");
  const single = field("_M_single_bucket");
  const first = field("_M_before_begin");
  const target = state.current === 0 ? single : frames.get(state.current);
  if (buckets !== undefined && target !== undefined) {
    pointers.push(
      pointer("s.buckets", slotCentre(buckets), target, switched ? "active" : "neutral"),
    );
  }
  const firstBox = state.head === null ? undefined : boxes.get(state.head);
  if (first !== undefined && firstBox !== undefined) {
    pointers.push(pointer("s.before_begin", slotCentre(first), firstBox.rect));
  }
  for (const t of arrays) {
    const row = rows.find((x) => x.cells[0]?.key === cellKey(t.id, 0));
    t.heads.forEach((h, b) => {
      const cell = row?.cells[b];
      if (cell === undefined || h === null) return;
      const to = h === beforeBegin ? first : boxes.get(h)?.rect;
      if (to === undefined) return;
      // From the cell's lower edge, so the arrow leaves downward and never crosses the row.
      const from = { x: cell.rect.x + cell.rect.width / 2, y: cell.rect.y + cell.rect.height };
      pointers.push(pointer(`${cell.key}.head`, from, to));
    });
  }
  for (const box of nodes) {
    const next = box.fields[1];
    const to = next?.to === undefined ? undefined : nodes.find((n) => n.key === next.to);
    if (next !== undefined && to !== undefined) {
      pointers.push(pointer(`${box.key}.next`, slotCentre(next.slot), to.rect));
    }
  }
  return {
    regions,
    rows,
    nodes: [header, ...nodes],
    pointers,
  };
}

/** The calls a program makes, such as `insert(42)`, as written; the parser in C++ checks them. */
function callsIn(program: string): string[] {
  return [...program.matchAll(/\.\s*(\w+)\s*\(\s*([^)]*?)\s*\)/g)].map((m) => `${m[1]}(${m[2]})`);
}

/** What a program does, for captions and titles: the keys when it only inserts. */
function summary(program: string): { verb: string; what: string } {
  const calls = callsIn(program);
  const keys = calls.map((c) => /^insert\((.*)\)$/.exec(c)?.[1]);
  return keys.every((k) => k !== undefined)
    ? { verb: "inserting", what: keys.join(", ") }
    : { verb: "running", what: calls.join(", ") };
}

/** The statement call whose work includes `events[i]`. */
function statementOf(events: readonly TraceEvent[], i: number): TraceEvent | undefined {
  return events
    .slice(0, i + 1)
    .findLast((e) => e.kind === "call" && e.data["statement"] !== undefined);
}

/** The function the latest `hash` at or before `events[i]` hashed for, such as `find`. */
function hashedFor(events: readonly TraceEvent[], i: number): string {
  const hash = events.slice(0, i + 1).findLast((e) => e.kind === "hash");
  return hash === undefined ? "insert" : text(hash, "function");
}

/** What a lookup or an erase does once it knows whether the set holds the key. */
function outcome(function_: string, found: boolean): string {
  switch (function_) {
    case "find":
      return found ? "find returns an iterator to it" : "find returns s.end()";
    case "count":
      return `count returns ${found ? 1 : 0}`;
    case "contains":
      return `contains returns ${found}`;
    default:
      return found ? "erase unlinks its node" : "erase removes nothing and returns 0";
  }
}

/** The caption of a statement's `call`: what the call is about to do. */
function intro(function_: string, argument: string): string {
  switch (function_) {
    case "insert":
      return `s.insert(${argument}): hash ${argument} to pick its bucket, then add it unless the set holds it already.`;
    case "find":
      return `s.find(${argument}): hash ${argument} to pick its bucket, then look for it there.`;
    case "count":
      return `s.count(${argument}): look for ${argument}; the count is 1 if it is there, else 0.`;
    case "contains":
      return `s.contains(${argument}): look for ${argument} and say whether it is there.`;
    case "erase":
      return `s.erase(${argument}): look for ${argument}, then unlink and free its node.`;
    case "reserve":
      return `s.reserve(${argument}): make room for ${argument} keys, so inserting them never rehashes.`;
    default:
      return `s.rehash(${argument}): ask for at least ${argument} buckets.`;
  }
}

/** The hash an insert computed for `key`, from its `hash` event. */
function hashOf(events: readonly TraceEvent[], before: number, key: number): string {
  for (let i = before; i >= 0; i -= 1) {
    const e = events[i];
    if (e?.kind === "hash" && int(e, "key") === key) return text(e, "hash");
  }
  return String(key);
}

function keysIn(state: HashSetState, ids: readonly number[] | undefined): number[] {
  return (ids ?? []).map((id) => state.nodes.get(id)?.key ?? 0);
}

function list(keys: readonly number[]): string {
  if (keys.length <= 1) return keys.join("");
  return `${keys.slice(0, -1).join(", ")} and ${keys.at(-1)}`;
}

/** The caption of the step that ends with `events[i]`. */
export function caption(events: readonly TraceEvent[], i: number): string {
  const e = events[i];
  if (e === undefined) throw new RangeError(`no event ${i}`);
  const before = replay(events, i);
  const bytes = sizes(events);
  const currentTable = before.tables.find((t) => t.id === before.current);
  switch (e.kind) {
    case "call": {
      if (e.data["statement"] === undefined) {
        return `s is constructed: ${bytes.header} bytes on the stack, with one bucket inside the object and no heap memory yet.`;
      }
      const said = intro(text(e, "function"), String(int(e, "argument")));
      const next = events[i + 1];
      // Only rehash and reserve can do nothing: when the count they need is the one s has.
      return next === undefined || next.kind === "call"
        ? `${said} s already has ${currentTable?.count ?? 0} buckets, the count that needs, so nothing changes.`
        : said;
    }
    case "alloc": {
      if (e.data["buckets"] === undefined) {
        return `Allocate a node for ${int(e, "value")}: ${int(e, "bytes")} bytes, a next pointer and the key.`;
      }
      const what = `${int(e, "buckets")} buckets (${int(e, "bytes")} bytes), all empty`;
      return before.rehash === undefined
        ? `The bucket hint gives ${what}: s allocates them as one array.`
        : `Allocate the new array of ${what}.`;
    }
    case "hash": {
      const key = int(e, "key");
      const bucket = int(e, "bucket");
      const chain = currentTable === undefined ? [] : chains(before, currentTable)[bucket];
      const held = keysIn(before, chain);
      const hashed = `hash(${key}) = ${text(e, "hash")}, and ${text(e, "hash")} % ${int(e, "buckets")} = ${bucket}.`;
      const function_ = text(e, "function");
      if (function_ !== "insert") {
        return held.length === 0
          ? `${hashed} Bucket ${bucket} is empty, so ${key} is not in the set: ${outcome(function_, false)}.`
          : `${hashed} Bucket ${bucket} holds ${list(held)}, so compare.`;
      }
      return held.length === 0
        ? `${hashed} Bucket ${bucket} is empty, so there is nothing to compare.`
        : `${hashed} Bucket ${bucket} holds ${list(held)}: a collision, so compare.`;
    }
    case "compare": {
      const [lhs, rhs] = [int(e, "lhs"), int(e, "rhs")];
      const function_ = hashedFor(events, i);
      if (e.data["equal"] === true) {
        return function_ === "insert"
          ? `${lhs} == ${rhs}: ${lhs} is already in the set, so nothing is inserted.`
          : `${lhs} == ${rhs}: ${lhs} is in the set, so ${outcome(function_, true)}.`;
      }
      if (events[i + 1]?.kind === "compare") {
        return `${lhs} ≠ ${rhs}. The next node is still in this bucket, so compare again.`;
      }
      return function_ === "insert"
        ? `${lhs} ≠ ${rhs}, and that was the last key in the bucket: ${lhs} is new.`
        : `${lhs} ≠ ${rhs}, and that was the last key in the bucket: ${lhs} is not in the set, so ${outcome(function_, false)}.`;
    }
    case "rehash": {
      const previous = int(e, "previous");
      const buckets = int(e, "buckets");
      if (previous === 1) {
        return `s still has only its built-in bucket, so the first insert rehashes to ${buckets} buckets.`;
      }
      const call = statementOf(events, i);
      const asked = call === undefined ? undefined : text(call, "function");
      if (call !== undefined && (asked === "rehash" || asked === "reserve")) {
        const n = int(call, "argument");
        const needed = Math.max(before.size + 1, n);
        const same =
          asked === "reserve" ? `With max_load_factor 1, reserve(${n}) is rehash(${n}): s` : "s";
        return `${same} needs at least max(${before.size} + 1, ${n}) = ${needed} buckets: rehash from ${previous} to ${buckets}, the first count in libstdc++'s prime list that is at least ${needed}.`;
      }
      return `${before.size + 1} keys in ${previous} buckets would pass max_load_factor 1: rehash to ${buckets} buckets, the first prime at least twice ${previous}.`;
    }
    case "link": {
      const id = int(e, "block");
      const key = before.nodes.get(id)?.key ?? 0;
      const bucket = int(e, "bucket");
      const rehashing = before.rehash?.to !== undefined && before.rehash.pending.length > 0;
      const into = before.tables.find(
        (t) => t.id === (rehashing ? before.rehash?.to : before.current),
      );
      const held = into === undefined ? [] : keysIn(before, chains(before, into)[bucket]);
      const where =
        held.length === 0
          ? `bucket ${bucket} was empty, so ${key} goes to the front of the ${rehashing ? "new " : "whole "}list`
          : `${key} goes to the front of bucket ${bucket}, before ${list(held)}`;
      const count = into?.count ?? 0;
      if (rehashing) {
        return `Relink ${key}: ${hashOf(events, i, key)} % ${count} = ${bucket}, and ${where}.`;
      }
      // A rehash between the hash and the link changes the bucket the key belongs in.
      const hashed = events.slice(0, i).findLast((x) => x.kind === "hash" && int(x, "key") === key);
      return hashed !== undefined && int(hashed, "buckets") !== count
        ? `Link ${key}. With ${count} buckets, ${hashOf(events, i, key)} % ${count} = ${bucket}, so ${where}.`
        : `Link ${key}: ${where}.`;
    }
    case "unlink": {
      const key = (id: number) => before.nodes.get(id)?.key ?? 0;
      const id = int(e, "block");
      const bucket = int(e, "bucket");
      const after = int(e, "after");
      const next = int(e, "next");
      const from = after === beforeBegin ? "the start of the list" : `${key(after)}'s next pointer`;
      const to = next === 0 ? "null, the end of the list" : key(next);
      const emptied = replay(events, i + 1).tables.find((t) => t.id === before.current)?.heads[
        bucket
      ];
      return `Unlink ${key(id)}: ${from} now skips it and points to ${to}.${emptied === null ? ` Bucket ${bucket} is empty now.` : ""}`;
    }
    case "free": {
      if (e.data["buckets"] === undefined) {
        const left = before.size - 1;
        return `Free the node that held ${int(e, "value")} (${int(e, "bytes")} bytes). s holds ${left} key${left === 1 ? "" : "s"}, and its ${currentTable?.count ?? 0} buckets stay: erase never shrinks the array.`;
      }
      return `Free the old array (${int(e, "bytes")} bytes). Every key is in its new bucket, and s now uses the new array.`;
    }
    default:
      throw new TypeError(`the hash set example does not emit ${e.kind} events`);
  }
}

/** Which events are relinks: the `link` events of a rehash, one per node the set held. */
function relinks(events: readonly TraceEvent[]): boolean[] {
  let linked = 0;
  let remaining = 0;
  return events.map((e) => {
    if (e.kind === "rehash") remaining = linked;
    if (e.kind === "unlink") linked -= 1;
    if (e.kind !== "link") return false;
    if (remaining > 0) {
      remaining -= 1;
      return true;
    }
    linked += 1;
    return false;
  });
}

/**
 * The constructor, then one operation per statement, from its `call` to the next: a rehash
 * belongs to the insert that triggered it.
 */
export function operations(events: readonly TraceEvent[]): Operation[] {
  const starts = events.flatMap((e, i) => {
    if (e.kind !== "call") return [];
    if (e.data["statement"] === undefined) return [{ name: "s(5)", first: i + 1 }];
    return [{ name: `${text(e, "function")}(${int(e, "argument")})`, first: i + 1 }];
  });
  return starts.map((s, j) => ({ ...s, last: (starts[j + 1]?.first ?? events.length + 1) - 1 }));
}

/** Per operation, the constructor and then each statement, the work done up to `step`. */
export function cost(events: readonly TraceEvent[], step: number): CostTable {
  const relink = relinks(events);
  const rows = operations(events)
    .filter((op) => op.first <= step)
    .map((op) => ({ operation: op.name, first: op.first, counts: [0, 0, 0, 0] }));
  events.slice(0, step).forEach((e, i) => {
    const counts = rows.findLast((r) => r.first <= i + 1)?.counts;
    if (counts === undefined) return;
    const add = (column: number, n: number) => {
      counts[column] = (counts[column] ?? 0) + n;
    };
    if (e.kind === "compare") add(0, 1);
    if (e.kind === "alloc") {
      add(1, 1);
      add(2, int(e, "bytes"));
    }
    if (relink[i] === true) add(3, 1);
  });
  return {
    columns: ["comparisons", "allocations", "bytes allocated", "nodes relinked"],
    rows: rows.map(({ operation, counts }) => ({ operation, counts })),
    current: rows.length === 0 ? undefined : rows.length - 1,
  };
}

/** Running totals under every view: comparisons, allocations, heap bytes in use, relinks. */
export function counters(events: readonly TraceEvent[], step: number): readonly Counter[] {
  const relink = relinks(events);
  const done = events.slice(0, step);
  const count = (kind: string) => done.filter((e) => e.kind === kind).length;
  const heap = done.reduce(
    (sum, e) =>
      sum + (e.kind === "alloc" ? int(e, "bytes") : e.kind === "free" ? -int(e, "bytes") : 0),
    0,
  );
  return [
    { name: "comparisons", value: count("compare") },
    { name: "allocations", value: count("alloc") },
    { name: "heap in use", value: heap, unit: "B" },
    { name: "nodes relinked", value: relink.slice(0, step).filter(Boolean).length },
  ];
}

const program = (calls: string) =>
  calls
    .split(" ")
    .map((c) => `s.${c};`)
    .join(" ");

/** The hash set topic's visual: Picture, Memory and Cost views of a program's calls. */
export const visual: TopicVisual = {
  entry: "hv_hash_set_calls",
  defaultInput: program("insert(42) insert(7) insert(19) insert(3) insert(12) insert(30)"),
  source: "content/ds/hash-set/impl.hpp",
  views: [
    { id: "concept", label: "Picture" },
    { id: "memory", label: "Memory" },
    { id: "cost", label: "Cost" },
  ],
  startCaption: (input) => {
    const { verb, what } = summary(input);
    return verb === "inserting"
      ? `Insert ${what} into std::unordered_set<int> s(5), made with a hint of 5 buckets.`
      : `Run ${what} on std::unordered_set<int> s(5), made with a hint of 5 buckets.`;
  },
  caption,
  presets: [
    {
      label: "Collision and rehash",
      input: program("insert(42) insert(7) insert(19) insert(3) insert(12) insert(30)"),
    },
    {
      label: "Everything in one bucket",
      input: program("insert(0) insert(5) insert(10) insert(15) insert(20)"),
    },
    {
      label: "Grow twice",
      input: program(Array.from({ length: 12 }, (_, k) => `insert(${k + 1})`).join(" ")),
    },
    { label: "A duplicate", input: program("insert(8) insert(3) insert(8)") },
    // Three keys share bucket 2, so find walks the chain and erase unlinks from its end.
    {
      label: "Find and erase",
      input: program("insert(42) insert(7) insert(12) find(7) erase(42) contains(42)"),
    },
  ],
  // An insert compares only when its bucket already holds keys: a collision.
  moment: (events, i) => {
    const e = events[i];
    switch (e?.kind) {
      case "compare": {
        const function_ = hashedFor(events, i);
        if (function_ === "insert") return "collision";
        return e.data["equal"] === true && function_ !== "erase" ? "found" : undefined;
      }
      case "unlink":
        return "erase";
      case "rehash":
        return int(e, "buckets") > int(e, "previous") ? "grow" : "shrink";
      default:
        return undefined;
    }
  },
  operations,
  statement: (name) => (name === "s(5)" ? "std::unordered_set<int> s(5);" : `s.${name};`),
  call: "insert",
  scene: (view, events, step) =>
    view === "memory" ? memoryScene(events, step) : conceptScene(events, step),
  title: (view, input) => {
    const { verb, what } = summary(input);
    if (view === "cost")
      return `Cost of each operation on std::unordered_set<int> s(5) ${verb} ${what}`;
    return `${view === "memory" ? "Memory view" : "Picture view"} of std::unordered_set<int> after ${verb} ${what}`;
  },
  counters,
  cost,
};
