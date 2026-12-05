import { describe, expect, it } from "vitest";
import { storyRun } from "./frames";
import { type Chapter, chapterSteps, storySchema } from "./story";

const ops = [
  { name: "s(5)", first: 1, last: 2 },
  { name: "insert(1)", first: 3, last: 5 },
  { name: "insert(2)", first: 6, last: 8 },
  { name: "insert(1)", first: 9, last: 10 },
];
const chapter = (plays?: string): Chapter => ({
  title: plays ?? "the end",
  text: "Some words.",
  ...(plays === undefined ? {} : { plays }),
});

describe("chapter steps", () => {
  it("plays each chapter from where the one before stopped to the end of its operation", () => {
    const steps = chapterSteps([chapter("insert(1)"), chapter("insert(2)")], ops, 10);
    expect(steps.map(({ from, to }) => [from, to])).toEqual([
      [0, 5],
      [5, 8],
    ]);
  });

  it("matches an operation the example makes twice to its next call", () => {
    const steps = chapterSteps([chapter("insert(2)"), chapter("insert(1)")], ops, 10);
    expect(steps.at(-1)?.to).toBe(10);
  });

  it("plays to the end for a chapter that names no operation", () => {
    const steps = chapterSteps([chapter("insert(1)"), chapter()], ops, 10);
    expect(steps.at(-1)).toMatchObject({ from: 5, to: 10 });
  });

  it("names the chapter and the calls when an operation is missing or out of order", () => {
    expect(() => chapterSteps([chapter("erase(1)")], ops, 10)).toThrow(
      'the chapter "erase(1)" plays erase(1), which the example does not call after the chapters before it; it calls s(5), insert(1), insert(2), insert(1)',
    );
    expect(() => chapterSteps([chapter("insert(2)"), chapter("s(5)")], ops, 10)).toThrow("s(5)");
  });
});

describe("story schema", () => {
  const three = [chapter("a()"), chapter("b()"), chapter()];

  it("takes three to six chapters, each but the last naming an operation", () => {
    expect(storySchema.safeParse(three).success).toBe(true);
    expect(storySchema.safeParse(three.slice(0, 2)).success).toBe(false);
    expect(storySchema.safeParse([chapter(), ...three]).success).toBe(false);
  });

  it("keeps a chapter to 60 words and its code to one line", () => {
    const long = { ...chapter("a()"), text: Array(61).fill("word").join(" ") };
    expect(storySchema.safeParse([long, ...three.slice(1)]).success).toBe(false);
    const twoLines = { ...chapter("a()"), code: "a();\nb();" };
    expect(storySchema.safeParse([twoLines, ...three.slice(1)]).success).toBe(false);
  });
});

describe("story runs", () => {
  it.each([
    ["ds/vector", ["push_back(3)", "push_back(1)", "push_back(1)", "push_back(5)"]],
    ["ds/hash-set", ["insert(42)", "insert(7)", "insert(12)", "insert(30)"]],
  ])("plays %s's example up to each operation and on to the end", (folder, plays) => {
    const run = storyRun(folder, [...plays.map(chapter), chapter()]);
    expect(run.chapters.at(-1)?.to).toBe(run.events.length);
    for (const c of run.chapters) expect(c.to).toBeGreaterThanOrEqual(c.from);
    expect(run.captions).toHaveLength(run.events.length + 1);
    expect(run.camera.views).toHaveLength(run.events.length + 1);
  });

  it("fails the build with the file to fix when a chapter's operation is missing", () => {
    expect(() => storyRun("ds/vector", [chapter("pop_back()"), chapter()])).toThrow(
      "content/ds/vector/index.md: the chapter",
    );
  });
});
