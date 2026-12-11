#!/bin/sh
# Runs the checks a change needs and prints one line per suite, plus the failing lines when one
# fails; full logs go to build/check/<suite>.log.
#
#   tools/check.sh              the suites the changes since main touch (end-to-end is left to CI)
#   tools/check.sh all          every suite but end-to-end
#   tools/check.sh cxx visual   these suites in full: cxx, wasm, web, visual, e2e
#   HV_UPDATE=1 tools/check.sh  also format the C++, rewrite trace snapshots and screenshot baselines
#   HV_E2E_ARGS='--grep home'   arguments for Playwright in the e2e suite
#
# cxx, wasm, visual and e2e run in the images CI uses. Their tools are installed once into local
# images, and the C++ build folders and the pnpm store live in Docker volumes, so a second run only
# rebuilds what changed. GCC and Emscripten run natively on the host's CPU, because their results
# do not depend on it; the browser suites stay on x86-64 so the pixels match CI.
set -eu
repo=$(cd "$(dirname "$0")/.." && pwd)
cd "$repo"
logs=build/check
mkdir -p "$logs"
update=${HV_UPDATE:-}

changed=$( { git diff --name-only --diff-filter=d main...HEAD; git diff --name-only --diff-filter=d HEAD; git ls-files --others --exclude-standard; } | sort -u)
touched() { printf '%s\n' "$changed" | grep -Eq "$1"; }

cxx_files='\.(cpp|hpp)$|CMakeLists\.txt$|CMakePresets\.json$|tools/requirements\.txt$|tools/cxx\.Dockerfile$'
if [ $# -gt 0 ] && [ "$1" = all ]; then
  set -- cxx wasm web visual
elif [ $# -eq 0 ]; then
  auto=1
  touched "$cxx_files|snapshots/.*\.json$|trace\.schema\.json$" && set -- "$@" cxx
  { touched "$cxx_files" || [ ! -f site/public/wasm/heapview.wasm ]; } && set -- "$@" wasm
  [ -n "$changed" ] && set -- "$@" web
  touched '^(site/src|engine/render|content/.*/visual\.ts|site/vitest|package\.json|pnpm-lock)' && set -- "$@" visual
  [ $# -eq 0 ] && { echo "Nothing changed since main. Name suites, or pass all."; exit 0; }
fi

# Copies the working tree, without build output or dependencies, to /work inside a container.
copy='mkdir -p /work && cd /repo && tar --exclude=./build --exclude=node_modules --exclude=dist --exclude=.git -cf - . | tar -C /work -xf - && cd /work'

image() { # name dockerfile base [build-arg] [platform]
  docker build -q -t "$1" -f "tools/$2" --build-arg "base=$3" ${4:+--build-arg "$4"} ${5:+--platform "$5"} tools >/dev/null
}

status=0
run() { # suite command...
  suite=$1; shift
  start=$(date +%s)
  if "$@" >"$logs/$suite.log" 2>&1; then
    echo "$suite: ok ($(( $(date +%s) - start ))s)"
  else
    status=1
    echo "$suite: FAILED ($(( $(date +%s) - start ))s), log: $logs/$suite.log"
    lines=$(grep -E 'FAIL|✘|×|[0-9]+\) \[|error:|warning:|\*\*\*Failed|Error|pixels|Expected|Received' "$logs/$suite.log" \
      | grep -v '^\s*at ' | head -15)
    printf '%s\n' "${lines:-$(tail -5 "$logs/$suite.log")}" | sed 's/^/  /'
  fi
}

cxx() {
  image heapview-cxx cxx.Dockerfile gcc:16.2.0
  # clang-tidy reads every translation unit, so locally it checks the .cpp files that changed,
  # or all of them when a header did; CI always checks all of them.
  tidy=$(printf '%s\n' "$changed" | grep -E '\.cpp$' | grep -v '^build/' || true)
  touched '\.hpp$' && tidy=all
  docker run --rm -v "$repo":/repo -v heapview-cxx-build:/work/build -e update="$update" -e tidy="$tidy" \
    heapview-cxx sh -c "set -e; $copy"'
      if [ -n "$update" ]; then
        find engine content -name "*.cpp" -o -name "*.hpp" | xargs clang-format -i
        HV_UPDATE_SNAPSHOTS=1 cmake --workflow --preset sanitize >/dev/null 2>&1 || true
        find engine content \( -name "*.cpp" -o -name "*.hpp" -o -path "*/snapshots/*.json" \) -exec cp -p --parents {} /repo \;
      fi
      cmake --workflow --preset sanitize
      find engine content -name "*.cpp" -o -name "*.hpp" | xargs clang-format --dry-run --Werror
      [ "$tidy" = all ] && tidy=$(find engine content -name "*.cpp")
      [ -z "$tidy" ] || clang-tidy -p build/sanitize --quiet $tidy'
}

wasm() {
  image heapview-wasm cxx.Dockerfile emscripten/emsdk:7.0.1
  docker run --rm -v "$repo":/repo -v heapview-wasm-build:/work/build heapview-wasm sh -c "set -e; $copy"'
      cmake --workflow --preset wasm
      mkdir -p /repo/site/public/wasm && cp site/public/wasm/heapview.mjs site/public/wasm/heapview.wasm /repo/site/public/wasm/'
}

web() {
  pnpm lint && pnpm -r typecheck && HV_REQUIRE_WASM=1 pnpm -r test
}

# Runs a script in the Playwright image, on a copy of the tree with dependencies installed.
playwright() {
  image heapview-web web.Dockerfile mcr.microsoft.com/playwright:v1.65.2-noble \
    "pnpm=$(sed -n 's/.*"packageManager": "pnpm@\(.*\)".*/\1/p' package.json)" linux/amd64
  docker run --rm --platform linux/amd64 -v "$repo":/repo -v heapview-pnpm-store:/store -e NO_COLOR=1 \
    -e update="$update" -e related="$1" -e e2e_args="${HV_E2E_ARGS:-}" heapview-web \
    sh -c "set -e; $copy; pnpm install --frozen-lockfile --store-dir /store >/dev/null; $2"
}

visual() {
  # Picked automatically, it runs only the browser tests that import a changed file, unless
  # config or dependencies changed.
  related=
  if [ -n "${auto:-}" ] && ! touched '^(site/vitest|package\.json|pnpm-lock|site/package\.json)'; then
    related=$(printf '%s\n' "$changed" | grep -E '^(site/src|engine/render|content)/.*\.(ts|svelte)$' | sed 's|^|/work/|' | tr '\n' ' ')
  fi
  playwright "$related" '
    status=0
    cd site
    if [ -n "$related" ]; then set -- related $related; else set -- run; fi
    pnpm exec vitest "$@" --run --project browser ${update:+--update} || status=$?
    [ -z "$update" ] || (cd src && find . -type d -name __screenshots__ -exec cp -r --parents {} /repo/site/src \;)
    exit $status'
}

e2e() {
  playwright "" '
    status=0
    pnpm --filter @heapview/site build >/dev/null
    # eval keeps the quoting of HV_E2E_ARGS, such as --grep "looks the same".
    eval "CI=1 pnpm --filter @heapview/site test:e2e $e2e_args ${update:+--update-snapshots}" || status=$?
    [ -z "$update" ] || cp -r site/e2e/*-snapshots /repo/site/e2e/
    exit $status'
}

for suite in "$@"; do
  case $suite in
    cxx | wasm | web | visual | e2e) run "$suite" "$suite" ;;
    *) echo "Unknown suite: $suite"; exit 2 ;;
  esac
done
exit $status
