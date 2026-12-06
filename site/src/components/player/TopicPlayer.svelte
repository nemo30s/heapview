<script lang="ts">
import type { TopicVisual } from "@heapview/content/types";
import { onMount } from "svelte";
import { type Heapview, loadHeapview, type RunResult } from "../../lib/heapview";
import { programLine } from "../../lib/player";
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
const uid = $props.id();

// Each topic's visual is its own chunk, loaded by the page that needs it.
const visuals = import.meta.glob<{ visual: TopicVisual }>("../../../../content/*/*/visual.ts");

let visual = $state<TopicVisual>();
let heapview = $state<Heapview>();
let failed = $state<string>();
let input = $state("");
let view = $state("");
let run = $state<{ result: RunResult; input: string; step: number }>();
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

function execute(atStep: number) {
  if (heapview === undefined || visual === undefined) return;
  step = atStep;
  run = { result: heapview.run(visual.entry, [input]), input, step: atStep };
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
    input = state.input ?? visual.defaultInput;
    view = state.view ?? visual.views[0]?.id ?? "";
    heapview = await loadHeapview(new URL(moduleUrl, window.location.href));
    execute(state.step);
  } catch {
    failed = "The WebAssembly module could not be loaded.";
  }
});
</script>

{#snippet toolbar()}
  <form
    onsubmit={(e) => {
      e.preventDefault();
      execute(0);
    }}
  >
    <div class="field">
      <label for="{uid}-input">Input</label>
      <input id="{uid}-input" class="mono" bind:value={input} spellcheck="false" />
      <button type="submit" class="run" disabled={heapview === undefined}>Run</button>
    </div>
    <div class="presets" role="group" aria-label="Presets">
      {#each visual?.presets ?? [] as p (p.input)}
        <button
          type="button"
          aria-pressed={run?.input === p.input}
          disabled={heapview === undefined}
          onclick={() => {
            input = p.input;
            execute(0);
          }}>{p.label}</button>
      {/each}
    </div>
  </form>
{/snippet}

{#if failed !== undefined}
  <p role="alert">{failed}</p>
{:else if visual === undefined || run === undefined || !run.result.ok}
  {#if visual !== undefined}
    <div class="card">{@render toolbar()}</div>
  {/if}
  {#if run !== undefined && !run.result.ok}
    <p role="alert">{run.result.error}</p>
  {:else}
    <p class="muted">Loading the WebAssembly module…</p>
  {/if}
{:else}
  {@const v = visual}
  {@const trace = run.result.trace}
  {@const ranOn = run.input}
  {@const costOf = view === "cost" ? v.cost : undefined}
  {@const countersOf = v.counters}
  {@const ops = v.operations(trace.events)}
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
        text: ops.map((op) => v.statement(op.name)).join("\n"),
        line: (s) => programLine(ops, s),
        call: v.call,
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
  .card {
    padding: 14px 18px;
    border: 1px solid var(--line);
    border-radius: var(--r);
    background: var(--surface);
  }

  form {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 10px;
  }

  .field {
    display: flex;
    flex: 1 1 320px;
    align-items: center;
    gap: 8px;
    max-width: 460px;
    height: 38px;
    padding: 0 4px 0 12px;
    border: 1px solid var(--line-2);
    border-radius: var(--r-sm);
    background: var(--bg);
  }

  .field:focus-within {
    border-color: var(--ink-2);
  }

  .field label {
    color: var(--ink-2);
    font-size: 14px;
  }

  .field input {
    flex: 1;
    min-width: 0;
    border: none;
    outline: none;
    background: transparent;
    color: var(--ink);
    font-size: 14px;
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
