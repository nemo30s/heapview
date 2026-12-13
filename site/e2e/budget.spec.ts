import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { gzipSync } from "node:zlib";
import { expect, test } from "@playwright/test";

/**
 * What a page may load before the reader does anything, in KiB after gzip, by kind of file. Set
 * on 5 December 2026 from what the pages loaded then, plus about 10%: index pages 21.2 KiB of
 * JavaScript and 179.6 KiB of fonts; topic pages 161.3 KiB of JavaScript, 194.1 KiB of fonts and
 * a 14.4 KiB WebAssembly module. The search index loads only when search opens and is not counted.
 * Raise a number only with a reason in the pull request. Topic page HTML went from 14 to 18 KiB
 * on 5 December 2026 for the story, whose chapters and first picture are in the page so they read
 * without script: 15.9 KiB then. Topic page CSS went from 3 to 4 KiB on 6 December 2026 for the
 * player card, its toolbar, tabs and round controls: 3.4 KiB then; and to 5 KiB the same day for
 * the header chips and the "Good to know" cards: 4.7 KiB then; and to 6 KiB on 7 December 2026
 * for the focus ring and cursor of shapes with byte tips: 5.1 KiB then. The WebAssembly module
 * went from 16 to 22 KiB on 8 December 2026 for the call parser and its error messages: 19.9 KiB
 * then, built with -Oz, since a run is too small for speed to matter. Topic page JavaScript went
 * from 178 to 184 KiB on 9 December 2026 for the program editor, with undo and the standard
 * editing keys from @codemirror/commands: 180.2 KiB then. The WebAssembly module went from 22 to
 * 25 KiB on 11 December 2026 for the array topic's runner and the [] subscript in the call parser:
 * 22.7 KiB then. Each topic adds its runner, about 0.7 KiB. Index page HTML went from 8 to 9 KiB
 * on 11 December 2026 for the array card on the home page, the fourth topic card: 8.1 KiB then.
 * The WebAssembly module went from 25 to 28 KiB on 12 December 2026 for the char literals in the
 * call parser and the string topic's runner: 25.2 KiB then.
 *
 * Index page HTML grows with its topic cards, so on 13 December 2026 its budget became a base plus
 * an allowance per card on the page, and a new topic needs no raise. The cards' pictures had
 * dropped their title and tips, which no one reads in a card, and the home page was then 5.4 KiB
 * without its five cards and 7.8 KiB with them; each card added 0.2 to 0.7 KiB, 0.36 KiB on
 * average. At about 70 topics that makes some 31 KiB, under the 41 KiB this allows; cards much
 * heavier than these still fail.
 */
const budget = {
  index: { html: 6, css: 3, js: 24, font: 198 },
  topic: { html: 18, css: 6, js: 184, font: 214, wasm: 28 },
} as const satisfies Record<string, Partial<Record<Kind, number>>>;

/** KiB of index page HTML allowed for each topic card on the page, its picture inline. */
const perCard = 0.5;

type Kind = "html" | "css" | "js" | "font" | "wasm";
const kinds: Readonly<Record<string, Kind>> = {
  ".html": "html",
  ".css": "css",
  ".js": "js",
  ".mjs": "js",
  ".woff2": "font",
  ".wasm": "wasm",
};

const dist = new URL("../dist/", import.meta.url).pathname;

// Every page a reader can reach: the home page and section indexes, and each topic. Tools are for
// contributors and have no budget.
function readerPages(dir = dist): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory())
      return ["tools", "pagefind", "_astro", "wasm"].includes(entry.name) ? [] : readerPages(path);
    return entry.name === "index.html" ? [relative(dist, dir)] : [];
  });
}

// Bytes are read from the built files and gzipped at level 9, so the numbers do not depend on
// the server or the network.
function weigh(paths: Iterable<string>): Map<string, number> {
  const bytes = new Map<string, number>();
  for (const path of paths) {
    const file = join(
      dist,
      path.replace(/^\/heapview\//, ""),
      path.endsWith("/") ? "index.html" : "",
    );
    const kind = kinds[file.slice(file.lastIndexOf("."))] ?? file.slice(file.lastIndexOf("."));
    bytes.set(kind, (bytes.get(kind) ?? 0) + gzipSync(readFileSync(file), { level: 9 }).length);
  }
  return bytes;
}

for (const page of readerPages()) {
  const kind = page.split("/").length === 2 ? "topic" : "index";

  test(`/${page} loads no more than the ${kind} page budget`, async ({ page: tab }) => {
    const loaded = new Set<string>();
    tab.on("response", (response) => {
      const { pathname } = new URL(response.url());
      if (pathname.startsWith("/heapview/")) loaded.add(pathname);
    });
    await tab.goto(page === "" ? "" : `${page}/`);
    await tab.waitForLoadState("networkidle");

    const cards = await tab.locator(".topic-card").count();
    const limits: Partial<Record<string, number>> =
      kind === "index"
        ? { ...budget.index, html: budget.index.html + perCard * cards }
        : budget.topic;
    const report = [...weigh(loaded)].map(([type, bytes]) => {
      const limit = limits[type];
      return {
        type,
        kib: Math.round((bytes / 1024) * 10) / 10,
        limit,
        over: limit === undefined || bytes > limit * 1024,
      };
    });
    console.log(`/${page}`, JSON.stringify(report));
    expect(
      report.filter((r) => r.over),
      "over budget, or a kind of file with no budget",
    ).toEqual([]);
  });
}
