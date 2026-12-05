import { type Camera, camera, type Scene, sceneBounds } from "@heapview/render";
import type { TraceEvent } from "@heapview/trace";

/**
 * The camera for a run of `events` drawn by `scene`: it fits each stretch between two changes of
 * memory and moves only when an allocation appears or is freed (blueprint, rule 3).
 */
export function runCamera(events: readonly TraceEvent[], scene: (step: number) => Scene): Camera {
  return camera(
    Array.from({ length: events.length + 1 }, (_, step) => sceneBounds(scene(step))),
    [false, ...events.map((e) => e.kind === "alloc" || e.kind === "free")],
  );
}
