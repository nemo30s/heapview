# Contributing

Thanks for helping. Read [the blueprint](docs/blueprint.md) first: it fixes the visual language, the
page layout and the engineering standards, and a change is reviewed against it.

## Setup

Node 26 (`.node-version`) and pnpm 12 (`packageManager` in `package.json`).

```sh
pnpm install
pnpm lint        # Biome: lint and format check
pnpm format      # Biome: apply fixes and formatting
pnpm typecheck   # TypeScript in every workspace package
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
