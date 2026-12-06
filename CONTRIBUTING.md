# Contributing

Thanks for helping. Read [the blueprint](docs/blueprint.md) first: it fixes the visual language, the
page layout and the engineering standards, and a change is reviewed against it.

## Setup

Node 26 (`.node-version`) and pnpm 12 (`packageManager` in `package.json`).

```sh
pnpm install
pnpm lint        # Biome: lint and format check
pnpm format      # Biome: apply fixes and formatting
pnpm typecheck   # astro check and tsc in every workspace package
pnpm test        # unit tests
pnpm build       # static site in site/dist
pnpm dev         # local site at http://localhost:4321/heapview/
```

### C++

GCC 16 is the reference compiler; CI also builds with Clang. Tools are pinned in
`tools/requirements.txt` (install them into a virtual environment).

```sh
cmake --workflow --preset debug      # configure, build, test
cmake --workflow --preset sanitize   # the same under AddressSanitizer and UndefinedBehaviorSanitizer
git ls-files '*.cpp' '*.hpp' | xargs clang-format -i
git ls-files '*.cpp' | xargs clang-tidy -p build/debug
cmake --workflow --preset wasm       # needs Emscripten 7.0.1 (emsdk activated, so EMSDK is set)
```

The `wasm` preset writes `heapview.mjs` and `heapview.wasm` to `site/public/wasm/`, which the site
loads at runtime. Without them the site still builds, and the WebAssembly tests are skipped locally;
CI sets `HV_REQUIRE_WASM=1` so they always run there.

Trace snapshots in `engine/trace/tests/snapshots/` and each topic's `tests/snapshots/` are written by the C++ tests and validated against
`trace.schema.json` by the TypeScript tests. After an intended change to emitted events, rerun the
tests with `HV_UPDATE_SNAPSHOTS=1` and explain the snapshot diff in the pull request.

### Browser and screenshot tests

`pnpm test` runs the unit tests in Node. The browser tests run in Chromium: they drive the player
from the keyboard, and draw each scene of the visual vocabulary page (`/tools/primitives/`) in both
themes to compare with the baselines in `__screenshots__/`. Fonts and rendering differ between
systems, so they run in the Playwright image CI uses. With Docker running:

```sh
tools/screenshots.sh            # compare against the baselines
tools/screenshots.sh --update   # rewrite them after an intended change
```

Add the updated images to the pull request and say what changed in the picture.

The end-to-end tests in `site/e2e/` load every built page in Chromium: they check it against
WCAG 2.2 AA with axe in both themes, test the header, search, skip link and theme toggle from the
keyboard, and compare the home page with its baselines in both themes. They also hold every
reader page to the performance budget in `site/e2e/budget.spec.ts`: the gzipped bytes of HTML,
CSS, JavaScript, fonts and WebAssembly it loads before the reader does anything. Raise a number
only with a reason in the pull request. With Docker running and the wasm preset built:

```sh
tools/e2e.sh                      # run them
tools/e2e.sh --update-snapshots   # rewrite the page baselines after an intended change
```

## Adding a topic

A topic is one folder, `content/<section>/<id>/`, where `<section>` is the URL segment of its
category (`ds`, `algo`, ...). It holds:

- `topic.yaml`: metadata, validated at build time by `site/src/lib/topic.ts`. Unknown keys fail the
  build, and complexity claims need a cppreference or standard source. `summary` is one plain
  sentence on what the structure does for the reader. `glance` holds the header's two chips (the
  headline complexity and one key property) and the speed, memory and order cards; mark text with
  `**bold**` and backticks, and take every number from the complexity table or the model's sizes.
- `index.md`: the story in its frontmatter, then exactly three `##` sections, in this order: _How it
  works_, _When to use it, and when not_, _Gotchas_. The other sections of the page are built from
  `topic.yaml` and `visual.ts`.

The story is three to six chapters for a reader who has never met the topic. Each has a `title`, a
`text` of at most 60 words (`backticks` mark code), an optional one-line `code` from the example
program, and `plays`, the operation it plays, as `visual.ts`'s `operations()` names it. A chapter
plays from where the one before stopped to the end of its operation; the last chapter may name none
and plays to the end. Name operations, never step numbers: the build fails when a chapter names one
the example does not call.

```yaml
---
story:
  - title: Two keys, one bucket
    text: >-
      7 % 5 is also 2. Two keys landing in the same bucket is called a collision.
    code: "s.insert(7);   // 7 % 5 = 2 again"
    plays: insert(7)
---
```

## Workflow

- Every change starts from an issue. One concern per branch and pull request, usually under 400
  changed lines.
- Branches: `feat/<topic>`, `fix/<topic>`, `docs/<topic>`, `chore/<topic>`.
- Commits follow [Conventional Commits](https://www.conventionalcommits.org/) as one short line:
  `feat(hash-set): animate rehash`, `fix(render): keep caret on resize`, `docs(adr): add trace format`.
- A pull request says what, why and how it was tested, closes its issue, and adds or updates tests.
  Add a screenshot when anything visual changed, and explain any trace snapshot change.
- Run lint, typecheck and all tests locally before opening it. `main` is always green; merges are
  squashed.
- Significant decisions get an Architecture Decision Record in `docs/adr/`, numbered in order:
  context, decision, consequences, one page at most.

## Facts and numbers

Never invent a number. Every byte count and complexity claim is either measured by a test or linked to
a source: cppreference, the standard, or the library source file and version.

## What gets rejected in review

Dead or commented-out code, unused parameters, abstractions with one user, "manager" and "helper"
classes, comments that repeat the code, numbers in the UI that no test measures, and dependencies for
something the platform already does.
