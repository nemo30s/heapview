import { visual } from "@heapview/content/ds/hash-set/visual";
import type { Trace } from "@heapview/trace";
import { validate } from "@heapview/trace/validate";
import { afterEach, describe, expect, it } from "vitest";
import { render } from "vitest-browser-svelte";
import basic from "../../../../content/ds/hash-set/tests/snapshots/basic.json?raw";
import Figure from "./Figure.svelte";

// The trace the C++ tests snapshot: s(5), then insert 42, 7, 19, 3, 12, 30.
const trace: unknown = JSON.parse(basic);
if (!validate(trace)) throw new Error("basic.json does not match trace.schema.json");
const { events } = trace as Trace;

// Step 7 is the first collision; step 27 is mid-rehash, two arrays live and three keys relinked;
// step 31 is the end.
const frames = [
  { view: "concept", step: 7 },
  { view: "concept", step: 27 },
  { view: "memory", step: 27 },
  { view: "memory", step: 31 },
] as const;

const themes = [
  { name: "light", background: "#ffffff" },
  { name: "dark", background: "#141414" },
] as const;

describe.each(themes)("the hash set in the $name theme", ({ name, background }) => {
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
      .toMatchScreenshot(`hash-set-${view}-${step}-${name}`);
  });
});
