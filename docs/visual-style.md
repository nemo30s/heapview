# Visual style

How Heapview draws. The blueprint's _Visual language_ section says what each shape means; this page
says how the shared primitives in `engine/render` draw it, so every topic looks the same. If a picture
breaks one of these rules, it is a bug.

## Primitives

Every visual is built from five layout functions. Each takes data and returns positions; it never
touches the DOM, so the same input always gives the same picture and the layout is unit-tested.
`site/src/components/render/Figure.svelte` draws a whole `Scene` (regions, rows, nodes, pointers,
carets, back to front) and positions nothing itself. The visual vocabulary page,
[`/tools/primitives/`](https://nemo30s.github.io/heapview/tools/primitives/), shows every primitive,
and its scenes are the screenshot tests.

| Shape                    | Function  | What it draws                                                                                                                                             |
| ------------------------ | --------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Contiguous memory        | `cellRow` | Square cells touching in one row, the index underneath, or above when arrows leave the cells downward. `spare` cells are dashed, `padding` cells hatched  |
| A heap allocation        | `node`    | A rounded box of named fields, one per row, or of bare slots when no field has a name. A null pointer field shows ⌀                                       |
| A pointer                | `pointer` | A straight arrow from a field's slot to the edge of its target, never into its middle                                                                     |
| A variable or iterator   | `carets`  | A small labelled caret above the cell, or below its index. Carets on the same cell stack outward                                                          |
| Stack, heap or invariant | `region`  | `frame`: an outlined area with its label inside the top, or the bottom when arrows arrive from above. `shade`: a filled band behind the invariant's cells |

Rules the layouts enforce:

- **Same element, same box.** Every shape carries a `key` naming the element it shows. Keys are
  unique within a row, and components key their SVG elements by it, so an element keeps its box from
  one step to the next and only moves when the data moved.
- **Touching means contiguous.** All cells in a row share one width, so they touch exactly. The width
  grows past a square only when a value would not fit, or to line up with shapes hanging under the
  cells, such as a hash table's chains.
- **Separate means separate.** Nodes never touch; keep at least `metrics.nodeGap` between them.
- **Labels sit next to what they name.** Indices under cells, field names inside nodes, caret names on
  the caret, region names on the region. There is no legend except the colour key.

## Colour roles

Colour means state, never decoration. A shape takes one of five roles in each step:

| Role      | Meaning                                  | Light fill | Dark fill | Outline |
| --------- | ---------------------------------------- | ---------- | --------- | ------- |
| `neutral` | Default                                  | `#ffffff`  | `#1c1c1c` | 1 px    |
| `active`  | Read or compared in this step            | `#cfe0fc`  | `#22406e` | 2 px    |
| `changed` | Written in this step                     | `#a85a0c`  | `#f0a54a` | 2 px    |
| `done`    | Final: sorted, visited, settled          | `#8cbf95`  | `#376b43` | 1 px    |
| `error`   | A broken invariant or a failed operation | `#fbd5d2`  | `#6e2420` | 3 px    |

The full swatches, with outline and text colours, are in `engine/render/src/roles.ts`, the only
place colours are defined. Components get them through `roleCss()`, which writes `light-dark()`
values so the picture follows the operating system theme.

The roles must work in greyscale and for colour-blind readers, so the tests check, in both themes:

- every pair of roles differs either in fill lightness (a WCAG contrast ratio of at least 1.5
  between the two fills) or in outline width;
- text on every fill meets WCAG AA contrast (4.5 : 1).

Red appears only in `error`. The interface around the visuals stays grey (blueprint, _Look and feel_).

## Text and sizes

- All text inside a figure is monospace. Values are the regular size; indices, names and caret
  labels are the small size.
- Sizes live in `metrics` (`engine/render/src/geometry.ts`), in CSS pixels: a cell is 36 px square,
  values are 14 px and small labels 12 px.
- Names, indices, region outlines and invariant shading use the interface greys in `ink`, never a
  role colour.
- Layout cannot measure text, so it assumes a monospace font that advances 0.6 em per character,
  close enough for the 6 px padding inside cells and slots to absorb.

## Motion

Nothing moves unless the data moved. When a shape keeps its key and changes position, it moves in
150 to 250 ms; with `prefers-reduced-motion: reduce` it jumps. Colour changes are never animated.

## Adding a primitive

Add one only when a family of structures needs a shape the five above cannot express, such as the
tree and graph layouts the blueprint lists for later. A new primitive is a pure layout function with
unit tests, a thin component that draws it, and a scene on the primitives demo page with a
screenshot test.
