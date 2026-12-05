import { describe, expect, it } from "vitest";
import { assertProseSections, proseSections } from "./sections";

const h2 = (text: string) => ({ depth: 2, text });

describe("assertProseSections", () => {
  it("accepts the three sections in order, ignoring deeper headings", () => {
    const headings = [h2(proseSections[0]), { depth: 3, text: "Detail" }, h2(proseSections[1])];
    headings.push(h2(proseSections[2]));
    expect(() => assertProseSections("ds/vector", headings)).not.toThrow();
  });

  it("rejects a missing section", () => {
    const headings = [h2(proseSections[0]), h2(proseSections[2])];
    expect(() => assertProseSections("ds/vector", headings)).toThrow(/ds\/vector\/index.md/);
  });

  it("rejects sections out of order", () => {
    const headings = [h2(proseSections[1]), h2(proseSections[0]), h2(proseSections[2])];
    expect(() => assertProseSections("ds/vector", headings)).toThrow();
  });
});
