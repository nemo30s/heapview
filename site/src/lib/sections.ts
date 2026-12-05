/**
 * The prose sections of `index.md`, in page order (blueprint, anatomy of a topic page, 4 to 6).
 * The other six sections are built from `topic.yaml`.
 */
export const proseSections = ["How it works", "When to use it, and when not", "Gotchas"] as const;

interface Heading {
  depth: number;
  text: string;
}

/** Throws unless the level-2 headings are exactly the prose sections, in order. */
export function assertProseSections(topic: string, headings: readonly Heading[]): void {
  const found = headings.filter((h) => h.depth === 2).map((h) => h.text);
  if (found.join("\n") !== proseSections.join("\n")) {
    throw new Error(
      `${topic}/index.md needs the sections ${proseSections.map((s) => `"${s}"`).join(", ")} in that order, found ${found.map((s) => `"${s}"`).join(", ") || "none"}`,
    );
  }
}
