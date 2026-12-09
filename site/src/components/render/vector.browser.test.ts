import { visual } from "@heapview/content/ds/vector/visual";
import type { Trace } from "@heapview/trace";
import { validate } from "@heapview/trace/validate";
import { afterEach, describe, expect, it } from "vitest";
import { render } from "vitest-browser-svelte";
import basic from "../../../../content/ds/vector/tests/snapshots/basic.json?raw";
import Figure from "./Figure.svelte";

// The trace the C++ tests snapshot: push_back of 3, 1, 4, 1, 5.
const trace: unknown = JSON.parse(basic);
if (!validate(trace)) throw new Error("basic.json does not match trace.schema.json");
const { events } = trace as Trace;

// Step 16 is mid-reallocation, both blocks live and the header still on the old one; step 29 is
// the end, one block with spare capacity.
const frames = [
  { view: "concept", step: 16 },
  { view: "memory", step: 16 },
  { view: "memory", step: 29 },
] as const;

const themes = [
  { name: "light", background: "#ffffff" },
  { name: "dark", background: "#141414" },
] as const;

describe.each(themes)("the vector in the $name theme", ({ name, background }) => {
  afterEach(() => {
    document.documentElement.removeAttribute("style");
  });

  it.each(frames)("draws the $view view at step $step", async ({ view, step }) => {
    document.documentElement.style.colorScheme = name;
    document.documentElement.style.background = background;
    const title = visual.title(view, visual.defaultInput);
    const screen = await render(Figure, {
      props: { scene: visual.scene(view, events, step), title },
    });
    await expect
      .element(screen.getByLabelText(title, { exact: true }))
      .toMatchScreenshot(`vector-${view}-${step}-${name}`);
  });
});
