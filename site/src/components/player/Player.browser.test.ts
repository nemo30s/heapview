import type { TraceEvent } from "@heapview/trace";
import { describe, expect, it, vi } from "vitest";
import { userEvent } from "vitest/browser";
import { render } from "vitest-browser-svelte";
import { caption, moment, scene } from "../../lib/linear-search";
import Player from "./Player.svelte";

const file = "example.cpp";
const text = ["int find() {", "    compare();", "    return;", "}"].join("\n");
const compare = (index: number, value: number): TraceEvent => ({
  kind: "compare",
  file,
  line: 2,
  data: { index, value, target: 8, equal: value === 8 },
});
const events = [
  compare(0, 4),
  compare(1, 8),
  { kind: "return", file, line: 3, data: { index: 1 } },
] as const;

async function open(initialStep = 0) {
  const onstep = vi.fn<(step: number) => void>();
  const screen = await render(Player, {
    props: {
      events,
      initialStep,
      startCaption: "Look for 8.",
      caption,
      moment,
      scene: (step: number) => scene([4, 8, 15], events, step),
      sceneTitle: "Linear search for 8",
      source: { file, text },
      onstep,
    },
  });
  const captionText = () => screen.container.querySelector(".caption")?.textContent ?? "";
  const highlighted = () => screen.container.querySelector(".hv-current")?.textContent ?? "";
  return { screen, onstep, captionText, highlighted };
}

describe("player", () => {
  it("opens at the step it is given, as after a reload", async () => {
    const { captionText, highlighted } = await open(2);
    await expect.poll(captionText).toContain("Step 2 of 3.");
    expect(captionText()).toContain("values[1] = 8 equals the target.");
    await expect.poll(highlighted).toBe("    compare();");
  });

  it("steps with the arrow keys and reports each step", async () => {
    const { onstep, captionText, highlighted } = await open();
    expect(captionText()).toContain("Look for 8.");
    expect(highlighted()).toBe("");
    await userEvent.keyboard("{ArrowRight}{ArrowRight}{ArrowRight}");
    await expect.poll(captionText).toContain("Step 3 of 3. Return 1");
    await expect.poll(highlighted).toBe("    return;");
    await userEvent.keyboard("{ArrowLeft}");
    await expect.poll(captionText).toContain("Step 2 of 3.");
    expect(onstep.mock.calls.map(([s]) => s)).toEqual([1, 2, 3, 2]);
  });

  it("jumps with Home, End and N, and plays with Space", async () => {
    const { screen, captionText } = await open(0);
    await userEvent.keyboard("n");
    await expect.poll(captionText).toContain("Step 2 of 3.");
    await userEvent.keyboard("{End}");
    await expect.poll(captionText).toContain("Step 3 of 3.");
    await userEvent.keyboard("{Home}");
    await expect.poll(captionText).toContain("Step 0 of 3.");
    await userEvent.keyboard(" ");
    await expect.element(screen.getByRole("button", { name: "Pause" })).toBeVisible();
    await expect.poll(captionText, { timeout: 5000 }).toContain("Step 3 of 3.");
    await expect.element(screen.getByRole("button", { name: "Play" })).toBeVisible();
  });

  it("marks the named moments on the timeline and jumps to one when it is clicked", async () => {
    const { screen, captionText, highlighted } = await open(0);
    const found = screen.getByRole("button", { name: "Jump to step 2: found" });
    await expect.element(found).toHaveTextContent("found");
    await expect
      .element(screen.getByRole("button", { name: "Jump to step 3: return" }))
      .toBeVisible();
    await found.click();
    await expect.poll(captionText).toContain("Step 2 of 3.");
    expect(highlighted()).toContain("compare();");
    await expect.element(found).toHaveAttribute("aria-current", "step");
  });

  it("shows the Cost view's table instead of the picture, and counters that tick", async () => {
    const compares = (step: number) =>
      events.slice(0, step).filter((e) => e.kind === "compare").length;
    const screen = await render(Player, {
      props: {
        events,
        startCaption: "Look for 8.",
        caption,
        moment,
        scene: (step: number) => scene([4, 8, 15], events, step),
        cost: (step: number) => ({
          columns: ["comparisons"],
          rows: [{ operation: "find(8)", counts: [compares(step)] }],
          current: 0,
        }),
        counters: (step: number) => [{ name: "comparisons", value: compares(step) }],
        sceneTitle: "Cost of linear search for 8",
        source: { file, text },
      },
    });
    const table = screen.getByRole("table", { name: "Cost of linear search for 8" });
    await expect.element(table).toBeVisible();
    expect(screen.container.querySelector("svg")).toBeNull();
    await userEvent.keyboard("{ArrowRight}{ArrowRight}");
    await expect
      .element(screen.getByRole("row", { name: "find(8) 2" }))
      .toHaveAttribute("aria-current", "step");
    await expect
      .poll(() => screen.container.querySelector(".counters")?.textContent)
      .toBe("comparisons2");
  });

  it("leaves keys alone while typing in a field", async () => {
    const { captionText } = await open(1);
    const field = document.createElement("input");
    document.body.append(field);
    field.focus();
    await userEvent.keyboard("{ArrowRight} ");
    expect(captionText()).toContain("Step 1 of 3.");
    field.remove();
  });
});
