<script lang="ts">
import { onMount } from "svelte";
import { type Heapview, loadHeapview, type RunResult } from "../lib/heapview";
import { caption, isInteresting, parseValues, scene, startCaption } from "../lib/linear-search";
import { readUrlState, writeUrlState } from "../lib/url-state";
import Player from "./player/Player.svelte";

interface Props {
  /** heapview.mjs, relative to the page. */
  moduleUrl: string;
  /** linear_search.cpp, whose lines the trace points at. */
  source: { readonly file: string; readonly text: string };
}

const { moduleUrl, source }: Props = $props();

let heapview = $state<Heapview>();
let loadFailed = $state(false);
let values = $state("4, 8, 15, 16, 23, 42");
let target = $state("16");
// The last run: its trace, the inputs it ran on, and the step to open at.
let run = $state<{ result: RunResult; values: string; target: string; step: number }>();

// `input` holds the values and `target` the value searched for, so a link reproduces the run.
function writeUrl(step: number) {
  if (run === undefined) return;
  const params = new URLSearchParams(window.location.search);
  params.set("target", run.target);
  const query = writeUrlState(params, { input: run.values, step }).toString();
  history.replaceState(history.state, "", `${window.location.pathname}?${query}`);
}

function execute(step: number) {
  if (heapview === undefined) return;
  run = { result: heapview.run("hv_linear_search", [values, target]), values, target, step };
  writeUrl(step);
}

function submit(event: SubmitEvent) {
  event.preventDefault();
  execute(0);
}

onMount(async () => {
  const params = new URLSearchParams(window.location.search);
  const state = readUrlState(params);
  values = state.input ?? values;
  target = params.get("target") ?? target;
  try {
    heapview = await loadHeapview(new URL(moduleUrl, window.location.href));
    execute(state.step);
  } catch {
    loadFailed = true;
  }
});
</script>

<form onsubmit={submit}>
  <label>Values <input class="mono" size="32" bind:value={values} /></label>
  <label>Target <input class="mono" size="6" bind:value={target} /></label>
  <button type="submit" disabled={heapview === undefined}>Run</button>
</form>

{#if loadFailed}
  <p role="alert">The WebAssembly module could not be loaded.</p>
{:else if run === undefined}
  <p class="muted">Loading the WebAssembly module…</p>
{:else if !run.result.ok}
  <p role="alert">{run.result.error}</p>
{:else}
  {@const trace = run.result.trace}
  {@const numbers = parseValues(run.values)}
  {#key trace}
    <Player
      events={trace.events}
      initialStep={run.step}
      startCaption={startCaption(numbers, Number(run.target))}
      {caption}
      interesting={isInteresting}
      scene={(step) => scene(numbers, trace.events, step)}
      sceneTitle={`Linear search for ${run.target} in ${numbers.join(", ")}`}
      {source}
      onstep={writeUrl}
    />
  {/key}
  {#if trace.truncated}
    <p class="muted">The trace was cut off at the event limit.</p>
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
</style>
