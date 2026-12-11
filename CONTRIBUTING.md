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
themes to compare with the baselines in `__screenshots__/`. The end-to-end tests in `site/e2e/`
load every built page in Chromium: they check it against WCAG 2.2 AA with axe in both themes, test
the header, search, skip link and theme toggle from the keyboard, compare pages with their
baselines, and hold every reader page to the performance budget in `site/e2e/budget.spec.ts`: the
gzipped bytes of HTML, CSS, JavaScript, fonts and WebAssembly it loads before the reader does
anything. Raise a number only with a reason in the pull request.

### Checking a change locally

With Docker running, `tools/check.sh` runs what a change needs and prints one line per suite (full
logs in `build/check/`):

```sh
tools/check.sh                # the suites the changes since main touch; end-to-end is left to CI
tools/check.sh all            # cxx, wasm, web and visual in full
tools/check.sh e2e            # named suites: cxx, wasm, web, visual, e2e
HV_UPDATE=1 tools/check.sh    # also format the C++, rewrite trace snapshots and screenshot baselines
HV_E2E_ARGS='--grep home' tools/check.sh e2e
```

`cxx`, `wasm`, `visual` and `e2e` run in the images CI uses, with their tools installed once into
local images and the build folders kept in Docker volumes, so a second run rebuilds only what
changed. GCC and Emscripten run natively on your CPU; the browser suites run on x86-64, because
fonts and rendering differ between systems and the baselines come from CI's image. `web` runs on
your machine (lint, typecheck, unit tests) and needs Node and pnpm. Add updated images to the pull
request and say what changed in the picture.

## Adding a topic

A topic is one folder, `content/<section>/<id>/`, where `<section>` is the URL segment of its
category (`ds`, `algo`, ...). [ADR 0004](docs/adr/0004-topic-anatomy.md) lists every part and
registration, which `content/topics.test.ts` checks; start from the nearest topic of the same family.
It holds:

- `topic.yaml`: metadata, validated at build time by `site/src/lib/topic.ts`. Unknown keys fail the
  build, and complexity claims need a cppreference or standard source. `summary` is one plain
  sentence on what the structure does for the reader. `glance` holds the header's two chips (the
  headline complexity and one key property) and the speed, memory and order cards; mark text with
  `**bold**` and backticks, and take every number from the complexity table or the model's sizes.
- `index.md`: the story in its frontmatter, then exactly two `##` sections, in this order: _When to
  use it, and when not_, _Watch out for_. The other sections of the page are built from `topic.yaml`
  and `visual.ts`.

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
- CI checks these rules on every pull request with `tools/pr-rules.mjs`: one-line commits and title
  with no trailers or attribution, an issue closed, tests changed with code, and no files written
  for coding assistants (they stay local). Over 400 changed lines is a warning. To check commits as
  you write them, use it as a hook: `node tools/pr-rules.mjs commit .git/COMMIT_EDITMSG`.
- Run lint, typecheck and all tests locally before opening it. `main` is always green; merges are
  squashed.
- Significant decisions get an Architecture Decision Record in `docs/adr/`, numbered in order:
  context, decision, consequences, one page at most.

## Visual rules

Breaking one is a bug. The reference is `docs/design/prototype/hash-set.html`; the tokens and type
are in the blueprint's "Look and feel".

1. One shape per concept: touching cells are contiguous memory, separate rounded boxes are separate
   allocations, arrows are pointers, ⌀ is null, carets are variables, dashed cells are spare
   capacity, hatching is padding.
2. Colour shows state only: neutral, active (touched this step), changed (written this step), done.
   Red means an error and nothing else.
3. Nothing moves unless data moved. The same element is the same box across steps. Reduced motion is
   respected.
4. One event per step: the caption, the highlighted code line and the highlighted shape describe the
   same event.
5. Algorithms shade their invariant. Inputs are small (5 to 12 elements) and chosen to hit the
   interesting case.
6. The same input always gives the same picture: layout is pure functions, randomness is seeded.

## Code standards

- C++: `-Wall -Wextra -Wpedantic -Wconversion -Wshadow -Werror`, clang-tidy clean. RAII and no owning
  raw pointers (raw `new`/`delete` only inside the recorded allocator model). Concepts, `std::span`
  and `std::string_view`, `[[nodiscard]]`, `const` by default. The trace macro is the only macro.
- TypeScript: `strict`, `noUncheckedIndexedAccess` and `exactOptionalPropertyTypes`, no `any`. Layout
  is pure functions tested without a DOM; Svelte components only draw.
- Doc comments on public APIs (Doxygen, TSDoc). Comments say why, not what.

## Facts and numbers

Never invent a number. Every byte count and complexity claim is either measured by a test or linked to
a source: cppreference, the standard, or the library source file and version.

- Byte sizes are for the reference platform (x86-64, libstdc++ 16, glibc malloc) and computed by the
  model. Never use `sizeof` at run time in WebAssembly, where pointers are 4 bytes.
- Models pass differential tests against the real `std::` container: sizes, `bucket_count`,
  iteration order.

## What gets rejected in review

Dead or commented-out code, unused parameters, abstractions with one user, "manager" and "helper"
classes, comments that repeat the code, numbers in the UI that no test measures, and dependencies for
something the platform already does.
