import { afterEach, describe, expect, it } from "vitest";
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
