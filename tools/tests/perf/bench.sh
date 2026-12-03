#!/bin/bash
# The reference flight of PERFS.md. Usage: tools/tests/perf/bench.sh TAG [script.py]   (default script: flight.py; back.py checks a district dropped and built again)
# Builds the game alone, injects the instrumentation (inject.final.js) before `window.__game`, flies it on the machine's GPU,
# writes .test/perf/flight-TAG.json and prints the summary (sum.py). QUAL=high|ultra|medium chooses the quality of the flight.
set -e
REPO="$(cd "$(dirname "$0")/../../.." && pwd)"; HERE="$REPO/tools/tests/perf"
TAG=${1:?tag}; SCRIPT=${2:-flight.py}; G="$REPO/.test/perf/game"; OUT="$REPO/.test/perf"
mkdir -p "$G"; for d in levels vendor data landing; do ln -sfn "$REPO/$d" "$G/$d"; done
if [ -n "$RAW" ]; then cp "$RAW" "$G/raw.html"; else (cd "$REPO" && python3 build.py --out "$G/raw.html" >/dev/null); fi      # RAW=<a built page>: measure another build (the baseline)
python3 - "$G" "$HERE/inject.final.js" <<'PY'
import sys; g, inj = sys.argv[1], open(sys.argv[2]).read(); s = open(g + '/raw.html').read()
i = s.index('window.__game = {'); open(g + '/index.html', 'w').write(s[:i] + inj + '\n' + s[i:])
PY
VENV="${VENV:-$REPO/.venv}"; [ -x "$VENV/bin/python" ] || VENV=/Users/arthur/Documents/Tarpin-Haut/.venv      # a worktree uses the main checkout's
[ -d "$REPO/node_modules" ] || export LIBS=/Users/arthur/Documents/Tarpin-Haut/node_modules
GL=gpu ROOT="$G" OUT="$OUT" TAG="$TAG" CHROME_ARGS="--enable-precise-memory-info" "$VENV/bin/python" -u "$REPO/tools/tests/run.py" "$HERE/$SCRIPT" | tee "$OUT/$TAG.log"
[ "$SCRIPT" = flight.py ] && python3 "$HERE/sum.py" "$OUT/flight-$TAG.json"
