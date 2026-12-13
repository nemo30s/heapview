<script lang="ts">
import type { CostTable as Cost, Counter, View } from "@heapview/content/types";
import type { Scene } from "@heapview/render";
import type { TraceEvent } from "@heapview/trace";
import { onMount, type Snippet, untrack } from "svelte";
import { runCamera } from "../../lib/camera";
import { formatData, type TextSpan } from "../../lib/heapview";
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
import { play, savedSound, soundKey, sounds, tone } from "../../lib/sound";
import Figure from "../render/Figure.svelte";
import CodeView from "./CodeView.svelte";
import CostTable from "./CostTable.svelte";
import ProgramEditor from "./ProgramEditor.svelte";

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
  /** The source file the events point into, shown as "Inside" the call. */
  source: { readonly file: string; readonly text: string };
  /**
   * The reader's program, editable, with what runs at a step; when given, it is the first code
   * tab and `source` the second, named after `call`.
   */
  program?:
    | {
        /** The declaration of the object the statements call, shown as line 1. */
        readonly declaration: string;
        /** The statements that ran. */
        readonly text: string;
        /** The statements in the editor, which a preset that did not run sets. */
        readonly input?: string | undefined;
        readonly running: (step: number) => TextSpan | "declaration" | undefined;
        readonly call: string;
        readonly error?:
          | { readonly message: string; readonly at?: TextSpan | undefined }
          | undefined;
        readonly onedit: (text: string) => void;
        readonly onrun: (text: string) => void;
      }
    | undefined;
  /** The ways to look at the run, shown as tabs on the picture, and the one shown. */
  views?: readonly View[] | undefined;
  view?: string | undefined;
  onview?: ((id: string) => void) | undefined;
  /** The bar above the picture, such as the input and its presets. */
  toolbar?: Snippet | undefined;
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
  program,
  views = [],
  view: shown,
  onview,
  toolbar,
  onstep,
}: Props = $props();

let tab = $state<"program" | "inside">("program");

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
const playing = $derived(program !== undefined && tab === "program" ? program : undefined);
// The camera moves only when an allocation appears or is freed (blueprint, rule 3).
const shot = $derived(cost === undefined ? runCamera(events, scene) : undefined);
const view = $derived(shot?.views[player.step]);

// Sound is off until the reader turns it on, and only ever repeats what the picture shows.
let sound = $state(false);
let audio: AudioContext | undefined;
onMount(() => {
  sound = savedSound(localStorage.getItem(soundKey));
});

function toggleSound() {
  sound = !sound;
  localStorage.setItem(soundKey, sound ? "on" : "off");
  if (sound) audio ??= new AudioContext();
}

function act(action: PlayerAction) {
  const before = player.step;
  player = update(player, action);
  if (player.step === before) return;
  onstep?.(player.step);
  const ended = events[player.step - 1];
  const note =
    sound && ended !== undefined && sounds(before, player.step) ? tone(ended.kind) : undefined;
  if (note === undefined) return;
  audio ??= new AudioContext();
  play(audio, note);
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
  {#if toolbar !== undefined}
    <div class="toolbar">{@render toolbar()}</div>
  {/if}
  <div class="body">
    <div class="stage">
      {#if views.length > 1}
        <div class="segments views" role="group" aria-label="View">
          {#each views as v (v.id)}
            <button type="button" aria-pressed={v.id === shown} onclick={() => onview?.(v.id)}>{v.label}</button>
          {/each}
        </div>
      {/if}
      {#if cost === undefined}
        <Figure
          scene={scene(player.step)}
          title={sceneTitle}
          camera={shot === undefined || view === undefined ? undefined : { frame: shot.frame, view }}
        />
      {:else}
        <CostTable table={cost(player.step)} title={sceneTitle} />
      {/if}
    </div>
    <div class="code">
      {#if program !== undefined}
        <div class="tabs" role="group" aria-label="Code">
          <button type="button" aria-pressed={tab === "program"} onclick={() => (tab = "program")}>Your program</button>
          <button type="button" aria-pressed={tab === "inside"} onclick={() => (tab = "inside")}>Inside {program.call}()</button>
        </div>
      {/if}
      {#if playing !== undefined}
        <ProgramEditor
          declaration={playing.declaration}
          text={playing.text}
          input={playing.input}
          running={playing.running(player.step)}
          error={playing.error}
          onedit={playing.onedit}
          onrun={playing.onrun}
        />
      {:else}
        <CodeView source={source.text} file={source.file} {line} />
        <p class="note">The model of the library, <span class="mono">{source.file}</span>. The highlighted line made this step.</p>
      {/if}
    </div>
  </div>
  <p class="caption" aria-live="polite">
    <span class="visually-hidden">Step {player.step} of {player.count}.</span>
    {captions[player.step]}
  </p>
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
  <div class="controls">
    <div class="buttons" role="group" aria-label="Step controls">
      <button type="button" class="round" aria-label="Previous step" aria-keyshortcuts="ArrowLeft" disabled={player.step === 0} onclick={() => act({ type: "back" })}>
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m15 18-6-6 6-6" /></svg>
      </button>
      <button type="button" class="round play" aria-label={player.playing ? "Pause" : "Play"} aria-keyshortcuts="Space" onclick={() => act({ type: "toggle" })}>
        <svg viewBox="0 0 24 24" aria-hidden="true">
          {#if player.playing}<path class="fill" d="M7 5h4v14H7zM13 5h4v14h-4z" />{:else}<path class="fill" d="M8 5v14l11-7z" />{/if}
        </svg>
      </button>
      <button type="button" class="round" aria-label="Next step" aria-keyshortcuts="ArrowRight" disabled={player.step === player.count} onclick={() => act({ type: "forward" })}>
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m9 18 6-6-6-6" /></svg>
      </button>
    </div>
    <span class="count mono" aria-hidden="true">{player.step} / {player.count}</span>
    <label class="speed">
      Speed
      <select value={player.speed} onchange={(e) => act({ type: "speed", speed: speeds.find((s) => String(s) === e.currentTarget.value) ?? 1 })}>
        {#each speeds as s (s)}<option value={s}>{s}×</option>{/each}
      </select>
    </label>
    <button type="button" class="round" aria-label="Sound" aria-pressed={sound} onclick={toggleSound}>
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path class="fill" d="M3 9h4l5-4v14l-5-4H3z" />
        {#if sound}<path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11" />{:else}<path d="m16 9.5 5 5m0-5-5 5" />{/if}
      </svg>
    </button>
    {#if counters !== undefined}
      <!-- Cost shown where it happens (blueprint, rule 7). -->
      <dl class="counters">
        {#each counters(player.step) as c (c.name)}
          <div><dt>{c.name}</dt><dd class="mono">{c.value}{c.unit === undefined ? "" : ` ${c.unit}`}</dd></div>
        {/each}
      </dl>
    {/if}
  </div>
  <p class="keys">
    <kbd>←</kbd> <kbd>→</kbd> step, <kbd>Space</kbd> plays, <kbd>Home</kbd> <kbd>End</kbd> jump to the ends,
    <kbd>N</kbd> to the next marker. Click a marker to jump to it.
  </p>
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


<style>
  /* One card, after the prototype's player: toolbar, picture beside code, caption, timeline, controls. */
  .player {
    overflow: hidden;
    border: 1px solid var(--line);
    border-radius: var(--r);
    background: var(--surface);
  }

  .toolbar {
    padding: 14px 18px;
    border-bottom: 1px solid var(--line);
  }

  .body {
    display: grid;
    grid-template-columns: minmax(0, 1fr) 340px;
  }

  .stage {
    position: relative;
    display: grid;
    place-items: center;
    min-height: 320px;
    padding: 56px 16px 16px;
    border-right: 1px solid var(--line);
  }

  /* The picture keeps the camera's size, shrinking to fit but never blown up past it. */
  .stage :global(svg) {
    max-height: min(60vh, 470px);
    width: auto;
    max-width: 100%;
  }

  .segments {
    display: flex;
    gap: 2px;
    padding: 3px;
    border-radius: 9px;
    background: var(--sunk);
    font-size: 13.5px;
  }

  .views {
    position: absolute;
    top: 14px;
    left: 16px;
  }

  .segments button {
    padding: 4px 12px;
    border: none;
    border-radius: 7px;
    background: transparent;
    color: var(--ink-2);
    font: inherit;
    cursor: pointer;
  }

  .segments [aria-pressed="true"] {
    background: var(--surface);
    color: var(--ink);
    box-shadow: 0 1px 2px rgb(0 0 0 / 0.08);
  }

  .code {
    display: flex;
    flex-direction: column;
    min-width: 0;
  }

  .code :global(.code) {
    border: none;
  }

  .tabs {
    display: flex;
    gap: 18px;
    padding: 0 18px;
    border-bottom: 1px solid var(--line);
    font-size: 14px;
  }

  .tabs button {
    padding: 13px 0 11px;
    border: none;
    border-bottom: 2px solid transparent;
    background: none;
    color: var(--ink-2);
    font: inherit;
    cursor: pointer;
  }

  .tabs [aria-pressed="true"] {
    border-color: var(--ink);
    color: var(--ink);
  }

  .note {
    margin: auto 18px 16px;
    padding-top: 12px;
    color: var(--ink-2);
    font-size: 12.5px;
  }

  .caption {
    min-height: 82px;
    margin: 0;
    padding: 20px 24px 6px;
    border-top: 1px solid var(--line);
    font-size: 19px;
    line-height: 1.5;
  }

  /* The marks sit under the slider's track, which is inset by half the thumb at each end. */
  .timeline {
    position: relative;
    margin: 8px 24px 0;
    padding-bottom: 26px;
  }

  .timeline input {
    width: 100%;
    margin: 0;
    accent-color: var(--ink);
  }

  .marks {
    position: absolute;
    inset: auto 8px 0;
    height: 22px;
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

  .controls {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 12px 18px;
    padding: 10px 24px 16px;
  }

  .buttons {
    display: flex;
    gap: 8px;
  }

  .round {
    display: grid;
    place-items: center;
    width: 38px;
    height: 38px;
    padding: 0;
    border: 1px solid var(--line-2);
    border-radius: 50%;
    background: var(--surface);
    color: var(--ink);
    cursor: pointer;
  }

  .round:hover:not(:disabled) {
    border-color: var(--ink-2);
  }

  .round:disabled {
    color: var(--ink-3);
    cursor: default;
  }

  .round.play {
    width: 46px;
    height: 46px;
    border-color: var(--ink);
    background: var(--ink);
    color: var(--bg);
  }

  .round svg {
    width: 16px;
    height: 16px;
    fill: none;
    stroke: currentColor;
    stroke-width: 2.2;
  }

  .round .fill {
    fill: currentColor;
    stroke: none;
  }

  .count {
    color: var(--ink-2);
    font-size: 13px;
  }

  .speed {
    display: flex;
    align-items: center;
    gap: 6px;
    color: var(--ink-2);
    font-size: 13px;
  }

  .counters {
    display: flex;
    flex-wrap: wrap;
    gap: 8px 22px;
    margin: 0 0 0 auto;
    font-size: 12.5px;
  }

  .counters dt {
    color: var(--ink-2);
  }

  .counters dd {
    margin: 0;
    color: var(--ink);
    font-size: 17px;
  }

  .keys {
    margin: 0;
    padding: 10px 24px 14px;
    border-top: 1px solid var(--line);
    color: var(--ink-2);
    font-size: 12.5px;
  }

  kbd {
    padding: 1px 5px;
    border: 1px solid var(--line-2);
    border-radius: 4px;
    font: 11.5px var(--font-mono);
  }

  details {
    margin-top: 16px;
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

  @media (width < 960px) {
    .body {
      grid-template-columns: minmax(0, 1fr);
    }

    /* The picture keeps at least 80% of its size, so its text stays legible, and scrolls sideways. */
    .stage {
      place-items: start;
      min-height: 0;
      padding-top: 14px;
      overflow-x: auto;
      border-right: none;
      border-bottom: 1px solid var(--line);
    }

    /* The view tabs sit above the picture and stay put while it scrolls. */
    .views {
      position: sticky;
      top: auto;
      left: 0;
      margin-bottom: 12px;
    }

    .stage :global(svg) {
      width: max(100%, calc(var(--w) * 0.8px));
      max-width: calc(var(--w) * 1px);
      max-height: none;
    }

    .caption {
      min-height: 0;
      font-size: 16px;
    }

    .counters {
      margin-left: 0;
    }
  }
</style>
