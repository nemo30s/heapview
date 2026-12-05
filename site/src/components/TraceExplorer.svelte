<script lang="ts">
import { onMount } from "svelte";
import { formatData, type Heapview, loadHeapview, type RunResult } from "../lib/heapview";

interface Props {
  /** heapview.mjs, relative to the page. */
  moduleUrl: string;
  repoUrl: string;
}

const { moduleUrl, repoUrl }: Props = $props();

let heapview = $state<Heapview>();
let loadFailed = $state(false);
let values = $state("4, 8, 15, 16, 23, 42");
let target = $state("16");
let result = $state<RunResult>();

function run(event?: SubmitEvent) {
  event?.preventDefault();
  if (heapview !== undefined) result = heapview.linearSearch(values, target);
}

onMount(async () => {
  try {
    heapview = await loadHeapview(new URL(moduleUrl, window.location.href));
    run();
  } catch {
    loadFailed = true;
  }
});
</script>

<form onsubmit={run}>
  <label>Values <input class="mono" size="32" bind:value={values} /></label>
  <label>Target <input class="mono" size="6" bind:value={target} /></label>
  <button type="submit" disabled={heapview === undefined}>Run</button>
</form>

{#if loadFailed}
  <p role="alert">The WebAssembly module could not be loaded.</p>
{:else if heapview === undefined}
  <p class="muted">Loading the WebAssembly module…</p>
{:else if result !== undefined && !result.ok}
  <p role="alert">{result.error}</p>
{:else if result !== undefined}
  <p class="muted">
    {result.trace.events.length} events{result.trace.truncated
      ? ", cut off at the trace limit"
      : ""}.
  </p>
  <table>
    <thead>
      <tr><th scope="col">Step</th><th scope="col">Kind</th><th scope="col">Line</th><th scope="col">Data</th></tr>
    </thead>
    <tbody>
      {#each result.trace.events as event, i (i)}
        <tr>
          <td class="mono">{i + 1}</td>
          <td class="mono">{event.kind}</td>
          <td class="mono"><a href={`${repoUrl}/blob/main/${event.file}#L${event.line}`}>{event.line}</a></td>
          <td class="mono">{formatData(event.data)}</td>
        </tr>
      {/each}
    </tbody>
  </table>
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
