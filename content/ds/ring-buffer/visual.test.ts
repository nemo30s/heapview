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
  tail,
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

// push 3, 1, 4, 1, 5, 9; pop twice; push 2, 6, 5: the last push wraps to cell 0.
const events = snapshot("basic.json");
// push 1 to 8, pop, push 9 into the freed cell 0.
const full = snapshot("full.json");

describe("ring buffer replay", () => {
  it("reads the model's sizes from the trace", () => {
    expect(sizes(events)).toEqual({ capacity: 8, element: 4, object: 48 });
  });

  it("moves the head on at each pop and keeps the popped bytes", () => {
    const popped = replay(events, 17);
    expect(popped).toEqual({ capacity: 8, cells: [3, 1, 4, 1, 5, 9, 0, 0], head: 2, size: 4 });
    expect(tail(popped)).toBe(6);
  });

  it("ends with the tail wrapped past the last cell, over the first popped cell", () => {
    const end = replay(events, events.length);
    expect(end).toEqual({ capacity: 8, cells: [5, 1, 4, 1, 5, 9, 2, 6], head: 2, size: 7 });
    expect(tail(end)).toBe(1);
  });
});

describe("ring buffer captions", () => {
  it("describes every step of the snapshot in plain words", () => {
    expect(visual.startCaption(visual.defaultInput)).toBe(
      "Run push(3), push(1), push(4), push(1), push(5), push(9), pop(), pop(), push(2), push(6), push(5) on an empty ring buffer q of 8 ints.",
    );
    const push = (v: number) => `q.push(${v}): add ${v} after the newest element.`;
    const pop = "q.pop(): remove the oldest element.";
    const write = (v: number, cell: number, size: number) =>
      `Write ${v} at cell ${cell}, the tail (head ${cell - size} + count ${size}). The count becomes ${size + 1}.`;
    const removed = (v: number, cell: number, size: number) =>
      `Remove ${v}, the oldest, from cell ${cell}. The head moves on to cell ${cell + 1}, and the count drops to ${size}. The cell keeps its bytes until a push writes over them.`;
    expect(events.map((_, i) => caption(events, i))).toEqual([
      "q is constructed: 48 bytes on the stack, 8 cells of 4 bytes, then the head and the count, both 0. Nothing is allocated, now or later.",
      ...[3, 1, 4, 1, 5, 9].flatMap((v, i) => [push(v), write(v, i, i)]),
      pop,
      removed(3, 0, 5),
      pop,
      removed(1, 1, 4),
      push(2),
      write(2, 6, 4),
      push(6),
      write(6, 7, 5),
      push(5),
      "The tail passes the last cell, 7, and wraps to cell 0: head 2 + count 6 = 8, and 8 − 8 = 0. Write 5 there; nothing moves.",
    ]);
  });

  it("explains the wrap as head plus count minus the capacity", () => {
    expect(caption(events, 22)).toBe(
      "The tail passes the last cell, 7, and wraps to cell 0: head 2 + count 6 = 8, and 8 − 8 = 0. Write 5 there; nothing moves.",
    );
  });

  it("says when the buffer becomes full, and reuses a popped cell", () => {
    expect(caption(full, 16)).toMatch(/q is full\.$/);
    expect(caption(full, 18)).toBe(
      "Remove 1, the oldest, from cell 0. The head moves on to cell 1, and the count drops to 7. The cell keeps its bytes until a push writes over them.",
    );
    expect(caption(full, 20)).toMatch(/^The tail passes the last cell, 7, and wraps to cell 0/);
  });
});

describe("ring buffer moments", () => {
  it("marks the wrap and the moment the buffer fills", () => {
    const marks = (run: readonly TraceEvent[]) =>
      run.flatMap((_, i) => {
        const m = visual.moment(run, i);
        return m === undefined ? [] : [[i, m]];
      });
    expect(marks(events)).toEqual([[22, "wrap"]]);
    expect(marks(full)).toEqual([
      [16, "full"],
      [20, "wrap"],
    ]);
  });
});

describe("ring buffer scenes", () => {
  it("draws live cells with values and free ones dashed and empty in the Picture view", () => {
    const scene = conceptScene(events, events.length);
    const cells = scene.rows?.[0]?.cells ?? [];
    expect(cells.map((c) => c.value?.text ?? (c.kind === "spare" ? "_" : "?"))).toEqual([
      "5",
      "_",
      "4",
      "1",
      "5",
      "9",
      "2",
      "6",
    ]);
    expect(cells[0]?.role).toBe("changed");
    expect(scene.regions?.[0]?.label.text).toBe("q: size 7, capacity 8");
  });

  it("puts the head and tail carets under their cells, stacked when they meet", () => {
    const scene = conceptScene(events, events.length);
    const row = scene.rows?.[0];
    const at = (key: string) => scene.carets?.find((c) => c.key === key)?.head[0].x;
    expect(at("head")).toBe((row?.cells[2]?.rect.x ?? 0) + (row?.cells[2]?.rect.width ?? 0) / 2);
    expect(at("tail")).toBe((row?.cells[1]?.rect.x ?? 0) + (row?.cells[1]?.rect.width ?? 0) / 2);
    const empty = conceptScene(events, 1).carets ?? [];
    expect(empty[0]?.head[0].x).toBe(empty[1]?.head[0].x);
    expect(empty[0]?.head[0].y).not.toBe(empty[1]?.head[0].y);
  });

  it("shows the stale bytes of free cells, the head and the count in the Memory view", () => {
    const scene = memoryScene(events, 17);
    expect(scene.rows?.[0]?.cells.map((c) => c.value?.text)).toEqual([
      "3",
      "1",
      "4",
      "1",
      "5",
      "9",
      "0",
      "0",
    ]);
    expect(scene.rows?.[0]?.cells[0]?.kind).toBe("spare");
    expect(scene.nodes?.[0]?.fields.map((f) => [f.name.text, f.value.text])).toEqual([
      ["head_", "2"],
      ["count_", "4"],
    ]);
    expect(scene.regions?.map((r) => r.label.text)).toEqual(["stack: q, 48 B", "cells_: 32 B"]);
  });

  it("draws step 0 in both views without failing", () => {
    expect(conceptScene(events, 0).rows?.[0]?.cells).toHaveLength(8);
    expect(memoryScene(events, 0).nodes).toHaveLength(1);
  });
});

describe("ring buffer operations and tips", () => {
  it("names the constructor and each statement, covering every event", () => {
    const ops = operations(events);
    expect(ops.map((o) => o.name)).toEqual([
      "q",
      "push(3)",
      "push(1)",
      "push(4)",
      "push(1)",
      "push(5)",
      "push(9)",
      "pop()",
      "pop()",
      "push(2)",
      "push(6)",
      "push(5)",
    ]);
    expect(ops[0]?.first).toBe(1);
    expect(ops.at(-1)?.last).toBe(events.length);
  });

  it("names a cell by its place in the queue, or says it is free", () => {
    const end = replay(events, events.length);
    expect(cellTip(end, 2, 4).detail).toBe("4 bytes. The oldest element, next to pop");
    expect(cellTip(end, 1, 4)).toMatchObject({
      title: "Cell 1: free",
      detail: "4 bytes still holding 1, until a push writes over it",
    });
  });
});
