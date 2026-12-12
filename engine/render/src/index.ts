/**
 * The visual vocabulary as pure layout functions: data in, positions out. Svelte components
 * only draw these layouts, so every picture is decided here and tested without a DOM.
 */
export {
  type BlockSlots,
  blockEdge,
  blockFrame,
  blockFrameHeight,
  blockRoom,
  blockRow,
} from "./blocks";
export { type Camera, camera, maxZoom } from "./camera";
export { type CaretLayout, type CaretSpec, carets } from "./caret";
export {
  type CellBox,
  type CellKind,
  type CellRowLayout,
  type CellRowOptions,
  type CellSpec,
  cellRow,
} from "./cell-row";
export {
  center,
  edgePoint,
  fontSize,
  inset,
  type Label,
  metrics,
  type Point,
  type Rect,
  textWidth,
  union,
  viewBox,
} from "./geometry";
export { ease, glide, motion, settle, tween } from "./motion";
export {
  type FieldBox,
  type FieldSpec,
  type FieldValue,
  type NodeLayout,
  node,
  nullLabel,
} from "./node";
export { type PointerLayout, pointer, pointerPath } from "./pointer";
export { type RegionLayout, type RegionVariant, region } from "./region";
export {
  ink,
  palette,
  type Role,
  type RoleStyle,
  roleCss,
  roles,
  type Swatch,
  shadowCss,
} from "./roles";
export { focus, labelBox, type Scene, sceneBounds } from "./scene";
export {
  type ByteKind,
  type ByteSegment,
  type ByteSpan,
  type Tip,
  type TipLayout,
  tipLayout,
  tipText,
} from "./tip";
