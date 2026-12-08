import type { Trace, TraceValue } from "@heapview/trace";
import { validate } from "@heapview/trace/validate";

/** Characters [from, to) of the reader's program, to underline under an error. */
export interface TextSpan {
  readonly from: number;
  readonly to: number;
}

/**
 * One run: a trace that passed trace.schema.json, or why there is none. `at` is where the reader's
 * program went wrong, when the error is about their calls.
 */
export type RunResult = { ok: true; trace: Trace } | { ok: false; error: string; at?: TextSpan };

// The C++ call runners return {"error":{"message","from","to"}} instead of a trace.
function callError(data: unknown): RunResult | undefined {
  if (typeof data !== "object" || data === null || !("error" in data)) return undefined;
  const e: unknown = data.error;
  if (
    typeof e === "object" &&
    e !== null &&
    "message" in e &&
    typeof e.message === "string" &&
    "from" in e &&
    typeof e.from === "number" &&
    "to" in e &&
    typeof e.to === "number"
  ) {
    return { ok: false, error: e.message, at: { from: e.from, to: e.to } };
  }
  return { ok: false, error: "The module returned an error it could not describe." };
}

/** Parses what the module returned and checks it against the schema before anything draws it. */
export function parseTrace(json: string): RunResult {
  let data: unknown;
  try {
    data = JSON.parse(json);
  } catch {
    return { ok: false, error: "The module returned text that is not JSON." };
  }
  const refused = callError(data);
  if (refused !== undefined) return refused;
  if (!validate(data)) {
    const reasons = (validate.errors ?? []).map(
      (e) => `${e.instancePath || "/"} ${e.message ?? "is invalid"}`,
    );
    return {
      ok: false,
      error: `The trace does not match trace.schema.json: ${reasons.join("; ")}`,
    };
  }
  return { ok: true, trace: data };
}

/** An event's data as `index=3 value=16`, in the order the C++ wrote it. */
export function formatData(data: Readonly<Record<string, TraceValue>>): string {
  return Object.entries(data)
    .map(([name, value]) => `${name}=${String(value)}`)
    .join(" ");
}

// The part of the Emscripten module object this site uses.
interface EmscriptenModule {
  ccall(name: string, returnType: "number", argTypes: string[], args: string[]): number;
  UTF8ToString(pointer: number): string;
}

/** The precompiled examples in heapview.mjs. */
export interface Heapview {
  /** Calls the export `entry`, such as `hv_vector_push_back`, with string arguments. */
  run(entry: string, args: readonly string[]): RunResult;
}

/** Loads heapview.mjs from `url`; Emscripten finds heapview.wasm next to it. */
export async function loadHeapview(url: URL): Promise<Heapview> {
  const imported: { default: () => Promise<EmscriptenModule> } = await import(
    /* @vite-ignore */ url.href
  );
  const module = await imported.default();
  return {
    run(entry, args) {
      const pointer = module.ccall(
        entry,
        "number",
        args.map(() => "string"),
        [...args],
      );
      if (pointer === 0) {
        return {
          ok: false,
          error: "The input could not be read. Use integers separated by commas or spaces.",
        };
      }
      return parseTrace(module.UTF8ToString(pointer));
    },
  };
}
