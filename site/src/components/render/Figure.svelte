<script lang="ts">
import {
  center,
  focus,
  glide,
  ink,
  metrics,
  motion,
  pointerPath,
  type Rect,
  roleCss,
  type Scene,
  sceneBounds,
  shadowCss,
  type Tip,
  tipLayout,
  tipText,
  tween,
  viewBox,
} from "@heapview/render";
import { untrack } from "svelte";
import Text from "./Text.svelte";

interface Props {
  scene: Scene;
  /** What the picture shows, read by screen readers. */
  title: string;
  /**
   * The player's camera at this step: the size the picture keeps and the part of it in view.
   * Without one the picture fits this scene.
   */
  camera?: { frame: { width: number; height: number }; view: Rect } | undefined;
  /**
   * A picture only to look at, such as a topic card's, hidden from screen readers and out of the
   * tab order: it leaves out its title and its shapes' tips, which would only add bytes.
   */
  still?: boolean;
}

let { scene, title, camera, still = false }: Props = $props();
const id = $props.id();
const margin = 4;
const goal = $derived(camera?.view ?? sceneBounds(scene));
const size = $derived(camera?.frame ?? goal);

let svg: SVGSVGElement;

// The shape pointed at or focused, by key; its tip is laid out where the step puts the shape.
let pointed = $state<string>();
const shapes = $derived([...(scene.rows ?? []).flatMap((r) => r.cells), ...(scene.nodes ?? [])]);
const tipped = $derived(shapes.some((s) => s.tip !== undefined));
const card = $derived.by(() => {
  const shape = shapes.find((s) => s.key === pointed);
  return shape?.tip === undefined ? undefined : tipLayout(shape.tip, shape.rect, goal);
});

/** What a shape with a tip needs to show it on hover and on keyboard focus. */
function tipProps(key: string, tip: Tip | undefined) {
  if (tip === undefined || still) return {};
  const show = () => (pointed = key);
  const hide = () => (pointed = pointed === key ? undefined : pointed);
  return {
    tabindex: 0,
    role: "img",
    "aria-label": tipText(tip),
    class: "tipped",
    onpointerenter: show,
    onpointerleave: hide,
    onfocus: show,
    onblur: hide,
    // A tip can be dismissed without moving the pointer or the focus (WCAG 1.4.13).
    onkeydown: (e: KeyboardEvent) => {
      if (e.key === "Escape") pointed = undefined;
    },
  };
}

// On a phone the picture keeps a legible size and its box scrolls; each step brings the shapes it
// touched to the middle of that box.
$effect(() => {
  const box = svg.parentElement;
  const [f, area] = [focus(scene), goal];
  if (f === undefined || box === null) return;
  if (box.scrollWidth <= box.clientWidth && box.scrollHeight <= box.clientHeight) return;
  const scale = svg.clientWidth / (area.width + 2 * margin);
  const [at, from] = [svg.getBoundingClientRect(), box.getBoundingClientRect()];
  const x = at.left - from.left + box.scrollLeft + (f.x + f.width / 2 - area.x + margin) * scale;
  const y = at.top - from.top + box.scrollTop + (f.y + f.height / 2 - area.y + margin) * scale;
  const smooth = !matchMedia("(prefers-reduced-motion: reduce)").matches;
  box.scrollTo({
    left: x - box.clientWidth / 2,
    top: y - box.clientHeight / 2,
    behavior: smooth ? "smooth" : "instant",
  });
});

// What is on screen: the scene and view, or a point on the way to them while shapes travel.
let shown = $state.raw(untrack(() => scene));
let view = $state.raw(untrack(() => goal));

$effect(() => {
  const [toScene, toView] = [scene, goal];
  const [fromScene, fromView] = untrack(() => [shown, view] as const);
  if (fromScene === toScene) return;
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) {
    [shown, view] = [toScene, toView];
    return;
  }
  // Time runs from the first frame's own timestamp, which can be earlier than the time now.
  let start: number | undefined;
  let frame = requestAnimationFrame(function step(now) {
    start ??= now;
    const t = Math.min(1, (now - start) / motion.duration);
    shown = tween(fromScene, toScene, t);
    view = glide(fromView, toView, t);
    if (t < 1) frame = requestAnimationFrame(step);
  });
  // A new step mid-flight starts from wherever the shapes are now.
  return () => cancelAnimationFrame(frame);
});
</script>

<!--
  Draws a scene the layout functions in @heapview/render already placed; nothing is positioned
  here. Shapes are keyed, so an element that moves between steps keeps its box and travels.
-->
<!--
  A picture whose shapes have tips is a group of named shapes a reader can focus; children of an
  img role would be hidden from assistive technology.
-->
<svg
  bind:this={svg}
  role={still ? undefined : tipped ? "group" : "img"}
  aria-labelledby={still ? undefined : `${id}-title`}
  viewBox={viewBox([view], margin)}
  width={size.width + 2 * margin}
  height={size.height + 2 * margin}
  style:--w={size.width + 2 * margin}
  style:background="radial-gradient(circle, {ink.grid} 1.1px, transparent 1.4px) 0 0 / 24px 24px"
>
  {#if !still}<title id="{id}-title">{title}</title>{/if}
  <defs>
    <pattern id="{id}-hatch" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
      <line x1="0" y1="0" x2="0" y2="6" style:stroke={ink.muted} />
    </pattern>
  </defs>

  {#each shown.regions ?? [] as r (r.key)}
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

  {#each shown.rows ?? [] as row, i (i)}
    {#each row.cells as cell (cell.key)}
      {@const css = roleCss(cell.role)}
      <g transform="translate({cell.rect.x} {cell.rect.y})" {...tipProps(cell.key, cell.tip)}>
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

  {#each shown.nodes ?? [] as n (n.key)}
    {@const css = roleCss(n.role)}
    <g transform="translate({n.rect.x} {n.rect.y})" {...tipProps(n.key, n.tip)}>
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

  {#each shown.pointers ?? [] as p (p.key)}
    {@const css = roleCss(p.role)}
    {@const color = p.role === "neutral" ? ink.text : css.stroke}
    <g class="pen" style:stroke={color} stroke-width={css.strokeWidth + 0.5}>
      <path d={pointerPath(p)} />
      <polyline points={p.head.map((q) => `${q.x},${q.y}`).join(" ")} />
    </g>
  {/each}

  {#each shown.carets ?? [] as c (c.key)}
    {@const css = roleCss(c.role)}
    <polygon points={c.head.map((q) => `${q.x},${q.y}`).join(" ")} style:fill={c.role === "neutral" ? ink.text : css.stroke} />
    <Text label={c.label} fill={ink.text} />
  {/each}

  {#each shown.notes ?? [] as note, i (i)}
    <Text label={note} />
  {/each}

  {#if card !== undefined}
    <g class="tip" aria-hidden="true">
      <rect
        x={card.rect.x}
        y={card.rect.y}
        width={card.rect.width}
        height={card.rect.height}
        rx={metrics.radius}
        style:fill={ink.paper}
        style:stroke={ink.muted}
      />
      <Text label={card.title} fill={ink.text} />
      {#if card.detail}<Text label={card.detail} />{/if}
      {#each card.segments as s, i (i)}
        <rect
          x={s.rect.x}
          y={s.rect.y}
          width={s.rect.width}
          height={s.rect.height}
          style:fill={s.kind === "padding" ? `url(#${id}-hatch)` : ink.paper}
          style:stroke={ink.text}
        />
        {#each s.ticks as x (x)}
          <line x1={x} x2={x} y1={s.rect.y + s.rect.height / 2} y2={s.rect.y + s.rect.height} style:stroke={ink.muted} />
        {/each}
      {/each}
      {#if card.legend}<Text label={card.legend} />{/if}
    </g>
  {/if}
</svg>

<style>
  .tipped {
    cursor: help;
    outline: none;
  }

  /* Focus is drawn around the shape's own box, inside the picture. */
  .tipped:focus-visible > rect:last-of-type {
    outline: 2px solid var(--ink);
    outline-offset: 2px;
  }

  .tip {
    pointer-events: none;
  }

  svg {
    display: block;
    max-width: 100%;
    height: auto;
    font-family: var(--font-mono, ui-monospace, monospace);
  }

  .pen {
    fill: none;
    stroke-linecap: round;
    stroke-linejoin: round;
  }
</style>
