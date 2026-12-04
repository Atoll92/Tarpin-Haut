#!/bin/bash
# Exact checks of the city's performance work (game-src/07-city.js, 20-districts.js, 05-fx.js, 11-landmarks.js, 52-nature.js).
# Usage: tools/tests/perf/ville.sh PART [more env for ville.py]      PART: probe | print | cmp | matrix | load | shadow | lost  (see ville.py)
#   RAW=<a built page>   check another build (a baseline made with `python3 build.py --out …` in another checkout)
#   TAG=<name>           the name of what is written in .test/perf/ (default: new)
# Builds the game alone, adds `window.__ev` (eval in the engine's scope) and a few observers before `window.__game`, runs ville.py on the GPU.
set -e
REPO="$(cd "$(dirname "$0")/../../.." && pwd)"; HERE="$REPO/tools/tests/perf"
PART=${1:?part}; TAG=${TAG:-new}; TEST="${TARPIN_TEST:-$REPO/.test}"; G="$TEST/perf/ville-$TAG"; OUT="$TEST/perf"
MAIN=/Users/arthur/Documents/Tarpin-Haut
mkdir -p "$G"; for d in levels vendor data landing; do if [ -e "$REPO/$d" ]; then ln -sfn "$REPO/$d" "$G/$d"; else ln -sfn "$MAIN/$d" "$G/$d"; fi; done      # a sparse worktree has no levels/: the main checkout's, read only
if [ -n "$RAW" ]; then cp "$RAW" "$G/raw.html"; else (cd "$REPO" && python3 build.py --out "$G/raw.html" >/dev/null); fi
python3 - "$G" "$HERE/ville.inject.js" <<'PY'
import sys; g, inj = sys.argv[1], open(sys.argv[2]).read(); s = open(g + '/raw.html').read()
i = s.index('window.__game = {'); open(g + '/index.html', 'w').write(s[:i] + inj + '\n' + s[i:])
PY
rm -f "$G/raw.html"
VENV="${VENV:-$REPO/.venv}"; [ -x "$VENV/bin/python" ] || VENV=$MAIN/.venv
[ -d "$REPO/node_modules" ] || export LIBS=$MAIN/node_modules
uptime | sed 's/.*load/load/'
GL=${GL:-gpu} ROOT="$G" OUT="$OUT" TAG="$TAG" PART="$PART" "$VENV/bin/python" -u "$REPO/tools/tests/run.py" "$HERE/ville.py"
