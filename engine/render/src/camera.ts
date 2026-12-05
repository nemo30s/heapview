import { type Rect, union } from "./geometry";

/** The most the camera magnifies a small picture, so text stays close to its set size. */
export const maxZoom = 1.5;

export interface Camera {
  /** The size the picture keeps for the whole run, so the page around it never shifts. */
  readonly frame: { readonly width: number; readonly height: number };
  /** The part of the picture shown after each step, with the frame's proportions. */
  readonly views: readonly Rect[];
}

/**
 * Where the camera looks at each step of a run. Steps between two changes of memory, an
 * allocation appearing or being freed, form an epoch; the camera fits the shapes of every step in
 * the epoch, so it moves only when memory does (blueprint, rule 3). The frame is the largest
 * epoch at its set size; a smaller epoch is magnified to fill it, up to `maxZoom`, centred across
 * and held at the top, since pictures grow downward as chains and blocks are added; so a step
 * that only adds a row below what is there moves nothing.
 * @param bounds What each step's picture covers, from step 0.
 * @param cuts Whether each step starts a new epoch; step 0 always does.
 */
export function camera(bounds: readonly Rect[], cuts: readonly boolean[]): Camera {
  const epochs: Rect[][] = [];
  bounds.forEach((b, step) => {
    const current = epochs.at(-1);
    if (current === undefined || cuts[step] === true) epochs.push([b]);
    else current.push(b);
  });
  if (epochs.length === 0) throw new RangeError("a camera needs at least one step");

  const fits = epochs.map((steps) => ({ steps, e: union(steps) }));
  const frame = {
    width: Math.max(...fits.map(({ e }) => e.width)),
    height: Math.max(...fits.map(({ e }) => e.height)),
  };
  const views = fits.flatMap(({ steps, e }) => {
    const zoom = Math.min(maxZoom, frame.width / e.width, frame.height / e.height);
    const width = frame.width / zoom;
    const height = frame.height / zoom;
    const view = { x: e.x + (e.width - width) / 2, y: e.y, width, height };
    return steps.map(() => view);
  });
  return { frame, views };
}
