import type { TraceEvent } from "@heapview/trace";
import type { TextSpan } from "./heapview";

/**
 * The step model behind every player. Step 0 is the state before the first event; step k (1 to
 * `count`) is the state right after event k - 1, so one step is one event (blueprint, rule 4).
 */
export interface PlayerState {
  readonly step: number;
  readonly count: number;
  readonly playing: boolean;
  readonly speed: Speed;
  /** Steps worth jumping to, ascending, such as a swap or a pointer change. */
  readonly interesting: readonly number[];
}

/** Playback speeds; 1 plays one step per `baseInterval` milliseconds. */
export const speeds = [0.5, 1, 2, 4] as const;
export type Speed = (typeof speeds)[number];

/** Milliseconds per step at speed 1: long enough to read a one-line caption. */
export const baseInterval = 1000;

export type PlayerAction =
  | { readonly type: "first" | "last" | "back" | "forward" | "interesting" | "toggle" | "tick" }
  | { readonly type: "seek"; readonly step: number }
  | { readonly type: "speed"; readonly speed: Speed };

/** A paused player over `count` events at `step`, clamped into range. */
export function createPlayer(
  count: number,
  step = 0,
  interesting: readonly number[] = [],
): PlayerState {
  return { step: clampStep(step, count), count, playing: false, speed: 1, interesting };
}

/** A named moment on the timeline, such as a collision. */
export interface Marker {
  readonly step: number;
  readonly name: string;
}

/** The markers of a run: each step that ends with an event `moment` names. */
export function markers(
  events: readonly TraceEvent[],
  moment: (events: readonly TraceEvent[], i: number) => string | undefined,
): Marker[] {
  return events.flatMap((_, i) => {
    const name = moment(events, i);
    return name === undefined ? [] : [{ step: i + 1, name }];
  });
}

/** Space kept between two labels on the timeline, in pixels. */
const labelGap = 8;

/**
 * Which markers show their name under the timeline: each name once, on its first marker whose
 * label, centred on it, clears the label before. The others stay quiet dots, so close moments
 * never print over each other.
 * @param at Where a step sits on the timeline, in pixels.
 * @param width The width of a name's label, in pixels.
 */
export function labelled(
  marks: readonly Marker[],
  at: (step: number) => number,
  width: (name: string) => number,
): Set<number> {
  const shown = new Set<string>();
  const steps = new Set<number>();
  let end = Number.NEGATIVE_INFINITY;
  for (const m of marks) {
    const x = at(m.step);
    const half = width(m.name) / 2;
    if (shown.has(m.name) || x - half < end) continue;
    shown.add(m.name);
    steps.add(m.step);
    end = x + half + labelGap;
  }
  return steps;
}

/**
 * What the reader's program runs at `step`: the span of the statement whose `call` came last, or
 * the declaration while the constructor runs, or nothing at step 0.
 */
export function runningCall(
  events: readonly TraceEvent[],
  step: number,
): TextSpan | "declaration" | undefined {
  const call = events.slice(0, step).findLast((e) => e.kind === "call");
  if (call === undefined) return undefined;
  const { from, to } = call.data;
  return typeof from === "number" && typeof to === "number" ? { from, to } : "declaration";
}

/** `step` as a whole number in 0..count. */
export function clampStep(step: number, count: number): number {
  return Number.isFinite(step) ? Math.min(Math.max(Math.trunc(step), 0), count) : 0;
}

/** The state after `action`. Every action except `tick` and `toggle` pauses playback. */
export function update(state: PlayerState, action: PlayerAction): PlayerState {
  const at = (step: number): PlayerState => ({
    ...state,
    step: clampStep(step, state.count),
    playing: false,
  });
  switch (action.type) {
    case "first":
      return at(0);
    case "last":
      return at(state.count);
    case "back":
      return at(state.step - 1);
    case "forward":
      return at(state.step + 1);
    case "seek":
      return at(action.step);
    case "interesting":
      return at(state.interesting.find((s) => s > state.step) ?? state.count);
    case "speed":
      return { ...state, speed: action.speed };
    case "toggle":
      if (state.playing) return { ...state, playing: false };
      // Playing from the end starts over, as a media player does.
      return { ...state, playing: true, step: state.step === state.count ? 0 : state.step };
    case "tick":
      if (!state.playing) return state;
      return state.step + 1 >= state.count
        ? { ...state, step: state.count, playing: false }
        : { ...state, step: state.step + 1 };
  }
}
