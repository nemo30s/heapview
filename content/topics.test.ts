import { existsSync, readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import type { TopicVisual } from "./types";

// The anatomy every topic shares (docs/adr/0004-topic-anatomy.md), checked so a new topic cannot
// leave out a part or a registration that the tests of the others would not notice.
const root = new URL("..", import.meta.url);
const read = (path: string) => readFileSync(new URL(path, root), "utf8");

const topics = readdirSync(new URL("content/", root), { withFileTypes: true })
  .filter((section) => section.isDirectory() && section.name !== "node_modules")
  .flatMap((section) =>
    readdirSync(new URL(`content/${section.name}/`, root)).map((id) => `${section.name}/${id}`),
  )
  .filter((topic) => existsSync(new URL(`content/${topic}/topic.yaml`, root)));

// The path is only known at run time, which Vite's import analysis cannot follow.
const load = (topic: string): Promise<{ visual: TopicVisual }> =>
  import(/* @vite-ignore */ new URL(`content/${topic}/visual.ts`, root).href);

const parts = [
  "topic.yaml",
  "index.md",
  "impl.hpp",
  "examples/calls.hpp",
  "examples/calls.cpp",
  "CMakeLists.txt",
  "visual.ts",
  "visual.test.ts",
];

it("finds the topics, each id once across sections", () => {
  expect(topics).toContain("ds/vector");
  const ids = topics.map((topic) => topic.split("/")[1]);
  expect(new Set(ids).size).toBe(ids.length);
});

describe.each(topics)("%s", (topic) => {
  const dir = `content/${topic}/`;

  it("has every part of a topic", () => {
    expect(parts.filter((part) => !existsSync(new URL(dir + part, root)))).toEqual([]);
    const tests = readdirSync(new URL(`${dir}tests/`, root));
    expect(tests.some((file) => file.endsWith("_test.cpp"))).toBe(true);
    expect(readdirSync(new URL(`${dir}tests/snapshots/`, root)).length).toBeGreaterThan(0);
  });

  it("is built, and its runner is exported to the page", async () => {
    const { visual } = await load(topic);
    expect(read("CMakeLists.txt")).toContain(`add_subdirectory(content/${topic})`);
    expect(read("engine/wasm/CMakeLists.txt")).toMatch(
      new RegExp(`EXPORTED_FUNCTIONS=.*_${visual.entry}\\b`),
    );
    expect(read("engine/wasm/api.cpp")).toContain(`extern "C" const char* ${visual.entry}(`);
  });

  it("opens with 5 to 12 calls, and no preset runs past 12, one call per line", async () => {
    const { visual } = await load(topic);
    expect(visual.presets[0]?.input).toBe(visual.defaultInput);
    expect(new Set(visual.presets.map((p) => p.label)).size).toBe(visual.presets.length);
    // Each preset as its label and statement count, so a failure names the preset at fault. The
    // default program hits the interesting case; a preset may show one moment in fewer calls.
    const counts = visual.presets.map(({ label, input }, i) => {
      const lines = input.split("\n").filter((line) => line.trim() !== "");
      const oneEach = lines.every((line) => line.trim().split(";").length === 2);
      const fits = oneEach && lines.length >= (i === 0 ? 5 : 1) && lines.length <= 12;
      return fits ? undefined : `${label}: ${oneEach ? lines.length : "not one call per line"}`;
    });
    expect(counts.filter((c) => c !== undefined)).toEqual([]);
  });
});
