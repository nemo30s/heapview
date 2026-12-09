#!/bin/sh
# Builds the site and runs the end-to-end, accessibility and page screenshot tests in the
# Playwright image CI uses, on a copy of the working tree. Build the wasm preset first so the topic
# pages have their visual. Pass --update-snapshots to rewrite the page baselines after an intended
# change.
set -eu
repo=$(cd "$(dirname "$0")/.." && pwd)
image=mcr.microsoft.com/playwright:v1.65.2-noble
docker run --rm --platform linux/amd64 -v "$repo":/repo:ro -v "$repo/site/e2e":/out "$image" sh -c '
  set -e
  mkdir /work
  cd /repo && tar --exclude=node_modules --exclude=dist --exclude=.git -cf - . | tar -C /work -xf -
  cd /work
  npm install --global --silent "$(node -p "require(\"./package.json\").packageManager")"
  pnpm install --frozen-lockfile >/dev/null
  pnpm --filter @heapview/site build >/dev/null
  # A test that fails for another reason must not keep the new baselines from being copied back.
  status=0
  CI=1 pnpm --filter @heapview/site test:e2e "$@" || status=$?
  if [ "${1:-}" = --update-snapshots ]; then
    cp -r site/e2e/*-snapshots /out/
  fi
  exit $status
' sh "$@"
