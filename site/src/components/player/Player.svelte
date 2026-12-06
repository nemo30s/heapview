<script lang="ts">
import type { CostTable as Cost, Counter } from "@heapview/content/types";
import type { Scene } from "@heapview/render";
import type { TraceEvent } from "@heapview/trace";
import { untrack } from "svelte";
import { runCamera } from "../../lib/camera";
import { formatData } from "../../lib/heapview";
import {
  baseInterval,
  createPlayer,
  labelled,
  markers,
  type PlayerAction,
  type PlayerState,
  speeds,
  update,
} from "../../lib/player";
import Figure from "../render/Figure.svelte";
import CodeView from "./CodeView.svelte";
import CostTable from "./CostTable.svelte";

interface Props {
  events: readonly TraceEvent[];
  /** Step to open at, for example from the URL. */
  initialStep?: number;
  /** What step 0 shows, before the first event. */
  startCaption: string;
  /** The caption of the step that ends with `events[i]`. */
  caption: (events: readonly TraceEvent[], i: number) => string;
  /** The name of the moment the step that ends with `events[i]` shows, if it is worth a marker. */
  moment: (events: readonly TraceEvent[], i: number) => string | undefined;
  /** The picture after `step` events. */
  scene: (step: number) => Scene;
  /** The Cost view's table after `step` events; when given, it is shown instead of the picture. */
  cost?: ((step: number) => Cost) | undefined;
  /** Running counts after `step` events, shown under the caption. */
  counters?: ((step: number) => readonly Counter[]) | undefined;
  /** What the picture shows, for screen readers. */
  sceneTitle: string;
  /** The source file the events point into. */
  source: { readonly file: string; readonly text: string };
  /** Called after every change of step, for example to write it to the URL. */
  onstep?: (step: number) => void;
}

let {
  events,
  initialStep = 0,
  startCaption,
  caption,
  moment,
  scene,
  cost,
  counters,
  sceneTitle,
  source,
  onstep,
}: Props = $props();

// The player is created once per run from the props it starts with; the parent re-creates it,
// keyed, for a new trace.
const marks = untrack(() => markers(events, moment));
let timelineWidth = $state(0);
// A 12 px label averages under 7 px a character.
const named = $derived(
  labelled(
    marks,
    (step) => (player.count === 0 ? 0 : (step / player.count) * timelineWidth),
    (name) => name.length * 7,
  ),
);
let player: PlayerState = $state(
  untrack(() =>
    createPlayer(
      events.length,
      initialStep,
      marks.map((m) => m.step),
    ),
  ),
);
const captions = $derived([startCaption, ...events.map((_, i) => caption(events, i))]);
const event = $derived(player.step > 0 ? events[player.step - 1] : undefined);
const line = $derived(event?.file === source.file ? event.line : undefined);
// The camera moves only when an allocation appears or is freed (blueprint, rule 3).
const shot = $derived(cost === undefined ? runCamera(events, scene) : undefined);
const view = $derived(shot?.views[player.step]);

function act(action: PlayerAction) {
  const before = player.step;
  player = update(player, action);
  if (player.step !== before) onstep?.(player.step);
}

$effect(() => {
  if (!player.playing) return;
  const timer = setTimeout(() => act({ type: "tick" }), baseInterval / player.speed);
  return () => clearTimeout(timer);
});

const keys: Record<string, PlayerAction> = {
  ArrowLeft: { type: "back" },
  ArrowRight: { type: "forward" },
  Home: { type: "first" },
  End: { type: "last" },
  " ": { type: "toggle" },
  n: { type: "interesting" },
};

// Keys work anywhere on the page except where they already mean something: in form fields, in an
// open dialog such as search, and Space on a focused button, which presses it.
function onkeydown(e: KeyboardEvent) {
  const action = keys[e.key];
  const target = e.target instanceof HTMLElement ? e.target : undefined;
  if (action === undefined || e.altKey || e.ctrlKey || e.metaKey || e.defaultPrevented) return;
  if (target?.closest("input, select, textarea, [contenteditable='true'], dialog[open]")) return;
  if (e.key === " " && target?.closest("button, summary, a")) return;
  e.preventDefault();
  act(action);
}
</script>

<svelte:window {onkeydown} />

<div class="player">
  <div class="visual">
    {#if cost === undefined}
      <Figure
        scene={scene(player.step)}
        title={sceneTitle}
        camera={shot === undefined || view === undefined ? undefined : { frame: shot.frame, view }}
      />
    {:else}
      <CostTable table={cost(player.step)} title={sceneTitle} />
    {/if}
    <div class="timeline">
      <input
        type="range"
        min="0"
        max={player.count}
        value={player.step}
        aria-label="Step"
        oninput={(e) => act({ type: "seek", step: e.currentTarget.valueAsNumber })}
      />
      <!-- Unlabelled marks are dots kept out of the tab order; N reaches them from the keyboard. -->
      <div class="marks" bind:clientWidth={timelineWidth}>
        {#each marks as m (m.step)}
          <button
            type="button"
            class="mark"
            style:left="{player.count === 0 ? 0 : (m.step / player.count) * 100}%"
            tabindex={named.has(m.step) ? undefined : -1}
            aria-label="Jump to step {m.step}: {m.name}"
            aria-current={m.step === player.step ? "step" : undefined}
            onclick={() => act({ type: "seek", step: m.step })}
          >{named.has(m.step) ? m.name : ""}</button>
        {/each}
      </div>
    </div>
    <div class="bar" role="group" aria-label="Step controls">
      <button type="button" onclick={() => act({ type: "first" })} disabled={player.step === 0}>First</button>
      <button type="button" onclick={() => act({ type: "back" })} disabled={player.step === 0} aria-keyshortcuts="ArrowLeft">Back</button>
      <button type="button" onclick={() => act({ type: "toggle" })} aria-keyshortcuts="Space">{player.playing ? "Pause" : "Play"}</button>
      <button type="button" onclick={() => act({ type: "forward" })} disabled={player.step === player.count} aria-keyshortcuts="ArrowRight">Forward</button>
      <button type="button" onclick={() => act({ type: "last" })} disabled={player.step === player.count}>Last</button>
      <button type="button" onclick={() => act({ type: "interesting" })} disabled={player.step === player.count} aria-keyshortcuts="N">Next marker</button>
      <label>
        Speed
        <select value={player.speed} onchange={(e) => act({ type: "speed", speed: speeds.find((s) => String(s) === e.currentTarget.value) ?? 1 })}>
          {#each speeds as s (s)}<option value={s}>{s}×</option>{/each}
        </select>
      </label>
    </div>
    <p class="caption" aria-live="polite">
      <span class="mono muted">Step {player.step} of {player.count}.</span>
      {captions[player.step]}
    </p>
    {#if counters !== undefined}
      <!-- Cost shown where it happens (blueprint, rule 7). -->
      <dl class="counters mono">
        {#each counters(player.step) as c (c.name)}
          <div><dt>{c.name}</dt><dd>{c.value}{c.unit === undefined ? "" : ` ${c.unit}`}</dd></div>
        {/each}
      </dl>
    {/if}
  </div>
  <CodeView source={source.text} file={source.file} {line} />
</div>

<details>
  <summary>Transcript: every step in words</summary>
  <ol start="0">
    {#each captions as text, step (step)}
      <li aria-current={step === player.step ? "step" : undefined}>
        <button type="button" class="link" onclick={() => act({ type: "seek", step })}>{text}</button>
        {#if step > 0}
          {@const e = events[step - 1]}
          {#if e !== undefined}
            <span class="mono muted raw">{e.kind} {formatData(e.data)} · line {e.line}</span>
          {/if}
        {/if}
      </li>
    {/each}
  </ol>
</details>

<p class="muted keys">Keys: ← and → step, Space plays and pauses, Home and End jump to the ends, N jumps to the next marker. Click a marker to jump to it.</p>

<style>
  .player {
    display: grid;
    grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
    gap: 1rem;
    align-items: start;
  }

  @media (max-width: 48rem) {
    .player {
      grid-template-columns: minmax(0, 1fr);
    }
  }

  .bar {
    display: flex;
    flex-wrap: wrap;
    gap: 0.375rem;
    align-items: center;
    margin-top: 0.75rem;
  }

  /* The marks sit under the slider's track, which is inset by half the thumb at each end. */
  .timeline {
    position: relative;
    margin-top: 0.75rem;
    padding-bottom: 1.6rem;
  }

  .timeline input {
    width: 100%;
    margin: 0;
  }

  .marks {
    position: absolute;
    inset: auto 8px 0;
    height: 1.5rem;
  }

  .mark {
    position: absolute;
    transform: translateX(-50%);
    padding: 0;
    border: none;
    background: none;
    color: var(--ink-2);
    font-size: 12px;
    white-space: nowrap;
    cursor: pointer;
  }

  .mark::before {
    content: "";
    display: block;
    width: 6px;
    height: 6px;
    margin: 0 auto 2px;
    border-radius: 50%;
    background: currentColor;
  }

  .mark:hover,
  .mark[aria-current="step"] {
    color: var(--ink);
  }

  .caption {
    min-height: 3em;
  }

  .counters {
    display: flex;
    flex-wrap: wrap;
    gap: 0.25rem 1rem;
    margin: 0;
    font-size: 0.8rem;
  }

  .counters div {
    display: flex;
    gap: 0.375rem;
  }

  .counters dt {
    color: var(--ink-2);
  }

  .counters dd {
    margin: 0;
  }

  li[aria-current="step"] {
    font-weight: 600;
  }

  .link {
    padding: 0;
    border: none;
    background: none;
    color: inherit;
    font: inherit;
    text-align: start;
    cursor: pointer;
  }

  .raw {
    margin-left: 0.5rem;
    font-size: 0.8rem;
  }

  .keys {
    font-size: 0.85rem;
  }
</style>
