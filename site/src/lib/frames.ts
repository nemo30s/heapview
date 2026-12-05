import type { TopicVisual } from "@heapview/content/types";
import type { Camera, Scene } from "@heapview/render";
import type { Trace, TraceEvent } from "@heapview/trace";
import { validate } from "@heapview/trace/validate";
import { runCamera } from "./camera";
import { type Chapter, chapterSteps, type StoryChapter } from "./story";

/** One still picture of a topic and what it shows, for screen readers. */
export interface Frame {
  readonly scene: Scene;
  readonly title: string;
}

/** The events of a trace snapshot, checked against trace.schema.json. */
function snapshotEvents(trace: string): readonly TraceEvent[] {
  const parsed: unknown = JSON.parse(trace);
  if (!validate(parsed)) throw new Error("The snapshot does not match trace.schema.json");
  return (parsed as Trace).events;
}

/**
 * The picture a topic's example ends on, in its first view. `trace` is the example's snapshot
 * (`tests/snapshots/basic.json`), which the C++ tests keep equal to a run of the default input,
 * so the frame is drawn at build time without running WebAssembly.
 */
export function lastFrame(visual: TopicVisual, trace: string): Frame {
  const events = snapshotEvents(trace);
  const view = visual.views[0]?.id;
  if (view === undefined) throw new Error("The visual has no views");
  return {
    scene: visual.scene(view, events, events.length),
    title: visual.title(view, visual.defaultInput),
  };
}

const visuals = import.meta.glob<TopicVisual>("../../../content/*/*/visual.ts", {
  eager: true,
  import: "visual",
});
const snapshots = import.meta.glob<string>("../../../content/*/*/tests/snapshots/basic.json", {
  eager: true,
  query: "?raw",
  import: "default",
});

function example(folder: string): { visual: TopicVisual; snapshot: string } {
  const visual = visuals[`../../../content/${folder}/visual.ts`];
  const snapshot = snapshots[`../../../content/${folder}/tests/snapshots/basic.json`];
  if (visual === undefined || snapshot === undefined) {
    throw new Error(`content/${folder}/ needs visual.ts and tests/snapshots/basic.json`);
  }
  return { visual, snapshot };
}

/** The visual of the topic in `content/<folder>/` and the events of its example's default run. */
export function exampleRun(folder: string): { visual: TopicVisual; events: readonly TraceEvent[] } {
  const { visual, snapshot } = example(folder);
  return { visual, events: snapshotEvents(snapshot) };
}

/** The frame of the topic in `content/<folder>/`; fails the build when it has none to draw. */
export function topicFrame(folder: string): Frame {
  const { visual, snapshot } = example(folder);
  return lastFrame(visual, snapshot);
}

/** Everything the story needs to draw, worked out at build time from the topic's example. */
export interface StoryRun {
  readonly chapters: readonly StoryChapter[];
  readonly events: readonly TraceEvent[];
  readonly view: string;
  readonly title: string;
  readonly captions: readonly string[];
  readonly camera: Camera;
  /** The picture before any script runs: the end of the first chapter. */
  readonly initial: Scene;
}

/**
 * The story of the topic in `content/<folder>/`, played on its example's trace in the first view.
 * Fails the build when a chapter names an operation the example does not call.
 */
export function storyRun(folder: string, chapters: readonly Chapter[]): StoryRun {
  const { visual, events } = exampleRun(folder);
  const view = visual.views[0]?.id;
  if (view === undefined) throw new Error(`content/${folder}/visual.ts has no views`);
  let played: StoryChapter[];
  try {
    played = chapterSteps(chapters, visual.operations(events), events.length);
  } catch (e) {
    throw new Error(`content/${folder}/index.md: ${e instanceof Error ? e.message : String(e)}`);
  }
  const scene = (step: number) => visual.scene(view, events, step);
  return {
    chapters: played,
    events,
    view,
    title: visual.title(view, visual.defaultInput),
    captions: [
      visual.startCaption(visual.defaultInput),
      ...events.map((_, i) => visual.caption(events, i)),
    ],
    camera: runCamera(events, scene),
    initial: scene(played[0]?.to ?? 0),
  };
}
