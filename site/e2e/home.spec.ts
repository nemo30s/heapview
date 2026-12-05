import { expect, type Page, test } from "@playwright/test";

// Astro drops `ssr` from an island once it has hydrated; keys pressed before that reach no handler.
async function open(page: Page, path: string) {
  await page.goto(path);
  await page.locator(".search astro-island:not([ssr])").waitFor({ state: "attached" });
}

test.describe("home page", () => {
  test("lists every topic by family, each with a frame of its picture", async ({ page }) => {
    await page.goto("");
    const family = page.getByRole("region", { name: "Data structures" });
    for (const name of ["Vector", "Hash set"]) {
      const card = family
        .getByRole("listitem")
        .filter({ has: page.getByRole("heading", { name }) });
      await expect(card.locator("svg rect").first()).toBeVisible();
    }
  });

  test("opens a topic from its card", async ({ page }) => {
    await page.goto("");
    await page.getByRole("link", { name: "Vector" }).click();
    await expect(page).toHaveURL(/\/ds\/vector\/$/);
  });

  for (const scheme of ["light", "dark"] as const) {
    test(`looks the same in the ${scheme} theme`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: scheme, reducedMotion: "reduce" });
      await page.setViewportSize({ width: 1280, height: 900 });
      await page.goto("");
      await page.evaluate(() => document.fonts.ready);
      await expect(page).toHaveScreenshot(`home-${scheme}.png`, { fullPage: true });
    });
  }
});

test.describe("search", () => {
  test("opens with ⌘K, finds a topic by its C++ name and goes there", async ({ page }) => {
    await open(page, "");
    await page.keyboard.press("ControlOrMeta+k");
    const field = page.getByRole("searchbox", { name: "Search Heapview" });
    await expect(field).toBeFocused();
    await field.fill("std::unordered_set");
    await expect(page.getByRole("status")).toHaveText("1 result");
    await page.keyboard.press("ArrowDown");
    await expect(page.getByRole("dialog").getByRole("link", { name: /Hash set/ })).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(/\/ds\/hash-set\/$/);
  });

  test("opens with / and closes with Escape", async ({ page }) => {
    await open(page, "ds/vector/");
    await page.keyboard.press("/");
    const dialog = page.getByRole("dialog", { name: "Search Heapview" });
    await expect(dialog).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
  });

  test("returns focus to the button that opened it", async ({ page }) => {
    await open(page, "ds/vector/");
    const button = page.getByRole("button", { name: "Search", exact: true });
    await button.click();
    await page.keyboard.press("Escape");
    await expect(button).toBeFocused();
  });

  test("keeps the player's keys while it is open", async ({ page }) => {
    await open(page, "ds/vector/?step=3");
    const slider = page.getByRole("slider");
    await expect(slider).toHaveValue("3");
    await page.getByRole("button", { name: "Search", exact: true }).click();
    await page.getByRole("searchbox").fill("vector");
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("ArrowRight");
    await page.keyboard.press("Escape");
    await expect(slider).toHaveValue("3");
  });

  test("the home page's search box opens the same dialog", async ({ page }) => {
    await open(page, "");
    await page.getByRole("button", { name: "Search topics and C++ names" }).click();
    await expect(page.getByRole("searchbox", { name: "Search Heapview" })).toBeFocused();
  });

  test("tells the reader when nothing matches", async ({ page }) => {
    await open(page, "");
    await page.keyboard.press("ControlOrMeta+k");
    await page.getByRole("searchbox").fill("zzqx");
    await expect(page.getByRole("status")).toHaveText("Nothing matches “zzqx”.");
  });
});
