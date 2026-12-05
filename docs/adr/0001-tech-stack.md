# ADR 0001: Tech stack

- Status: accepted
- Date: 2026-12-05

## Context

The blueprint (`docs/blueprint.md`, _Tech stack_) names a tool for each layer and a rule: use the latest
stable release, adopted only when everything around it supports it, pinned exactly and kept current by
Renovate. Its version numbers were written before this check and two were already a major behind
(pnpm 11, Astro 6). Every tool was re-checked against the npm registry and the official GitHub releases
on 5 December 2026.

## Decision

Use the latest stable major of every tool. Each one is added at exactly this version on the day that
first needs it; Renovate keeps it current from then on.

| Layer                         | Tool                                                          | Version                       | Released               | Note                                                                                                                                                                                                                  |
| ----------------------------- | ------------------------------------------------------------- | ----------------------------- | ---------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| C++ standard                  | C++23                                                         | `-std=c++23`                  |                        | C++26 is still in ISO approval with uneven compiler support                                                                                                                                                           |
| Native compiler               | GCC, libstdc++                                                | 16.2.0                        | 2026-08                | Reference library for the models                                                                                                                                                                                      |
| Second compiler, tidy, format | LLVM / Clang                                                  | 23.1.7                        | 2026-12-02             | Same major as Emscripten's libc++. Used as clang-tidy 23.1.6 and clang-format 23.1.5, the newest PyPI wheels (`tools/requirements.txt`); the second CI build uses Clang 22.1.2, the newest on the ubuntu-26.04 runner |
| C++ build                     | CMake, Ninja                                                  | 4.5.1, 1.13.2                 | 2026-11-19, 2025-11-20 |                                                                                                                                                                                                                       |
| C++ tests                     | Catch2                                                        | 3.16.1                        | 2026-10-08             |                                                                                                                                                                                                                       |
| WebAssembly                   | Emscripten                                                    | 7.0.1                         | 2026-11-21             | libc++ from LLVM 23.1.3                                                                                                                                                                                               |
| JavaScript runtime            | Node.js                                                       | 26.14.0 (LTS)                 | 2026-11-30             | Node 27 is alpha only                                                                                                                                                                                                 |
| Package manager               | pnpm                                                          | 12.26.0                       | 2026-12-02             | 12.0.0 shipped 2026-08-26                                                                                                                                                                                             |
| Site                          | Astro                                                         | 7.4.14                        | 2026-12-01             | `@astrojs/svelte` 9.1.6                                                                                                                                                                                               |
| Interactive parts             | Svelte                                                        | 5.60.2                        | 2026-12-04             |                                                                                                                                                                                                                       |
| Language                      | TypeScript                                                    | 7.0.2                         | 2026-07-08             | Plus 6.0.3, see below                                                                                                                                                                                                 |
| Code editor                   | CodeMirror                                                    | 6 (`@codemirror/view` 6.44.2) | 2026-11-26             |                                                                                                                                                                                                                       |
| Lint and format               | Biome                                                         | 2.6.10                        | 2026-12-03             |                                                                                                                                                                                                                       |
| Unit and browser tests        | Vitest                                                        | 5.1.2                         | 2026-11-25             | Blueprint said 4; 5.0.0 shipped 2026-09-03                                                                                                                                                                            |
| End-to-end, accessibility     | Playwright, `@axe-core/playwright`                            | 1.65.2, 4.14.1                | 2026-12-01, 2026-11-24 |                                                                                                                                                                                                                       |
| Search                        | Pagefind                                                      | 1.6.0                         | 2026-11-01             |                                                                                                                                                                                                                       |
| CI actions                    | `actions/checkout`, `actions/setup-node`, `pnpm/action-setup` | 7.0.1, 7.2.0, 6.1.1           |                        | Pinned by commit SHA                                                                                                                                                                                                  |

**Exceptions, each forced by another part of the stack:**

- **TypeScript 6 next to TypeScript 7.** `@astrojs/check` 0.9.12, `svelte-check` 4.7.9 and
  `@astrojs/svelte` 9.1.6 declare `typescript: ^5 || ^6` as a peer. The site package aliases
  TypeScript 6.0.3 for those tools only; `tsc` everywhere else is TypeScript 7.
- **Vitest 5 is safe with Astro 7.** Vitest 5.1.2 accepts Vite `^6.4 || ^7 || ^8`, and Astro 7.4.14
  depends on Vite `^8.4`, so both run on one Vite.
- **Node 26, not 27.** The newest release line is an alpha; 26 is the current LTS.

## Consequences

- pnpm 12 keeps pnpm 11's defaults: a package must be one day old before it resolves
  (`minimumReleaseAge`), and dependency build scripts run only when listed in `allowBuilds`. It fails on
  unknown keys in `pnpm-workspace.yaml`, so typos in settings are caught.
- Renovate opens a PR for every update. A new major of a tool in this table needs a short follow-up
  ADR if it changes a decision above, for example dropping the TypeScript 6 alias once the Astro and
  Svelte checkers accept TypeScript 7.
- The blueprint's stack table and sources now match this record.
