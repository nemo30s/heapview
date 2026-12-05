import { existsSync, readdirSync, readFileSync } from "node:fs";
import { Ajv2020 } from "ajv/dist/2020.js";
import { describe, expect, it } from "vitest";
import schema from "../trace.schema.json" with { type: "json" };
import type { Trace } from "../types/trace.ts";

const validate = new Ajv2020({ strict: true, allErrors: true }).compile<Trace>(schema);

function jsonFiles(dir: string): [string, unknown][] {
  const url = new URL(`${dir}/`, import.meta.url);
  if (!existsSync(url)) return [];
  return readdirSync(url)
    .filter((name) => name.endsWith(".json"))
    .map((name) => [name, JSON.parse(readFileSync(new URL(name, url), "utf8"))]);
}

describe("trace.schema.json", () => {
  // Snapshots are written by the C++ trace tests, so this is where C++ output meets the schema.
  it.each([...jsonFiles("fixtures/valid"), ...jsonFiles("snapshots")])("accepts %s", (_, trace) => {
    expect(validate(trace), JSON.stringify(validate.errors)).toBe(true);
  });

  it.each(jsonFiles("fixtures/invalid"))("rejects %s", (_, trace) => {
    expect(validate(trace)).toBe(false);
  });
});
