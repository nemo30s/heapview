import type { Trace, TraceValue } from "@heapview/trace";
import { validate } from "@heapview/trace/validate";

/** One example run: a trace that passed trace.schema.json, or why there is none. */
export type RunResult = { ok: true; trace: Trace } | { ok: false; error: string };

/** Parses what the module returned and checks it against the schema before anything draws it. */
export function parseTrace(json: string): RunResult {
  let data: unknown;
  try {
    data = JSON.parse(json);
  } catch {
    return { ok: false, error: "The module returned text that is not JSON." };
  }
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
  linearSearch(values: string, target: string): RunResult;
}

/** Loads heapview.mjs from `url`; Emscripten finds heapview.wasm next to it. */
export async function loadHeapview(url: URL): Promise<Heapview> {
  const imported: { default: () => Promise<EmscriptenModule> } = await import(
    /* @vite-ignore */ url.href
  );
  const module = await imported.default();
  return {
    linearSearch(values, target) {
      const pointer = module.ccall(
        "hv_linear_search",
        "number",
        ["string", "string"],
        [values, target],
      );
      if (pointer === 0) {
        return {
          ok: false,
          error: "Values and target must be integers separated by commas or spaces, one target.",
        };
      }
      return parseTrace(module.UTF8ToString(pointer));
    },
  };
}
