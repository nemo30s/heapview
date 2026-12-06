import { z } from "astro/zod";
import { categoryIds } from "./categories";

const slug = z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, "lowercase words joined by hyphens");

// "O(1)", "O(n log n)", "O(1) amortized"
const bigO = z.string().regex(/^O\(.+\)( amortized)?$/, 'big-O such as "O(log n)"');

// Complexity claims must link to cppreference or the standard (blueprint, rules for sources).
const complexitySourceHosts = ["en.cppreference.com", "eel.is"];

/** One "Good to know" card: a label, a big value with its unit, and a sentence. */
const fact = z.strictObject({
  label: z.string().min(1),
  value: z.string().min(1),
  unit: z.string().min(1),
  /** Plain text; `**bold**` and `backticks` are marked. */
  text: z.string().min(1),
});

/** Schema of `content/<category>/<topic>/topic.yaml`. Unknown keys are rejected to catch typos. */
export const topicSchema = z
  .strictObject({
    id: slug,
    title: z.string().min(1),
    /** One plain sentence on what it does for you, under the title and on the index. */
    summary: z.string().min(1),
    category: z.enum(categoryIds),
    cpp: z.strictObject({
      type: z.string().min(1),
      header: z.string().regex(/^<[a-z_]+>$/, 'a standard header such as "<vector>"'),
    }),
    complexity: z.record(z.string(), z.strictObject({ avg: bigO, worst: bigO })),
    memory: z
      .strictObject({ per_element: z.string().min(1), measured_on: z.string().min(1) })
      .optional(),
    properties: z.strictObject({
      ordered: z.boolean(),
      pointer_stable: z.boolean(),
      contiguous: z.boolean(),
    }),
    related: z.array(slug).default([]),
    compare: z.array(slug).default([]),
    problems: z.array(slug).default([]),
    sources: z.array(z.strictObject({ title: z.string().min(1), url: z.url() })).min(1),
    reviewed: z.coerce.date(),
    /** The page's header chips and "Good to know" cards (blueprint, anatomy of a topic page). */
    glance: z.strictObject({
      /** The headline complexity and one key property, such as "Lookup **O(1)** on average". */
      chips: z.tuple([z.string().min(1), z.string().min(1)]),
      /** The instance the numbers are for, such as `std::unordered_set<int>`. */
      for: z.string().min(1),
      speed: fact,
      memory: fact,
      order: fact,
    }),
  })
  .refine(
    (t) =>
      Object.keys(t.complexity).length === 0 ||
      t.sources.some((s) => complexitySourceHosts.includes(new URL(s.url).hostname)),
    { message: "complexity claims need a cppreference or standard source", path: ["sources"] },
  );

export type Topic = z.infer<typeof topicSchema>;
