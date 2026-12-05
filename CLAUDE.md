# Heapview

Free, open-source site that visualizes data structures, algorithms and complexity in real C++.
Each topic page: a visual you understand at a glance, the C++ that drives it, and its cost in time and bytes.

The full spec is `docs/blueprint.md`. Read the relevant section before starting a task.
If a task conflicts with the blueprint, stop and ask. Don't guess.

## Stack (pinned exactly, updated by Renovate)

- C++23, GCC 16 + libstdc++ 16 (reference library), Clang for clang-tidy
- CMake 4 with CMakePresets.json + Ninja; Catch2 v3; ASan + UBSan in CI
- Emscripten 7 (ES module output) for WebAssembly
- Node 26 LTS, pnpm 12
- Astro 7 (static), Svelte 5 with runes for interactive parts, TypeScript 7 strict
  (TypeScript 6 aliased only for svelte-check / astro check)
- CodeMirror 6, Biome 2 (lint + format), Vitest 5 (unit, browser mode, screenshots), Playwright + axe, Pagefind
- GitHub Actions, GitHub Pages

## Architecture in one paragraph

Instrumented C++ containers (`hv::vector`, `hv::unordered_set`, ...) model libstdc++ and emit trace events
(`hash`, `compare`, `alloc`, `link`, ...), each stamped with its line via `std::source_location`.
The trace follows `trace.schema.json` (versioned, the single source of truth; TS types are generated from it).
The renderer replays the trace through shared primitives: cell row, node, pointer, caret, region.
Concept, Memory and Cost views plus the editor's line highlight all read the same trace.

## Repo layout

- `content/<category>/<topic>/`: topic.yaml, index.md, impl.hpp, examples/, visual.ts, tests/
- `engine/trace/` C++ event macro + JSON writer · `engine/wasm/` build · `engine/render/` primitives
- `site/` Astro app · `docs/` blueprint, visual-style.md, adr/

## Visual rules (break one = bug)

Pages are beginner-first and use the Paper design (ADR 0003): the reference is
`docs/design/prototype/hash-set.html`, the tokens and type are in the blueprint's "Look and feel".

1. One shape per concept: touching cells = contiguous memory; separate rounded boxes = separate allocations;
   arrows = pointers; ⌀ = null; carets = variables; dashed cells = spare capacity; hatched = padding.
2. Colour = state only: neutral, active (touched this step), changed (written this step), done. Red = error only.
3. Nothing moves unless data moved. Same element = same box across steps. Respect reduced motion.
4. One event per step. Caption, highlighted code line and highlighted shape describe the same event.
5. Shade the invariant for algorithms. Small inputs (5 to 12 elements) chosen to hit the interesting case.
6. Same input → same picture (pure layout functions, seeded randomness).

## Code standards

- C++: -Wall -Wextra -Wpedantic -Wconversion -Wshadow -Werror. clang-tidy clean. RAII, no owning raw pointers
  (raw new/delete only inside the recorded allocator model). Concepts, span/string_view, [[nodiscard]], const by default.
  The trace macro is the only macro.
- TS: strict + noUncheckedIndexedAccess + exactOptionalPropertyTypes, no `any`.
  Layout = pure functions tested without a DOM; Svelte components only draw.
- Doc comments on public APIs (Doxygen / TSDoc). Comments say why, not what.
- No dead or commented-out code, no single-use abstractions, no "Manager"/"Helper" classes,
  no new dependency for something the platform already does.

## Facts and numbers

- Never invent a number. Every byte count and complexity claim is either tested or linked to a source
  (cppreference, the standard, the libstdc++ source file and version).
- Byte sizes are for the reference platform (x86-64, libstdc++ 16, glibc malloc), computed by the model.
  Never use runtime sizeof in WebAssembly: wasm32 pointers are 4 bytes.
- Models must pass differential tests against the real std:: container (sizes, bucket_count, iteration order).

## Workflow

- One concern per branch and PR, usually under 400 changed lines. Branch: `feat/<topic>`, `fix/<topic>`, ...
- Conventional Commits, one short line: `feat(scope): summary`, `fix(...)`, `docs(...)`. No body, no AI attribution
  or trailers in commits or PRs. Each PR closes an issue; description = what, why, how tested, screenshot if visual.
- Every PR adds or updates tests. Trace snapshot changes must be explained in the PR.
- Exact versions and why are in `docs/adr/0001-tech-stack.md`.
- Significant decisions get an ADR in `docs/adr/` (context, decision, consequences; one page).
- Before opening a PR, run lint, typecheck and all tests locally, and make sure CI will be green.
- When unsure about a library version or API, check the official docs instead of relying on memory.
