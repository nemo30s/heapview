<script lang="ts">
import type { TopicVisual } from "@heapview/content/types";
import { onMount } from "svelte";
import { type Heapview, loadHeapview, type RunResult } from "../../lib/heapview";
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

{#if visual !== undefined}
  <form
    onsubmit={(e) => {
      e.preventDefault();
      execute(0);
    }}
  >
    <label>Input <input class="mono" size="32" bind:value={input} /></label>
    <button type="submit" disabled={heapview === undefined}>Run</button>
    <div class="presets" role="group" aria-label="Presets">
      {#each visual.presets as p (p.input)}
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
    <fieldset>
      <legend class="visually-hidden">View</legend>
      {#each visual.views as v (v.id)}
        <label class="view">
          <input type="radio" name="view" value={v.id} checked={view === v.id} onchange={() => choose(v.id)} />
          {v.label}
        </label>
      {/each}
    </fieldset>
  </form>
{/if}

{#if failed !== undefined}
  <p role="alert">{failed}</p>
{:else if visual === undefined || run === undefined}
  <p class="muted">Loading the WebAssembly module…</p>
{:else if !run.result.ok}
  <p role="alert">{run.result.error}</p>
{:else}
  {@const v = visual}
  {@const trace = run.result.trace}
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
  form {
    display: flex;
    flex-wrap: wrap;
    gap: 0.75rem;
    align-items: end;
    margin: 1rem 0;
  }

  label {
    display: flex;
    flex-direction: column;
    gap: 0.25rem;
    font-size: 0.875rem;
  }

  .presets {
    display: flex;
    flex-wrap: wrap;
    gap: 0.375rem;
  }

  .presets button {
    padding: 0.25rem 0.625rem;
    border: 1px solid var(--line);
    border-radius: var(--r-sm);
    background: var(--surface);
    color: var(--ink-2);
    font: inherit;
    cursor: pointer;
  }

  .presets [aria-pressed="true"] {
    border-color: var(--ink-2);
    background: var(--sunk);
    color: var(--ink);
  }

  fieldset {
    display: flex;
    gap: 0.75rem;
    margin: 0;
    padding: 0;
    border: none;
  }

  .view {
    flex-direction: row;
    align-items: center;
  }
</style>
