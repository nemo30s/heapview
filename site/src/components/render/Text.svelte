<script lang="ts">
import { fontSize, ink, type Label, type Point } from "@heapview/render";

interface Props {
  label: Label;
  /** Subtracted from the label's position when it is drawn inside a translated group. */
  origin?: Point;
  fill?: string;
}

let { label, origin = { x: 0, y: 0 }, fill = ink.muted }: Props = $props();
</script>

<text
  x={label.at.x - origin.x}
  y={label.at.y - origin.y}
  text-anchor={label.anchor}
  dominant-baseline="central"
  font-size={fontSize(label.size)}
  class:note={label.size === "note"}
  style:fill
>
  {label.text}
</text>

<style>
  /* Margin notes speak in the display face, like a note pencilled beside a printed figure. */
  .note {
    font-family: var(--font-display, serif);
    font-style: italic;
  }
</style>
