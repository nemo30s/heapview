// Generated from trace.schema.json by 'pnpm generate'. Do not edit.

export type TraceEventKind =
  | "alloc"
  | "free"
  | "hash"
  | "compare"
  | "link"
  | "unlink"
  | "rehash"
  | "copy"
  | "move"
  | "swap"
  | "write"
  | "visit"
  | "push"
  | "pop"
  | "call"
  | "return";
/**
 * Integers stay within ±(2^53 − 1) so JavaScript reads them exactly; wider values, such as 64-bit hashes, are written as decimal strings.
 */
export type TraceValue = number | string | boolean;

/**
 * Events recorded while instrumented C++ runs, in the order they happened. One event is one step of the visual. See docs/adr/0002-trace-format.md.
 */
export interface Trace {
  /**
   * Major version of this format. Additive changes keep it; anything else bumps it.
   */
  version: 1;
  /**
   * True when the run emitted more events than the trace limit (about 10,000) and the rest were dropped.
   */
  truncated?: boolean;
  events: TraceEvent[];
}
export interface TraceEvent {
  kind: TraceEventKind;
  /**
   * Repository-relative path of the source file that emitted the event.
   */
  file: string;
  /**
   * 1-based line of the emitting call, from std::source_location.
   */
  line: number;
  /**
   * Named values the caption and the visual need for this event.
   */
  data: {
    [k: string]: TraceValue;
  };
}
