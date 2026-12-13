<script lang="ts">
import type { TopicVisual } from "@heapview/content/types";
import type { Trace } from "@heapview/trace";
import { onMount } from "svelte";
import { type Heapview, loadHeapview, type TextSpan } from "../../lib/heapview";
import { runningCall } from "../../lib/player";
import { readUrlState, stateHref, writeUrlState } from "../../lib/url-state";
import Player from "./Player.svelte";

interface Props {
  /** The topic folder under content/, such as `ds/vector`. */
  topic: string;
  /** heapview.mjs, relative to the page. */
  moduleUrl: string;
  /** The text of the visual's source file, read at build time. */
  sourceText: string;
}

const { topic, moduleUrl, sourceText }: Props = $props();

// Each topic's visual is its own chunk, loaded by the page that needs it.
const visuals = import.meta.glob<{ visual: TopicVisual }>("../../../../content/*/*/visual.ts");

let visual = $state<TopicVisual>();
let heapview = $state<Heapview>();
let failed = $state<string>();
// The editor's text, which Run runs; it differs from the run's input while the reader edits.
let input = $state("");
let view = $state("");
let run = $state<{ trace: Trace; input: string; step: number }>();
let error = $state<{ message: string; at?: TextSpan | undefined }>();
let step = 0;

// The default view and input stay out of the URL, so the plain page URL stays plain.
function writeUrl() {
  if (run === undefined || visual === undefined) return;
  const params = writeUrlState(new URLSearchParams(window.location.search), {
    ...(view === visual.views[0]?.id ? {} : { view }),
    ...(run.input === visual.defaultInput ? {} : { input: run.input }),
    step,
  });
  history.replaceState(history.state, "", stateHref(window.location, params));
}

// A program that does not run keeps the last picture, with the error under its text in the editor,
// even when a preset put it there; a page opened on one runs the default program behind it.
function execute(program: string, atStep: number) {
  if (heapview === undefined || visual === undefined) return;
  input = program;
  const result = heapview.run(visual.entry, [program]);
  if (!result.ok) {
    error = { message: result.error, at: result.at };
    if (run === undefined && program !== visual.defaultInput) {
      const fallback = heapview.run(visual.entry, [visual.defaultInput]);
      if (fallback.ok) run = { trace: fallback.trace, input: program, step: 0 };
    }
    return;
  }
  error = undefined;
  step = atStep;
  run = { trace: result.trace, input: program, step: atStep };
  writeUrl();
}

function choose(id: string) {
  view = id;
  writeUrl();
}

onMount(async () => {
  const load = visuals[`../../../../content/${topic}/visual.ts`];
  if (load === undefined) {
    failed = `No visual for ${topic}.`;
    return;
  }
  try {
    visual = (await load()).visual;
    const state = readUrlState(
      new URLSearchParams(window.location.search),
      visual.views.map((v) => v.id),
    );
    view = state.view ?? visual.views[0]?.id ?? "";
    heapview = await loadHeapview(new URL(moduleUrl, window.location.href));
    execute(state.input ?? visual.defaultInput, state.step);
  } catch {
    failed = "The WebAssembly module could not be loaded.";
  }
});
</script>

{#snippet toolbar()}
  <div class="bar">
    <button
      type="button"
      class="run"
      disabled={heapview === undefined}
      onclick={() => execute(input, 0)}>Run</button>
    <div class="presets" role="group" aria-label="Presets">
      {#each visual?.presets ?? [] as p (p.input)}
        <button
          type="button"
          aria-pressed={input === p.input}
          disabled={heapview === undefined}
          onclick={() => execute(p.input, 0)}>{p.label}</button>
      {/each}
    </div>
  </div>
{/snippet}

{#if failed !== undefined}
  <p role="alert">{failed}</p>
{:else if visual === undefined || run === undefined}
  <p class="muted">Loading the WebAssembly module…</p>
{:else}
  {@const v = visual}
  {@const trace = run.trace}
  {@const ranOn = run.input}
  {@const costOf = view === "cost" ? v.cost : undefined}
  {@const countersOf = v.counters}
  {#key trace}
    <Player
      events={trace.events}
      initialStep={run.step}
      startCaption={v.startCaption(ranOn)}
      caption={v.caption}
      moment={v.moment}
      scene={(s) => v.scene(view, trace.events, s)}
      cost={costOf === undefined ? undefined : (s) => costOf(trace.events, s)}
      counters={countersOf === undefined ? undefined : (s) => countersOf(trace.events, s)}
      sceneTitle={v.title(view, ranOn)}
      source={{ file: v.source, text: sourceText }}
      program={{
        declaration: v.declaration,
        text: ranOn,
        input,
        running: (s) => runningCall(trace.events, s),
        call: v.call,
        error,
        onedit: (text) => {
          input = text;
          error = undefined;
        },
        onrun: (text) => execute(text, 0),
      }}
      views={v.views}
      {view}
      onview={choose}
      {toolbar}
      onstep={(s) => {
        step = s;
        writeUrl();
      }}
    />
  {/key}
  {#if trace.truncated}
    <p class="muted">The trace was cut off at the event limit; use a smaller input.</p>
  {/if}
{/if}

<style>
  .bar {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 10px;
  }

  .run {
    height: 30px;
    padding: 0 14px;
    border: 1px solid var(--ink);
    border-radius: 8px;
    background: var(--ink);
    color: var(--bg);
    font: inherit;
    font-size: 14px;
    font-weight: 500;
    cursor: pointer;
  }

  .presets {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
  }

  .presets button {
    height: 30px;
    padding: 0 12px;
    border: 1px solid var(--line);
    border-radius: 999px;
    background: transparent;
    color: var(--ink-2);
    font: inherit;
    font-size: 13.5px;
    cursor: pointer;
  }

  .presets button:hover,
  .presets [aria-pressed="true"] {
    border-color: var(--line-2);
    background: var(--sunk);
    color: var(--ink);
  }
</style>
