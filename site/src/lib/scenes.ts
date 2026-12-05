import {
  type CellBox,
  type CellSpec,
  carets,
  cellRow,
  center,
  metrics,
  node,
  pointer,
  type Rect,
  region,
  roles,
  type Scene,
  union,
} from "@heapview/render";

/** One picture on the primitives demo page, also a screenshot test. */
export interface DemoScene {
  readonly id: string;
  readonly title: string;
  readonly caption: string;
  readonly scene: Scene;
}

function cell(cells: readonly CellBox[], i: number): CellBox {
  const c = cells[i];
  if (c === undefined) throw new RangeError(`no cell ${i}`);
  return c;
}

/** A cell and the index line under it, so a shade reaches past the index. */
function column(c: CellBox): Rect {
  return { ...c.rect, height: c.rect.height + metrics.indexHeight };
}

function contiguous(): Scene {
  const values: CellSpec[] = [3, 1, 4, 1, 5].map((v, i) => ({
    key: `v${i}`,
    value: String(v),
    ...(i === 2 ? { role: "active" as const } : {}),
  }));
  const spare: CellSpec[] = [5, 6, 7].map((i) => ({ key: `v${i}`, kind: "spare" }));
  const row = cellRow([...values, ...spare]);
  return {
    rows: [row],
    carets: carets([
      { key: "begin", label: "begin", target: cell(row.cells, 0).rect },
      { key: "it", label: "it", target: cell(row.cells, 2).rect, role: "active" },
      { key: "end", label: "end", target: cell(row.cells, 5).rect },
    ]),
  };
}

function colourRoles(): Scene {
  return { rows: [cellRow(roles.map((role, i) => ({ key: role, value: String(i + 1), role })))] };
}

function heap(): Scene {
  const frame = node("frame", [{ name: "head", value: { to: "n1" } }]);
  const heapX = frame.rect.width + 2 * metrics.regionPadding + 48;
  const n1 = node(
    "n1",
    [
      { name: "value", value: "42" },
      { name: "next", value: { to: "n2" } },
    ],
    { x: heapX },
  );
  const n2 = node(
    "n2",
    [
      { name: "value", value: "7", role: "changed" },
      { name: "next", value: { to: null } },
    ],
    { x: heapX + n1.rect.width + 56, role: "active" },
  );
  const [head] = frame.fields;
  const [, next] = n1.fields;
  if (head === undefined || next === undefined) throw new RangeError("missing pointer field");
  const heapRegion = region("heap", "heap", [n1.rect, n2.rect]);
  const below = heapRegion.rect.y + heapRegion.rect.height + metrics.noteFontSize;
  return {
    regions: [region("stack", "stack", [frame.rect]), heapRegion],
    nodes: [frame, n1, n2],
    pointers: [
      pointer("head", center(head.slot), n1.rect),
      pointer("n1.next", center(next.slot), n2.rect, "active"),
    ],
    notes: [
      {
        text: "two allocations",
        at: { x: heapRegion.rect.x, y: below },
        anchor: "start",
        size: "note",
      },
    ],
  };
}

function invariant(): Scene {
  const row = cellRow(
    [1, 3, 4, 2, 5].map((v, i) => ({
      key: `v${i}`,
      value: String(v),
      ...(i === 3 ? { role: "active" as const } : {}),
    })),
  );
  const sorted = [0, 1, 2].map((i) => column(cell(row.cells, i)));
  return {
    regions: [region("sorted", "sorted", [union(sorted)], { variant: "shade" })],
    rows: [row],
    carets: carets([
      { key: "i", label: "i", target: cell(row.cells, 3).rect, role: "active" },
      { key: "j", label: "j", target: cell(row.cells, 3).rect },
    ]),
  };
}

function padding(): Scene {
  return {
    rows: [
      cellRow(
        [
          { key: "c", value: "'a'" },
          { key: "p1", kind: "padding" },
          { key: "p2", kind: "padding" },
          { key: "p3", kind: "padding" },
          { key: "n", value: "7" },
        ],
        { indices: false },
      ),
    ],
  };
}

/** The visual vocabulary, one scene per idea, each small enough to read in five seconds. */
export const scenes: readonly DemoScene[] = [
  {
    id: "contiguous",
    title: "Contiguous memory with spare capacity and three iterators",
    caption:
      "Cells that touch are one block of memory, with the index under each. Dashed cells are spare capacity. Carets are variables: end points one past the last element.",
    scene: contiguous(),
  },
  {
    id: "roles",
    title: "The five colour roles",
    caption:
      "Colour is state, nothing else. Left to right: untouched, touched this step, written this step, final, error. Lightness and outline differ too, so the roles read in greyscale.",
    scene: colourRoles(),
  },
  {
    id: "heap",
    title: "A stack variable pointing at two linked heap nodes",
    caption:
      "Separate rounded boxes are separate allocations, each with a printed shadow. Arrows are pointers: they end on the edge of their target and bend when the ends do not line up; ⌀ is null. Italic notes explain the picture in words.",
    scene: heap(),
  },
  {
    id: "invariant",
    title: "Insertion sort with the sorted prefix shaded",
    caption:
      "Shading marks where the invariant holds, here the sorted prefix. Carets on the same cell stack.",
    scene: invariant(),
  },
  {
    id: "padding",
    title: "A value, padding bytes, then another value",
    caption: "Hatched cells are padding: bytes that belong to the object but hold no value.",
    scene: padding(),
  },
];
