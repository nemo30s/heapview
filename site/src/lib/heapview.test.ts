import { existsSync, readFileSync } from "node:fs";
import { visual as hashSet } from "@heapview/content/ds/hash-set/visual";
import { visual as vector } from "@heapview/content/ds/vector/visual";
import { describe, expect, it } from "vitest";
import { formatData, loadHeapview, parseTrace } from "./heapview";

const moduleUrl = new URL("../../public/wasm/heapview.mjs", import.meta.url);
const built = existsSync(moduleUrl);

describe("parseTrace", () => {
  it("accepts a trace that matches the schema", () => {
    const result = parseTrace('{"version":1,"truncated":false,"events":[]}');
    expect(result).toEqual({ ok: true, trace: { version: 1, truncated: false, events: [] } });
  });

  it("rejects text that is not JSON", () => {
    expect(parseTrace("{").ok).toBe(false);
  });

  it("passes on a call error with the text to underline", () => {
    expect(
      parseTrace('{"error":{"message":"Expected ; to end the call.","from":11,"to":11}}'),
    ).toEqual({
      ok: false,
      error: "Expected ; to end the call.",
      at: { from: 11, to: 11 },
    });
    expect(parseTrace('{"error":"broken"}').ok).toBe(false);
  });

  it("names what breaks the schema", () => {
    const result = parseTrace('{"version":2,"events":[]}');
    expect(result.ok).toBe(false);
    expect(!result.ok && result.error).toContain("/version");
  });
});

describe("formatData", () => {
  it("keeps the order the C++ wrote", () => {
    expect(formatData({ index: 3, value: 16, equal: true })).toBe("index=3 value=16 equal=true");
  });
});

// The module is built by `cmake --workflow --preset wasm`; CI sets HV_REQUIRE_WASM so it never
// silently skips there.
describe("heapview.mjs", () => {
  it.runIf(process.env["HV_REQUIRE_WASM"] === "1")("is built", () => {
    expect(built).toBe(true);
  });

  it.runIf(built)("runs linear search and returns a schema-valid trace", async () => {
    const heapview = await loadHeapview(moduleUrl);
    const result = heapview.run("hv_linear_search", ["4, 8, 15, 16, 23, 42", "16"]);
    if (!result.ok) throw new Error(result.error);
    expect(result.trace.events.map((e) => e.kind)).toEqual([
      "compare",
      "compare",
      "compare",
      "compare",
      "return",
    ]);
    expect(result.trace.events[4]?.data).toEqual({ index: 3 });
    expect(result.trace.events[0]?.file).toBe("engine/wasm/examples/linear_search.cpp");
  });

  it.runIf(built)("runs typed calls, each one a call step before the model's steps", async () => {
    const heapview = await loadHeapview(moduleUrl);
    const result = heapview.run("hv_hash_set_calls", ["s.insert(17); s.erase(17);"]);
    if (!result.ok) throw new Error(result.error);
    const calls = result.trace.events.filter((e) => e.kind === "call" && "statement" in e.data);
    expect(calls.map((e) => e.data["function"])).toEqual(["insert", "erase"]);
    expect(calls[1]?.data).toMatchObject({ statement: 1, from: 14, to: 25 });
    expect(result.trace.events.at(-1)?.kind).toBe("free");
    expect(heapview.run("hv_vector_calls", ["v.pop_back();"])).toMatchObject({
      ok: false,
      at: { from: 0, to: 12 },
    });
  });

  it.runIf(built)("refuses input it cannot parse", async () => {
    const heapview = await loadHeapview(moduleUrl);
    expect(heapview.run("hv_linear_search", ["4, x", "16"]).ok).toBe(false);
    expect(heapview.run("hv_linear_search", ["4", "1 2"]).ok).toBe(false);
  });

  it.runIf(built)("stops at the trace limit on a long input", async () => {
    const heapview = await loadHeapview(moduleUrl);
    const values = Array.from({ length: 10_050 }, (_, i) => i).join(",");
    const result = heapview.run("hv_linear_search", [values, "-1"]);
    if (!result.ok) throw new Error(result.error);
    expect(result.trace.truncated).toBe(true);
    expect(result.trace.events).toHaveLength(10_000);
  });

  it.runIf(built)(
    "runs the vector page's programs exactly as the native snapshots record them",
    async () => {
      const heapview = await loadHeapview(moduleUrl);
      const snapshot = (file: string) =>
        JSON.parse(
          readFileSync(
            new URL(`../../../content/ds/vector/tests/snapshots/${file}`, import.meta.url),
            "utf8",
          ),
        );
      const run = (program: string) => {
        const result = heapview.run(vector.entry, [program]);
        if (!result.ok) throw new Error(result.error);
        return result.trace;
      };
      expect(run(vector.defaultInput)).toEqual(snapshot("basic.json"));
      const shrink = vector.presets.find((p) => p.label === "Shrink and resize");
      expect(run(shrink?.input ?? "")).toEqual(snapshot("shrink_resize.json"));
      expect(heapview.run(vector.entry, ["v.push_back(3000000000);"]).ok).toBe(false);
    },
  );

  // WebAssembly has 32-bit size_t; the model computes in 64 bits, so the trace must be the one the
  // native tests snapshot on x86-64, byte counts and hashes included.
  it.runIf(built)(
    "runs the hash set page's programs exactly as the native snapshots record them",
    async () => {
      const heapview = await loadHeapview(moduleUrl);
      const snapshot = (file: string) =>
        JSON.parse(
          readFileSync(
            new URL(`../../../content/ds/hash-set/tests/snapshots/${file}`, import.meta.url),
            "utf8",
          ),
        );
      const run = (program: string) => {
        const result = heapview.run(hashSet.entry, [program]);
        if (!result.ok) throw new Error(result.error);
        return result.trace;
      };
      expect(run(hashSet.defaultInput)).toEqual(snapshot("basic.json"));
      const findErase = hashSet.presets.find((p) => p.label === "Find and erase");
      expect(run(findErase?.input ?? "")).toEqual(snapshot("find_erase.json"));
      expect(run("s.insert(-1);").events).not.toHaveLength(0);
    },
  );
});
