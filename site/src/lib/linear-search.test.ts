import type { TraceEvent } from "@heapview/trace";
import { describe, expect, it } from "vitest";
import { caption, moment, parseValues, scene, startCaption } from "./linear-search";

const file = "engine/wasm/examples/linear_search.cpp";
const compare = (index: number, value: number, target: number): TraceEvent => ({
  kind: "compare",
  file,
  line: 41,
  data: { index, value, target, equal: value === target },
});
const ret = (index: number): TraceEvent => ({ kind: "return", file, line: 44, data: { index } });

const values = [4, 8, 15, 16];
const found = [compare(0, 4, 15), compare(1, 8, 15), compare(2, 15, 15), ret(2)];
const missing = [...values.map((v, i) => compare(i, v, 5)), ret(-1)];

describe("linear search captions", () => {
  it("parses values as the C++ does", () => {
    expect(parseValues(" 4, 8 15,,16 ")).toEqual(values);
  });

  it("says what each step did, in plain words", () => {
    expect(startCaption(values, 15)).toBe("Look for 15 in 4 values, from left to right.");
    expect(found.map((_, i) => caption(found, i))).toEqual([
      "values[0] = 4 is not 15, so move on.",
      "values[1] = 8 is not 15, so move on.",
      "values[2] = 15 equals the target.",
      "Return 2: found after 3 comparisons.",
    ]);
    expect(caption(missing, 4)).toBe("Return -1: not found after 4 comparisons, one per value.");
  });

  it("names the match and the return as moments", () => {
    expect(found.map((_, i) => moment(found, i))).toEqual([
      undefined,
      undefined,
      "found",
      "return",
    ]);
  });
});

describe("linear search scene", () => {
  const roles = (step: number, events = found) =>
    scene(values, events, step).rows?.[0]?.cells.map((c) => c.role);

  it("starts with every value untouched and no caret", () => {
    const s = scene(values, found, 0);
    expect(roles(0)).toEqual(["neutral", "neutral", "neutral", "neutral"]);
    expect(s.carets).toEqual([]);
    expect(s.regions).toEqual([]);
  });

  it("shades the values ruled out so far and puts i on the one just compared", () => {
    const s = scene(values, found, 2);
    expect(roles(2)).toEqual(["neutral", "active", "neutral", "neutral"]);
    expect(s.regions?.map((r) => r.label.text)).toEqual(["≠ 15"]);
    const [, second, third] = s.rows?.[0]?.cells.map((c) => c.rect) ?? [];
    const shade = s.regions?.[0]?.rect;
    if (shade === undefined || second === undefined || third === undefined)
      throw new Error("scene");
    expect(shade.x + shade.width).toBeGreaterThan(second.x + second.width);
    expect(shade.x + shade.width).toBeLessThan(third.x + third.width / 2);
    expect(s.carets?.[0]?.head[0].x).toBe(second.x + second.width / 2);
  });

  it("marks the match done on return, and shades everything when nothing matches", () => {
    expect(roles(4)).toEqual(["neutral", "neutral", "done", "neutral"]);
    expect(scene(values, found, 4).carets).toHaveLength(1);
    const none = scene(values, missing, 5);
    expect(none.carets).toEqual([]);
    expect(none.regions?.[0]?.label.text).toBe("≠ 5");
    expect(roles(5, missing)).toEqual(["neutral", "neutral", "neutral", "neutral"]);
  });
});
