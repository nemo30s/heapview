import { defineCollection } from "astro:content";
import { glob } from "astro/loaders";
import { z } from "astro/zod";
import { storySchema } from "./lib/story";
import { topicSchema } from "./lib/topic";

// Topics are content/<section>/<id>/; the patterns stay out of content/node_modules.
// Both collections key entries by folder, for example `ds/vector`, so a topic's metadata and prose join on id.
const byFolder = ({ entry }: { entry: string }) => entry.replace(/\/[^/]+$/, "");

const topics = defineCollection({
  loader: glob({ base: "../content", pattern: "*/*/topic.yaml", generateId: byFolder }),
  schema: topicSchema,
});

// index.md holds the story in its frontmatter and the prose sections in its body.
const prose = defineCollection({
  loader: glob({ base: "../content", pattern: "*/*/index.md", generateId: byFolder }),
  schema: z.strictObject({ story: storySchema }),
});

export const collections = { topics, prose };
