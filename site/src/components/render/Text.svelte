<script lang="ts">
import { ink, type Label, metrics, type Point } from "@heapview/render";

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
  font-size={label.size === "value" ? metrics.fontSize : metrics.smallFontSize}
  style:fill
>
  {label.text}
</text>
