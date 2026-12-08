import { readFileSync } from "node:fs";
import { camera, sceneBounds, type Tip } from "@heapview/render";
import type { Trace, TraceEvent } from "@heapview/trace";
import { validate } from "@heapview/trace/validate";
import { describe, expect, it } from "vitest";
import {
  bucketTip,
  caption,
  conceptScene,
  cost,
  counters,
  type HashSetState,
  memoryScene,
  nodeTip,
  replay,
  sizes,
  visual,
} from "./visual";

// The traces the C++ tests snapshot from the page's programs (tests/snapshots).
function snapshot(file: string): readonly TraceEvent[] {
  const trace: unknown = JSON.parse(
    readFileSync(new URL(`tests/snapshots/${file}`, import.meta.url), "utf8"),
  );
  if (!validate(trace)) throw new Error(`${file} does not match trace.schema.json`);
  return (trace as Trace).events;
}

// s(5), then insert 42, 7, 19, 3, 12, 30: a call event before each insert's work.
const events = snapshot("basic.json");

function keys(state: HashSetState, ids: readonly number[]): number[] {
  return ids.map((id) => state.nodes.get(id)?.key ?? Number.NaN);
}

function list(state: HashSetState): number[] {
  const ids: number[] = [];
  for (let id = state.head; id !== null; id = state.nodes.get(id)?.next ?? null) ids.push(id);
  return keys(state, ids);
}

describe("hash set replay", () => {
  it("reads the model's sizes from the trace", () => {
    expect(sizes(events)).toEqual({ header: 56, node: 16, key: 4, pointer: 8 });
  });

  it("ends in the order std::unordered_set iterates, buckets pointing before their first key", () => {
    const end = replay(events, events.length);
    // GCC 16.2: std::unordered_set<int> s(5), the same inserts, iterates 42 7 12 30 19 3.
    expect(list(end)).toEqual([42, 7, 12, 30, 19, 3]);
    expect(end.tables).toHaveLength(1);
    const [table] = end.tables;
    // Bucket 9 holds the first key, so it points at _M_before_begin (0); bucket 8 holds 30 and
    // 19 and points at 12, the node before 30.
    const before = (id: number | null) =>
      id === null ? null : id === 0 ? "before_begin" : end.nodes.get(id)?.key;
    expect(table?.heads.map(before)).toEqual([
      null,
      7,
      null,
      19,
      null,
      null,
      null,
      42,
      12,
      "before_begin",
      null,
    ]);
    expect(end.size).toBe(6);
  });

  it("relinks one node at a time, keeping the rest of the old list until it is freed", () => {
    // Step 33: 3, 19 and 12 are in the new array; 7 and 42 still wait in old order.
    const mid = replay(events, 33);
    expect(list(mid)).toEqual([12, 19, 3]);
    expect(keys(mid, mid.rehash?.pending ?? [])).toEqual([7, 42]);
    expect(mid.current).toBe(1);
    expect(mid.tables.map((t) => t.count)).toEqual([5, 11]);
    // Step 36 frees the old array and the set points at the new one.
    expect(replay(events, 35).current).toBe(1);
    expect(replay(events, 36)).toMatchObject({ current: 8, rehash: undefined });
  });

  it("rejects a trace whose links disagree with libstdc++'s linking", () => {
    const tampered = events.map(
      (e, i): TraceEvent => (i === 24 ? { ...e, data: { ...e.data, after: 0 } } : e),
    );
    expect(() => replay(tampered, 25)).toThrow(RangeError);
  });
});

describe("hash set captions", () => {
  it("describes every step of the snapshot in plain words", () => {
    expect(visual.startCaption(visual.defaultInput)).toBe(
      "Insert 42, 7, 19, 3, 12, 30 into std::unordered_set<int> s(5), made with a hint of 5 buckets.",
    );
    expect(events.map((_, i) => caption(events, i))).toEqual([
      "s is constructed: 56 bytes on the stack, with one bucket inside the object and no heap memory yet.",
      "The bucket hint gives 5 buckets (40 bytes), all empty: s allocates them as one array.",
      "s.insert(42): hash 42 to pick its bucket, then add it unless the set holds it already.",
      "hash(42) = 42, and 42 % 5 = 2. Bucket 2 is empty, so there is nothing to compare.",
      "Allocate a node for 42: 16 bytes, a next pointer and the key.",
      "Link 42: bucket 2 was empty, so 42 goes to the front of the whole list.",
      "s.insert(7): hash 7 to pick its bucket, then add it unless the set holds it already.",
      "hash(7) = 7, and 7 % 5 = 2. Bucket 2 holds 42: a collision, so compare.",
      "7 ≠ 42, and that was the last key in the bucket: 7 is new.",
      "Allocate a node for 7: 16 bytes, a next pointer and the key.",
      "Link 7: 7 goes to the front of bucket 2, before 42.",
      "s.insert(19): hash 19 to pick its bucket, then add it unless the set holds it already.",
      "hash(19) = 19, and 19 % 5 = 4. Bucket 4 is empty, so there is nothing to compare.",
      "Allocate a node for 19: 16 bytes, a next pointer and the key.",
      "Link 19: bucket 4 was empty, so 19 goes to the front of the whole list.",
      "s.insert(3): hash 3 to pick its bucket, then add it unless the set holds it already.",
      "hash(3) = 3, and 3 % 5 = 3. Bucket 3 is empty, so there is nothing to compare.",
      "Allocate a node for 3: 16 bytes, a next pointer and the key.",
      "Link 3: bucket 3 was empty, so 3 goes to the front of the whole list.",
      "s.insert(12): hash 12 to pick its bucket, then add it unless the set holds it already.",
      "hash(12) = 12, and 12 % 5 = 2. Bucket 2 holds 7 and 42: a collision, so compare.",
      "12 ≠ 7. The next node is still in this bucket, so compare again.",
      "12 ≠ 42, and that was the last key in the bucket: 12 is new.",
      "Allocate a node for 12: 16 bytes, a next pointer and the key.",
      "Link 12: 12 goes to the front of bucket 2, before 7 and 42.",
      "s.insert(30): hash 30 to pick its bucket, then add it unless the set holds it already.",
      "hash(30) = 30, and 30 % 5 = 0. Bucket 0 is empty, so there is nothing to compare.",
      "Allocate a node for 30: 16 bytes, a next pointer and the key.",
      "6 keys in 5 buckets would pass max_load_factor 1: rehash to 11 buckets, the first prime at least twice 5.",
      "Allocate the new array of 11 buckets (88 bytes), all empty.",
      "Relink 3: 3 % 11 = 3, and bucket 3 was empty, so 3 goes to the front of the new list.",
      "Relink 19: 19 % 11 = 8, and bucket 8 was empty, so 19 goes to the front of the new list.",
      "Relink 12: 12 % 11 = 1, and bucket 1 was empty, so 12 goes to the front of the new list.",
      "Relink 7: 7 % 11 = 7, and bucket 7 was empty, so 7 goes to the front of the new list.",
      "Relink 42: 42 % 11 = 9, and bucket 9 was empty, so 42 goes to the front of the new list.",
      "Free the old array (40 bytes). Every key is in its new bucket, and s now uses the new array.",
      "Link 30. With 11 buckets, 30 % 11 = 8, so 30 goes to the front of bucket 8, before 19.",
    ]);
  });

  it("names each comparison a collision and the rehash a growth", () => {
    const moments = events.flatMap((_, i) => {
      const name = visual.moment(events, i);
      return name === undefined ? [] : [[i + 1, name]];
    });
    expect(moments).toEqual([
      [9, "collision"],
      [22, "collision"],
      [23, "collision"],
      [29, "grow"],
    ]);
  });

  it("opens on the first preset", () => {
    expect(visual.presets[0]?.input).toBe(visual.defaultInput);
  });
});

describe("hash set cost", () => {
  it("charges the rehash to the insert that caused it", () => {
    const table = cost(events, events.length);
    expect(table.columns).toEqual([
      "comparisons",
      "allocations",
      "bytes allocated",
      "nodes relinked",
    ]);
    expect(table.rows).toEqual([
      { operation: "s(5)", counts: [0, 1, 40, 0] },
      { operation: "insert(42)", counts: [0, 1, 16, 0] },
      { operation: "insert(7)", counts: [1, 1, 16, 0] },
      { operation: "insert(19)", counts: [0, 1, 16, 0] },
      { operation: "insert(3)", counts: [0, 1, 16, 0] },
      { operation: "insert(12)", counts: [2, 1, 16, 0] },
      { operation: "insert(30)", counts: [0, 2, 104, 5] },
    ]);
    expect(table.current).toBe(6);
    expect(cost(events, 0)).toEqual({ columns: table.columns, rows: [], current: undefined });
  });

  it("counts only what happened up to the step", () => {
    expect(cost(events, 33).rows.at(-1)).toEqual({
      operation: "insert(30)",
      counts: [0, 2, 104, 3],
    });
    expect(counters(events, 33)).toEqual([
      { name: "comparisons", value: 3 },
      { name: "allocations", value: 8 },
      { name: "heap in use", value: 224, unit: "B" },
      { name: "nodes relinked", value: 3 },
    ]);
    // Freeing the 5-bucket array gives back its 40 bytes: 88 + 6 × 16 = 184.
    expect(counters(events, events.length)[2]).toEqual({
      name: "heap in use",
      value: 184,
      unit: "B",
    });
  });
});

describe("hash set views", () => {
  it("draws every step, and the camera moves only when a bucket array appears or is freed", () => {
    const cuts = [false, ...events.map((e) => e.kind === "alloc" || e.kind === "free")];
    for (const scene of [conceptScene, memoryScene]) {
      const bounds = Array.from({ length: events.length + 1 }, (_, step) =>
        sceneBounds(scene(events, step)),
      );
      const { views } = camera(bounds, cuts);
      const moves = views.flatMap((v, step) =>
        step > 0 && JSON.stringify(v) !== JSON.stringify(views[step - 1]) ? [step] : [],
      );
      for (const step of moves) expect(cuts[step]).toBe(true);
    }
  });

  it("zooms out in the Picture view when the first key's node appears beside the buckets", () => {
    const cuts = [false, ...events.map((e) => e.kind === "alloc" || e.kind === "free")];
    const bounds = Array.from({ length: events.length + 1 }, (_, step) =>
      sceneBounds(conceptScene(events, step)),
    );
    const { views } = camera(bounds, cuts);
    const node = events.findIndex((e) => e.kind === "alloc" && e.data["buckets"] === undefined);
    const width = (step: number) => views[step]?.width ?? Number.NaN;
    expect(width(node + 1)).toBeGreaterThan(width(node));
  });

  it("moves a relinked key from its old bucket to its new one in the Picture view", () => {
    const at = (step: number, key: string) =>
      conceptScene(events, step).nodes?.find((n) => n.key === key)?.rect;
    // Node 6 holds 12: under old bucket 2 before its relink, under new bucket 1 after it.
    const before = at(32, "n6");
    const after = at(33, "n6");
    expect(before).toBeDefined();
    expect(after?.y).toBeGreaterThan(before?.y ?? Number.POSITIVE_INFINITY);
    expect(conceptScene(events, 33).regions?.map((r) => r.label.text)).toEqual([
      "old array: 5 buckets",
      "new array: 11 buckets",
    ]);
  });

  it("draws the object, the arrays and the list with the model's byte sizes", () => {
    const scene = memoryScene(events, events.length);
    expect(scene.regions?.map((r) => r.label.text)).toEqual([
      "stack: s, 56 B",
      "heap: nodes of 16 B",
      "block 8: 88 B",
    ]);
    const header = scene.nodes?.find((n) => n.key === "s");
    expect(header?.fields.map((f) => [f.name.text, f.value.text])).toEqual([
      ["_M_buckets", ""],
      ["_M_single_bucket", "⌀"],
      ["_M_bucket_count", "11"],
      ["_M_before_begin", ""],
      ["_M_element_count", "6"],
    ]);
    // The list in list order, left to right.
    const list = (scene.nodes ?? []).filter((n) => n.key !== "s");
    expect(
      [...list].sort((a, b) => a.rect.x - b.rect.x).map((n) => n.fields[0]?.value.text),
    ).toEqual(["42", "7", "12", "30", "19", "3"]);
  });

  it("aims a bucket at the node before its first key, or at _M_before_begin", () => {
    const scene = memoryScene(events, events.length);
    const tip = (key: string) => scene.pointers?.find((p) => p.key === key)?.to;
    const rect = (key: string) => scene.nodes?.find((n) => n.key === key)?.rect;
    const on = (
      p: { x: number; y: number } | undefined,
      r: { x: number; y: number; width: number; height: number } | undefined,
    ) =>
      p !== undefined &&
      r !== undefined &&
      p.x >= r.x - 0.01 &&
      p.x <= r.x + r.width + 0.01 &&
      p.y >= r.y - 0.01 &&
      p.y <= r.y + r.height + 0.01;
    // Bucket 8 (30, 19) points at node 6, which holds 12; bucket 9 (42) at the header's slot.
    expect(on(tip("t8-8.head"), rect("n6"))).toBe(true);
    const slot = scene.nodes?.find((n) => n.key === "s")?.fields[3]?.slot;
    expect(on(tip("t8-9.head"), slot)).toBe(true);
  });

  it("marks the header's fields only when the step writes them", () => {
    const roles = (step: number) =>
      memoryScene(events, step)
        .nodes?.find((n) => n.key === "s")
        ?.fields.map((f) => f.role);
    // Step 36 frees the old array: s switches to 11 buckets.
    expect(roles(36)).toEqual(["changed", "neutral", "changed", "neutral", "neutral"]);
    // Step 37 links 30 in the middle of the list: only the count changes.
    expect(roles(37)).toEqual(["neutral", "neutral", "neutral", "neutral", "changed"]);
  });
});

describe("hash set operations", () => {
  it("names the constructor and each statement, with the rehash inside insert(30)", () => {
    const ops = visual.operations(events);
    expect(ops.map((o) => o.name)).toEqual([
      "s(5)",
      "insert(42)",
      "insert(7)",
      "insert(19)",
      "insert(3)",
      "insert(12)",
      "insert(30)",
    ]);
    const rehash = events.findIndex((e) => e.kind === "rehash") + 1;
    const last = ops.at(-1);
    expect(rehash).toBeGreaterThanOrEqual(last?.first ?? Number.POSITIVE_INFINITY);
    expect(last?.last).toBe(events.length);
  });
});

describe("hash set tips", () => {
  const bytes = sizes(events);
  const total = (tip: Tip | undefined) => tip?.bytes?.reduce((sum, b) => sum + b.bytes, 0);

  it.each([
    ["Picture", conceptScene],
    ["Memory", memoryScene],
  ])(
    "gives every node and bucket in the %s view a strip as long as the model's size",
    (_, draw) => {
      for (let step = 0; step <= events.length; step++) {
        const scene = draw(events, step);
        for (const n of scene.nodes?.filter((n) => /^n\d+$/.test(n.key)) ?? []) {
          expect(total(n.tip)).toBe(bytes.node);
        }
        for (const c of scene.rows?.flatMap((r) => r.cells) ?? []) {
          expect(total(c.tip)).toBe(bytes.pointer);
        }
      }
    },
  );

  it("splits a node into its next pointer, its key and the padding after it", () => {
    expect(nodeTip(42, bytes).bytes).toEqual([
      { kind: "pointer", bytes: 8, label: "next" },
      { kind: "value", bytes: 4, label: "key" },
      { kind: "padding", bytes: 4, label: "padding" },
    ]);
    expect(bucketTip(2, true, bytes).detail).toBe("Empty: a null pointer");
  });
});

// s(5); three inserts into bucket 2; find(7); erase(42); contains(42).
describe("hash set lookups and erase", () => {
  const run = snapshot("find_erase.json");
  const from = (op: string) =>
    visual.operations(run).find((o) => o.name === op)?.first ?? Number.NaN;

  it("names each statement as the program writes it", () => {
    expect(visual.operations(run).map((o) => o.name)).toEqual([
      "s(5)",
      "insert(42)",
      "insert(7)",
      "insert(12)",
      "find(7)",
      "erase(42)",
      "contains(42)",
    ]);
  });

  it("walks the bucket, unlinks the key at its end and frees the node", () => {
    const captions = run.map((_, i) => caption(run, i)).slice(from("find(7)") - 1);
    expect(captions).toEqual([
      "s.find(7): hash 7 to pick its bucket, then look for it there.",
      "hash(7) = 7, and 7 % 5 = 2. Bucket 2 holds 12, 7 and 42, so compare.",
      "7 ≠ 12. The next node is still in this bucket, so compare again.",
      "7 == 7: 7 is in the set, so find returns an iterator to it.",
      "s.erase(42): look for 42, then unlink and free its node.",
      "hash(42) = 42, and 42 % 5 = 2. Bucket 2 holds 12, 7 and 42, so compare.",
      "42 ≠ 12. The next node is still in this bucket, so compare again.",
      "42 ≠ 7. The next node is still in this bucket, so compare again.",
      "42 == 42: 42 is in the set, so erase unlinks its node.",
      "Unlink 42: 7's next pointer now skips it and points to null, the end of the list.",
      "Free the node that held 42 (16 bytes). s holds 2 keys, and its 5 buckets stay: erase never shrinks the array.",
      "s.contains(42): look for 42 and say whether it is there.",
      "hash(42) = 42, and 42 % 5 = 2. Bucket 2 holds 12 and 7, so compare.",
      "42 ≠ 12. The next node is still in this bucket, so compare again.",
      "42 ≠ 7, and that was the last key in the bucket: 42 is not in the set, so contains returns false.",
    ]);
  });

  it("takes the node out of the list at the unlink and out of memory at the free", () => {
    const unlink = run.findIndex((e) => e.kind === "unlink") + 1;
    const unlinked = replay(run, unlink);
    expect(list(unlinked)).toEqual([12, 7]);
    expect(unlinked.size).toBe(3);
    expect(unlinked.nodes.get(2)).toMatchObject({ key: 42, next: null, bucket: undefined });
    const freed = replay(run, unlink + 1);
    expect(freed.nodes.has(2)).toBe(false);
    expect(freed.size).toBe(2);
    // The bucket still starts at the start of the list.
    expect(freed.tables[0]?.heads[2]).toBe(0);
    expect(counters(run, run.length)[2]).toEqual({ name: "heap in use", value: 72, unit: "B" });
  });

  it("marks the unlinked node and the node whose next pointer changed", () => {
    const unlink = run.findIndex((e) => e.kind === "unlink") + 1;
    const role = (key: string) => conceptScene(run, unlink).nodes?.find((n) => n.key === key)?.role;
    expect([role("n2"), role("n3"), role("n4")]).toEqual(["active", "changed", "neutral"]);
  });

  it("marks inserts' comparisons as collisions, a found key, and the erase", () => {
    const moments = run.flatMap((_, i) => {
      const name = visual.moment(run, i);
      return name === undefined ? [] : [[i + 1, name]];
    });
    expect(moments).toEqual([
      [9, "collision"],
      [14, "collision"],
      [15, "collision"],
      [21, "found"],
      [27, "erase"],
    ]);
  });

  it("rejects an unlink that does not follow the node before", () => {
    const at = run.findIndex((e) => e.kind === "unlink");
    const tampered = run.map(
      (e, i): TraceEvent => (i === at ? { ...e, data: { ...e.data, after: 0 } } : e),
    );
    expect(() => replay(tampered, at + 1)).toThrow(RangeError);
  });

  it("sums up a program that does more than insert", () => {
    const input = visual.presets.find((p) => p.label === "Find and erase")?.input ?? "";
    expect(visual.startCaption(input)).toBe(
      "Run insert(42), insert(7), insert(12), find(7), erase(42), contains(42) on std::unordered_set<int> s(5), made with a hint of 5 buckets.",
    );
    expect(visual.title("concept", input)).toBe(
      "Picture view of std::unordered_set<int> after running insert(42), insert(7), insert(12), find(7), erase(42), contains(42)",
    );
  });
});

describe("hash set rehash and reserve calls", () => {
  // Hand-made from the events calls.cpp emits: s(5) with no keys, then one statement. The
  // differential tests check the counts; 23 is the first prime in libstdc++'s list from 20.
  const constructed = snapshot("find_erase.json").slice(0, 2);
  const statement = (function_: string, argument: number): TraceEvent => ({
    kind: "call",
    file: "content/ds/hash-set/examples/calls.cpp",
    line: 1,
    data: { function: function_, object: "s", argument, statement: 0, from: 0, to: 0 },
  });

  it("says when the count a rehash needs is the one s has", () => {
    const same = [...constructed, statement("rehash", 5)];
    expect(caption(same, 2)).toBe(
      "s.rehash(5): ask for at least 5 buckets. s already has 5 buckets, the count that needs, so nothing changes.",
    );
  });

  it("explains the count reserve picks", () => {
    const grow: TraceEvent[] = [
      ...constructed,
      statement("reserve", 20),
      {
        kind: "rehash",
        file: "content/ds/hash-set/impl.hpp",
        line: 1,
        data: { buckets: 23, previous: 5 },
      },
    ];
    expect(caption(grow, 3)).toBe(
      "With max_load_factor 1, reserve(20) is rehash(20): s needs at least max(0 + 1, 20) = 20 buckets: rehash from 5 to 23, the first count in libstdc++'s prime list that is at least 20.",
    );
    expect(visual.moment(grow, 3)).toBe("grow");
  });
});
