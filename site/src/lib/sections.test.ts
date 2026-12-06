import { describe, expect, it } from "vitest";
import { assertProseSections, proseSections } from "./sections";

const h2 = (text: string) => ({ depth: 2, text });
const [use, watch] = proseSections;

describe("assertProseSections", () => {
  it("accepts the sections in order, ignoring deeper headings", () => {
    const headings = [h2(use), { depth: 3, text: "Detail" }, h2(watch)];
    expect(() => assertProseSections("ds/vector", headings)).not.toThrow();
  });

  it("rejects a missing section", () => {
    expect(() => assertProseSections("ds/vector", [h2(use)])).toThrow(/ds\/vector\/index.md/);
  });

  it("rejects sections out of order, or one the page no longer has", () => {
    expect(() => assertProseSections("ds/vector", [h2(watch), h2(use)])).toThrow();
    const old = [h2("How it works"), h2(use), h2(watch)];
    expect(() => assertProseSections("ds/vector", old)).toThrow();
  });
});
