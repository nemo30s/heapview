#!/bin/sh
# Runs the screenshot tests in the Playwright image CI uses, on a copy of the working tree, so the
# pixels match CI on any machine. Pass --update to rewrite the baselines after an intended change.
set -eu
repo=$(cd "$(dirname "$0")/.." && pwd)
image=mcr.microsoft.com/playwright:v1.65.2-noble
docker run --rm --platform linux/amd64 -v "$repo":/repo:ro -v "$repo/site/src":/out "$image" sh -c '
  set -e
  mkdir /work
  cd /repo && tar --exclude=node_modules --exclude=dist --exclude=.git -cf - . | tar -C /work -xf -
  cd /work
  npm install --global --silent "$(node -p "require(\"./package.json\").packageManager")"
  pnpm install --frozen-lockfile >/dev/null
  # A test that fails for another reason must not keep the new baselines from being copied back.
  status=0
  pnpm --filter @heapview/site exec vitest run --project browser "$@" || status=$?
  if [ "${1:-}" = --update ]; then
    cd site/src && find . -type d -name __screenshots__ -exec cp -r --parents {} /out \;
  fi
  exit $status
' sh "$@"
