import { describe, expect, it } from "vitest";
import { inlineSpans } from "./inline";

describe("inline spans", () => {
  it("marks bold and code and keeps the plain text between them", () => {
    expect(inlineSpans("Need **sorted** keys? `std::set` keeps them.")).toEqual([
      { text: "Need ", kind: "plain" },
      { text: "sorted", kind: "bold" },
      { text: " keys? ", kind: "plain" },
      { text: "std::set", kind: "code" },
      { text: " keeps them.", kind: "plain" },
    ]);
  });

  it("leaves text without marks whole", () => {
    expect(inlineSpans("O(1) on average")).toEqual([{ text: "O(1) on average", kind: "plain" }]);
  });
});
