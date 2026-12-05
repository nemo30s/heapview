import { describe, expect, it } from "vitest";
import { opensSearch, toHit } from "./search";

const key = (
  key: string,
  mods: Partial<Record<"metaKey" | "ctrlKey" | "altKey" | "shiftKey", boolean>> = {},
) => ({
  key,
  metaKey: false,
  ctrlKey: false,
  altKey: false,
  shiftKey: false,
  ...mods,
});

describe("search shortcuts", () => {
  it("opens with ⌘K or Ctrl+K, even while typing", () => {
    expect(opensSearch(key("k", { metaKey: true }), true)).toBe(true);
    expect(opensSearch(key("K", { ctrlKey: true }), false)).toBe(true);
  });

  it("opens with / only when the reader is not typing", () => {
    expect(opensSearch(key("/"), false)).toBe(true);
    expect(opensSearch(key("/"), true)).toBe(false);
  });

  it("leaves other keys and modified keys alone", () => {
    expect(opensSearch(key("k"), false)).toBe(false);
    expect(opensSearch(key("k", { metaKey: true, shiftKey: true }), false)).toBe(false);
    expect(opensSearch(key("/", { altKey: true }), false)).toBe(false);
  });
});

describe("search hits", () => {
  it("takes the title and C++ type from the page's metadata", () => {
    expect(
      toHit({
        url: "/heapview/ds/hash-set/",
        excerpt: "found by <mark>hashing</mark>",
        meta: { title: "Hash set", cpp: "std::unordered_set<Key>" },
      }),
    ).toEqual({
      url: "/heapview/ds/hash-set/",
      title: "Hash set",
      cpp: "std::unordered_set<Key>",
      excerpt: "found by <mark>hashing</mark>",
    });
  });

  it("falls back to the URL when a page has no title", () => {
    expect(toHit({ url: "/heapview/x/", excerpt: "", meta: {} })).toMatchObject({
      title: "/heapview/x/",
      cpp: undefined,
    });
  });
});
