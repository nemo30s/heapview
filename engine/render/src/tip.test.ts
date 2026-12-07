import { describe, expect, it } from "vitest";
import { type Tip, tipLayout, tipText } from "./tip";

const node: Tip = {
  title: "Node holding 42",
  detail: "16 bytes on the heap",
  bytes: [
    { kind: "pointer", bytes: 8, label: "next" },
    { kind: "value", bytes: 4, label: "key" },
    { kind: "padding", bytes: 4, label: "padding" },
  ],
};
const area = { x: 0, y: 0, width: 600, height: 400 };

describe("tips", () => {
  it("says everything the tip shows in one sentence", () => {
    expect(tipText(node)).toBe(
      "Node holding 42. 16 bytes on the heap. next 8 B, key 4 B, padding 4 B",
    );
  });

  it("draws one strip segment per run, as wide as its bytes, with a tick between bytes", () => {
    const { segments, legend } = tipLayout(node, { x: 100, y: 40, width: 40, height: 40 }, area);
    expect(segments.map((s) => s.rect.width / 7)).toEqual([8, 4, 4]);
    expect(segments.map((s) => s.ticks.length)).toEqual([7, 3, 3]);
    expect(segments[1]?.rect.x).toBe((segments[0]?.rect.x ?? 0) + (segments[0]?.rect.width ?? 0));
    expect(legend?.text).toBe("next 8 B · key 4 B · padding 4 B");
  });

  it("sits below the shape, or above it when there is no room below", () => {
    const high = tipLayout(node, { x: 100, y: 40, width: 40, height: 40 }, area);
    expect(high.rect.y).toBeGreaterThan(80);
    const low = tipLayout(node, { x: 100, y: 340, width: 40, height: 40 }, area);
    expect(low.rect.y + low.rect.height).toBeLessThan(340);
  });

  it("stays inside the picture at its edges", () => {
    const left = tipLayout(node, { x: 0, y: 40, width: 20, height: 20 }, area);
    expect(left.rect.x).toBe(0);
    const right = tipLayout(node, { x: 590, y: 40, width: 10, height: 10 }, area);
    expect(right.rect.x + right.rect.width).toBe(600);
  });

  it("sits beside the shape in a picture too short for it above or below", () => {
    const short = { x: 0, y: 0, width: 600, height: 120 };
    const first = tipLayout(node, { x: 40, y: 40, width: 40, height: 40 }, short);
    expect(first.rect.x).toBeGreaterThanOrEqual(80);
    const last = tipLayout(node, { x: 520, y: 40, width: 40, height: 40 }, short);
    expect(last.rect.x + last.rect.width).toBeLessThanOrEqual(520);
    for (const { rect } of [first, last]) {
      expect(rect.y).toBeGreaterThanOrEqual(0);
      expect(rect.y + rect.height).toBeLessThanOrEqual(120);
    }
  });
});
