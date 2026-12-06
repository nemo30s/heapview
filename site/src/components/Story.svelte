<script lang="ts">
import type { TopicVisual } from "@heapview/content/types";
import type { Camera, Scene } from "@heapview/render";
import type { TraceEvent } from "@heapview/trace";
import { onMount, untrack } from "svelte";
import type { StoryChapter } from "../lib/story";
import Figure from "./render/Figure.svelte";

interface Props {
  /** The topic folder under content/, such as `ds/hash-set`, whose visual draws the steps. */
  topic: string;
  /** The view the story is drawn in. */
  view: string;
  /** What the picture shows, for screen readers. */
  title: string;
  chapters: readonly StoryChapter[];
  /** The example's events; each chapter plays a stretch of them. */
  events: readonly TraceEvent[];
  /** The caption of every step, from step 0. */
  captions: readonly string[];
  camera: Camera;
  /** The picture drawn before the visual loads: the end of the first chapter. */
  initial: Scene;
}

let { topic, view, title, chapters, events, captions, camera, initial }: Props = $props();
const id = $props.id();

/** Pause between two steps of a chapter, shorter than the player's: the story shows the gist. */
const interval = 700;

// Each topic's visual is its own chunk; the player on the same page loads the same one.
const visuals = import.meta.glob<{ visual: TopicVisual }>("../../../content/*/*/visual.ts");
let visual = $state.raw<TopicVisual>();
// The page opens on the first chapter, already played, which is also what it shows without script.
let active = $state(0);
let step = $state(untrack(() => chapters[0]?.to ?? 0));
const scene = $derived(visual === undefined ? initial : visual.scene(view, events, step));
const shot = $derived(camera.views[step]);
const articles: HTMLElement[] = $state([]);
let section = $state<HTMLElement>();

/** Plays chapter `i` from its first step, or shows its last at once when motion is reduced. */
function play(i: number) {
  const chapter = chapters[i];
  if (chapter === undefined) return;
  active = i;
  step = matchMedia("(prefers-reduced-motion: reduce)").matches ? chapter.to : chapter.from;
}

$effect(() => {
  const chapter = chapters[active];
  if (visual === undefined || chapter === undefined || step >= chapter.to) return;
  const timer = setTimeout(() => step++, interval);
  return () => clearTimeout(timer);
});

onMount(() => {
  let started = false;
  // A chapter plays when it crosses a band just below the middle of the screen, which on a phone
  // is clear of the picture pinned above it.
  const chapter = new IntersectionObserver(
    (entries) => {
      for (const e of entries) {
        const i = articles.indexOf(e.target as HTMLElement);
        if (e.isIntersecting && i !== active) {
          started = true;
          play(i);
        }
      }
    },
    { rootMargin: "-50% 0px -40% 0px" },
  );
  // The first chapter is already on screen when the page opens, above the band or in it, so it
  // plays once the story itself comes into view.
  const story = new IntersectionObserver(
    (entries) => {
      if (!entries.some((e) => e.isIntersecting)) return;
      if (!started) play(0);
      started = true;
      story.disconnect();
    },
    // The section is screens tall, so it counts as in view once it reaches the top 80% of the screen.
    { rootMargin: "0px 0px -20% 0px" },
  );
  // Observing starts once the visual has loaded, so a chapter plays with its pictures in step.
  const load = visuals[`../../../content/${topic}/visual.ts`];
  let gone = false;
  load?.().then((m) => {
    if (gone) return;
    visual = m.visual;
    if (section !== undefined) story.observe(section);
    for (const a of articles) chapter.observe(a);
  });
  return () => {
    gone = true;
    chapter.disconnect();
    story.disconnect();
  };
});

// `code` spans in a chapter's text, and the comment after `//` in its line of code.
const spans = (text: string) => text.split("`").map((part, i) => ({ part, code: i % 2 === 1 }));
const comment = (code: string) => {
  const at = code.indexOf("//");
  return at === -1 ? [code, ""] : [code.slice(0, at), code.slice(at)];
};
</script>

<section class="story" aria-labelledby="{id}-heading" bind:this={section}>
  <h2 id="{id}-heading" class="visually-hidden">The idea, step by step</h2>
  <div class="chapters">
    {#each chapters as chapter, i (i)}
      <article bind:this={articles[i]} class:on={i === active} aria-current={i === active ? "step" : undefined}>
        <div class="n" aria-hidden="true">{String(i + 1).padStart(2, "0")}</div>
        <h3><button type="button" onclick={() => play(i)}>{chapter.title}</button></h3>
        <p>
          {#each spans(chapter.text) as s, j (j)}{#if s.code}<code>{s.part}</code>{:else}{s.part}{/if}{/each}
        </p>
        {#if chapter.code !== undefined}
          {@const [code, note] = comment(chapter.code)}
          <pre><code>{code}{#if note}<i>{note}</i>{/if}</code></pre>
        {/if}
      </article>
    {/each}
  </div>
  <div class="pin">
    <div class="card">
      <div class="stage">
        <Figure {scene} {title} camera={shot === undefined ? undefined : { frame: camera.frame, view: shot }} />
      </div>
      <p class="caption">{captions[step]}</p>
    </div>
  </div>
</section>

<style>
  .story {
    display: grid;
    grid-template-columns: minmax(0, 400px) minmax(0, 1fr);
    gap: 56px;
    padding: 24px 0 48px;
  }

  .chapters {
    display: flex;
    flex-direction: column;
    gap: 28vh;
    padding: 8vh 0 30vh;
  }

  /* The chapter playing sits on a card; the others stay on the page, in text colours that keep
     their contrast rather than fading. */
  article {
    padding: 22px 24px;
    border: 1px solid transparent;
    border-radius: var(--r);
    color: var(--ink-2);
    transition:
      background 0.3s,
      border-color 0.3s,
      color 0.3s;
  }

  article.on {
    border-color: var(--line-2);
    background: var(--surface);
    box-shadow: 3px 3px 0 var(--line);
    color: var(--ink);
  }

  .n {
    color: var(--ink-3);
    font: 500 13px var(--font-mono);
  }

  h3 {
    margin: 4px 0 8px;
    font-size: 22px;
  }

  h3 button {
    padding: 0;
    border: none;
    background: none;
    color: inherit;
    font: inherit;
    text-align: start;
    cursor: pointer;
  }

  article p {
    margin: 0;
    color: var(--ink-2);
  }

  pre {
    margin: 14px 0 0;
    padding: 10px 12px;
    border-radius: var(--r-sm);
    background: var(--sunk);
    font: 14px / 1.5 var(--font-mono);
    white-space: pre-wrap;
  }

  pre i {
    color: var(--ink-3);
    font-style: normal;
  }

  .pin {
    position: sticky;
    top: 76px;
    align-self: start;
  }

  .card {
    border: 1px solid var(--line);
    border-radius: var(--r);
    background: var(--surface);
  }

  /* The picture keeps the camera's size, shrinking to fit but never blown up past it. */
  .stage {
    display: grid;
    place-items: center;
    padding: 16px;
  }

  .stage :global(svg) {
    max-height: min(62vh, 560px);
    width: auto;
  }

  .caption {
    min-height: 4.5em;
    margin: 0;
    padding: 14px 20px;
    border-top: 1px solid var(--line);
    color: var(--ink-2);
    font-size: 15px;
  }

  @media (width < 960px) {
    .story {
      grid-template-columns: minmax(0, 1fr);
      gap: 0;
    }

    /* On a phone the picture pins to the top and the chapters scroll under it. */
    .pin {
      top: 60px;
      z-index: 2;
      order: -1;
    }

    /* The picture keeps at least 80% of its size, so its text stays legible, and scrolls inside a
       box short enough to leave the chapter in view below it. */
    .stage {
      place-items: start;
      max-height: 34vh;
      overflow: auto;
      padding: 8px;
    }

    .stage :global(svg) {
      width: max(100%, calc(var(--w) * 0.8px));
      max-width: calc(var(--w) * 1px);
      max-height: none;
    }

    .caption {
      min-height: 0;
      padding: 8px 12px;
      font-size: 14px;
    }

    .chapters {
      gap: 30vh;
      padding-top: 6vh;
    }
  }

  @media (prefers-reduced-motion: reduce) {
    article {
      transition: none;
    }
  }
</style>
