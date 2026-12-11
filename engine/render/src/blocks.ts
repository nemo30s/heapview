import { type CellRowLayout, type CellSpec, cellRow } from "./cell-row";
import { metrics, type Point, type Rect } from "./geometry";
import { type RegionLayout, region } from "./region";

/**
 * The heap blocks of a growable contiguous structure, such as a vector's or a string's: two
 * places one above the other, with `gap` between them, where a header sits in a Memory view.
 * Blocks, numbered from 1, alternate between them, so a new block appears beside the old one and
 * stays where it is when the old one is freed: nothing moves unless data moved. With `facing`,
 * the lower block's label goes under its cells, so the edges that face the gap are clear for
 * arrows.
 */
export interface BlockSlots {
  readonly origin: Point;
  readonly gap: number;
  readonly facing?: boolean;
}

/** Height of a block's frame: its label, padding, the cells and their indices. */
export const blockFrameHeight =
  metrics.regionLabelHeight + 2 * metrics.regionPadding + metrics.cell + metrics.indexHeight;

/** The slot block `id` is drawn in: 0 above, 1 below. */
const slotOf = (id: number) => (id - 1) % 2;

const labelAt = (slots: BlockSlots, id: number) =>
  slots.facing === true && slotOf(id) === 1 ? "bottom" : "top";

/** Block `id`'s cells, in its slot. */
export function blockRow(slots: BlockSlots, id: number, cells: readonly CellSpec[]): CellRowLayout {
  const top = slots.origin.y + slotOf(id) * (blockFrameHeight + slots.gap);
  const label = labelAt(slots, id) === "top" ? metrics.regionLabelHeight : 0;
  return cellRow(cells, {
    x: slots.origin.x + metrics.regionPadding,
    y: top + label + metrics.regionPadding,
  });
}

/** The frame around block `id`'s row, keyed `block<id>`, its label on the side away from the gap. */
export function blockFrame(
  slots: BlockSlots,
  id: number,
  label: string,
  row: CellRowLayout,
): RegionLayout {
  return region(`block${id}`, label, [row.bounds], { labelAt: labelAt(slots, id) });
}

/**
 * Room for both slots at `capacity` cells, the run's largest, so a frame drawn around it never
 * changes size.
 */
export function blockRoom(slots: BlockSlots, capacity: number): Rect {
  return {
    ...slots.origin,
    width: 2 * metrics.regionPadding + capacity * metrics.cell,
    height: 2 * blockFrameHeight + slots.gap,
  };
}

/**
 * Where a pointer into block `id` lands: the boundary before `index`, on the edge of its row that
 * faces the gap between the slots.
 */
export function blockEdge(row: CellRowLayout, id: number, index: number): Rect {
  const width = row.cells[0]?.rect.width ?? metrics.cell;
  const y = slotOf(id) === 0 ? row.bounds.y + metrics.cell : row.bounds.y;
  return { x: row.bounds.x + index * width, y, width: 0, height: 0 };
}
