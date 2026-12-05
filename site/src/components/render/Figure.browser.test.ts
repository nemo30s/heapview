import { motion, node, type Scene } from "@heapview/render";
import { tick } from "svelte";
import { afterEach, describe, expect, it, vi } from "vitest";
import { render } from "vitest-browser-svelte";
import { scenes } from "../../lib/scenes";
import Figure from "./Figure.svelte";

// Each theme is forced through color-scheme, which drives the light-dark() role colours.
const themes = [
  { name: "light", background: "#ffffff" },
  { name: "dark", background: "#141414" },
] as const;

describe.each(themes)("primitives in the $name theme", ({ name, background }) => {
  afterEach(() => {
    document.documentElement.removeAttribute("style");
  });

  it.each(scenes)("draws $id", async ({ id, title, scene }) => {
    document.documentElement.style.colorScheme = name;
    document.documentElement.style.background = background;
    const screen = await render(Figure, { props: { scene, title } });
    await expect
      .element(screen.getByRole("img", { name: title }))
      .toMatchScreenshot(`${id}-${name}`);
  });
});

describe("motion", () => {
  const at = (x: number): Scene => ({
    nodes: [node("n", [{ name: "", value: "7" }], { x, y: 40 })],
  });
  const left = (svg: Element) => {
    const transform = svg.querySelector("g[transform]")?.getAttribute("transform") ?? "";
    return Number(/translate\(([-\d.e]+)/.exec(transform)?.[1]);
  };
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("carries a moved node from its old place to its new one", async () => {
    const screen = await render(Figure, { props: { scene: at(0), title: "a node" } });
    const svg = screen.getByRole("img").element();
    await screen.rerender({ scene: at(200), title: "a node" });
    await expect
      .poll(() => left(svg) > 0 && left(svg) < 200, { interval: 16, timeout: motion.duration })
      .toBe(true);
    await expect.poll(() => left(svg), { timeout: 4 * motion.duration }).toBe(200);
  });

  it("jumps straight to the new place when the reader asks for reduced motion", async () => {
    const real = window.matchMedia.bind(window);
    vi.spyOn(window, "matchMedia").mockImplementation((query) =>
      query.includes("prefers-reduced-motion")
        ? ({ matches: true } as MediaQueryList)
        : real(query),
    );
    const screen = await render(Figure, { props: { scene: at(0), title: "a node" } });
    const svg = screen.getByRole("img").element();
    await screen.rerender({ scene: at(200), title: "a node" });
    await tick();
    expect(left(svg)).toBe(200);
  });
});
