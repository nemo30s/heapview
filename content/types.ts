import type { Scene } from "@heapview/render";
import type { TraceEvent } from "@heapview/trace";

/** One way to look at a run, such as Picture or Memory (blueprint, rule 6). */
export interface View {
  readonly id: string;
  readonly label: string;
}

/** A running count shown next to the visual as you step (blueprint, rule 7). */
export interface Counter {
  readonly name: string;
  readonly value: number;
  /** Unit after the value, such as "B" for bytes. */
  readonly unit?: string;
}

/**
 * The Cost view: what each operation of the run has cost so far, one row per operation and one
 * column per kind of work, counting only events up to the current step.
 */
export interface CostTable {
  readonly columns: readonly string[];
  readonly rows: readonly { readonly operation: string; readonly counts: readonly number[] }[];
  /** The row the current step belongs to, if any. */
  readonly current: number | undefined;
}

/**
 * One call in the example program, such as `insert(12)`, and the steps its events fill: the step
 * that ends with its first event to the step that ends with its last. A story chapter names the
 * operation it plays, never a step number, so a change to the trace cannot silently break it.
 */
export interface Operation {
  /** The call as the program writes it, without the object, such as `insert(12)`. */
  readonly name: string;
  readonly first: number;
  readonly last: number;
}

/** An input the player offers with one click, chosen to show one case, such as a collision. */
export interface Preset {
  readonly label: string;
  readonly input: string;
}

/**
 * What a topic's visual.ts exports: how to run its example and how to draw and caption each step
 * of the trace. The page owns the player; the topic only maps events to pictures and words.
 */
export interface TopicVisual {
  /** The WebAssembly export that runs the example on the input, such as `hv_vector_calls`. */
  readonly entry: string;
  /** The program the page opens with: 5 to 12 calls chosen to hit the interesting case. */
  readonly defaultInput: string;
  /** Repository path of the source file the events point into, shown next to the visual. */
  readonly source: string;
  /** The first view is the default. */
  readonly views: readonly View[];
  /** What step 0 shows, before the first event. */
  startCaption(input: string): string;
  /** The caption of the step that ends with `events[i]`. */
  caption(events: readonly TraceEvent[], i: number): string;
  /** Presets for the input; the first is `defaultInput`. */
  readonly presets: readonly Preset[];
  /**
   * The name of the moment the step that ends with `events[i]` shows, such as `collision` or
   * `grow`, when it is one worth jumping to: the timeline marks it and "Next interesting" stops.
   */
  moment(events: readonly TraceEvent[], i: number): string | undefined;
  /** The calls of the run in order, which together cover every event: the Cost view's rows and the story's chapters. */
  operations(events: readonly TraceEvent[]): readonly Operation[];
  /** The declaration of the object the program calls, such as `std::unordered_set<int> s(5);`. */
  readonly declaration: string;
  /** The member function the "Inside" tab shows the model of, such as `insert`. */
  readonly call: string;
  /** The picture after `step` events in `view`. */
  scene(view: string, events: readonly TraceEvent[], step: number): Scene;
  /** What the picture shows, for screen readers. */
  title(view: string, input: string): string;
  /** Running counts after `step` events, shown under every view. */
  counters?(events: readonly TraceEvent[], step: number): readonly Counter[];
  /** The Cost view's table after `step` events, for a topic with a view whose id is `cost`. */
  cost?(events: readonly TraceEvent[], step: number): CostTable;
}
