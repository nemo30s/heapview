import type { Operation } from "@heapview/content/types";
import { z } from "astro/zod";

const words = (text: string) => text.split(/\s+/).filter((w) => w !== "").length;

/** One chapter of a topic's story, as written in the `story` list of its `index.md` frontmatter. */
export const chapterSchema = z.strictObject({
  title: z.string().min(1),
  /** Plain text; `backticks` mark code. */
  text: z
    .string()
    .min(1)
    .refine((t) => words(t) <= 60, "a chapter has at most 60 words (blueprint, the story)"),
  /** One line of the example program, with an optional `// comment`. */
  code: z
    .string()
    .regex(/^[^\n]+$/, "one line of code")
    .optional(),
  /** The operation the chapter plays, such as `insert(12)`; the last chapter may play none. */
  plays: z.string().min(1).optional(),
});

export type Chapter = z.infer<typeof chapterSchema>;

/** Three to six chapters; every chapter but the last names the operation it plays. */
export const storySchema = z
  .array(chapterSchema)
  .min(3)
  .max(6)
  .refine((chapters) => chapters.slice(0, -1).every((c) => c.plays !== undefined), {
    message: "every chapter but the last names the operation it plays",
  });

/** A chapter with the steps it plays: it starts on `from` and advances to `to`. */
export type StoryChapter = Chapter & { readonly from: number; readonly to: number };

/**
 * The steps each chapter plays: from where the previous chapter stopped, or step 0, to the last
 * step of the operation it names. Operations are matched in order, so a call made twice, such as
 * `push_back(1)`, matches its next occurrence. A chapter that names none plays to the end.
 * @param count The number of steps in the run, its last step.
 */
export function chapterSteps(
  chapters: readonly Chapter[],
  operations: readonly Operation[],
  count: number,
): StoryChapter[] {
  let at = 0;
  let next = 0;
  return chapters.map((c) => {
    const from = at;
    if (c.plays === undefined) {
      at = count;
      return { ...c, from, to: count };
    }
    const found = operations.findIndex((op, i) => i >= next && op.name === c.plays);
    const op = operations[found];
    if (op === undefined) {
      const named = operations.map((o) => o.name).join(", ");
      throw new Error(
        `the chapter "${c.title}" plays ${c.plays}, which the example does not call after the chapters before it; it calls ${named}`,
      );
    }
    next = found + 1;
    at = op.last;
    return { ...c, from, to: op.last };
  });
}
