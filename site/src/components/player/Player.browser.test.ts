import type { TraceEvent } from "@heapview/trace";
import { afterEach, describe, expect, it, vi } from "vitest";
import { page, userEvent } from "vitest/browser";
import { render } from "vitest-browser-svelte";
import { caption, moment, scene } from "../../lib/linear-search";
// The page's tokens and type, so the card is drawn as on the site.
import "../../styles/global.css";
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
    expect(screen.container.querySelector("svg[role=img]")).toBeNull();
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

describe("player card", () => {
  const views = [
    { id: "picture", label: "Picture" },
    { id: "memory", label: "Memory" },
  ];
  async function card(initialStep = 0) {
    const onview = vi.fn<(id: string) => void>();
    const onrun = vi.fn<(text: string) => void>();
    const screen = await render(Player, {
      props: {
        events,
        initialStep,
        startCaption: "Look for 8.",
        caption,
        moment,
        scene: (step: number) => scene([4, 8, 15], events, step),
        counters: (step: number) => [{ name: "comparisons", value: Math.min(step, 2) }],
        sceneTitle: "Linear search for 8",
        source: { file, text },
        program: {
          declaration: "std::vector<int> v{4, 8, 15};",
          text: "find(v, 8);",
          running: (step: number) => (step === 0 ? undefined : { from: 0, to: 11 }),
          call: "find",
          onedit: () => {},
          onrun,
        },
        views,
        view: "picture",
        onview,
      },
    });
    const highlighted = () => screen.container.querySelector(".hv-current")?.textContent ?? "";
    return { screen, onview, onrun, highlighted };
  }

  afterEach(() => {
    document.documentElement.removeAttribute("style");
  });

  it("shows the reader's program with the running line, and the model one tab away", async () => {
    const { screen, highlighted } = await card(1);
    await expect.poll(highlighted).toBe("find(v, 8);");
    const inside = screen.getByRole("button", { name: "Inside find()" });
    await inside.click();
    await expect.element(inside).toHaveAttribute("aria-pressed", "true");
    await expect.poll(highlighted).toContain("compare();");
  });

  it("asks for another view from the tabs on the picture", async () => {
    const { screen, onview } = await card();
    await expect
      .element(screen.getByRole("button", { name: "Picture" }))
      .toHaveAttribute("aria-pressed", "true");
    await screen.getByRole("button", { name: "Memory" }).click();
    expect(onview).toHaveBeenCalledWith("memory");
  });

  it("steps with the round controls", async () => {
    const { screen } = await card();
    const back = screen.getByRole("button", { name: "Previous step" });
    await expect.element(back).toBeDisabled();
    await screen.getByRole("button", { name: "Next step" }).click();
    await expect.element(screen.getByText("1 / 3")).toBeVisible();
    await expect.element(back).toBeEnabled();
  });

  it.each(["light", "dark"])("looks the same in the %s theme", async (name) => {
    document.documentElement.style.colorScheme = name;
    await page.viewport(1100, 900);
    const { screen, highlighted } = await card(2);
    await expect.poll(highlighted).toBe("find(v, 8);");
    const player = screen.container.querySelector(".player");
    if (!(player instanceof HTMLElement)) throw new Error("no player");
    await expect.element(page.elementLocator(player)).toMatchScreenshot(`player-${name}`);
  });
});

describe("sound", () => {
  // Records the notes started instead of making any noise.
  function fakeAudio() {
    const played: number[] = [];
    const contexts = vi.fn();
    const param = () => ({
      value: 0,
      setValueAtTime() {},
      linearRampToValueAtTime() {},
      exponentialRampToValueAtTime() {},
    });
    vi.stubGlobal(
      "AudioContext",
      class {
        currentTime = 0;
        destination = {};
        constructor() {
          contexts();
        }
        createOscillator() {
          const oscillator = {
            frequency: param(),
            connect: (next: unknown) => next,
            start: () => played.push(oscillator.frequency.value),
            stop() {},
          };
          return oscillator;
        }
        createGain() {
          return { gain: param(), connect: (next: unknown) => next };
        }
      },
    );
    return { played, contexts };
  }

  afterEach(() => {
    vi.unstubAllGlobals();
    localStorage.removeItem("heapview-sound");
  });

  it("stays off, and makes no audio at all, until the reader turns it on", async () => {
    const { played, contexts } = fakeAudio();
    const { screen } = await open();
    const toggle = screen.getByRole("button", { name: "Sound" });
    await expect.element(toggle).toHaveAttribute("aria-pressed", "false");
    await userEvent.keyboard("{ArrowRight}");
    expect(contexts).not.toHaveBeenCalled();
    expect(played).toEqual([]);
  });

  it("plays one soft note per step forward once on, and remembers the choice", async () => {
    const { played } = fakeAudio();
    const { screen } = await open();
    const toggle = screen.getByRole("button", { name: "Sound" });
    await toggle.click();
    await expect.element(toggle).toHaveAttribute("aria-pressed", "true");
    expect(localStorage.getItem("heapview-sound")).toBe("on");
    await userEvent.keyboard("{ArrowRight}");
    expect(played).toEqual([293.66]);
    await userEvent.keyboard("{Home}{End}{ArrowLeft}");
    expect(played).toHaveLength(1);
    await toggle.click();
    expect(localStorage.getItem("heapview-sound")).toBe("off");
  });

  it("comes back on after a reload when the reader left it on", async () => {
    fakeAudio();
    localStorage.setItem("heapview-sound", "on");
    const { screen } = await open();
    await expect
      .element(screen.getByRole("button", { name: "Sound" }))
      .toHaveAttribute("aria-pressed", "true");
  });
});
