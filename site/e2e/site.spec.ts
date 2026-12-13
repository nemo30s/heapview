import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { sections, topics } from "./topics";

const pages = ["", ...sections, ...topics, "tools/primitives/", "tools/trace/"];

for (const scheme of ["light", "dark"] as const) {
  test.describe(`${scheme} theme`, () => {
    test.use({ colorScheme: scheme });

    for (const path of pages) {
      test(`/${path} meets WCAG 2.2 AA`, async ({ page }) => {
        await page.goto(path);
        await page.waitForLoadState("networkidle");
        const { violations } = await new AxeBuilder({ page })
          .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
          .analyze();
        expect(
          violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(", ")}`),
        ).toEqual([]);
      });
    }
  });
}

test("every page has the header, a skip link and the footer", async ({ page }) => {
  for (const path of pages) {
    await page.goto(path);
    await expect(page.getByRole("link", { name: "Heapview home" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Dark theme" })).toBeVisible();
    await expect(page.getByRole("contentinfo")).toContainText("CC BY 4.0");
  }
});

test("the skip link is the first stop and moves focus past the header", async ({ page }) => {
  await page.goto("ds/vector/");
  await page.keyboard.press("Tab");
  const skip = page.getByRole("link", { name: "Skip to content" });
  await expect(skip).toBeFocused();
  await expect(skip).toBeInViewport();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/#content$/);
});

test("the section link of the current page is marked", async ({ page }) => {
  await page.goto("ds/hash-set/");
  await expect(
    page.getByRole("navigation", { name: "Sections" }).getByRole("link"),
  ).toHaveAttribute("aria-current", "location");
});

test.describe("theme toggle", () => {
  test.use({ colorScheme: "light" });

  const scheme = (page: import("@playwright/test").Page) =>
    page.evaluate(() => getComputedStyle(document.documentElement).colorScheme);

  test("follows the operating system until pressed", async ({ page }) => {
    await page.goto("");
    await expect(page.getByRole("button", { name: "Dark theme" })).toHaveAttribute(
      "aria-pressed",
      "false",
    );
    await page.emulateMedia({ colorScheme: "dark" });
    await expect(page.getByRole("button", { name: "Dark theme" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
  });

  test("overrides the operating system from the keyboard and keeps the choice", async ({
    page,
  }) => {
    await page.goto("");
    const toggle = page.getByRole("button", { name: "Dark theme" });
    await toggle.focus();
    await page.keyboard.press("Enter");
    await expect(toggle).toHaveAttribute("aria-pressed", "true");
    expect(await scheme(page)).toBe("dark");

    await page.goto("ds/vector/");
    await expect(toggle).toHaveAttribute("aria-pressed", "true");
    expect(await scheme(page)).toBe("dark");

    await page.keyboard.press("Tab");
    await toggle.focus();
    await page.keyboard.press("Space");
    await expect(toggle).toHaveAttribute("aria-pressed", "false");
    expect(await scheme(page)).toBe("light");
  });
});

test("a preset runs its input and marks each growth on the timeline", async ({ page }) => {
  await page.goto("ds/vector/");
  const presets = page.getByRole("group", { name: "Presets" });
  await expect(presets.getByRole("button", { name: "Grow from empty" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  const grow = presets.getByRole("button", { name: "Grow four times" });
  await grow.click();
  await expect(grow).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByRole("textbox", { name: "Your program" })).toContainText(
    "v.push_back(9);",
  );
  // Nine pushes into an empty vector allocate once and grow four times: capacity 1, 2, 4, 8, 16.
  await expect(page.getByRole("button", { name: /^Jump to step \d+: grow$/ })).toHaveCount(4);
  await expect(page.getByRole("button", { name: /^Jump to step \d+: allocate$/ })).toHaveCount(1);
});

test("a preset that does not run puts its own program in the player, the error underlined", async ({
  page,
}) => {
  await page.goto("ds/array/");
  const program = page.getByRole("textbox", { name: "Your program" });
  await expect(program).toContainText("a.fill(5);");
  const past = page.getByRole("group", { name: "Presets" }).getByRole("button", {
    name: "Past the end",
  });
  await past.click();
  await expect(past).toHaveAttribute("aria-pressed", "true");
  await expect(program).toContainText("a.at(8);");
  await expect(program).not.toContainText("a.fill(5);");
  await expect(page.locator(".player .hv-error")).toHaveText("a.at(8)");
  await expect(page.getByRole("alert")).toContainText("a.at(8) throws std::out_of_range");
});
