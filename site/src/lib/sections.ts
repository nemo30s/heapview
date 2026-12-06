/**
 * The prose sections of `index.md`, in page order (blueprint, anatomy of a topic page, 5 and 6).
 * The story is in its frontmatter; the other sections are built from `topic.yaml` and `visual.ts`.
 */
export const proseSections = ["When to use it, and when not", "Watch out for"] as const;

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
