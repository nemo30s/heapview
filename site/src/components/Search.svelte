<script lang="ts">
import { onMount } from "svelte";
import { loadPagefind, opensSearch, type Pagefind, type SearchHit, toHit } from "../lib/search";

interface Props {
  /** The deploy base, such as `/heapview/`. */
  base: string;
}

let { base }: Props = $props();
const id = $props.id();

let dialog: HTMLDialogElement;
let field: HTMLInputElement;
let list = $state<HTMLUListElement>();
let query = $state("");
let hits = $state<SearchHit[]>([]);
let phase = $state<"idle" | "loading" | "ready" | "unavailable">("idle");
let shortcut = $state("⌘K");
let pagefind: Pagefind | undefined;

const status = $derived.by(() => {
  if (phase === "unavailable") return "Search is built with the site and is not available here.";
  if (query.trim() === "") return "Type a topic or a C++ name, such as std::vector.";
  if (phase === "loading") return "Loading search…";
  if (hits.length === 0) return `Nothing matches “${query.trim()}”.`;
  return hits.length === 1 ? "1 result" : `${hits.length} results`;
});

async function open() {
  dialog.showModal();
  field.select();
  if (phase !== "idle") return;
  phase = "loading";
  try {
    pagefind = await loadPagefind(base);
    phase = "ready";
    await run(query);
  } catch {
    phase = "unavailable";
  }
}

async function run(text: string) {
  if (pagefind === undefined) return;
  if (text.trim() === "") {
    hits = [];
    return;
  }
  const search = await pagefind.debouncedSearch(text);
  if (search === null) return;
  hits = (await Promise.all(search.results.slice(0, 8).map((r) => r.data()))).map(toHit);
}

// Up and Down move between the field and the results, as in a command palette; Tab still works.
function move(e: KeyboardEvent) {
  if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
  const stops: HTMLElement[] = [field, ...(list?.querySelectorAll("a") ?? [])];
  const at = stops.indexOf(document.activeElement as HTMLElement);
  const next = stops[at + (e.key === "ArrowDown" ? 1 : -1)];
  if (next === undefined) return;
  e.preventDefault();
  next.focus();
}

onMount(() => {
  if (!/Mac|iPhone|iPad/.test(navigator.userAgent)) shortcut = "Ctrl K";

  const onkey = (e: KeyboardEvent) => {
    const typing =
      e.target instanceof HTMLElement &&
      e.target.closest("input, select, textarea, [contenteditable='true']") !== null;
    if (dialog.open || !opensSearch(e, typing)) return;
    e.preventDefault();
    void open();
  };
  // Other buttons on the page, such as the home page's search box, open the same dialog.
  const onclick = (e: MouseEvent) => {
    if (e.target instanceof Element && e.target.closest("[data-open-search]")) void open();
  };
  window.addEventListener("keydown", onkey);
  document.addEventListener("click", onclick);
  return () => {
    window.removeEventListener("keydown", onkey);
    document.removeEventListener("click", onclick);
  };
});
</script>

<button class="search-button" type="button" onclick={open} aria-keyshortcuts="Meta+K Control+K /">
  <svg width="15" height="15" viewBox="0 0 24 24" aria-hidden="true">
    <circle cx="11" cy="11" r="7"></circle>
    <path d="m20 20-3.5-3.5"></path>
  </svg>
  <span class="label">Search</span>
  <kbd aria-hidden="true">{shortcut}</kbd>
</button>

<!-- A click on the backdrop lands on the dialog itself and closes it. -->
<dialog
  bind:this={dialog}
  class="search-dialog"
  aria-labelledby="{id}-label"
  onclick={(e) => e.target === dialog && dialog.close()}
  onkeydown={move}
>
  <div class="panel">
    <label id="{id}-label" for="{id}-field" class="visually-hidden">Search Heapview</label>
    <div class="field">
      <svg width="17" height="17" viewBox="0 0 24 24" aria-hidden="true">
        <circle cx="11" cy="11" r="7"></circle>
        <path d="m20 20-3.5-3.5"></path>
      </svg>
      <input
        bind:this={field}
        bind:value={query}
        oninput={() => run(query)}
        id="{id}-field"
        type="search"
        placeholder="Search topics and C++ names"
        autocomplete="off"
        spellcheck="false"
        aria-describedby="{id}-status"
      />
      <kbd>Esc</kbd>
    </div>
    <p id="{id}-status" class="status" role="status">{status}</p>
    {#if hits.length > 0}
      <ul bind:this={list} class="hits">
        {#each hits as hit (hit.url)}
          <li>
            <a href={hit.url}>
              <span class="title">{hit.title}</span>
              {#if hit.cpp}<code>{hit.cpp}</code>{/if}
              <!-- Pagefind escapes the page text; its only markup is <mark> around the match. -->
              <span class="excerpt">{@html hit.excerpt}</span>
            </a>
          </li>
        {/each}
      </ul>
    {/if}
  </div>
</dialog>

<style>
  .search-button {
    display: flex;
    align-items: center;
    gap: 10px;
    width: 240px;
    height: 36px;
    padding: 0 8px 0 12px;
    border: 1px solid var(--line);
    border-radius: var(--r-sm);
    background: var(--surface);
    color: var(--ink-3);
    font: inherit;
    font-size: 14px;
    cursor: pointer;
  }

  .search-button:hover {
    border-color: var(--line-2);
    color: var(--ink-2);
  }

  .search-button kbd {
    margin-left: auto;
  }

  svg {
    flex: none;
    fill: none;
    stroke: currentColor;
    stroke-width: 2;
    stroke-linecap: round;
  }

  kbd {
    padding: 1px 6px;
    border: 1px solid var(--line);
    border-bottom-width: 2px;
    border-radius: 6px;
    background: var(--surface);
    color: var(--ink-2);
    font-family: var(--font-mono);
    font-size: 11.5px;
  }

  .search-dialog {
    width: min(640px, calc(100vw - 32px));
    max-height: min(560px, calc(100vh - 96px));
    margin: 12vh auto auto;
    padding: 0;
    border: 1px solid var(--line-2);
    border-radius: var(--r);
    background: var(--surface);
    color: var(--ink);
    box-shadow: 0 20px 60px rgb(0 0 0 / 0.25);
  }

  .search-dialog::backdrop {
    background: rgb(30 27 22 / 0.35);
  }

  .field {
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 0 14px;
    border-bottom: 1px solid var(--line);
    color: var(--ink-3);
  }

  input {
    flex: 1;
    min-width: 0;
    height: 52px;
    border: none;
    outline: none;
    background: none;
    color: var(--ink);
    font: inherit;
    font-size: 17px;
  }

  input::-webkit-search-cancel-button {
    display: none;
  }

  .field:focus-within {
    box-shadow: inset 0 -2px var(--focus);
  }

  .status {
    margin: 0;
    padding: 10px 16px;
    color: var(--ink-2);
    font-size: 14px;
  }

  .hits {
    margin: 0;
    padding: 0 8px 8px;
    list-style: none;
  }

  .hits a {
    display: grid;
    gap: 2px;
    padding: 10px 12px;
    border-radius: var(--r-sm);
    text-decoration: none;
  }

  .hits a:hover,
  .hits a:focus-visible {
    background: var(--sunk);
  }

  .title {
    font-family: var(--font-display);
    font-size: 18px;
    font-weight: 500;
  }

  .hits code {
    justify-self: start;
  }

  .excerpt {
    color: var(--ink-2);
    font-size: 14px;
  }

  .excerpt :global(mark) {
    background: none;
    color: var(--ink);
    font-weight: 600;
  }

  @media (width < 900px) {
    .search-button {
      width: auto;
    }

    .search-button kbd {
      display: none;
    }
  }

  @media (width < 600px) {
    .search-button {
      width: 36px;
      padding: 0;
      justify-content: center;
    }

    .search-button kbd {
      display: none;
    }

    /* The word stays for screen readers; the icon is the button on a phone. */
    .search-button .label {
      position: absolute;
      width: 1px;
      height: 1px;
      overflow: hidden;
      clip-path: inset(50%);
      white-space: nowrap;
    }
  }
</style>
