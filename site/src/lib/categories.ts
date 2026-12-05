/**
 * Topic categories and their URL segment, from the blueprint's site structure.
 * Problems, comparisons and tools have their own page shapes and are not topics.
 */
export const categories = [
  { id: "data-structures", path: "ds", title: "Data structures" },
  { id: "algorithms", path: "algo", title: "Algorithms" },
  { id: "patterns", path: "patterns", title: "Patterns" },
  { id: "complexity", path: "complexity", title: "Complexity" },
  { id: "memory", path: "memory", title: "Memory and hardware" },
  { id: "cpp", path: "cpp", title: "Modern C++" },
  { id: "concurrency", path: "concurrency", title: "Concurrency" },
  { id: "lowlatency", path: "lowlatency", title: "Low-latency" },
] as const;

export type Category = (typeof categories)[number];
export type CategoryId = Category["id"];

export const categoryIds = categories.map((c) => c.id) as [CategoryId, ...CategoryId[]];

/** The category for an id that the topic schema has already validated. */
export function categoryOf(id: CategoryId): Category {
  const category = categories.find((c) => c.id === id);
  if (category === undefined) throw new Error(`Unknown category "${id}"`);
  return category;
}

/** Path of a topic relative to `content/` and to the site root, for example `ds/vector`. */
export function topicPath(category: CategoryId, id: string): string {
  return `${categoryOf(category).path}/${id}`;
}
