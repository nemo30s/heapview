# Heapview – project blueprint

Dec 5, 2026 · @Ionut

Heapview (working name) is a free, open-source site with one page per data structure, algorithm and concept. Each page has a visual you understand at a glance, real C++ that drives it, and the cost in time and bytes. It is written first for someone meeting the topic for the first time, with every detail an expert wants one click away. This blueprint fixes the rules. Every later decision about visuals, pages and contributions should be checkable against it; [ADR 0003](adr/0003-design-and-launch-scope.md) records why the audience, the design and the launch scope changed after the first two topics.

## What readers expect

Readers trust a tool that explains before it lists, is precise, honest about its simplifications, and stays out of the way. Concretely:

- **Understood in a minute.** A newcomer gets the idea from the story at the top of the page before meeting a single complexity table.

- **Real code, not pseudocode.** The C++ in the editor is what runs. One click opens the implementation behind the visual on GitHub, at the line of the current step.
- **Exact details, with sources.** Every complexity claim links to cppreference or the standard. Every byte count names its platform and library, for example x86-64, libstdc++ 16, glibc.
- **Honest simplifications.** When a visual abstracts something away, it says so with a small "simplified" label and a link to the full picture.
- **Speed and no friction.** Instant load, no login, no cookie wall, no pop-ups, no ads inside content.
- **Keyboard first.** ⌘K search, ← → to step, space to play, `/` to focus search.
- **Linkable state.** Every view, input and step is in the URL, so an exact moment can be shared in a chat, a PR or an answer.
- **Calm, not cluttered.** One idea at a time, in a layout that never changes. Depth is one click away, never in the way.
- **Readable without JavaScript.** Explanations and tables are static HTML. Only the visual needs scripts.
- **Open and reproducible.** Edit-on-GitHub on every page, a changelog, and `git clone` plus one command to run it locally.

What makes readers leave: a wall of jargon before the first picture, marketing copy, stock illustrations, animations that can't be paused, and vague claims like "blazing fast".

## The visual language

Every visual on the site is built from the same small vocabulary, so after one page the reader already knows how to read every other page. This section is the style guide contributors follow. A visual that breaks a rule is a bug.

**The vocabulary.** One shape per concept, everywhere:

| Concept                                         | Always drawn as                                                                       |
| ----------------------------------------------- | ------------------------------------------------------------------------------------- |
| A value                                         | A square cell, the value in monospace                                                 |
| Contiguous memory (array, vector, bucket array) | Cells touching in one row, the index under each cell                                  |
| Unused capacity                                 | Dashed, empty cells at the end of the row                                             |
| A separate heap allocation (a node)             | A rounded box with space around it, never touching another box                        |
| A pointer                                       | An arrow from the pointer field to the edge of its target. Null is ⌀ inside the field |
| A variable or iterator (i, j, lo, hi, it)       | A small labelled caret above or below the cell it points at                           |
| Padding bytes                                   | Hatched cells                                                                         |
| Stack and heap                                  | Two labelled regions, stack on the left                                               |

**The rules.**

1. **Colour means state, never decoration.** Four roles only: neutral (default), _active_ (touched in this step), _changed_ (written in this step) and _done_ (final, sorted, visited). Roles also differ in lightness and outline, so they work in greyscale and for colour-blind readers. Red is reserved for a broken invariant or an error.
2. **Position means something.** Contiguous memory is one row in address order. Heap nodes sit apart. Trees grow downward from the root. Graph nodes keep their position for the whole run.
3. **Nothing moves unless the data moved.** Animation shows a real change only: a copy, a swap, a pointer re-linked. The same element is the same box in every step, so the eye can follow it. Motion lasts about 500 ms, travels on a slight arc and settles with a small overshoot. The camera may zoom to fit when an allocation appears or is freed, and only then. All of it respects reduced-motion settings.
4. **One change per step.** A step is one event from the trace, with a one-line caption in plain words, for example "55 % 13 = 3. Bucket 3 holds 42 and 3: two comparisons, then 55 is linked in". The caption, the highlighted code line and the highlighted shape always describe the same event.
5. **Show the invariant.** For algorithms, the region where the invariant holds is shaded: the sorted prefix, the \[lo, hi\] window, the finalized set. This is usually what makes an algorithm click.
6. **Two levels of truth.** _Picture_ view shows the idea without implementation details. _Memory_ view shows what the real library does, with sizes in bytes. Same data, same colours, and switching keeps the current step.
7. **Cost is shown where it happens.** Counters for comparisons, allocations and bytes tick next to the visual as you step.
8. **Small inputs by default.** 5 to 12 elements, chosen to hit the interesting case: a collision, a rotation, a resize. Large inputs switch to an aggregate view (for example a histogram of chain lengths), never thousands of tiny boxes.
9. **Label the thing, not a legend.** Names sit next to what they name. The only legend is the one-line colour key.
10. **The five-second test.** Show the first frame to someone for five seconds. They should be able to say what the structure is and where the data lives. If they can't, simplify the frame.
11. **Hover explains.** Pointing at a shape says what it is and how many bytes it takes on the reference platform, with the bytes drawn as a strip of cells (pointer, value, padding). Nothing is only available on hover: the Memory view shows the same facts.

&#91;embedded content: visual vocabulary · a hash set in Memory view\]

One frame, read with the vocabulary above: cells that touch are one block of memory, separate boxes are separate allocations, arrows are pointers, the caret is a variable, and colour says what this step touched and wrote.

## How each family of data structures is drawn

Structures are grouped into nine families. Each family has one drawing, so a reader who knows how vectors look already understands strings and ring buffers. The last column is the one moment every page in that family must animate, because it is the moment that makes the structure click.

| Family               | Members                                                     | Picture view                                                           | Memory view                                                              | The moment that makes it click                                                                        |
| -------------------- | ----------------------------------------------------------- | ---------------------------------------------------------------------- | ------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------- |
| Contiguous sequences | array, vector, string, deque, ring buffer, span             | One row of cells with indices, spare capacity dashed                   | Header on the stack (pointer, size, capacity) pointing to one heap block | push\_back past capacity: a block twice the size appears, elements are copied, the old block is freed |
| Linked               | list, forward\_list, LRU cache                              | Boxes joined by next and prev arrows                                   | Each node at its own address, with its allocation overhead               | Insert in the middle: two pointers change, nothing shifts                                             |
| Hash tables          | unordered\_set, unordered\_map, flat hash set, Bloom filter | A row of buckets with chains below, or a slot array with probe paths   | Bucket array plus nodes, or control bytes plus slots                     | A collision, then a rehash where every key moves to its new bucket                                    |
| Trees                | BST, red-black tree (set, map), AVL, B-tree, trie           | Top-down tree, each node in a fixed slot                               | Nodes with left, right, parent and colour fields                         | A rotation: three pointers change and a subtree swings across                                         |
| Heaps                | binary heap, priority\_queue                                | The tree and the array it lives in, drawn together and linked by index | A plain vector                                                           | Sift-up: a swap travels up one path, and both views move together                                     |
| Graphs               | adjacency list, adjacency matrix, union-find                | Nodes at fixed positions with edges                                    | vector of vectors, or a compressed edge array                            | BFS spreading as a wave; union-find paths flattening                                                  |
| Adapters             | stack, queue                                                | A vertical stack or a horizontal pipe                                  | The deque underneath                                                     | Push and pop touch only the ends                                                                      |
| Bits                 | bitset, bit tricks                                          | A row of bits, most significant on the left, grouped by four           | The machine words that hold them                                         | x & (x − 1) clearing the lowest set bit                                                               |
| Strings and matching | KMP, Z-function, rolling hash                               | The text in a row, the pattern sliding beneath it                      | The prefix or Z array                                                    | The jump that skips comparisons a naive search would repeat                                           |

## How algorithms are shown

An algorithm is shown as a series of states: the picture is the state, each step is one change, and the shaded invariant shows why the result is correct.

- **The trace comes from running real code.** Each event (compare, swap, write, visit, push, pop, call, return) becomes a step. Nothing is scripted by hand.
- **The invariant is always visible.** The sorted prefix in insertion sort, the \[lo, hi\] window in binary search, the finalized set in Dijkstra, the processed edges in Kruskal.
- **Variables sit on the data.** i, j, lo, hi and pivot are carets on the cells, not a separate table.
- **Recursion is visible.** A call-stack strip shows the frames. Divide-and-conquer algorithms also get a recursion tree that fills in as calls return.
- **Controls.** Play, pause, step forward and back, scrub, speed, and "jump to the next interesting event" (next swap, next pointer change). All of them work from the keyboard.
- **Inputs you control.** An editable input plus presets: random, sorted, reversed, all equal, and the worst case for that algorithm.
- **Measured cost.** Counters while stepping, plus a run across n = 10 to 10⁵ that plots measured operations against the theoretical curve.
- **Side by side.** Two algorithms on the same input, stepping together, for example quicksort and merge sort on a nearly sorted array.
- **A text version.** The list of step captions is a full written transcript of the animation. It serves screen readers and readers who prefer text.

## Anatomy of a topic page

Every topic page has the same sections in the same order, so readers always know where to look and contributors always know what to write.

1. **Header.** Name, one plain sentence on what it does for you ("Finds any key in about one step…"), and chips for the C++ type, the header, the headline complexity and one key property.
2. **The story.** Three to six chapters written for someone who has never met the topic, each at most 60 words plus one line of the example program. The picture is pinned beside the chapters and plays each chapter's steps as it reaches the middle of the screen. A chapter names the operation it plays (`insert(12)`), never a step number, so a trace change cannot silently break it. The last chapter says why the structure is fast, and when it isn't.
3. **Explore.** The full player: the picture with Picture / Memory / Cost tabs, the reader's program next to it ("Your program", with "Inside insert()" one tab away), a one-sentence caption, a timeline whose markers name the interesting moments (collision, grow), controls, live counters, presets that hit the interesting cases, and the call editor.
4. **Good to know.** Speed, memory and order as three short cards (complexity per operation with average and worst case, memory per element on the reference platform, ordering and pointer stability), with the full table one click away.
5. **When to use it, and when not.** Ends with a link to the comparison page.
6. **Watch out for.** Iterator invalidation, worst cases, surprising behaviour.
7. **Practice.** Problems that use it, each one opening with this structure already visualized.
8. **Sources.** cppreference, the standard section, the library source file and version, books or papers.
9. **Footer.** Edit on GitHub, last reviewed date, contributors.

The design reference for this page is `docs/design/prototype/hash-set.html`.

## Site structure

The site is a flat set of predictable URLs with search as the main entry point. The home page is search plus an index of every topic by family, each with a small frame of its picture, not a landing page.

| Section             | URL           | Holds                                                         |
| ------------------- | ------------- | ------------------------------------------------------------- |
| Data structures     | /ds/          | One page per structure, for example /ds/hash-set              |
| Algorithms          | /algo/        | Sorting, searching, graphs, dynamic programming, strings      |
| Patterns            | /patterns/    | Two pointers, sliding window, monotonic stack and the rest    |
| Complexity          | /complexity/  | Big-O explorer, amortized analysis, constraints to complexity |
| Memory and hardware | /memory/      | Stack and heap, padding, cache lines, allocators              |
| Modern C++          | /cpp/         | Move semantics, smart pointers, iterator invalidation         |
| Concurrency         | /concurrency/ | Threads, atomics, memory ordering, false sharing              |
| Low-latency         | /lowlatency/  | Order book, ring buffers, AoS vs SoA                          |
| Problems            | /problems/    | Interview problems, each linked to the structures it uses     |
| Compare             | /compare/     | "Which should I use?" pages                                   |
| Tools               | /tools/       | sizeof explorer, hash playground, bit lab                     |

- **State lives in the URL:** `/ds/hash-set?view=memory&input=42,7,19,3&step=5&lib=libstdcxx`.
- **⌘K search** covers topics, problems and C++ names: typing `std::map` lands on the red-black tree page.
- **Navigation:** the category tree in a sidebar, breadcrumbs, previous and next within a learning path.
- **Links are generated from metadata.** A topic lists its related topics, problems and comparisons once. "Used in these problems" and backlinks are built from that, so they never go stale.
- **Learning paths** are ordered lists of topic ids in one file each.

## How a topic lives in the repo

One topic is one folder. Adding a topic means copying the template folder and filling in five files, so a contributor never touches the engine.

```
heapview/
├── content/
│   └── ds/hash-set/
│       ├── topic.yaml       # metadata: complexity, memory, related topics, sources
│       ├── index.md         # the story chapters and the prose sections
│       ├── impl.hpp         # instrumented implementation that emits events
│       ├── examples/
│       │   ├── basic.cpp    # default code in the editor
│       │   └── worst-case.cpp
│       ├── visual.ts        # maps events to the shared drawing primitives
│       └── tests/           # trace snapshots and differential tests
├── engine/
│   ├── trace/               # C++ event macros and JSON writer
│   ├── wasm/                # compiler and runtime for the browser
│   └── render/              # primitives: cell row, node, pointer, caret, region, tree, graph
├── site/                    # static site, search index, routing
└── docs/                    # CONTRIBUTING, visual style guide, topic template
```

The metadata file drives the "at a glance" table, the links and the sources:

```yaml
id: hash-set
title: Hash set
category: data-structures
cpp: { type: "std::unordered_set<Key>", header: "<unordered_set>" }
complexity:
  find: { avg: "O(1)", worst: "O(n)" }
  insert: { avg: "O(1)", worst: "O(n)" }
  erase: { avg: "O(1)", worst: "O(n)" }
memory:
  per_element: "16 B per node for int, plus 8 B per bucket and a 56 B object"
  measured_on: "x86-64, libstdc++ 16"
properties: { ordered: false, pointer_stable: true, contiguous: false }
related: [hash-map, flat-hash-set, set, bloom-filter]
compare: [sets]
problems: [two-sum, contains-duplicate, longest-consecutive-sequence]
sources:
  - title: "cppreference: std::unordered_set"
    url: https://en.cppreference.com/w/cpp/container/unordered_set
  - title: "libstdc++ source: hashtable.h"
    url: https://github.com/gcc-mirror/gcc/blob/master/libstdc%2B%2B-v3/include/bits/hashtable.h
```

**Rules for sources.**

- Every complexity claim links to cppreference or the standard.
- Every byte count says where it was measured (`measured_on`), and a test re-measures it.
- Every statement about library behaviour links to the library source file and version.
- From any step, "view source" opens `impl.hpp` on GitHub at the line that emitted the event.

**Checks on every pull request.** The examples compile. Trace snapshots are unchanged unless the change says why. A differential test confirms the model behaves like the real `std::` container (same bucket count, same iteration order). The page has all nine sections, and every story chapter finds the operation it names. Every link resolves. The visual passes the accessibility checks.

## Technical architecture

The whole site is static and the C++ runs in the reader's browser, so hosting stays free and nothing is uploaded. Instrumented containers record a trace of events while the code runs, and the renderer replays that trace as the visual.

&#91;embedded content: architecture · code to trace to views\]

Because all four views replay the same trace, they can never disagree, and switching views keeps the current step.

- **Instrumented containers.** `hv::unordered_set` has the same API as `std::unordered_set` and records events such as `hash`, `compare`, `alloc`, `link` and `rehash`. `std::source_location` (C++20) stamps each event with its code line, which is what highlights the line in the editor.
- **Model, then verify.** The containers are faithful models of a named library (libstdc++ first), not wrappers around its internals, which change between versions. Differential tests run the model and the real container side by side and compare bucket counts, iteration order and sizes.
- **Running the reader's code.** The launch ships precompiled examples plus a call editor: the reader types calls on the topic's container (`s.insert(17); s.erase(7); s.find(42);`), which the WebAssembly module parses and runs on the same instrumented model, so the picture, code line and counters work as for the examples. A full editor using clang compiled to WebAssembly, downloaded once and cached, comes after launch.
- **Trace limits.** Traces stop at about 10,000 events. Past that, the page switches to aggregate views.
- **Rendering.** SVG up to a few hundred shapes (crisp, accessible, easy to test), canvas beyond that. Layout is deterministic: the same input always gives the same picture, so snapshot tests work.
- **Benchmarks** run in WebAssembly and show ratios, not absolute times.
- **Hosting.** A static build on a free host such as GitHub Pages, with the search index built at compile time.

## Look and feel

The site looks like a beautifully printed textbook that moves: warm, calm and made for reading, and recognisably Heapview from a single frame. The reference is `docs/design/prototype/hash-set.html`; [ADR 0003](adr/0003-design-and-launch-scope.md) records the styles it was chosen over.

**Type.** Three families, all under the [SIL Open Font License](https://openfontlicense.org) and self-hosted, so the site makes no third-party requests:

| Role                                    | Typeface                                                            | Use                                                                                                |
| --------------------------------------- | ------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| Headings and margin notes               | [Newsreader](https://github.com/productiontype/Newsreader), 500     | Page titles, section and chapter titles, the italic subtitle, notes in the picture ("_5 buckets_") |
| Interface and prose                     | [Schibsted Grotesk](https://github.com/schibsted/schibsted-grotesk) | Body text at 17 px with a 1.65 line height, captions, controls                                     |
| Code and every value, index and address | [IBM Plex Mono](https://github.com/IBM/plex)                        | The program, keys, bucket indices, byte counts                                                     |

**Colour.** Ink on paper for the interface; colour inside the picture still means state only (rule 1). State fills with the same outline width differ in lightness by at least 1.5:1, so the picture reads in greyscale; `engine/render/src/roles.test.ts` checks both this and text contrast. The logo borrows the _changed_ colour.

| Token                     | Light                         | Dark                          |
| ------------------------- | ----------------------------- | ----------------------------- |
| Paper (page background)   | `#F5F0E6`                     | `#15120E`                     |
| Surface (cards, picture)  | `#FBF8F1`                     | `#1D1914`                     |
| Ink, ink 2, ink 3 (text)  | `#1E1B16` `#5A5347` `#6B6459` | `#EFE8DA` `#B4AA98` `#918776` |
| Lines                     | `#E2D9C8` `#CFC4AE`           | `#2E2820` `#423A2F`           |
| Active: fountain-pen blue | `#2E4C9E` on `#E3E9F7`        | `#7E9BEA` on `#1C2747`        |
| Changed: pencil vermilion | `#D2582A` on `#F3AD7F`        | `#F08A55` on `#6A3921`        |
| Done: moss                | `#4D7B36` on `#B6D29D`        | `#8DBF6E` on `#2B4221`        |

**The picture's signature.** Every family draws with the same hand: ink outlines, a small printed shadow under each node tinted by its state, pen arrows with open heads that curve gently when their ends are not aligned, italic margin notes, and a faint dot grid behind it all. Keys travel on a slight arc (rule 3).

**Shape and space.** 10 px corners on cards and 7 px on nodes and controls, 1 px lines, soft shadows only on cards. Prose is at most about 68 characters wide. The picture is as large as the space allows, never drawn at a fixed small size.

**Small touches.** Hovering a shape shows its bytes (rule 11). Soft sounds for each kind of step can be turned on and are off by default; they never carry information the picture and caption don't. The logo is a tiny heap: a tree drawn over the three array cells that store it, beside the word "heap*view*" in Newsreader, "view" in italic.

**Always.**

- Light and dark themes follow the operating system, with a toggle.
- No illustrations, emoji or marketing copy. The home page is search plus the topic index.
- Motion only inside the picture, and only for real data changes.
- Accessible: everything works from the keyboard, text meets [WCAG 2.2](https://www.w3.org/TR/WCAG22/) AA contrast (every text colour is at least 4.6:1 on its background; axe checks it in CI), the colour roles work for colour-blind readers, every animation has its written transcript, and reduced motion is respected.
- Works from a 360 px wide phone up: on narrow screens the picture pins to the top while the story scrolls under it.

Sites worth studying: Sam Rose's interactive essays (pacing for beginners), Bartosz Ciechanowski's explainers (diagram craft), Red Blob Games (pictures you play with), Python Tutor (memory pictures from real code), Compiler Explorer (code next to output), cppreference (reference layout).

## Tech stack

The stack uses current stable releases, with one rule: a tool is adopted only when it is stable and supported by everything around it. Versions are pinned exactly and kept current by an automated dependency bot. Checked against the npm registry and official releases on 5 December 2026; the exact versions and the reason for each are in [ADR 0001](adr/0001-tech-stack.md).

| Layer              | Choice                                                  | Why                                                                                                                                                                                                                                           |
| ------------------ | ------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| C++ standard       | C++23 (`-std=c++23`)                                    | The newest standard that both GCC and the Clang inside Emscripten fully support. C++26 finished technical work in 2026 but is still in ISO approval, with uneven compiler support. Revisit in an ADR.                                         |
| Native compiler    | GCC 16 with libstdc++ 16, plus Clang                    | GCC 16.1 shipped in April 2026 and 16.2 is the current release. libstdc++ is the reference library the models are tested against. Clang powers clang-tidy and a second build.                                                                 |
| C++ build          | CMake 4 with `CMakePresets.json`, Ninja                 | Presets give one command per configuration, locally and in CI. CMake 4.5.1 is the current release (November 2026).                                                                                                                            |
| C++ tests          | Catch2 v3, AddressSanitizer, UndefinedBehaviorSanitizer | Unit and differential tests, with sanitizers on every CI run. Catch2 3.16.1 is the current release (October 2026).                                                                                                                            |
| C++ tooling        | clang-format, clang-tidy, `compile_commands.json`       | One committed style and one committed rule set. No style debates in reviews.                                                                                                                                                                  |
| WebAssembly        | Emscripten 7, ES module output, version pinned in CI    | Emscripten 7.0.1 is the current release (November 2026); its libc++ is LLVM 23.                                                                                                                                                               |
| JavaScript runtime | Node 26 LTS                                             | Node 26 became Active LTS on 28 October 2026, supported until April 2029.                                                                                                                                                                     |
| Package manager    | pnpm 12, version pinned in `package.json`               | pnpm 11 turned on supply-chain protections by default; pnpm 12 (August 2026) keeps them and rejects unknown workspace settings.                                                                                                               |
| Site               | Astro 7, fully static output                            | Content collections validate every `topic.yaml` against a Zod schema at build time. Astro 7 shipped in June 2026.                                                                                                                             |
| Interactive parts  | Svelte 5 (runes)                                        | A small runtime and reactive SVG, loaded only where a visual sits. Svelte 5 is the current major version.                                                                                                                                     |
| Language           | TypeScript 7, strict mode                               | TypeScript 7 is the native compiler released in July 2026, roughly 10× faster. `@astrojs/check`, `svelte-check` and `@astrojs/svelte` still declare TypeScript 5 or 6 as a peer, so the TypeScript 6 package is aliased for those tools only. |
| Code editor        | CodeMirror 6                                            | Much lighter than Monaco, with full control over line highlighting.                                                                                                                                                                           |
| Lint and format    | Biome 2                                                 | One fast tool for TypeScript, JSON, CSS, Svelte and Astro. Biome 2.4 improved Svelte and Astro support; 2.6 is current.                                                                                                                       |
| Web tests          | Vitest 5, Playwright, axe                               | Vitest browser mode is stable and has built-in screenshot comparison, so each topic's first frame is a visual test. Playwright runs end-to-end and accessibility checks.                                                                      |
| Search             | Pagefind                                                | A static search index built at compile time. No server.                                                                                                                                                                                       |
| CI and hosting     | GitHub Actions, GitHub Pages, Renovate                  | Free, and every pull request gets the same checks.                                                                                                                                                                                            |

## Engineering standards

The repo should read like it was written by a careful senior engineer: small reviewed changes, decisions written down, every claim tested, and no code that doesn't earn its place.

**Workflow**

- One concern per pull request, usually under 400 changed lines. Each PR has a description (what, why, how it was tested) and a screenshot when anything visual changed.
- `main` is always green. CI must pass before merge, and merges are squashed.
- Commits follow Conventional Commits (`feat:`, `fix:`, `docs:`, `test:`, `refactor:`, `chore:`). The changelog and releases are generated from them.
- Every significant decision gets a short Architecture Decision Record in `docs/adr/`: context, decision, consequences. One page at most.
- Work is tracked as GitHub issues on a project board, and each PR closes its issue.

**C++**

- Warnings are errors: `-Wall -Wextra -Wpedantic -Wconversion -Wshadow -Werror`.
- clang-tidy runs in CI with the `bugprone`, `modernize`, `performance` and a curated `cppcoreguidelines` set.
- RAII everywhere. No owning raw pointers. Raw `new` and `delete` appear only inside the allocator model, where every allocation is recorded.
- Concepts constrain templates. `std::span` and `std::string_view` for views. `[[nodiscard]]` on functions whose result matters. `const` by default.
- No macros except the one trace macro, which needs `std::source_location`.

**TypeScript and Svelte**

- Strict mode plus `noUncheckedIndexedAccess` and `exactOptionalPropertyTypes`. No `any`.
- Layout is pure functions: trace state in, shapes out. They are tested without a browser. Svelte components stay thin and only draw.
- Deterministic output: the same input always gives the same picture. Random inputs use a seeded generator whose seed is in the URL.

**Tests, from fast to slow**

1. C++ unit tests for each model.
2. Differential tests: model and real `std::` container on the same input, compared on sizes, bucket counts and iteration order.
3. Trace snapshot tests: a change in emitted events must be intentional.
4. Layout unit tests on the pure functions.
5. Screenshot tests of each topic's first frame.
6. End-to-end tests for keyboard control, URL state and accessibility.

**Documentation**

- README with what it is, a screenshot, a one-command quick start and links.
- CONTRIBUTING, CODE\_OF\_CONDUCT, SECURITY, the visual style guide and the ADRs.
- Doc comments on every public API (Doxygen style in C++, TSDoc in TypeScript). Comments explain _why_, not what.

**What counts as slop, and is rejected in review**

- Dead code, commented-out code, unused parameters.
- Abstractions with one user, "manager" and "helper" classes, speculative options.
- Comments that repeat the code, and boilerplate docs that say nothing.
- Numbers in the UI that no test measures.
- Dependencies added for something the platform already does.

## Decisions

Each question below has a recommended answer. Each becomes an ADR in the first days, so the reasoning lives in the repo.

| Decision             | Recommendation                                                                                                                                                   | Reason                                                                                    |
| -------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| Name                 | Keep "Heapview" as a working name; confirm the GitHub name and a domain are free on day 1                                                                        | Renaming later breaks links                                                               |
| Licence              | MIT for code, CC BY 4.0 for written content                                                                                                                      | Common for learning sites; lets anyone reuse explanations with credit                     |
| Reference platform   | x86-64, GCC 16 libstdc++, glibc malloc                                                                                                                           | One fixed point for every byte count                                                      |
| Sizes in the browser | Memory view shows reference-platform sizes computed by the model, never `sizeof` at runtime                                                                      | WebAssembly is 32-bit: pointers there are 4 bytes, not 8, so runtime sizes would be wrong |
| Trace format         | A versioned JSON Schema (`trace.schema.json`, v1) is the single source of truth; TypeScript types are generated from it, and the C++ writer is tested against it | The contract between C++ and the visuals must not drift                                   |
| Audience             | Beginners first, every detail an expert wants one click away                                                                                                     | A page that only experts can read helps the fewest people                                 |
| Design               | Paper: serif headings, warm paper palette, a signature picture style ([ADR 0003](adr/0003-design-and-launch-scope.md))                                           | Distinctive, calm and made for reading; recognisable from one frame                       |
| Code execution       | Precompiled examples plus a call editor at launch; full C++ compiled in the browser after launch                                                                 | The call editor covers what learners try first, with no compiler download                 |
| Launch scope         | The full catalogue under _Road to launch_, about 70 pages                                                                                                        | A visitor should find what they need in nearly every case                                 |

## Road to launch

The first public release, v1.0.0, is the full site rather than a minimal one: someone looking for a data structure, an algorithm or the idea behind them finds it in nearly every case, explained for a newcomer and exact for an expert. Days 1 to 8 of the original two-week plan built the foundation (repo, toolchain, trace format, WebAssembly, renderer, player, and the vector and hash set models). The rest is organised in phases, each a series of small pull requests under the "Launch" milestone.

| Phase                 | Pull requests                                                                                                                                                                                                                       | Done when                                                                                     |
| --------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| 1. Design system      | Paper tokens and self-hosted fonts; logo and favicon; header, footer and page layout; theme toggle; the home index restyled; a performance budget measured and checked in CI                                                        | Every existing page uses Paper in light and dark, screenshot baselines updated                |
| 2. The new topic page | Signature drawing primitives (printed shadows, pen arrows, margin notes, arc motion, camera); story component; player redesign (timeline markers, program and inside-the-call tabs, presets, counters); hover bytes; optional sound | The vector and hash set pages match the reference and pass screenshot, keyboard and axe tests |
| 3. The call editor    | Call parser in the WebAssembly module, inline errors, the models' remaining operations (`erase`, `find`, `pop_back`, ...)                                                                                                           | A reader can type their own calls on both pages and step through them                         |
| 4. Topic families     | One family at a time: its shared renderer first, then its topics from the catalogue below                                                                                                                                           | Every catalogue topic is live and passes the topic checks                                     |
| 5. Launch             | Pagefind search, comparison pages, learning paths, a full accessibility and performance pass, README screenshots, changelog, tag v1.0.0                                                                                             | v1.0.0 is tagged and live                                                                     |

**Launch catalogue.** About 70 pages. Each data structure models the libstdc++ 16 container where one exists; each algorithm runs as real C++.

| Family                | Topics                                                                                                                                     |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| Contiguous sequences  | array, vector, string, deque, ring buffer, span and string\_view                                                                           |
| Linked                | list, forward\_list, LRU cache                                                                                                             |
| Adapters              | stack, queue                                                                                                                               |
| Hash tables           | unordered\_set, unordered\_map, open addressing (flat hash set), Bloom filter                                                              |
| Trees                 | binary search tree, red-black tree (set and map), AVL tree, B-tree, trie, segment tree, Fenwick tree                                       |
| Heaps                 | binary heap and priority\_queue                                                                                                            |
| Graphs                | adjacency list and matrix, union-find                                                                                                      |
| Bits                  | bitset and bit tricks                                                                                                                      |
| Searching             | linear search, binary search (lower\_bound and upper\_bound)                                                                               |
| Sorting               | insertion, selection, bubble, merge, quick, heap, counting and radix sort; std::sort (introsort)                                           |
| Graph algorithms      | BFS, DFS, topological sort, Dijkstra, Bellman-Ford, Floyd-Warshall, Prim, Kruskal                                                          |
| Patterns              | two pointers, sliding window, prefix sums, monotonic stack, recursion and backtracking                                                     |
| Dynamic programming   | Fibonacci with memoisation, coin change, 0/1 knapsack, longest increasing subsequence, longest common subsequence, edit distance           |
| Strings               | KMP, Rabin-Karp (rolling hash)                                                                                                             |
| Complexity            | Big-O and growth, amortized analysis                                                                                                       |
| Memory and modern C++ | stack and heap, pointers and references, padding and alignment, caches and locality, iterator invalidation, move semantics, smart pointers |

The sections for concurrency, low-latency, tools and the problems library, and the full in-browser compiler, come after launch.

## Sources

- [GCC 16.1 release announcement](https://gcc.gnu.org/pipermail/gcc-announce/2026/000190.html)
- [C++26 status, November 2026 trip report](https://herbsutter.com/category/c/)
- [Emscripten 7.0.1 release](https://github.com/emscripten-core/emscripten/releases/tag/7.0.1)
- [CMake 4.5.1 release](https://github.com/Kitware/CMake/releases/tag/v4.5.1)
- [Catch2 3.16.1 release](https://github.com/catchorg/Catch2/releases/tag/v3.16.1)
- [Node.js 26 release](https://nodejs.org/en/blog/release/v26.0.0) and [its LTS dates](https://www.devx.com/coding/nodejs-26-lts-new-features-release-date/)
- [pnpm 11 release](https://pnpm.io/uk/blog/releases/11.0) and [pnpm 12 release](https://github.com/pnpm/pnpm/releases/tag/v12.0.0)
- [Astro 7 on npm](https://www.npmjs.com/package/astro/v/7.0.0)
- [Svelte blog](https://svelte.dev/blog)
- [TypeScript 7 release](https://devblogs.microsoft.com/typescript/announcing-typescript-7-0/)
- [Biome 2.4 release](https://biomejs.dev/blog/biome-v2-4/)
- [Vitest 5 release](https://github.com/vitest-dev/vitest/releases/tag/v5.0.0)
- [Playwright 1.65 release](https://github.com/microsoft/playwright/releases/tag/v1.65.0)
