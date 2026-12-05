import { existsSync, globSync, readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { validate } from "../types/validate.js";

function jsonFiles(dir: string): [string, unknown][] {
  const url = new URL(`${dir}/`, import.meta.url);
  if (!existsSync(url)) return [];
  return readdirSync(url)
    .filter((name) => name.endsWith(".json"))
    .map((name) => [name, JSON.parse(readFileSync(new URL(name, url), "utf8"))]);
}

// Snapshots each topic's C++ tests write, such as content/ds/vector/tests/snapshots/basic.json.
function topicSnapshots(): [string, unknown][] {
  const root = new URL("../../../", import.meta.url);
  return globSync("content/*/*/tests/snapshots/*.json", { cwd: root }).map((path) => [
    path,
    JSON.parse(readFileSync(new URL(path, root), "utf8")),
  ]);
}

// The compiled validator the site ships; CI keeps it in step with trace.schema.json.
describe("trace.schema.json", () => {
  // Snapshots are written by the C++ trace tests, so this is where C++ output meets the schema.
  it.each([...jsonFiles("fixtures/valid"), ...jsonFiles("snapshots"), ...topicSnapshots()])(
    "accepts %s",
    (_, trace) => {
      expect(validate(trace), JSON.stringify(validate.errors)).toBe(true);
    },
  );

  it.each(jsonFiles("fixtures/invalid"))("rejects %s", (_, trace) => {
    expect(validate(trace)).toBe(false);
  });
});
