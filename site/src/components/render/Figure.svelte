<script lang="ts">
import {
  center,
  ink,
  metrics,
  pointerPath,
  roleCss,
  type Scene,
  sceneBounds,
  shadowCss,
  viewBox,
} from "@heapview/render";
import Text from "./Text.svelte";

interface Props {
  scene: Scene;
  /** What the picture shows, read by screen readers. */
  title: string;
}

let { scene, title }: Props = $props();
const id = $props.id();
const bounds = $derived(sceneBounds(scene));
const margin = 4;
</script>

<!--
  Draws a scene the layout functions in @heapview/render already placed; nothing is positioned
  here. Shapes are keyed, so an element that moves between steps keeps its box and slides.
-->
<svg
  role="img"
  aria-labelledby="{id}-title"
  viewBox={viewBox([bounds], margin)}
  width={bounds.width + 2 * margin}
  height={bounds.height + 2 * margin}
  style:background="radial-gradient(circle, {ink.grid} 1.1px, transparent 1.4px) 0 0 / 24px 24px"
>
  <title id="{id}-title">{title}</title>
  <defs>
    <pattern id="{id}-hatch" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
      <line x1="0" y1="0" x2="0" y2="6" style:stroke={ink.muted} />
    </pattern>
  </defs>

  {#each scene.regions ?? [] as r (r.key)}
    <rect
      x={r.rect.x}
      y={r.rect.y}
      width={r.rect.width}
      height={r.rect.height}
      rx={metrics.radius}
      style:fill={r.variant === "shade" ? ink.shade : "none"}
      style:stroke={r.variant === "frame" ? ink.muted : "none"}
    />
    <Text label={r.label} />
  {/each}

  {#each scene.rows ?? [] as row, i (i)}
    {#each row.cells as cell (cell.key)}
      {@const css = roleCss(cell.role)}
      <g class="moves" style:transform="translate({cell.rect.x}px, {cell.rect.y}px)">
        <rect
          width={cell.rect.width}
          height={cell.rect.height}
          style:fill={cell.kind === "padding" ? `url(#${id}-hatch)` : css.fill}
          style:stroke={css.stroke}
          stroke-width={css.strokeWidth}
          stroke-dasharray={cell.kind === "spare" ? "4 3" : undefined}
        />
        {#if cell.value}<Text label={cell.value} origin={cell.rect} fill={css.text} />{/if}
        {#if cell.index}<Text label={cell.index} origin={cell.rect} />{/if}
      </g>
    {/each}
  {/each}

  {#each scene.nodes ?? [] as n (n.key)}
    {@const css = roleCss(n.role)}
    <g class="moves" style:transform="translate({n.rect.x}px, {n.rect.y}px)">
      <rect
        x={metrics.shadowOffset}
        y={metrics.shadowOffset}
        width={n.rect.width}
        height={n.rect.height}
        rx={metrics.radius}
        style:fill={shadowCss(n.role)}
      />
      <rect
        width={n.rect.width}
        height={n.rect.height}
        rx={metrics.radius}
        style:fill={css.fill}
        style:stroke={css.stroke}
        stroke-width={css.strokeWidth}
      />
      {#each n.fields as f, i (i)}
        {@const slot = roleCss(f.role)}
        <Text label={f.name} origin={n.rect} fill={css.text} />
        <rect
          x={f.slot.x - n.rect.x}
          y={f.slot.y - n.rect.y}
          width={f.slot.width}
          height={f.slot.height}
          style:fill={slot.fill}
          style:stroke={slot.stroke}
          stroke-width={slot.strokeWidth}
        />
        <Text label={f.value} origin={n.rect} fill={slot.text} />
        {#if f.to !== undefined}
          {@const c = center(f.slot)}
          <circle cx={c.x - n.rect.x} cy={c.y - n.rect.y} r="3" style:fill={ink.text} />
        {/if}
      {/each}
    </g>
  {/each}

  {#each scene.pointers ?? [] as p (p.key)}
    {@const css = roleCss(p.role)}
    {@const color = p.role === "neutral" ? ink.text : css.stroke}
    <g class="pen" style:stroke={color} stroke-width={css.strokeWidth + 0.5}>
      <path d={pointerPath(p)} />
      <polyline points={p.head.map((q) => `${q.x},${q.y}`).join(" ")} />
    </g>
  {/each}

  {#each scene.carets ?? [] as c (c.key)}
    {@const css = roleCss(c.role)}
    <polygon points={c.head.map((q) => `${q.x},${q.y}`).join(" ")} style:fill={c.role === "neutral" ? ink.text : css.stroke} />
    <Text label={c.label} fill={ink.text} />
  {/each}

  {#each scene.notes ?? [] as note, i (i)}
    <Text label={note} />
  {/each}
</svg>

<style>
  svg {
    display: block;
    max-width: 100%;
    height: auto;
    font-family: var(--font-mono, ui-monospace, monospace);
  }

  .moves {
    transition: transform 200ms ease-out;
  }

  .pen {
    fill: none;
    stroke-linecap: round;
    stroke-linejoin: round;
  }

  @media (prefers-reduced-motion: reduce) {
    .moves {
      transition: none;
    }
  }
</style>
