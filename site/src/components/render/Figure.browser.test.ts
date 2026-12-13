import { motion, node, type Scene, type Tip, tipText } from "@heapview/render";
import { tick } from "svelte";
import { afterEach, describe, expect, it, vi } from "vitest";
import { userEvent } from "vitest/browser";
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

describe("tips", () => {
  const tip: Tip = {
    title: "Node holding 42",
    detail: "16 bytes on the heap",
    bytes: [
      { kind: "pointer", bytes: 8, label: "next" },
      { kind: "value", bytes: 4, label: "key" },
      { kind: "padding", bytes: 4, label: "padding" },
    ],
  };
  const scene: Scene = {
    nodes: [
      node("n", [{ name: "", value: "42" }], { x: 120, y: 20, tip }),
      node("m", [{ name: "", value: "7" }], { x: 20, y: 20 }),
      node("o", [{ name: "", value: "3" }], { x: 320, y: 100 }),
    ],
  };
  const shown = (el: HTMLElement) => el.querySelector(".tip text")?.textContent ?? null;
  afterEach(() => {
    document.documentElement.removeAttribute("style");
  });

  it("shows a shape's tip on keyboard focus and hides it with Escape or on blur", async () => {
    const screen = await render(Figure, { props: { scene, title: "two nodes" } });
    const shape = screen.getByRole("img", { name: tipText(tip) });
    expect(screen.getByRole("group", { name: "two nodes" })).toBeDefined();
    const element = shape.element() as SVGElement;
    element.focus();
    await expect.poll(() => shown(screen.container)).toBe("Node holding 42");
    element.blur();
    await expect.poll(() => shown(screen.container)).toBeNull();
    element.focus();
    await expect.poll(() => shown(screen.container)).toBe("Node holding 42");
    await userEvent.keyboard("{Escape}");
    await expect.poll(() => shown(screen.container)).toBeNull();
  });

  it("shows the tip on hover, and only shapes with a tip can be focused", async () => {
    const screen = await render(Figure, { props: { scene, title: "two nodes" } });
    const shape = screen.getByRole("img", { name: tipText(tip) });
    await shape.hover();
    await expect.poll(() => shown(screen.container)).toBe("Node holding 42");
    expect(screen.container.querySelectorAll("[tabindex]")).toHaveLength(1);
    await shape.unhover();
    await expect.poll(() => shown(screen.container)).toBeNull();
  });

  it("leaves the title and the tips out of a still picture", async () => {
    const screen = await render(Figure, { props: { scene, title: "two nodes", still: true } });
    const svg = screen.container.querySelector("svg");
    expect(svg?.querySelector("rect")).not.toBeNull();
    expect(svg?.querySelector("title")).toBeNull();
    expect(
      svg?.querySelectorAll("[role], [tabindex], [aria-label], [aria-labelledby]"),
    ).toHaveLength(0);
    expect(svg?.getAttribute("role")).toBeNull();
  });

  it.each(themes)("draws the byte strip in the $name theme", async ({ name, background }) => {
    document.documentElement.style.colorScheme = name;
    document.documentElement.style.background = background;
    const screen = await render(Figure, { props: { scene, title: "two nodes" } });
    (screen.getByRole("img", { name: tipText(tip) }).element() as SVGElement).focus();
    await expect
      .element(screen.getByRole("group", { name: "two nodes" }))
      .toMatchScreenshot(`tip-${name}`);
  });
});
