import { readFileSync } from "node:fs";
import type { Trace, TraceEvent } from "@heapview/trace";
import { validate } from "@heapview/trace/validate";
import { describe, expect, it } from "vitest";
import {
  caption,
  cellTip,
  conceptScene,
  memoryScene,
  operations,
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

// a[0] = 3, a[1] = 1, a[2] = 4, a[7] = 9; read a[2]; a.at(7) checks, then reads; fill(5).
const events = snapshot("basic.json");
// fill(1), a[3] = 8, then front(), back() and at(3).
const ends = snapshot("ends.json");

const marks = (run: readonly TraceEvent[]) =>
  run.flatMap((_, i) => {
    const m = visual.moment(run, i);
    return m === undefined ? [] : [[i, m]];
  });

describe("array replay", () => {
  it("reads the model's sizes from the trace", () => {
    expect(sizes(events)).toEqual({ size: 8, element: 4, object: 32 });
  });

  it("starts every cell at 0 and changes only the cells written", () => {
    expect(replay(events, 0)).toEqual([0, 0, 0, 0, 0, 0, 0, 0]);
    expect(replay(events, 14)).toEqual([3, 1, 4, 0, 0, 0, 0, 9]);
    expect(replay(events, events.length)).toEqual([5, 5, 5, 5, 5, 5, 5, 5]);
  });
});

describe("array captions", () => {
  it("describes every step of the default program in plain words", () => {
    expect(visual.startCaption(visual.defaultInput)).toBe(
      "Run a[0] = 3, a[1] = 1, a[2] = 4, a[7] = 9, a[2], a.at(7), a.fill(5) on a std::array of 8 ints, all 0.",
    );
    const assign = (i: number, v: number) =>
      `a[${i}] = ${v}: write into cell ${i}. [] does not check the index.`;
    const holds = (i: number, v: number) =>
      `Cell ${i} now holds ${v}. It sits at a + ${i} × 4 = byte ${i * 4}: one multiply and one add find any cell, so this takes the same time for every index.`;
    expect(events.map((_, i) => caption(events, i))).toEqual([
      "a is constructed: 8 ints of 4 bytes, 32 bytes in one piece on the stack, each set to 0 by the {}. Nothing is allocated, and the size never changes.",
      ...[3, 1, 4].flatMap((v, i) => [assign(i, v), holds(i, v)]),
      assign(7, 9),
      holds(7, 9),
      "a[2]: read cell 2. [] does not check the index.",
      "Cell 2 holds 4. Nothing checked that 2 < 8: past the end, [] would read bytes that are not a's.",
      "a.at(7): read cell 7, but check the index first.",
      "The bounds check: 7 < 8, so cell 7 is part of a. Past the end, at would throw std::out_of_range instead of reading.",
      "The check passed, so read cell 7: it holds 9.",
      "a.fill(5): write 5 into every cell, first to last.",
      ...[0, 1, 2, 3, 4, 5, 6].map((i) => `Write 5 into cell ${i}.`),
      "Write 5 into cell 7, the last of 8: every cell now holds 5.",
    ]);
  });

  it("names the ends, and explains a failed check", () => {
    expect(caption(ends, 12)).toBe("a.front(): read the first cell, a[0].");
    expect(caption(ends, 13)).toBe("The first cell, 0, holds 1.");
    expect(caption(ends, 14)).toBe("a.back(): read the last cell, a[7].");
    expect(caption(ends, 15)).toBe(
      "The last cell, 7, holds 1: the size is 8, so the last index is 7.",
    );
    const failed: TraceEvent = {
      kind: "compare",
      file: "content/ds/array/impl.hpp",
      line: 1,
      data: { index: 8, size: 8, in_range: false },
    };
    expect(caption([...ends.slice(0, 17), failed], 17)).toBe(
      "The bounds check fails: 8 is not less than 8, so at throws std::out_of_range and reads nothing.",
    );
  });
});

describe("array moments", () => {
  it("marks the bounds check and the start of a fill", () => {
    expect(marks(events)).toEqual([
      [12, "check"],
      [15, "fill"],
    ]);
    expect(marks(ends)).toEqual([
      [2, "fill"],
      [17, "check"],
    ]);
  });
});

describe("array scenes", () => {
  it("draws one row of eight cells, the one written in the changed colour", () => {
    const scene = conceptScene(events, 9);
    const cells = scene.rows?.[0]?.cells ?? [];
    expect(cells.map((c) => c.value?.text)).toEqual(["3", "1", "4", "0", "0", "0", "0", "9"]);
    expect(cells.map((c) => c.role)).toEqual([...Array(7).fill("neutral"), "changed"]);
    expect(scene.regions?.[0]?.label.text).toBe("a: 8 ints, a size that never changes");
  });

  it("puts a caret named by the expression under the cell it touches", () => {
    const row = conceptScene(events, 13).rows?.[0];
    const caret = conceptScene(events, 13).carets?.[0];
    expect(caret?.key).toBe("access");
    expect(caret?.role).toBe("active");
    expect(caret?.head[0].x).toBe(
      (row?.cells[7]?.rect.x ?? 0) + (row?.cells[7]?.rect.width ?? 0) / 2,
    );
    expect(conceptScene(events, 16).carets?.[0]?.role).toBe("changed");
    expect(conceptScene(events, 1).carets).toEqual([]);
  });

  it("puts all 32 bytes on the stack and nothing on the heap in the Memory view", () => {
    const scene = memoryScene(events, events.length);
    expect(scene.regions?.map((r) => r.label.text)).toEqual([
      "stack: a, 32 B, all of it elements",
      "heap: nothing allocated",
    ]);
    expect(scene.rows?.[0]?.cells).toHaveLength(8);
  });

  it("draws step 0 in both views without failing", () => {
    expect(conceptScene(events, 0).rows?.[0]?.cells).toHaveLength(8);
    expect(memoryScene(events, 0).regions).toHaveLength(2);
  });
});

describe("array operations and tips", () => {
  it("names the constructor and each statement, covering every event", () => {
    const ops = operations(events);
    expect(ops.map((o) => o.name)).toEqual([
      "a",
      "[0] = 3",
      "[1] = 1",
      "[2] = 4",
      "[7] = 9",
      "[2]",
      "at(7)",
      "fill(5)",
    ]);
    expect(ops[0]?.first).toBe(1);
    expect(ops.at(-1)?.last).toBe(events.length);
  });

  it("gives a cell's value, and in the Memory view where its bytes sit", () => {
    const cells = replay(events, 14);
    expect(cellTip(cells, 7, 4, false)).toMatchObject({
      title: "a[7]: 9",
      detail: "4 bytes, inside a itself",
    });
    expect(cellTip(cells, 2, 4, true).detail).toBe("Bytes 8 to 11 of a, at a + 2 × 4");
  });
});
