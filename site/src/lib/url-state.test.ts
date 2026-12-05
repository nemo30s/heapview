import { describe, expect, it } from "vitest";
import { readUrlState, stateHref, writeUrlState } from "./url-state";

const read = (query: string) => readUrlState(new URLSearchParams(query), ["concept", "memory"]);

describe("URL state", () => {
  it("reads view, input and step", () => {
    expect(read("view=memory&input=42,7,19,3&step=5")).toEqual({
      view: "memory",
      input: "42,7,19,3",
      step: 5,
    });
  });

  it("ignores a view the page does not offer and a step that is not a whole number", () => {
    expect(read("view=cost&step=2.5")).toEqual({ step: 0 });
    expect(read("step=-1")).toEqual({ step: 0 });
    expect(read("step=abc")).toEqual({ step: 0 });
    expect(read("")).toEqual({ step: 0 });
  });

  it("writes the state and keeps the page's own parameters", () => {
    const params = writeUrlState(new URLSearchParams("target=16&step=9"), {
      input: "4,8 15",
      step: 3,
    });
    expect(params.toString()).toBe("target=16&step=3&input=4%2C8+15");
    expect(read(params.toString())).toEqual({ input: "4,8 15", step: 3 });
  });

  it("leaves step 0 and missing fields out", () => {
    expect(writeUrlState(new URLSearchParams("view=memory&step=4"), { step: 0 }).toString()).toBe(
      "",
    );
  });
});

describe("state address", () => {
  it("keeps the path and the fragment", () => {
    const params = new URLSearchParams("step=5");
    expect(stateHref({ pathname: "/heapview/ds/vector/", hash: "#content" }, params)).toBe(
      "/heapview/ds/vector/?step=5#content",
    );
  });

  it("leaves out an empty query", () => {
    expect(stateHref({ pathname: "/heapview/ds/vector/", hash: "" }, new URLSearchParams())).toBe(
      "/heapview/ds/vector/",
    );
  });
});
