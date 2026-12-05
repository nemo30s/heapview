import { describe, expect, it } from "vitest";
import { camera, maxZoom } from "./camera";
import { carets } from "./caret";
import { cellRow } from "./cell-row";
import { center, type Rect } from "./geometry";
import { ease, glide, motion, settle, tween } from "./motion";
import { node } from "./node";
import { pointer } from "./pointer";
import type { Scene } from "./scene";

const at = (x: number, y: number, size = 40): Rect => ({ x, y, width: size, height: size });

describe("easing", () => {
  it("starts at 0 and ends at 1", () => {
    for (const f of [settle, ease]) {
      expect(f(0)).toBeCloseTo(0);
      expect(f(1)).toBe(1);
    }
  });

  it("overshoots a little before it settles", () => {
    const samples = Array.from({ length: 101 }, (_, i) => settle(i / 100));
    const peak = Math.max(...samples);
    expect(peak).toBeGreaterThan(1);
    expect(peak).toBeLessThan(1.03);
    expect(ease(0.9)).toBeLessThan(1);
  });

  it("glides the camera without passing its goal", () => {
    const a = at(0, 0, 100);
    const b = at(100, 50, 200);
    expect(glide(a, b, 0)).toEqual(a);
    expect(glide(a, b, 1)).toEqual(b);
    const mid = glide(a, b, 0.5);
    expect(mid.x).toBeGreaterThan(0);
    expect(mid.x).toBeLessThan(100);
  });
});

describe("tween", () => {
  const scene = (x: number, y: number): Scene => ({
    nodes: [node("n", [{ name: "", value: "7" }], { x, y })],
  });

  it("is the end scene at the end", () => {
    const end = scene(200, 0);
    expect(tween(scene(0, 0), end, 1)).toBe(end);
  });

  it("carries a node along an arc that bows to the left of its travel", () => {
    const path = Array.from({ length: 9 }, (_, i) =>
      tween(scene(0, 0), scene(200, 0), (i + 1) / 10),
    ).map((s) => s.nodes?.[0]?.rect ?? at(NaN, NaN));
    // Moving right, left is up: every point on the way is above the line, by at most maxLift.
    for (const r of path.slice(0, -1)) {
      expect(r.y).toBeLessThan(0);
      expect(r.y).toBeGreaterThanOrEqual(-motion.maxLift);
    }
    expect(path[0]?.x).toBeGreaterThan(0);
  });

  it("passes the end a little and comes back to it, level", () => {
    const late = tween(scene(0, 0), scene(200, 0), 0.9).nodes?.[0]?.rect;
    expect(late?.x).toBeGreaterThan(200);
    expect(late?.y).toBeCloseTo(0);
  });

  it("sends two shapes that swap past each other on opposite sides", () => {
    const row = (...keys: string[]): Scene => ({ rows: [cellRow(keys.map((key) => ({ key })))] });
    const [b, a] = tween(row("a", "b"), row("b", "a"), 0.5).rows?.[0]?.cells ?? [];
    // a moves right and bows up; b moves left and bows down.
    expect(a?.rect.y).toBeLessThan(0);
    expect(b?.rect.y).toBeGreaterThan(0);
  });

  it("moves a node's fields and labels with its box", () => {
    const mid = tween(scene(0, 0), scene(200, 0), 0.5).nodes?.[0];
    const end = scene(200, 0).nodes?.[0];
    const dx = (mid?.rect.x ?? 0) - (end?.rect.x ?? 0);
    expect((mid?.fields[0]?.slot.x ?? 0) - (end?.fields[0]?.slot.x ?? 0)).toBeCloseTo(dx);
    expect((mid?.fields[0]?.value.at.x ?? 0) - (end?.fields[0]?.value.at.x ?? 0)).toBeCloseTo(dx);
  });

  it("leaves shapes that did not move, or are new, where the end scene puts them", () => {
    const end: Scene = { ...scene(0, 0), rows: [cellRow([{ key: "c" }], { y: 100 })] };
    const mid = tween(scene(0, 0), end, 0.5);
    expect(mid.nodes).toEqual(end.nodes);
    expect(mid.rows).toEqual(end.rows);
  });

  it("slides a caret level, without an arc", () => {
    const row = cellRow([{ key: "a" }, { key: "b" }]);
    const caret = (i: number) =>
      carets([{ key: "i", label: "i", target: row.cells[i]?.rect ?? at(0, 0) }]);
    const mid = tween({ carets: caret(0) }, { carets: caret(1) }, 0.5).carets?.[0];
    const [from, to] = [caret(0)[0], caret(1)[0]];
    expect(mid?.head[0].y).toBe(to?.head[0].y);
    expect(mid?.head[0].x).toBeGreaterThan(from?.head[0].x ?? 0);
    expect(mid?.label.at.y).toBe(to?.label.at.y);
  });

  it("keeps a pointer attached to the node it points at", () => {
    const linked = (x: number): Scene => {
      const target = node("n", [{ name: "", value: "7" }], { x, y: 200 });
      return {
        nodes: [target],
        pointers: [pointer("p", { x: 20, y: 20 }, target.rect)],
      };
    };
    const mid = tween(linked(0), linked(300), 0.5);
    const box = mid.nodes?.[0]?.rect ?? at(0, 0);
    expect(box.x).toBeGreaterThan(0);
    expect(mid.pointers).toEqual([pointer("p", { x: 20, y: 20 }, box)]);
  });
});

describe("camera", () => {
  it("stays still within an epoch and fits every step of it", () => {
    const bounds = [at(0, 0, 100), at(0, 0, 120), at(0, 0, 300), at(0, 0, 200)];
    const { frame, views } = camera(bounds, [false, false, true, false]);
    expect(frame).toEqual({ width: 300, height: 300 });
    expect(views[0]).toEqual(views[1]);
    expect(views[2]).toEqual(views[3]);
    expect(views[2]).toEqual(at(0, 0, 300));
  });

  it("magnifies a small epoch to fill the frame, up to the limit, centred across", () => {
    const { frame, views } = camera([at(0, 10, 100), at(0, 0, 300)], [false, true]);
    const small = views[0];
    expect(small?.width).toBeCloseTo(frame.width / maxZoom);
    expect(center(small ?? at(0, 0)).x).toBe(50);
    expect(small?.y).toBe(10);
  });

  it("does not move when an epoch only grows downward", () => {
    const tall = { x: 0, y: 0, width: 300, height: 400 };
    const { views } = camera([at(0, 0, 300), tall], [false, true]);
    expect(views[1]?.x).toBe(views[0]?.x);
    expect(views[1]?.y).toBe(views[0]?.y);
  });

  it("keeps the frame's proportions in every view", () => {
    const wide = { x: 0, y: 0, width: 400, height: 100 };
    const tall = { x: 0, y: 0, width: 100, height: 300 };
    const { frame, views } = camera([wide, tall], [false, true]);
    for (const v of views) expect(v.width / v.height).toBeCloseTo(frame.width / frame.height);
  });

  it("needs a step", () => {
    expect(() => camera([], [])).toThrow(RangeError);
  });
});
