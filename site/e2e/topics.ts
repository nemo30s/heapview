import { existsSync, readdirSync } from "node:fs";

const content = new URL("../../content/", import.meta.url);

/** Every topic's page path, such as `ds/vector/`, read from content/ so a new topic is tested without editing the tests. */
export const topics: readonly string[] = readdirSync(content, { withFileTypes: true })
  .filter((section) => section.isDirectory() && section.name !== "node_modules")
  .flatMap((section) =>
    readdirSync(new URL(`${section.name}/`, content))
      .filter((id) => existsSync(new URL(`${section.name}/${id}/topic.yaml`, content)))
      .map((id) => `${section.name}/${id}/`),
  );

/** The section index pages that hold topics, such as `ds/`. */
export const sections: readonly string[] = [...new Set(topics.map((t) => `${t.split("/")[0]}/`))];
