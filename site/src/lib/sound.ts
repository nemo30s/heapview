import type { TraceEvent } from "@heapview/trace";

/** A short, soft note: a sine wave that rises quickly and fades out. */
export interface Tone {
  /** Pitch in hertz. */
  frequency: number;
  /** Seconds from start to silence. */
  duration: number;
}

/** localStorage key of the reader's choice. Sound is off unless this says "on". */
export const soundKey = "heapview-sound";

/** Whether the saved choice turns sound on. Anything but "on", including nothing, is off. */
export function savedSound(value: string | null): boolean {
  return value === "on";
}

/**
 * Notes of a C major pentatonic scale, which sound pleasant in any order. Related kinds of step
 * share a register: memory low, reading in the middle, writing higher. Frames of a call (`call`,
 * `return`) stay silent; the steps inside them carry the sound.
 */
const notes: Partial<Record<TraceEvent["kind"], number>> = {
  alloc: 261.63,
  free: 196,
  rehash: 220,
  hash: 329.63,
  compare: 293.66,
  visit: 293.66,
  link: 392,
  write: 440,
  copy: 440,
  move: 440,
  swap: 392,
  push: 523.25,
  pop: 349.23,
};

/** Loudness at the peak of every note, kept low so sound stays in the background. */
export const peak = 0.05;

/** The note for a step that ends with an event of this kind, or none for a silent kind. */
export function tone(kind: TraceEvent["kind"]): Tone | undefined {
  const frequency = notes[kind];
  return frequency === undefined ? undefined : { frequency, duration: 0.14 };
}

/** Whether moving from one step to another should sound: only a single step forward does, so a
 * jump or a drag along the timeline never plays a burst of notes. */
export function sounds(from: number, to: number): boolean {
  return to === from + 1;
}

/** Plays a tone through an audio context. Create the context on the reader's press of the toggle,
 * since browsers only let a page start audio after a gesture. */
export function play(context: AudioContext, { frequency, duration }: Tone): void {
  const now = context.currentTime;
  const oscillator = context.createOscillator();
  const gain = context.createGain();
  oscillator.frequency.value = frequency;
  gain.gain.setValueAtTime(0, now);
  gain.gain.linearRampToValueAtTime(peak, now + 0.01);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
  oscillator.connect(gain).connect(context.destination);
  oscillator.start(now);
  oscillator.stop(now + duration);
}
