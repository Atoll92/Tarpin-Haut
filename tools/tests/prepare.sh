#!/bin/bash
# Prepare what the tests serve, on a Mac or on Linux.
#   tools/tests/prepare.sh          the game alone: build.py into $TARPIN_TEST/drone/index.html (default <repo>/.test)
#   tools/tests/prepare.sh dist     the React shell: npm run build, then test with ROOT=<repo>/dist
# Both link levels, vendor, data and landing beside the page. Then:
#   .venv/bin/python tools/tests/run.py tools/tests/kerr.py
set -e
REPO="$(cd "$(dirname "$0")/../.." && pwd)"
TEST="${TARPIN_TEST:-$REPO/.test}"
link() { for d in levels vendor data landing; do ln -sfn "$REPO/$d" "$1/$d"; done; }
if [ "$1" = dist ]; then
  (cd "$REPO" && npm run build)
  link "$REPO/dist"
  echo "ready: ROOT=$REPO/dist .venv/bin/python tools/tests/run.py <script>"
else
  mkdir -p "$TEST/drone" "$TEST/out"
  (cd "$REPO" && python3 build.py --out "$TEST/drone/index.html" "$@")
  link "$TEST/drone"
  echo "ready: .venv/bin/python tools/tests/run.py <script>   (pictures in $TEST/out)"
fi
