import { afterEach, describe, expect, it, vi } from "vitest";
import { page } from "vitest/browser";
import { render } from "vitest-browser-svelte";
import { storyRun } from "../lib/frames";
import Story from "./Story.svelte";

const plain = (plays?: string) => ({
  title: plays ?? "Why it is fast",
  text: "Some `code` and words.",
  ...(plays === undefined ? {} : { plays, code: `s.${plays};  // a note` }),
});
const run = storyRun("ds/hash-set", [
  plain("insert(42)"),
  plain("insert(7)"),
  plain("insert(12)"),
  plain("insert(30)"),
  plain(),
]);

async function open() {
  const screen = await render(Story, { props: { topic: "ds/hash-set", ...run } });
  const articles = [...screen.container.querySelectorAll("article")];
  const caption = () => screen.container.querySelector(".caption")?.textContent ?? "";
  // Brings a chapter into the band just below the middle of the screen, where it starts playing.
  const reach = (i: number) => {
    const top = articles[i]?.getBoundingClientRect().top ?? 0;
    window.scrollTo(0, window.scrollY + top - window.innerHeight * 0.55);
  };
  return { screen, articles, caption, reach };
}

describe("story", () => {
  afterEach(async () => {
    vi.restoreAllMocks();
    window.scrollTo(0, 0);
    await page.viewport(414, 896);
  });

  it("opens on the first chapter, played to its end", async () => {
    const { articles, caption } = await open();
    expect(articles[0]?.getAttribute("aria-current")).toBe("step");
    expect(caption()).toBe(run.captions[run.chapters[0]?.to ?? -1]);
    expect(articles[0]?.querySelector("p code")?.textContent).toBe("code");
    expect(articles[0]?.querySelector("pre i")?.textContent).toBe("// a note");
  });

  it("plays the first chapter from its start once the story is on screen", async () => {
    await page.viewport(1280, 800);
    const { caption } = await open();
    const chapter = run.chapters[0];
    await expect.poll(() => caption()).toBe(run.captions[chapter?.from ?? -1]);
    await expect.poll(() => caption(), { timeout: 10_000 }).toBe(run.captions[chapter?.to ?? -1]);
  });

  it("plays a chapter's steps when it is scrolled to the middle", async () => {
    await page.viewport(1280, 800);
    const { articles, caption, reach } = await open();
    const chapter = run.chapters[2];
    reach(2);
    await expect.poll(() => articles[2]?.getAttribute("aria-current")).toBe("step");
    expect(articles[0]?.getAttribute("aria-current")).toBeNull();
    // It starts where the chapter before it stopped and steps on to the end of insert(12), one
    // step per 700 ms: insert(19) and insert(3) come first, so allow for all of them.
    const steps = (chapter?.to ?? 0) - (run.chapters[1]?.to ?? 0);
    await expect
      .poll(() => caption(), { timeout: steps * 700 + 3_000 })
      .toBe(run.captions[chapter?.to ?? -1]);
  }, 30_000);

  it("replays a chapter when its title is pressed", async () => {
    const { screen, caption } = await open();
    await screen.getByRole("button", { name: "insert(7)" }).click();
    await expect.poll(() => caption()).toBe(run.captions[run.chapters[1]?.from ?? -1]);
  });

  it("shows a chapter's end at once when the reader asks for reduced motion", async () => {
    const real = window.matchMedia.bind(window);
    vi.spyOn(window, "matchMedia").mockImplementation((query) =>
      query.includes("prefers-reduced-motion")
        ? ({ matches: true } as MediaQueryList)
        : real(query),
    );
    const { screen, caption } = await open();
    await screen.getByRole("button", { name: "insert(30)" }).click();
    await expect.poll(() => caption()).toBe(run.captions[run.chapters[3]?.to ?? -1]);
  });

  it("pins the picture above the chapters on a 360 px phone", async () => {
    await page.viewport(360, 740);
    const { screen, articles, reach } = await open();
    reach(1);
    await expect.poll(() => articles[1]?.getAttribute("aria-current")).toBe("step");
    const pin = screen.container.querySelector(".pin")?.getBoundingClientRect();
    const chapter = articles[1]?.getBoundingClientRect();
    expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(360);
    expect(pin?.top).toBeGreaterThanOrEqual(0);
    expect(pin?.bottom).toBeLessThanOrEqual(chapter?.top ?? 0);
  });
});
