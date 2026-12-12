import { readFileSync } from "node:fs";
import type { Trace, TraceEvent } from "@heapview/trace";
import { validate } from "@heapview/trace/validate";
import { describe, expect, it } from "vitest";
import {
  caption,
  charTip,
  conceptScene,
  glyph,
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

// "Hello, heap" grows to "Hello, heapview" (events 1 to 8), '!' moves it to block 1 (9 to 27),
// pop_back (28, 29), then shrink_to_fit copies it back inside and frees block 1 (30 to 48).
const events = snapshot("basic.json");
// reserve(20) moves to a 30-char block 1, s[0] = 'J', s[0], s[11], clear(), shrink_to_fit().
const reserved = snapshot("reserve.json");

const text = (run: readonly TraceEvent[], step: number) => {
  const s = replay(run, step);
  const b = s.blocks.find((b) => b.id === s.current);
  return String.fromCharCode(...((b?.cells ?? []).slice(0, s.size) as number[]));
};

const marks = (run: readonly TraceEvent[]) =>
  run.flatMap((_, i) => {
    const m = visual.moment(run, i);
    return m === undefined ? [] : [[i, m]];
  });

describe("string replay", () => {
  it("reads the model's sizes and start text from the trace", () => {
    expect(sizes(events)).toEqual({ object: 32, local: 15, text: "Hello, heap" });
  });

  it("starts inside s, with '\\0' after the chars and spare bytes after that", () => {
    expect(replay(events, 0)).toEqual(replay(events, 1));
    const s = replay(events, 1);
    expect(s).toMatchObject({ current: 0, size: 11 });
    expect(s.blocks.map((b) => b.id)).toEqual([0]);
    expect(s.blocks[0]?.cells.slice(10, 13)).toEqual([112, 0, undefined]);
    expect(s.blocks[0]?.cells).toHaveLength(16);
  });

  it("fills the local buffer, then moves the chars to block 1 and drops the buffer", () => {
    expect(text(events, 9)).toBe("Hello, heapview");
    expect(replay(events, 9).blocks[0]?.cells[15]).toBe(0);
    // Block 1 exists beside the buffer while the chars are copied.
    expect(replay(events, 26).blocks.map((b) => b.id)).toEqual([0, 1]);
    expect(replay(events, 27)).toMatchObject({ current: 1, size: 15 });
    expect(replay(events, 27).blocks.map((b) => b.id)).toEqual([1]);
    expect(text(events, 28)).toBe("Hello, heapview!");
    expect(replay(events, 28).blocks[0]?.cells).toHaveLength(31);
  });

  it("pops into '\\0', then shrink_to_fit brings the chars back inside s", () => {
    const popped = replay(events, 30);
    expect(popped.size).toBe(15);
    expect(popped.blocks[0]?.cells.slice(14, 17)).toEqual([119, 0, undefined]);
    const done = replay(events, events.length);
    expect(done).toMatchObject({ current: 0, size: 15 });
    expect(done.blocks.map((b) => b.id)).toEqual([0]);
    expect(text(events, events.length)).toBe("Hello, heapview");
  });

  it("clears to a lone '\\0'", () => {
    const cleared = replay(reserved, 24);
    expect(cleared.size).toBe(0);
    expect(cleared.blocks[0]?.cells.slice(0, 2)).toEqual([0, undefined]);
  });
});

describe("string captions", () => {
  it("tells the story of the default program in plain words", () => {
    expect(visual.startCaption(visual.defaultInput)).toBe(
      `Run push_back('v'), push_back('i'), push_back('e'), push_back('w'), push_back('!'), pop_back(), shrink_to_fit() on std::string s = "Hello, heap".`,
    );
    expect(caption(events, 0)).toBe(
      `s is constructed from "Hello, heap": 32 bytes on the stack. Its 11 chars and the '\\0' after them fit in the 16-byte buffer inside s, so nothing is allocated.`,
    );
    expect(caption(events, 1)).toBe("s.push_back('v'): add 'v' at the end.");
    expect(caption(events, 2)).toBe(
      "Room to spare inside s: write 'v' at index 11 and '\\0' after it. Size 12 of 15.",
    );
    expect(caption(events, 8)).toBe(
      "Room to spare inside s: write 'w' at index 14 and '\\0' after it. Size 15 of 15. The buffer is full: the next char will not fit.",
    );
    expect(caption(events, 10)).toBe(
      "A char at index 15 would not fit in the 15 chars inside s, so push_back allocates block 1 on the heap: capacity 30, plus 1 byte for '\\0', 31 bytes, twice the old 15.",
    );
    expect(caption(events, 11)).toBe("Copy 'H' from the buffer inside s to index 0 of block 1.");
    expect(caption(events, 17)).toBe("Copy ' ' from the buffer inside s to index 6 of block 1.");
    expect(caption(events, 26)).toBe(
      "_M_p now points at block 1, and the 16 bytes inside s hold the capacity, 30, instead of chars. Size 15.",
    );
    expect(caption(events, 27)).toBe(
      "Write '!' at index 15 of block 1 and '\\0' after it. Size 16, capacity 30.",
    );
    expect(caption(events, 29)).toBe(
      "Remove '!' at index 15: '\\0' takes its place, so the size drops to 15. The capacity stays 30.",
    );
    expect(caption(events, 30)).toBe("s.shrink_to_fit(): give back the spare capacity.");
    expect(caption(events, 46)).toBe("Copy the '\\0' back into the buffer inside s, at index 15.");
    expect(caption(events, 47)).toBe("Free block 1 (31 bytes). Pointers into it are now dangling.");
    expect(caption(events, 48)).toBe(
      "_M_p points back into s, at its own buffer: size 15, capacity 15, nothing on the heap.",
    );
  });

  it("explains reserve's rounding, reads, writes, the terminator and clear", () => {
    expect(caption(reserved, 2)).toBe(
      "Capacity 15 is less than 20, so reserve(20) allocates block 1 on the heap: capacity 30, plus 1 byte for '\\0', 31 bytes: _M_create rounds 20 up to twice the old capacity.",
    );
    expect(caption(reserved, 16)).toBe(
      "s[0] = 'J': write into char 0. [] does not check the index.",
    );
    expect(caption(reserved, 17)).toBe(
      "Char 0 is now 'J': one byte at the start of the chars plus 0.",
    );
    expect(caption(reserved, 19)).toBe("Char 0 holds 'J'. Nothing checked that 0 < 11.");
    expect(caption(reserved, 21)).toBe(
      "s[11] is the '\\0' after the last char. Reading it is allowed: it is how C functions such as strlen find the end.",
    );
    expect(caption(reserved, 23)).toBe(
      "clear() writes '\\0' at index 0 and sets the size to 0 in one step. The capacity stays 30: nothing is freed.",
    );
  });

  it("says why a call changes nothing", () => {
    const idle: TraceEvent[] = [
      ...events.slice(0, 1),
      { ...(events[30] as TraceEvent), data: { function: "shrink_to_fit", statement: 0 } },
      { ...(events[30] as TraceEvent), data: { function: "reserve", argument: 5, statement: 1 } },
    ];
    expect(caption(idle, 1)).toBe(
      "s.shrink_to_fit(): give back the spare capacity. s is inside the object already, so nothing changes.",
    );
    expect(caption(idle, 2)).toBe(
      "s.reserve(5): make room for 5 chars without changing the size. s already has capacity 15, so nothing changes.",
    );
  });
});

describe("string moments and operations", () => {
  it("marks the move to the heap and the move back inside", () => {
    expect(marks(events)).toEqual([
      [10, "to the heap"],
      [48, "back inside"],
    ]);
    expect(marks(reserved)).toEqual([
      [2, "to the heap"],
      [27, "back inside"],
    ]);
  });

  it("names each operation as written, chars in quotes", () => {
    expect(operations(events).map((o) => o.name)).toEqual([
      "s",
      "push_back('v')",
      "push_back('i')",
      "push_back('e')",
      "push_back('w')",
      "push_back('!')",
      "pop_back()",
      "shrink_to_fit()",
    ]);
  });
});

describe("string scenes", () => {
  it("draws '\\0' and a space so they are not mistaken for no char", () => {
    expect([0, 32, 104].map(glyph)).toEqual(["\\0", "␣", "h"]);
    expect(charTip(11, 0, 11).title).toBe("s[11]: '\\0', the terminator");
    expect(charTip(0, 72, 11)).toMatchObject({
      title: "s[0]: 'H'",
      detail: "1 byte, code 72, next to its neighbours",
    });
  });

  it("shows the chars inside s in the Picture view, then on the heap", () => {
    expect(conceptScene(events, 1).regions?.map((r) => r.label.text)).toEqual([
      "s: size 11, capacity 15, inside s",
    ]);
    expect(conceptScene(events, 12).regions?.map((r) => r.label.text)).toEqual([
      "s: size 15, capacity 15, inside s",
      "new block: capacity 30",
    ]);
    expect(conceptScene(events, 28).regions?.map((r) => r.label.text)).toEqual([
      "s: size 16, capacity 30, on the heap",
    ]);
    const row = conceptScene(events, 28).rows?.[0];
    expect(row?.cells.slice(15, 18).map((c) => c.value?.text ?? c.kind)).toEqual([
      "!",
      "\\0",
      "spare",
    ]);
  });

  it("points _M_p into s while the chars fit, and at the heap block after", () => {
    const inside = memoryScene(events, 1);
    expect(inside.nodes?.[0]?.fields.map((f) => `${f.name.text} ${f.value.text}`)).toEqual([
      "_M_p ",
      "_M_string_length 11",
      "_M_local_buf 16 B",
    ]);
    // The chars sit beside the union's field, and _M_p arrives at the first one.
    const buffer = inside.rows?.[0];
    const union = inside.nodes?.[0]?.fields[2]?.slot;
    expect(buffer?.bounds.y).toBe(union?.y);
    expect(inside.pointers?.[0]?.to).toEqual({ x: buffer?.bounds.x, y: (union?.y ?? 0) + 18 });
    expect(inside.regions?.map((r) => r.label.text)).toEqual([
      "stack: s, 32 B",
      "heap",
      "_M_local_buf: 16 B inside s",
    ]);

    const heap = memoryScene(events, 27);
    expect(heap.nodes?.[0]?.fields[2]?.name.text).toBe("_M_allocated_capacity");
    expect(heap.nodes?.[0]?.fields[2]?.value.text).toBe("30");
    expect(heap.rows).toHaveLength(1);
    expect(heap.regions?.map((r) => r.label.text)).toEqual([
      "stack: s, 32 B",
      "heap",
      "block 1: 31 B",
    ]);
    expect(heap.pointers?.[0]?.role).toBe("active");
    // The heap block lines up under the chars that moved into it.
    expect(heap.rows?.[0]?.bounds.x).toBe(buffer?.bounds.x);
    expect(heap.pointers?.[0]?.to.x).toBe(buffer?.bounds.x);
    // Nothing moves when the chars do: the stack and heap frames keep their size all run.
    expect(heap.regions?.slice(0, 2)).toEqual(inside.regions?.slice(0, 2));
  });

  it("colours the char and the '\\0' a push_back writes", () => {
    const cells = conceptScene(events, 3).rows?.[0]?.cells;
    expect(cells?.slice(11, 13).map((c) => c.role)).toEqual(["changed", "changed"]);
    expect(cells?.[10]?.role).toBe("neutral");
  });
});

describe("string visual", () => {
  it("offers presets that each show one case", () => {
    expect(visual.presets.map((p) => p.label)).toEqual([
      "Outgrow the buffer",
      "Exactly full",
      "Reserve first",
    ]);
    expect(visual.presets[2]?.input).toBe(
      "s.reserve(20);\ns[0] = 'J';\ns[0];\ns[11];\ns.clear();\ns.shrink_to_fit();",
    );
    expect(visual.declaration).toBe('std::string s = "Hello, heap";');
    expect(visual.title("memory", visual.presets[1]?.input ?? "")).toBe(
      `Memory view of std::string s = "Hello, heap" after pushing 'v', 'i', 'e', 'w'`,
    );
  });
});
