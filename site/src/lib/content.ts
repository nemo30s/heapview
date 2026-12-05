import { type CollectionEntry, getCollection } from "astro:content";
import { type Category, categories, topicPath } from "./categories";

export interface LoadedTopic {
  entry: CollectionEntry<"topics">;
  prose: CollectionEntry<"prose">;
}

/**
 * Every topic with its prose, sorted by title. Fails the build when a folder does not match its
 * category and id, or when a topic has no `index.md`.
 */
export async function loadTopics(): Promise<LoadedTopic[]> {
  const prose = new Map((await getCollection("prose")).map((p) => [p.id, p]));
  const topics = (await getCollection("topics")).map((entry) => {
    const expected = topicPath(entry.data.category, entry.data.id);
    if (entry.id !== expected) {
      throw new Error(`content/${entry.id}/topic.yaml belongs in content/${expected}/`);
    }
    const text = prose.get(entry.id);
    if (text === undefined) throw new Error(`content/${entry.id}/ has no index.md`);
    return { entry, prose: text };
  });
  return topics.sort((a, b) => a.entry.data.title.localeCompare(b.entry.data.title));
}

/** Categories that have at least one topic, in site order, with their topics. */
export function groupByCategory(topics: readonly LoadedTopic[]) {
  return categories
    .map((category: Category) => ({
      category,
      topics: topics.filter((t) => t.entry.data.category === category.id),
    }))
    .filter((group) => group.topics.length > 0);
}
