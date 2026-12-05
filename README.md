# Heapview

Free, open-source pages that show data structures, algorithms and their cost, driven by real C++.

Each topic page has a visual you understand at a glance, the C++ that drives it, and its cost in time
and bytes. Byte counts are for x86-64, libstdc++ 16 and glibc malloc, and every claim links to its
source.

Live at <https://nemo30s.github.io/heapview/>.

**Status:** pre-release. The road to v1.0.0, the full site on the new design, is tracked in the
[Launch milestone](https://github.com/nemo30s/heapview/milestone/2). The design reference is
[`docs/design/prototype/hash-set.html`](docs/design/prototype/hash-set.html): open it in a browser.

## Quick start

Requires Node 26 (see `.node-version`) and pnpm 12 for the site, and a C++23 compiler (GCC 16 is the
reference) plus Python for the C++ engine.

```sh
git clone https://github.com/nemo30s/heapview.git
cd heapview
pnpm install
pnpm dev    # http://localhost:4321/heapview/

python3 -m pip install -r tools/requirements.txt   # pinned CMake, Ninja, clang-format, clang-tidy
cmake --workflow --preset debug                    # build and test the C++ engine
cmake --workflow --preset wasm                     # with Emscripten 7.0.1 active: site/public/wasm
```

## How it works

Instrumented C++ containers (`hv::vector`, `hv::unordered_set`, ...) model libstdc++ and record a trace
of events while they run. The site replays that trace as the visual, the highlighted code line and the
cost counters, so they can never disagree. See [the blueprint](docs/blueprint.md) for the full design.

## Docs

- [Blueprint](docs/blueprint.md): goals, visual language, page anatomy, look and feel, architecture,
  road to launch
- [Architecture decisions](docs/adr/)
- [Contributing](CONTRIBUTING.md), [Code of conduct](CODE_OF_CONDUCT.md), [Security](SECURITY.md)

## Licence

Code is under the [MIT licence](LICENSE). Written content (`content/**/*.md` and `docs/`) is under
[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).
