import { describe, expect, it } from "vitest";
import { blockEdge, blockFrame, blockFrameHeight, blockRoom, blockRow } from "./blocks";
import { carets } from "./caret";
import { cellRow } from "./cell-row";
import { edgePoint, inset, metrics, textWidth, union, viewBox } from "./geometry";
import { node, nullLabel } from "./node";
import { pointer, pointerPath } from "./pointer";
import { region } from "./region";
import { focus, labelBox, sceneBounds } from "./scene";

const square = { x: 100, y: 100, width: 40, height: 20 };

describe("geometry", () => {
  it("unions and insets rectangles", () => {
    const u = union([square, { x: 0, y: 150, width: 10, height: 10 }]);
    expect(u).toEqual({ x: 0, y: 100, width: 140, height: 60 });
    expect(inset(u, -5)).toEqual({ x: -5, y: 95, width: 150, height: 70 });
    expect(() => union([])).toThrow(RangeError);
    expect(viewBox([square], 4)).toBe("96 96 48 28");
  });

  it("finds where a line from the centre leaves a rectangle", () => {
    expect(edgePoint(square, { x: 300, y: 110 })).toEqual({ x: 140, y: 110 });
    expect(edgePoint(square, { x: 120, y: 0 })).toEqual({ x: 120, y: 100 });
    expect(edgePoint(square, { x: 160, y: 130 })).toEqual({ x: 140, y: 120 });
  });
});

describe("cellRow", () => {
  const row = cellRow(
    [
      { key: "a", value: "3" },
      { key: "b", value: "1", role: "active" },
      { key: "pad", kind: "padding" },
      { key: "s", kind: "spare" },
    ],
    { x: 10, y: 20 },
  );

  it("draws contiguous memory as square cells that touch", () => {
    const rects = row.cells.map((c) => c.rect);
    for (const [i, r] of rects.entries()) {
      expect(r).toEqual({
        x: 10 + i * metrics.cell,
        y: 20,
        width: metrics.cell,
        height: metrics.cell,
      });
    }
    expect(row.bounds).toEqual({
      x: 10,
      y: 20,
      width: 4 * metrics.cell,
      height: metrics.cell + metrics.indexHeight,
    });
  });

  it("numbers value and spare cells but not padding", () => {
    expect(row.cells.map((c) => c.index?.text)).toEqual(["0", "1", undefined, "2"]);
    expect(row.cells.map((c) => c.kind)).toEqual(["value", "value", "padding", "spare"]);
    expect(row.cells.map((c) => c.role)).toEqual(["neutral", "active", "neutral", "neutral"]);
  });

  it("widens every cell equally when one value would not fit", () => {
    const wide = cellRow(
      [
        { key: "a", value: "1" },
        { key: "b", value: "123456789" },
      ],
      { indices: false },
    );
    const [a, b] = wide.cells;
    expect(a?.rect.width).toBeGreaterThan(metrics.cell);
    expect(a?.rect.width).toBe(b?.rect.width);
    expect(b?.rect.x).toBe(a?.rect.width);
    expect(wide.bounds.height).toBe(metrics.cell);
  });

  it("can put the indices above, leaving the edge under the cells clear for arrows", () => {
    const above = cellRow(
      [
        { key: "a", value: "1" },
        { key: "b", kind: "spare" },
      ],
      { y: 10, indexAt: "above" },
    );
    const [a] = above.cells;
    expect(a?.rect.y).toBe(10 + metrics.indexHeight);
    expect(a?.index?.at.y).toBeLessThan(a?.rect.y ?? 0);
    expect(a?.value?.at.y).toBe((a?.rect.y ?? 0) + metrics.cell / 2);
    expect(above.bounds).toEqual(cellRow([{ key: "a" }, { key: "b" }], { y: 10 }).bounds);
  });

  it("widens every cell to a given width, never below the square", () => {
    expect(cellRow([{ key: "a" }], { width: 60 }).cells[0]?.rect.width).toBe(60);
    expect(cellRow([{ key: "a" }], { width: 10 }).cells[0]?.rect.width).toBe(metrics.cell);
  });

  it("is deterministic and rejects duplicate keys", () => {
    const spec = [{ key: "x", value: "7" }];
    expect(cellRow(spec)).toEqual(cellRow(spec));
    expect(() => cellRow([{ key: "x" }, { key: "x" }])).toThrow(RangeError);
  });
});

describe("node", () => {
  const n = node(
    "n1",
    [
      { name: "next", value: { to: null } },
      { name: "value", value: "42", role: "changed" },
      { name: "prev", value: { to: "n0" } },
    ],
    { x: 5, y: 5, role: "active" },
  );

  it("stacks fields with slots inside the box", () => {
    expect(n.fields.map((f) => f.slot.y)).toEqual(
      [0, 1, 2].map((i) => 5 + metrics.textPadding + i * metrics.cell),
    );
    for (const f of n.fields) {
      expect(union([n.rect, f.slot])).toEqual(n.rect);
    }
    expect(n.role).toBe("active");
    expect(n.fields[1]?.role).toBe("changed");
  });

  it("drops the name column when no field has a name", () => {
    const bare = node("k", [{ name: "", value: "42" }], { x: 5 });
    expect(bare.fields[0]?.slot.x).toBe(5 + metrics.textPadding);
    expect(bare.rect.width).toBe(2 * metrics.textPadding + metrics.cell);
  });

  it("shows null as ⌀ and keeps a pointer's target", () => {
    expect(n.fields.map((f) => f.value.text)).toEqual([nullLabel, "42", ""]);
    expect(n.fields.map((f) => f.to)).toEqual([undefined, undefined, "n0"]);
  });
});

describe("pointer", () => {
  it("runs straight to the middle of the facing edge when the ends line up", () => {
    const p = pointer("p", { x: 0, y: 110 }, square, "active");
    expect(p.to).toEqual({ x: 100, y: 110 });
    expect(p.bend).toBeUndefined();
    expect(pointerPath(p)).toBe("M0 110L100 110");
    expect(p.role).toBe("active");
  });

  it("draws an open head whose wings trail behind the tip", () => {
    const [left, tip, right] = pointer("p", { x: 0, y: 110 }, square).head;
    expect(tip).toEqual({ x: 100, y: 110 });
    expect(left).toEqual({ x: 100 - metrics.arrowLength, y: 110 + metrics.arrowHalfWidth });
    expect(right).toEqual({ x: 100 - metrics.arrowLength, y: 110 - metrics.arrowHalfWidth });
  });

  it("bends into an S, square to both ends, when they do not line up", () => {
    const p = pointer("p", { x: 20, y: 0 }, square);
    // The straight line would cross the top edge, so the arrow arrives from above at its middle.
    expect(p.to).toEqual({ x: 120, y: 100 });
    expect(p.bend).toEqual([
      { x: 20, y: 50 },
      { x: 120, y: 50 },
    ]);
    expect(pointerPath(p)).toBe("M20 0C20 50 120 50 120 100");
    const [left, , right] = p.head;
    expect(left.y).toBe(100 - metrics.arrowLength);
    expect(right.y).toBe(left.y);
    expect(left.x + right.x).toBe(2 * 120);
  });

  it("bends sideways when it arrives at a side edge", () => {
    const p = pointer("p", { x: 0, y: 90 }, square);
    expect(p.to).toEqual({ x: 100, y: 110 });
    expect(p.bend).toEqual([
      { x: 50, y: 90 },
      { x: 50, y: 110 },
    ]);
  });

  it("rejects a pointer that starts inside or right at its target", () => {
    expect(() => pointer("p", { x: 120, y: 110 }, square)).toThrow(RangeError);
    expect(() => pointer("p", { x: 96, y: 110 }, square)).toThrow(RangeError);
  });
});

describe("carets", () => {
  const [cellA, cellB] = cellRow([{ key: "a" }, { key: "b" }]).cells.map((c) => c.rect);
  if (cellA === undefined || cellB === undefined) throw new Error("row has two cells");

  it("points at a cell from above or below its index", () => {
    const [up, down] = carets([
      { key: "i", label: "i", target: cellA },
      { key: "j", label: "j", target: cellA, side: "below" },
    ]);
    expect(up?.head[0]).toEqual({ x: cellA.x + cellA.width / 2, y: -2 });
    expect(up?.label.at.y).toBeLessThan(up?.head[1].y ?? 0);
    expect(down?.head[0].y).toBe(metrics.cell + metrics.indexHeight + 2);
    expect(down?.label.at.y).toBeGreaterThan(down?.head[1].y ?? 0);
  });

  it("stacks carets that share a cell and side", () => {
    const [i, j, k] = carets([
      { key: "i", label: "i", target: cellA },
      { key: "j", label: "j", target: cellA },
      { key: "k", label: "k", target: cellB },
    ]);
    expect((i?.head[0].y ?? 0) - (j?.head[0].y ?? 0)).toBe(metrics.caretStep);
    expect(k?.head[0].y).toBe(i?.head[0].y);
  });
});

describe("region", () => {
  it("frames its contents with the label inside the top", () => {
    const r = region("heap", "heap", [square]);
    expect(union([r.rect, inset(square, -metrics.regionPadding)])).toEqual(r.rect);
    expect(r.label.at.y).toBeLessThan(square.y);
    expect(r.label.at.y).toBeGreaterThan(r.rect.y);
  });

  it("can put the label inside the bottom instead, leaving the top edge clear", () => {
    const r = region("block", "block", [square], { labelAt: "bottom" });
    expect(r.rect.y).toBe(square.y - metrics.regionPadding);
    expect(r.rect.height).toBe(region("block", "block", [square]).rect.height);
    expect(r.label.at.y).toBeGreaterThan(square.y + square.height);
    expect(r.label.at.y).toBeLessThan(r.rect.y + r.rect.height);
  });

  it("grows a frame to the right to fit a label longer than its contents", () => {
    const cell = { x: 10, y: 20, width: metrics.cell, height: metrics.cell };
    const r = region("v", "v: size 2, capacity 2", [cell]);
    const label = labelBox(r.label);
    expect(r.rect.x).toBe(cell.x - metrics.regionPadding);
    expect(label.x).toBeGreaterThan(r.rect.x);
    expect(label.x + label.width).toBeLessThan(r.rect.x + r.rect.width);
    expect(region("v", "v", [cell]).rect.width).toBe(cell.width + 2 * metrics.regionPadding);
  });

  it("shades an invariant with the label underneath", () => {
    const r = region("sorted", "sorted", [square], { variant: "shade" });
    expect(r.rect).toEqual(inset(square, -metrics.shadePadding));
    expect(r.label.at.y).toBeGreaterThan(r.rect.y + r.rect.height);
  });
});

describe("focus", () => {
  it("boxes the cells and nodes a step touched or changed", () => {
    const row = cellRow([
      { key: "a", value: "1" },
      { key: "b", value: "2", role: "active" },
    ]);
    const n = node("n", [{ name: "", value: "7" }], { x: 200, y: 80, role: "changed" });
    expect(focus({ rows: [row], nodes: [n] })).toEqual(
      union([row.cells[1]?.rect ?? n.rect, n.rect]),
    );
  });

  it("is empty when the step touched nothing", () => {
    expect(focus({ rows: [cellRow([{ key: "a", value: "1" }])] })).toBeUndefined();
  });
});

describe("sceneBounds", () => {
  it("covers only the origin when nothing is drawn", () => {
    expect(sceneBounds({})).toEqual({ x: 0, y: 0, width: 0, height: 0 });
  });

  it("covers shapes and the labels around them", () => {
    const row = cellRow([{ key: "a", value: "1" }]);
    const [cell] = row.cells;
    if (cell === undefined) throw new Error("row has one cell");
    const [caret] = carets([{ key: "it", label: "iterator", target: cell.rect }]);
    if (caret === undefined) throw new Error("one caret");
    const box = sceneBounds({ rows: [row], carets: [caret] });
    expect(box.x).toBeLessThan(0);
    expect(box.y).toBe(labelBox(caret.label).y);
    expect(box.y + box.height).toBe(row.bounds.height);
  });

  it("leaves room for a node's printed shadow", () => {
    const n = node("n", [{ name: "", value: "7" }]);
    const box = sceneBounds({ nodes: [n] });
    expect(box.width).toBe(n.rect.width + metrics.shadowOffset);
    expect(box.height).toBe(n.rect.height + metrics.shadowOffset);
  });

  it("covers margin notes, sized as the display face", () => {
    const note = { text: "5 buckets", at: { x: 0, y: 0 }, anchor: "start", size: "note" } as const;
    const box = sceneBounds({ notes: [note] });
    expect(box.width).toBe(textWidth("5 buckets", "note"));
    expect(box.height).toBe(metrics.noteFontSize);
  });

  it("measures labels from their anchor", () => {
    const at = { x: 100, y: 50 };
    const width = textWidth("abcd", "small");
    expect(labelBox({ text: "abcd", at, anchor: "start", size: "small" }).x).toBe(100);
    expect(labelBox({ text: "abcd", at, anchor: "middle", size: "small" }).x).toBe(100 - width / 2);
    expect(labelBox({ text: "abcd", at, anchor: "end", size: "small" })).toEqual({
      x: 100 - width,
      y: 50 - metrics.smallFontSize / 2,
      width,
      height: metrics.smallFontSize,
    });
  });
});

describe("blocks", () => {
  const slots = { origin: { x: 100, y: 0 }, gap: 40, facing: true };
  const cells = (n: number) => Array.from({ length: n }, (_, i) => ({ key: `c${i}`, value: "1" }));

  it("alternates blocks between two slots, so a new block appears beside the old one", () => {
    const first = blockRow(slots, 1, cells(2));
    const second = blockRow(slots, 2, cells(4));
    const third = blockRow(slots, 3, cells(8));
    expect(first.bounds.x).toBe(100 + metrics.regionPadding);
    expect(first.bounds.y).toBe(metrics.regionLabelHeight + metrics.regionPadding);
    // Facing the gap, the lower block's label goes under it, so its cells start higher up.
    expect(second.bounds.y).toBe(blockFrameHeight + 40 + metrics.regionPadding);
    expect(third.bounds.y).toBe(first.bounds.y);
  });

  it("labels the lower frame underneath only when the slots face a header", () => {
    const row = blockRow(slots, 2, cells(2));
    const bottom = row.bounds.y + row.bounds.height;
    expect(blockFrame(slots, 2, "block 2", row).label.at.y).toBeGreaterThan(bottom);
    expect(blockFrame({ ...slots, facing: false }, 2, "block 2", row).label.at.y).toBeLessThan(
      row.bounds.y,
    );
    expect(blockFrame(slots, 1, "block 1", blockRow(slots, 1, cells(2))).key).toBe("block1");
  });

  it("keeps room for both slots at the largest capacity", () => {
    expect(blockRoom(slots, 8)).toEqual({
      x: 100,
      y: 0,
      width: 2 * metrics.regionPadding + 8 * metrics.cell,
      height: 2 * blockFrameHeight + 40,
    });
  });

  it("lands pointers on the edge of a row that faces the gap", () => {
    const upper = blockRow(slots, 1, cells(4));
    const lower = blockRow(slots, 2, cells(4));
    expect(blockEdge(upper, 1, 2)).toEqual({
      x: upper.bounds.x + 2 * metrics.cell,
      y: upper.bounds.y + metrics.cell,
      width: 0,
      height: 0,
    });
    expect(blockEdge(lower, 2, 0)).toMatchObject({ x: lower.bounds.x, y: lower.bounds.y });
  });
});
