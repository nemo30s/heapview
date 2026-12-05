import type { TopicVisual } from "@heapview/content/types";
import type { Scene } from "@heapview/render";
import type { Trace } from "@heapview/trace";
import { validate } from "@heapview/trace/validate";

/** One still picture of a topic and what it shows, for screen readers. */
export interface Frame {
  readonly scene: Scene;
  readonly title: string;
}

/**
 * The picture a topic's example ends on, in its first view. `trace` is the example's snapshot
 * (`tests/snapshots/basic.json`), which the C++ tests keep equal to a run of the default input,
 * so the frame is drawn at build time without running WebAssembly.
 */
export function lastFrame(visual: TopicVisual, trace: string): Frame {
  const parsed: unknown = JSON.parse(trace);
  if (!validate(parsed)) throw new Error("The snapshot does not match trace.schema.json");
  const { events } = parsed as Trace;
  const view = visual.views[0]?.id;
  if (view === undefined) throw new Error("The visual has no views");
  // A still picture has no later steps to keep room for, so it drops the extent and fits its shapes.
  const { extent: _, ...scene } = visual.scene(view, events, events.length);
  return { scene, title: visual.title(view, visual.defaultInput) };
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

/** The frame of the topic in `content/<folder>/`; fails the build when it has none to draw. */
export function topicFrame(folder: string): Frame {
  const visual = visuals[`../../../content/${folder}/visual.ts`];
  const snapshot = snapshots[`../../../content/${folder}/tests/snapshots/basic.json`];
  if (visual === undefined || snapshot === undefined) {
    throw new Error(
      `content/${folder}/ needs visual.ts and tests/snapshots/basic.json for its frame`,
    );
  }
  return lastFrame(visual, snapshot);
}
