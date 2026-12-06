import { describe, expect, it } from "vitest";
import { topicSchema } from "./topic";

const valid = {
  id: "vector",
  title: "Vector",
  summary: "A growable array.",
  category: "data-structures",
  cpp: { type: "std::vector<T>", header: "<vector>" },
  complexity: { push_back: { avg: "O(1) amortized", worst: "O(n)" } },
  properties: { ordered: false, pointer_stable: false, contiguous: true },
  sources: [{ title: "cppreference", url: "https://en.cppreference.com/w/cpp/container/vector" }],
  reviewed: "2026-12-05",
  glance: {
    chips: ["Access **O(1)**", "Elements are **contiguous**"],
    for: "std::vector<int>",
    speed: { label: "Access", value: "O(1)", unit: "by index", text: "Some words." },
    memory: { label: "Memory", value: "4 B", unit: "per int", text: "Some words." },
    order: { label: "Order", value: "Yours", unit: "as inserted", text: "Some words." },
  },
};

describe("topicSchema", () => {
  it("accepts a complete topic and defaults the link lists", () => {
    const topic = topicSchema.parse(valid);
    expect(topic.problems).toEqual([]);
    expect(topic.reviewed.toISOString().slice(0, 10)).toBe("2026-12-05");
  });

  it("takes exactly two chips, the headline complexity and one key property", () => {
    const chips = (list: string[]) => ({ ...valid, glance: { ...valid.glance, chips: list } });
    expect(topicSchema.safeParse(chips(["a"])).success).toBe(false);
    expect(topicSchema.safeParse(chips(["a", "b", "c"])).success).toBe(false);
  });

  it("rejects unknown keys", () => {
    expect(topicSchema.safeParse({ ...valid, complexty: {} }).success).toBe(false);
  });

  it("rejects a complexity that is not big-O", () => {
    const complexity = { push_back: { avg: "fast", worst: "O(n)" } };
    expect(topicSchema.safeParse({ ...valid, complexity }).success).toBe(false);
  });

  it("rejects an unknown category", () => {
    expect(topicSchema.safeParse({ ...valid, category: "misc" }).success).toBe(false);
  });

  it("requires a cppreference or standard source for complexity claims", () => {
    const sources = [{ title: "blog", url: "https://example.com/vector" }];
    expect(topicSchema.safeParse({ ...valid, sources }).success).toBe(false);
  });
});
