#!/usr/bin/env bash
# r359 §122.260 every screen test (test-*.mjs), for CI and for a local full run.
#   bash tools/harness/screens.sh [OUT] [names...]       (no names: all of them)
#   SHARD=1/3 bash tools/harness/screens.sh OUT          (every 3rd test, from the 1st)
# Needs the test server on :8765 serving the repo's parent (so the app is at /baseball-gm/), and, for
# test-rename-everywhere-ui, a three-season save at the server's root (/ms-state.json). With MS_STATE=<that path>
# the save is made first if it's missing (about five minutes).
# A test that fails is run once more; it fails only if it fails again. On GitHub, failing lines become annotations.
cd "$(dirname "$0")/../.." || exit 1
OUT=${1:-/tmp/tfo-ui}; shift; mkdir -p "$OUT"; : > "$OUT/ui.txt"
SI=${SHARD%/*}; SN=${SHARD#*/}; [ -z "$SHARD" ] && { SI=1; SN=1; }
if [ $# -gt 0 ]; then LIST="$*"; else LIST=$(ls tools/harness/test-*.mjs | xargs -n1 basename | sed 's/\.mjs$//'); fi
run() { local n=$1 o="$OUT/$1"; mkdir -p "$o"; local arg=$o; [ "$n" = test-radar-frames ] && arg=4
  timeout 900 node "tools/harness/$n.mjs" "$arg" > "$OUT/$n.log" 2>&1; }
i=0; FAILED=""
for n in $LIST; do
  i=$((i+1)); [ $(( (i-1) % SN + 1 )) -eq "$SI" ] || continue
  if [ "$n" = test-rename-everywhere-ui ] && [ -n "$MS_STATE" ] && [ ! -s "$MS_STATE" ]; then
    STATE_DUMP="$MS_STATE" ARCH=contender GM=all TZ=America/New_York node tools/harness/multi-season.mjs 3 1 > "$OUT/ms-state.log" 2>&1
  fi
  if run "$n"; then echo "$n EXIT 0" >> "$OUT/ui.txt"
  else mv "$OUT/$n.log" "$OUT/$n.first.log"
    if run "$n"; then echo "$n EXIT 0 (rerun)" >> "$OUT/ui.txt"; else echo "$n EXIT 1" >> "$OUT/ui.txt"; FAILED="$FAILED $n"; fi
  fi
done
[ -n "$GITHUB_ACTIONS" ] && echo "::notice title=screens ${SHARD:-all}::$(grep -c ' EXIT 0' "$OUT/ui.txt") passed, $(echo -n "$FAILED" | wc -w) failed: $(grep -v ' EXIT 0$' "$OUT/ui.txt" | tr '\n' ';')"
echo "$(grep -c ' EXIT 0' "$OUT/ui.txt") passed ($(grep -c '(rerun)' "$OUT/ui.txt") on a rerun), $(echo -n "$FAILED" | wc -w) failed"
for n in $FAILED; do
  echo "── $n"; grep -E "FAIL|Error" "$OUT/$n.log" | head -8
  [ -n "$GITHUB_ACTIONS" ] && grep -E "FAIL|Error|Timeout [0-9]+ms|waiting for" "$OUT/$n.log" | head -8 | sed 's/\x1b\[[0-9;]*m//g' | while read -r l; do echo "::error title=$n::$l"; done
done
[ -z "$FAILED" ]
