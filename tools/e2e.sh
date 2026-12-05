#!/bin/sh
# Builds the site and runs the end-to-end and accessibility tests in the Playwright image CI uses,
# on a copy of the working tree. Build the wasm preset first so the topic pages have their visual.
set -eu
repo=$(cd "$(dirname "$0")/.." && pwd)
image=mcr.microsoft.com/playwright:v1.65.2-noble
docker run --rm --platform linux/amd64 -v "$repo":/repo:ro "$image" sh -c '
  set -e
  mkdir /work
  cd /repo && tar --exclude=node_modules --exclude=dist --exclude=.git -cf - . | tar -C /work -xf -
  cd /work
  npm install --global --silent "$(node -p "require(\"./package.json\").packageManager")"
  pnpm install --frozen-lockfile >/dev/null
  pnpm --filter @heapview/site build >/dev/null
  CI=1 pnpm --filter @heapview/site test:e2e "$@"
' sh "$@"
