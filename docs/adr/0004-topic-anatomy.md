# ADR 0004: The anatomy of a topic

- Status: accepted
- Date: 2026-12-11

## Context

Two topics are live (vector, hash set) and about 68 are to come. Each new one starts as a copy of
the nearest live one, so whatever they do, right or wrong, becomes the pattern. Parts and
registrations kept by hand (a CMake line, a WebAssembly export, an end-to-end page list) are easy
to miss, and a miss fails nothing: the page just goes untested.

## Decision

A topic is one folder, `content/<section>/<id>/`, with exactly these parts:

| Part                                      | What it is                                                                                                                                                                                 |
| ----------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `topic.yaml`, `index.md`                  | Metadata and the story, as `CONTRIBUTING.md` describes                                                                                                                                     |
| `impl.hpp`                                | The model (`hv::` container modelling libstdc++ 16) or the algorithm, emitting trace events stamped with `std::source_location`                                                            |
| `examples/calls.{hpp,cpp}`                | `run_calls(program)`: parses the reader's program with `hv::calls` against the topic's method table, announces each call, and returns an error instead of running into undefined behaviour |
| `tests/<id>_test.cpp`, `tests/snapshots/` | Differential tests against the `std::` counterpart where there is one, and trace snapshots of the page's programs, one statement per line, exactly as the page shows them                  |
| `CMakeLists.txt`                          | The library and its tests, added by `add_subdirectory` in the root `CMakeLists.txt`                                                                                                        |
| `visual.ts`, `visual.test.ts`             | `export const visual: TopicVisual` (`content/types.ts`), pure functions tested without a DOM                                                                                               |

The runner is exported to the page as `hv_<id>_calls` from `engine/wasm/api.cpp`, listed in
`-sEXPORTED_FUNCTIONS`. The default program has 5 to 12 calls; no preset has more than 12; every
program is one call per line.

Drawing code is shared by family, as the blueprint orders: a topic never copies layout code from
another. When a second topic of a family needs a drawing the first one has, that drawing moves into
`engine/render` first, in its own pull request, and both topics use it.

`content/topics.test.ts` checks the parts, registrations and program limits for every folder with a
`topic.yaml`. The end-to-end, accessibility and screenshot tests read the topic list from
`content/`, so a new topic is covered without editing them.

## Consequences

- Adding a topic means copying the nearest topic of its family and replacing the model, runner and
  visual; a missing part or registration fails the tests instead of going unnoticed.
- A new topic brings its own page screenshot baselines in both themes.
- Changing the anatomy means changing this record and `content/topics.test.ts` in the same pull
  request.
