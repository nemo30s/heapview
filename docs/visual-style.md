# Visual style

How Heapview draws. The blueprint's _Visual language_ section says what each shape means; this page
says how the shared primitives in `engine/render` draw it, so every topic looks the same. If a picture
breaks one of these rules, it is a bug.

## Primitives

Pictures use the Paper style (ADR 0003): ink on warm paper, drawn as if by hand but laid out by code.
Every visual is built from five layout functions. Each takes data and returns positions; it never
touches the DOM, so the same input always gives the same picture and the layout is unit-tested.
`site/src/components/render/Figure.svelte` draws a whole `Scene` (regions, rows, nodes, pointers,
carets, margin notes, back to front) on a faint dot grid and positions nothing itself. The visual
vocabulary page, [`/tools/primitives/`](https://nemo30s.github.io/heapview/tools/primitives/), shows
every primitive, and its scenes are the screenshot tests.

| Shape                    | Function  | What it draws                                                                                                                                              |
| ------------------------ | --------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Contiguous memory        | `cellRow` | Square cells touching in one row, the index underneath, or above when arrows leave the cells downward. `spare` cells are dashed, `padding` cells hatched   |
| A heap allocation        | `node`    | A box with 7 px corners and a printed shadow, of named fields, one per row, or of bare slots when no field has a name. A null pointer field shows ⌀        |
| A pointer                | `pointer` | A pen arrow with an open head, from a field's slot to the middle of the facing edge of its target, never into its middle. Ends not lined up bend into an S |
| A variable or iterator   | `carets`  | A small labelled caret above the cell, or below its index. Carets on the same cell stack outward                                                           |
| Stack, heap or invariant | `region`  | `frame`: an outlined area with its label inside the top, or the bottom when arrows arrive from above. `shade`: a filled band behind the invariant's cells  |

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
- **Arrows arrive square.** A pointer's tip is the middle of the edge the straight line would cross.
  When the two ends are not lined up the line is a cubic curve that leaves and arrives square to
  that edge, so arrows never cross a box at an angle. A pointer that starts inside its target, or
  closer to the edge than its head is long, is a layout error.
- **Shadows repeat the state.** A node's shadow is offset 3 px down and right. A neutral node's
  shadow is the paper's line colour; any other role's is its outline at 40 %, so the shadow never
  adds a colour of its own. Scene bounds leave room for it.

## Colour roles

Colour means state, never decoration. A shape takes one of five roles in each step:

| Role      | Meaning                                  | Light fill | Dark fill | Outline |
| --------- | ---------------------------------------- | ---------- | --------- | ------- |
| `neutral` | Default                                  | `#fbf8f1`  | `#1d1914` | 1 px    |
| `active`  | Read or compared in this step            | `#e3e9f7`  | `#1c2747` | 2 px    |
| `changed` | Written in this step                     | `#f3ad7f`  | `#6a3921` | 2 px    |
| `done`    | Final: sorted, visited, settled          | `#b6d29d`  | `#2b4221` | 1 px    |
| `error`   | A broken invariant or a failed operation | `#f7d9d6`  | `#3d1414` | 3 px    |

The full swatches, with outline and text colours, are in `engine/render/src/roles.ts`, the only
place colours are defined. Components get them through `roleCss()`, which writes `light-dark()`
values so the picture follows the operating system theme.

The roles must work in greyscale and for colour-blind readers, so the tests check, in both themes:

- every pair of roles differs either in fill lightness (a WCAG contrast ratio of at least 1.5
  between the two fills) or in outline width;
- text on every fill meets WCAG AA contrast (4.5 : 1).

Red appears only in `error`. The interface around the visuals stays grey (blueprint, _Look and feel_).

## Text and sizes

- Text inside shapes is monospace. Values are the regular size; indices, names and caret labels are
  the small size.
- A margin note (`Scene.notes`) is a short aside in the reader's voice, such as "two allocations",
  set in the display face (Newsreader italic, 16 px) beside the shapes it explains. Use at most one
  or two per picture; the caption carries the explanation.
- Sizes live in `metrics` (`engine/render/src/geometry.ts`), in CSS pixels: a cell is 36 px square,
  values are 14 px and small labels 12 px.
- Names, indices, notes, region outlines, invariant shading and the dot grid use the paper greys in
  `ink`, never a role colour.
- Layout cannot measure text, so it assumes a monospace font that advances 0.6 em per character,
  close enough for the 6 px padding inside cells and slots to absorb, and 0.45 em for notes.

## Motion and camera

Nothing moves unless the data moved (blueprint, rule 3). `tween` in `engine/render/src/motion.ts`
computes the picture part of the way between two steps, and `Figure` draws it on every animation
frame:

- A node, cell or caret whose key is in both steps travels between its two places in 500 ms. It
  eases out, passes its new place by about 2 % and settles back.
- Nodes and cells travel on a slight arc, a fifth of the distance high and at most 32 px. The arc
  bows to the left of the direction of travel, so two shapes that swap pass on opposite sides.
  Carets slide level.
- Pointers stay attached to the shapes they join and are left out while their ends overlap.
- Shapes that appear or disappear do so at once; colour changes are never animated.

The camera (`camera` in `engine/render/src/camera.ts`) moves only when an allocation appears or is
freed. The steps between two `alloc` or `free` events form an epoch, and the view fits every step
of the epoch, so nothing shifts while the data in it changes. The picture keeps one size for the
whole run, the largest epoch at its set size; a smaller epoch is magnified to fill it, up to 1.5×,
centred across and held at the top. A change of epoch glides the view over the same 500 ms, easing
out without overshoot.

With `prefers-reduced-motion: reduce`, shapes and the camera jump straight to the new step.

## Adding a primitive

Add one only when a family of structures needs a shape the five above cannot express, such as the
tree and graph layouts the blueprint lists for later. A new primitive is a pure layout function with
unit tests, a thin component that draws it, and a scene on the primitives demo page with a
screenshot test.
