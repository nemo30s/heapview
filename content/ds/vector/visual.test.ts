import { readFileSync } from "node:fs";
import { camera, sceneBounds } from "@heapview/render";
import type { Trace, TraceEvent } from "@heapview/trace";
import { validate } from "@heapview/trace/validate";
import { describe, expect, it } from "vitest";
import { caption, conceptScene, elementTip, memoryScene, replay, sizes, visual } from "./visual";

// The traces the C++ tests snapshot from the page's programs (tests/snapshots).
function snapshot(file: string): readonly TraceEvent[] {
  const trace: unknown = JSON.parse(
    readFileSync(new URL(`tests/snapshots/${file}`, import.meta.url), "utf8"),
  );
  if (!validate(trace)) throw new Error(`${file} does not match trace.schema.json`);
  return (trace as Trace).events;
}

// push_back of 3, 1, 4, 1, 5: a call event before each push's work.
const events = snapshot("basic.json");
const changesMemory = (e: TraceEvent) => e.kind === "alloc" || e.kind === "free";

describe("vector replay", () => {
  it("reads the model's sizes from the trace", () => {
    expect(sizes(events)).toEqual({ header: 24, element: 4 });
  });

  it("keeps the old block until it is freed, and the header on it until the link", () => {
    // Step 16: push_back(4) has allocated block 3, written 4 and moved 3 and 1, not yet freed.
    const mid = replay(events, 16);
    expect(mid.blocks.map((b) => [b.id, b.cells])).toEqual([
      [2, [3, 1]],
      [3, [3, 1, 4, undefined]],
    ]);
    expect(mid).toMatchObject({ current: 2, size: 2 });
    // Step 17 frees the old block: the header keeps its size until the link at step 18.
    expect(replay(events, 17)).toMatchObject({ size: 2 });
    expect(caption(events, 16)).toBe("Free block 2 (8 bytes). Pointers into it are now dangling.");
    expect(replay(events, 18)).toMatchObject({ current: 3, size: 3 });
  });

  it("ends with every value in one block of capacity 8", () => {
    const end = replay(events, events.length);
    expect(end.blocks).toEqual([
      { id: 4, capacity: 8, cells: [3, 1, 4, 1, 5, undefined, undefined, undefined] },
    ]);
    expect(end.size).toBe(5);
  });
});

describe("vector captions", () => {
  it("describes every step of the snapshot in plain words", () => {
    expect(visual.startCaption(visual.defaultInput)).toBe(
      "Push 3, 1, 4, 1, 5 onto an empty std::vector<int> v.",
    );
    expect(events.map((_, i) => caption(events, i))).toEqual([
      "v is constructed: 24 bytes on the stack, three null pointers, no heap block yet.",
      "v.push_back(3): add 3 at the end.",
      "push_back(3) allocates block 1 with capacity 1 (4 bytes).",
      "Construct 3 at index 0 of block 1 first, before the old elements move.",
      "v now points at block 1: size 1, capacity 1.",
      "v.push_back(1): add 1 at the end.",
      "v is full (size 1 = capacity 1), so push_back(1) allocates block 2 with capacity 2 (8 bytes): twice the size.",
      "Construct 1 at index 1 of block 2 first, before the old elements move.",
      "Move 3 from block 1 to index 0 of block 2.",
      "Free block 1 (4 bytes). Pointers into it are now dangling.",
      "v now points at block 2: size 2, capacity 2.",
      "v.push_back(4): add 4 at the end.",
      "v is full (size 2 = capacity 2), so push_back(4) allocates block 3 with capacity 4 (16 bytes): twice the size.",
      "Construct 4 at index 2 of block 3 first, before the old elements move.",
      "Move 3 from block 2 to index 0 of block 3.",
      "Move 1 from block 2 to index 1 of block 3.",
      "Free block 2 (8 bytes). Pointers into it are now dangling.",
      "v now points at block 3: size 3, capacity 4.",
      "v.push_back(1): add 1 at the end.",
      "Room to spare: write 1 at index 3. No allocation, no copy.",
      "v.push_back(5): add 5 at the end.",
      "v is full (size 4 = capacity 4), so push_back(5) allocates block 4 with capacity 8 (32 bytes): twice the size.",
      "Construct 5 at index 4 of block 4 first, before the old elements move.",
      "Move 3 from block 3 to index 0 of block 4.",
      "Move 1 from block 3 to index 1 of block 4.",
      "Move 4 from block 3 to index 2 of block 4.",
      "Move 1 from block 3 to index 3 of block 4.",
      "Free block 3 (16 bytes). Pointers into it are now dangling.",
      "v now points at block 4: size 5, capacity 8.",
    ]);
  });

  it("names the first allocation and each growth after it", () => {
    const moments = events.flatMap((_, i) => {
      const name = visual.moment(events, i);
      return name === undefined ? [] : [[i + 1, name]];
    });
    expect(moments).toEqual([
      [3, "allocate"],
      [7, "grow"],
      [13, "grow"],
      [22, "grow"],
    ]);
  });

  it("opens on the first preset", () => {
    expect(visual.presets[0]?.input).toBe(visual.defaultInput);
  });
});

describe("vector scenes", () => {
  const cells = (step: number) =>
    conceptScene(events, step).rows?.map((r) =>
      r.cells.map((c) => [c.key, c.kind, c.role, c.value?.text]),
    );

  it("draws a move as the source active and the copy changed, the rest of the new block spare", () => {
    expect(cells(15)).toEqual([
      [
        ["b2-0", "value", "active", "3"],
        ["b2-1", "value", "neutral", "1"],
      ],
      [
        ["b3-0", "value", "changed", "3"],
        ["b3-1", "spare", "neutral", undefined],
        ["b3-2", "value", "neutral", "4"],
        ["b3-3", "spare", "neutral", undefined],
      ],
    ]);
    expect(conceptScene(events, 15).regions?.map((r) => r.label.text)).toEqual([
      "v: size 2, capacity 2",
      "new block: capacity 4",
    ]);
  });

  it("keeps a block in its slot when the block beside it is freed", () => {
    const y = (step: number) => conceptScene(events, step).rows?.map((r) => r.bounds.y);
    const [, newBlockY] = y(16) ?? [];
    expect(y(17)).toEqual([newBlockY]);
  });

  it("shows the header's three pointers into the linked block, with sizes in bytes", () => {
    const linked = memoryScene(events, 18);
    expect(linked.regions?.map((r) => r.label.text)).toEqual([
      "stack: v, 24 B",
      "heap",
      "block 3: 16 B",
    ]);
    expect(linked.pointers?.map((p) => [p.key, p.role])).toEqual([
      ["start", "active"],
      ["finish", "active"],
      ["end", "active"],
    ]);
    const row = linked.rows?.[0];
    const width = row?.cells[0]?.rect.width ?? 0;
    const tips = linked.pointers?.map((p) => p.to.x - (row?.bounds.x ?? 0));
    expect(tips).toEqual([0, 3 * width, 4 * width]);
  });

  it("shows null pointers before the first block is linked", () => {
    const start = memoryScene(events, 1);
    expect(start.nodes?.[0]?.fields.map((f) => f.value.text)).toEqual(["⌀", "⌀", "⌀"]);
    expect(start.pointers).toEqual([]);
    expect(start.nodes?.[0]?.role).toBe("active");
  });

  it("zooms out when the new block appears and back in when the old one is freed", () => {
    const bounds = Array.from({ length: events.length + 1 }, (_, step) =>
      sceneBounds(conceptScene(events, step)),
    );
    const { views } = camera(bounds, [false, ...events.map(changesMemory)]);
    const width = (step: number) => views[step]?.width ?? Number.NaN;
    // The second allocation is the first reallocation; the free after it drops the old block.
    const allocs = events.flatMap((e, i) => (e.kind === "alloc" ? [i + 1] : []));
    const grow = allocs[1] ?? 0;
    const shrink = events.findIndex((e, i) => e.kind === "free" && i >= grow) + 1;
    expect(width(grow)).toBeGreaterThan(width(grow - 1));
    expect(width(shrink)).toBeLessThan(width(shrink - 1));
    for (let step = grow + 1; step < shrink; step += 1) expect(width(step)).toBe(width(grow));
  });

  it("draws step 0 in both views without failing", () => {
    expect(conceptScene(events, 0).regions?.[0]?.label.text).toBe("v: size 0, capacity 0");
    expect(memoryScene(events, 0).nodes).toHaveLength(1);
  });
});

describe("vector operations", () => {
  it("names the constructor and each statement, covering every event", () => {
    const ops = visual.operations(events);
    expect(ops.map((o) => o.name)).toEqual([
      "v",
      "push_back(3)",
      "push_back(1)",
      "push_back(4)",
      "push_back(1)",
      "push_back(5)",
    ]);
    expect(ops[0]?.first).toBe(1);
    expect(ops.at(-1)?.last).toBe(events.length);
    ops.slice(1).forEach((o, i) => {
      expect(o.first).toBe((ops[i]?.last ?? 0) + 1);
    });
  });
});

describe("vector tips", () => {
  it.each([
    ["Picture", conceptScene],
    ["Memory", memoryScene],
  ])("gives every element in the %s view its size from the model", (_, draw) => {
    const { element } = sizes(events);
    for (let step = 0; step <= events.length; step++) {
      const cells = draw(events, step).rows?.flatMap((r) => r.cells) ?? [];
      for (const c of cells.filter((c) => c.kind === "value")) {
        expect(c.tip?.bytes?.map((b) => b.bytes)).toEqual([element]);
      }
      expect(cells.filter((c) => c.kind === "spare").every((c) => c.tip === undefined)).toBe(true);
    }
  });

  it("names an element by its index and value", () => {
    expect(elementTip(2, 4, 4).title).toBe("Element 2: 4");
  });
});

// push_back 3, 1, 4; pop_back(); shrink_to_fit(); resize(5); clear().
describe("vector pop, shrink, resize and clear", () => {
  const run = snapshot("shrink_resize.json");
  const from = (op: string) =>
    visual.operations(run).find((o) => o.name === op)?.first ?? Number.NaN;

  it("names each statement as the program writes it", () => {
    expect(visual.operations(run).map((o) => o.name)).toEqual([
      "v",
      "push_back(3)",
      "push_back(1)",
      "push_back(4)",
      "pop_back()",
      "shrink_to_fit()",
      "resize(5)",
      "clear()",
    ]);
  });

  it("describes each step in plain words", () => {
    expect(run.map((_, i) => caption(run, i)).slice(from("pop_back()") - 1)).toEqual([
      "v.pop_back(): remove the last element.",
      "Remove 4 at index 2: the size drops to 2, and the capacity stays 4. Nothing is freed.",
      "v.shrink_to_fit(): give back the spare capacity. libstdc++ copies the elements into a block of exactly the size.",
      "shrink_to_fit() allocates block 4 with capacity 2 (8 bytes): exactly the size, 2.",
      "Move 3 from block 3 to index 0 of block 4.",
      "Move 1 from block 3 to index 1 of block 4.",
      "v now points at block 4: size 2, capacity 2.",
      "Free block 3 (16 bytes). Pointers into it are now dangling.",
      "v.resize(5): make the size 5, adding zeros at the end or removing elements from it.",
      "5 elements do not fit in capacity 2, so resize(5) allocates block 5 with capacity 5 (20 bytes): the size plus the larger of the size and the 3 added, 2 + 3.",
      "Write 0 at index 2 of block 5 first, before the old elements move.",
      "Write 0 at index 3 of block 5 first, before the old elements move.",
      "Write 0 at index 4 of block 5 first, before the old elements move.",
      "Move 3 from block 4 to index 0 of block 5.",
      "Move 1 from block 4 to index 1 of block 5.",
      "Free block 4 (8 bytes). Pointers into it are now dangling.",
      "v now points at block 5: size 5, capacity 5.",
      "v.clear(): remove every element and keep the block.",
      "clear() removes 5 elements in one step, since an int needs no destructor: the size drops to 0, and the capacity stays 5. Nothing is freed.",
    ]);
  });

  it("turns popped cells into spare capacity and moves only _M_finish", () => {
    const step = from("pop_back()") + 1;
    expect(replay(run, step)).toMatchObject({ current: 3, size: 2 });
    expect(conceptScene(run, step).rows?.[0]?.cells.map((c) => [c.kind, c.role])).toEqual([
      ["value", "neutral"],
      ["value", "neutral"],
      ["spare", "changed"],
      ["spare", "neutral"],
    ]);
    expect(memoryScene(run, step).pointers?.map((p) => [p.key, p.role])).toEqual([
      ["start", "neutral"],
      ["finish", "active"],
      ["end", "neutral"],
    ]);
    const cleared = replay(run, run.length);
    expect(cleared).toMatchObject({ current: 5, size: 0 });
    expect(cleared.blocks[0]?.cells).toEqual(Array(5).fill(undefined));
  });

  it("calls the block shrink_to_fit leaves behind the old block until it is freed", () => {
    const linked = run.findIndex((e, i) => e.kind === "link" && i >= from("shrink_to_fit()")) + 1;
    expect(conceptScene(run, linked).regions?.map((r) => r.label.text)).toEqual([
      "old block: capacity 4",
      "v: size 2, capacity 2",
    ]);
  });

  it("marks the first allocation, each growth and the shrink", () => {
    const moments = run.flatMap((_, i) => {
      const name = visual.moment(run, i);
      return name === undefined ? [] : [[i + 1, name]];
    });
    expect(moments).toEqual([
      [3, "allocate"],
      [7, "grow"],
      [13, "grow"],
      [22, "shrink"],
      [28, "grow"],
    ]);
  });

  // Hand-made from the events calls.cpp emits for one more statement at the end of a run.
  const statement = (function_: string, argument?: number): TraceEvent => ({
    kind: "call",
    file: "content/ds/vector/examples/calls.cpp",
    line: 1,
    data: {
      function: function_,
      object: "v",
      ...(argument === undefined ? {} : { argument }),
      statement: 0,
      from: 0,
      to: 0,
    },
  });

  it("leaves an emptied vector with no block after shrink_to_fit", () => {
    const shrunk: TraceEvent[] = [
      ...run,
      statement("shrink_to_fit"),
      {
        kind: "free",
        file: "content/ds/vector/impl.hpp",
        line: 1,
        data: { block: 5, capacity: 5, bytes: 20 },
      },
    ];
    expect(replay(shrunk, shrunk.length)).toEqual({ blocks: [], current: undefined, size: 0 });
    expect(caption(shrunk, shrunk.length - 1)).toBe(
      "Free block 5 (20 bytes). Pointers into it are now dangling. v has no block now: size 0, capacity 0.",
    );
    expect(conceptScene(shrunk, shrunk.length).regions?.[0]?.label.text).toBe(
      "v: size 0, capacity 0",
    );
  });

  it("says when a call has nothing to do", () => {
    const reserved = [...events, statement("reserve", 2)];
    expect(caption(reserved, reserved.length - 1)).toBe(
      "v.reserve(2): make room for 2 elements without changing the size. v already has capacity 8, so nothing changes.",
    );
  });

  it("sums up a program that does more than push", () => {
    const input = visual.presets.find((p) => p.label === "Shrink and resize")?.input ?? "";
    expect(visual.startCaption(input)).toBe(
      "Run push_back(3), push_back(1), push_back(4), pop_back(), shrink_to_fit(), resize(5), clear() on an empty std::vector<int> v.",
    );
  });
});
