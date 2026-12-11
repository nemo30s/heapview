import { expect, type Page, test } from "@playwright/test";
import { topics } from "./topics";

// The player appears once its WebAssembly has run, and only then do its keys reach a handler.
async function open(page: Page, path: string) {
  await page.goto(path);
  await expect(page.getByRole("slider", { name: "Step" })).toBeVisible({ timeout: 15_000 });
  await page.evaluate(() => document.fonts.ready);
}

// CodeMirror measures its lines only once they are on screen, which a full-page screenshot never
// scrolls to; until then the line numbers sit at a default height.
async function measureCode(page: Page) {
  const code = page.locator(".player .cm-editor");
  await code.scrollIntoViewIfNeeded();
  const [line, number] = [
    code.locator(".cm-line").first(),
    code.locator(".cm-gutterElement").nth(1),
  ];
  await expect
    .poll(async () => (await line.boundingBox())?.height === (await number.boundingBox())?.height)
    .toBe(true);
  // Back at the top, the sticky header and story picture are drawn where the page starts.
  await page.evaluate(() => window.scrollTo(0, 0));
}

for (const path of topics) {
  // Topic ids are unique across sections (content/topics.test.ts), so they name the baselines.
  const id = path.split("/")[1];
  for (const scheme of ["light", "dark"] as const) {
    test(`/${path} looks the same in the ${scheme} theme`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: scheme, reducedMotion: "reduce" });
      await page.setViewportSize({ width: 1280, height: 900 });
      await open(page, `${path}?step=10`);
      await measureCode(page);
      await expect(page).toHaveScreenshot(`${id}-${scheme}.png`, { fullPage: true });
    });
  }
}

test("on a phone the picture keeps a legible size and scrolls to the step", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.setViewportSize({ width: 390, height: 844 });
  await open(page, "ds/hash-set/?step=35");
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
  const stage = page.locator(".player .stage");
  // Step 35's shapes are in the right half of the rehashed table, out of view at the left edge.
  await expect.poll(() => stage.evaluate((e) => e.scrollLeft)).toBeGreaterThan(0);
  await measureCode(page);
  await expect(page).toHaveScreenshot("hash-set-phone.png", { fullPage: true });
});

test("the player works from the keyboard alone", async ({ page }) => {
  await open(page, "ds/hash-set/");
  const slider = page.getByRole("slider", { name: "Step" });
  await page.keyboard.press("ArrowRight");
  await expect(slider).toHaveValue("1");
  // N stops at the first named moment: the collision of 7 with 42 in bucket 2.
  await page.keyboard.press("n");
  await expect(slider).toHaveValue("9");

  const grow = page.getByRole("button", { name: "Jump to step 29: grow" });
  await grow.focus();
  await page.keyboard.press("Enter");
  await expect(slider).toHaveValue("29");

  const memory = page.getByRole("button", { name: "Memory", exact: true });
  await memory.focus();
  await page.keyboard.press("Enter");
  await expect(memory).toHaveAttribute("aria-pressed", "true");
  await expect(page).toHaveURL(/view=memory/);
  await expect(slider).toHaveValue("29");

  const inside = page.getByRole("button", { name: "Inside insert()" });
  await inside.focus();
  await page.keyboard.press("Space");
  await expect(inside).toHaveAttribute("aria-pressed", "true");
});
