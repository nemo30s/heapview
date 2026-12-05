import { describe, expect, it } from "vitest";
import { topicFrame } from "./frames";

describe("topic frames", () => {
  it.each(["ds/vector", "ds/hash-set"])("draws the end of %s's example", (folder) => {
    const { scene, title } = topicFrame(folder);
    expect(title).not.toBe("");
    expect((scene.rows ?? []).length + (scene.nodes ?? []).length).toBeGreaterThan(0);
    expect(scene.extent).toBeUndefined();
  });

  it("names what a topic is missing", () => {
    expect(() => topicFrame("ds/nowhere")).toThrow("content/ds/nowhere/ needs visual.ts");
  });
});
