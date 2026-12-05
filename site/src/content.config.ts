import { defineCollection } from "astro:content";
import { glob } from "astro/loaders";
import { topicSchema } from "./lib/topic";

// Both collections key entries by folder, for example `ds/vector`, so a topic's metadata and prose join on id.
const byFolder = ({ entry }: { entry: string }) => entry.replace(/\/[^/]+$/, "");

const topics = defineCollection({
  loader: glob({ base: "../content", pattern: "**/topic.yaml", generateId: byFolder }),
  schema: topicSchema,
});

const prose = defineCollection({
  loader: glob({ base: "../content", pattern: "**/index.md", generateId: byFolder }),
});

export const collections = { topics, prose };
