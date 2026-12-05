import { describe, expect, it } from "vitest";
import { topicPath } from "./categories";
import { assetPath, withBase } from "./links";

describe("withBase", () => {
  it("joins with or without a trailing slash on the base", () => {
    expect(withBase("/heapview", "ds/vector")).toBe("/heapview/ds/vector/");
    expect(withBase("/heapview/", "/ds/vector/")).toBe("/heapview/ds/vector/");
  });

  it("links the site root", () => {
    expect(withBase("/heapview/", "")).toBe("/heapview/");
  });
});

describe("topicPath", () => {
  it("uses the category's URL segment", () => {
    expect(topicPath("data-structures", "hash-set")).toBe("ds/hash-set");
    expect(topicPath("algorithms", "binary-search")).toBe("algo/binary-search");
  });
});

describe("assetPath", () => {
  it("joins a file without adding a trailing slash", () => {
    expect(assetPath("/heapview/", "wasm/heapview.mjs")).toBe("/heapview/wasm/heapview.mjs");
    expect(assetPath("/heapview", "/wasm/heapview.mjs")).toBe("/heapview/wasm/heapview.mjs");
  });
});
