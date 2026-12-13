import { readFileSync } from "node:fs";
import type { Trace, TraceEvent } from "@heapview/trace";
import { validate } from "@heapview/trace/validate";
import { describe, expect, it } from "vitest";
import {
  caption,
  charTip,
  conceptScene,
  dangles,
  memoryScene,
  operations,
  replay,
  sizes,
  viewText,
  visual,
} from "./visual";

// The trace the C++ tests snapshot from the page's default program (tests/snapshots).
function snapshot(file: string): readonly TraceEvent[] {
  const trace: unknown = JSON.parse(
    readFileSync(new URL(`tests/snapshots/${file}`, import.meta.url), "utf8"),
  );
  if (!validate(trace)) throw new Error(`${file} does not match trace.schema.json`);
  return (trace as Trace).events;
}

// s is constructed (0) in block 1 (1), sv over it (2); remove_prefix(7) (3, 4), remove_suffix(1)
// (5, 6), sv[0] (7, 8), s[7] = 'H' (9, 10), sv[0] (11, 12), then push_back('?') allocates block 2
// (13, 14), copies 16 chars (15 to 30), frees block 1 (31), links (32) and pushes (33).
const events = snapshot("basic.json");

const marks = (run: readonly TraceEvent[]) =>
  run.flatMap((_, i) => {
    const m = visual.moment(run, i);
    return m === undefined ? [] : [[i, m]];
  });

describe("string_view replay", () => {
  it("reads the objects' sizes and the start text from the trace", () => {
    expect(sizes(events)).toEqual({ string: 32, view: 16, text: "Hello, heapview!" });
  });

  it("starts with the chars in block 1 and sv over all of them", () => {
    expect(replay(events, 0)).toEqual(replay(events, 3));
    const s = replay(events, 0);
    expect(s).toMatchObject({ current: 1, size: 16, view: { block: 1, start: 0, size: 16 } });
    expect(s.blocks.map((b) => b.cells.length)).toEqual([17]);
    expect(viewText(s)).toBe("Hello, heapview!");
  });

  it("narrows the window without touching the chars", () => {
    expect(replay(events, 5).view).toEqual({ block: 1, start: 7, size: 9 });
    expect(viewText(replay(events, 7))).toBe("heapview");
    expect(replay(events, 7).blocks).toEqual(replay(events, 0).blocks);
    expect(viewText(replay(events, 11))).toBe("Heapview");
  });

  it("keeps the freed block while sv points into it", () => {
    expect(dangles(replay(events, 31))).toBe(false);
    const after = replay(events, 32);
    expect(dangles(after)).toBe(true);
    expect(after.blocks.map((b) => [b.id, b.freed])).toEqual([
      [1, true],
      [2, false],
    ]);
    const done = replay(events, events.length);
    expect(done).toMatchObject({ current: 2, size: 17, view: { block: 1, start: 7, size: 8 } });
  });
});

describe("string_view captions", () => {
  it("tells the story of the default program in plain words", () => {
    expect(visual.startCaption(visual.defaultInput)).toBe(
      "Run sv.remove_prefix(7), sv.remove_suffix(1), sv[0], s[7] = 'H', sv[0], s.push_back('?') on std::string_view sv = s.",
    );
    expect(caption(events, 0)).toBe(
      `s is constructed from "Hello, heapview!": 16 chars, one more than the 15 that fit inside the 32-byte object.`,
    );
    expect(caption(events, 1)).toBe(
      "So s allocates block 1: capacity 16, plus 1 byte for '\\0', 17 bytes, and copies the chars there.",
    );
    expect(caption(events, 2)).toBe(
      "sv = s copies no char. sv is 16 bytes on the stack: a length, 16, and a pointer to the first char of s, in block 1.",
    );
    expect(caption(events, 3)).toBe("sv.remove_prefix(7): move the start of sv 7 chars forward.");
    expect(caption(events, 4)).toBe(
      `_M_str moves 7 chars forward and _M_len drops to 9: sv is now "heapview!". Nothing is copied.`,
    );
    expect(caption(events, 6)).toBe(
      `_M_len drops to 8: sv is now "heapview". The pointer stays, and nothing is copied.`,
    );
    expect(caption(events, 8)).toBe(
      "sv[0] reads 'h' at index 7 of block 1: the same byte as s[7], not a copy.",
    );
    expect(caption(events, 9)).toBe("s[7] = 'H': write into char 7 of s.");
    expect(caption(events, 10)).toBe(
      "Char 7 of s is now 'H'. sv covers it as sv[0], so sv sees the change: it holds no copy.",
    );
    expect(caption(events, 14)).toBe(
      "s is full (size 16 = capacity 16), so push_back allocates block 2: capacity 32, plus 1 byte for '\\0', 33 bytes, twice the old 16.",
    );
    expect(caption(events, 15)).toBe("Copy 'H' from block 1 to index 0 of block 2.");
    expect(caption(events, 31)).toBe(
      "Free block 1 (17 bytes). sv still points into it: sv dangles. Reading sv[0] now would read freed memory, which is undefined behaviour.",
    );
    expect(caption(events, 32)).toBe(
      "_M_p now points at block 2: size 16, capacity 32. sv was not told: it still points into block 1.",
    );
    expect(caption(events, 33)).toBe(
      "Write '?' at index 16 of block 2 and '\\0' after it. Size 17, capacity 32.",
    );
  });
});

describe("string_view moments and operations", () => {
  it("marks the write sv sees and the free that leaves it dangling", () => {
    expect(marks(events)).toEqual([
      [10, "no copy"],
      [31, "dangles"],
    ]);
  });

  it("names each operation with its object", () => {
    expect(operations(events).map((o) => o.name)).toEqual([
      "s",
      "sv",
      "sv.remove_prefix(7)",
      "sv.remove_suffix(1)",
      "sv[0]",
      "s[7] = 'H'",
      "sv[0]",
      "s.push_back('?')",
    ]);
  });
});

describe("string_view scenes", () => {
  it("says which chars of s sv covers", () => {
    const state = replay(events, 7);
    expect(charTip(7, 104, state, 1)).toMatchObject({
      title: "s[7]: 'h', also sv[0]",
      detail: "1 byte that s owns; sv reads the same byte, not a copy",
    });
    expect(charTip(15, 33, state, 1).title).toBe("s[15]: '!'");
    expect(charTip(16, 0, state, 1).title).toBe("s[16]: '\\0', the terminator");
  });

  it("outlines the chars sv covers in the Picture view", () => {
    const start = conceptScene(events, 0);
    expect(start.regions?.map((r) => r.label.text)).toEqual([
      "s: size 16, capacity 16 · sv: 16 chars",
      "sv",
    ]);
    const narrowed = conceptScene(events, 7);
    const row = narrowed.rows?.[0];
    const [block, window] = narrowed.regions ?? [];
    expect(window?.variant).toBe("frame");
    expect(window?.rect.x).toBe((row?.cells[7]?.rect.x ?? 0) - 3);
    expect(window?.rect.width).toBe(8 * 36 + 6);
    // The block's frame holds sv's label, and puts its own underneath.
    expect(block?.rect.y).toBeLessThan(window?.rect.y ?? 0);
    expect(block?.label.at.y).toBeGreaterThan(row?.bounds.y ?? 0);
  });

  it("draws the freed block in red while sv still points into it", () => {
    const after = conceptScene(events, events.length);
    expect(after.regions?.map((r) => r.label.text)).toEqual([
      "block 1, freed: sv still points into it",
      "sv",
      "s: size 17, capacity 32",
    ]);
    expect(new Set(after.rows?.[0]?.cells.map((c) => c.role))).toEqual(new Set(["error"]));
  });

  it("points _M_p and _M_str into the heap, _M_str in red once it dangles", () => {
    const start = memoryScene(events, 5);
    expect(start.nodes?.map((n) => n.fields.map((f) => `${f.name.text} ${f.value.text}`))).toEqual([
      ["_M_p ", "_M_string_length 16", "_M_allocated_capacity 16"],
      ["_M_len 9", "_M_str "],
    ]);
    expect(start.regions?.map((r) => r.label.text)).toEqual([
      "stack: s, 32 B · sv, 16 B",
      "heap",
      "block 1: 17 B",
    ]);
    const row = start.rows?.[0];
    expect(start.pointers?.map((p) => [p.key, p.role])).toEqual([
      ["data", "neutral"],
      ["str", "active"],
    ]);
    // _M_str arrives at the boundary before index 7, where sv starts.
    expect(start.pointers?.[1]?.to.x).toBe((row?.bounds.x ?? 0) + 7 * 36);

    const after = memoryScene(events, events.length);
    expect(after.regions?.map((r) => r.label.text)).toEqual([
      "stack: s, 32 B · sv, 16 B",
      "heap",
      "block 1: freed",
      "block 2: 33 B",
    ]);
    expect(after.pointers?.map((p) => [p.key, p.role])).toEqual([
      ["data", "neutral"],
      ["str", "error"],
    ]);
    // Nothing moves when the chars do: the stack and heap frames keep their size all run.
    expect(after.regions?.slice(0, 2)).toEqual(start.regions?.slice(0, 2));
  });
});

describe("string_view visual", () => {
  it("offers presets that each show one case", () => {
    expect(visual.presets.map((p) => p.label)).toEqual([
      "Narrow, then dangle",
      "Read a dangling view",
      "No '\\0' at the end",
    ]);
    expect(visual.presets[1]?.input).toBe("sv.remove_prefix(7);\ns.push_back('?');\nsv[0];");
    expect(visual.declaration).toBe(
      'std::string s = "Hello, heapview!";\nstd::string_view sv = s;',
    );
    expect(visual.title("memory", visual.presets[2]?.input ?? "")).toBe(
      `Memory view of std::string_view sv over std::string s = "Hello, heapview!" after running sv.remove_suffix(1), sv[14], sv[15]`,
    );
  });
});
