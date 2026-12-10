#!/usr/bin/env bash
# §122.168 every check-*.mjs (the record check among them), for CI: a few at a time, each with its own log.
#   bash tools/harness/ci-checks.sh [OUT] [JOBS]
#   SHARD=2/4 bash tools/harness/ci-checks.sh ...   (r359 §122.260: only every 4th check, from the 2nd; GitHub splits the run this way)
# Run in New York time, as the checks were written (some time the staff's working day by the local clock).
# r359: a check that fails is run once more on its own (a timing line can miss under load); it fails only if it fails again.
# On GitHub each failing line becomes an annotation, readable from here with tools/harness/ci-status.sh.
# Exits 1 if any check fails, and prints the failing lines of each. KNOWN lists checks that already failed at r288,
# skipped until they're fixed (each is named in the plan, §122.168); take a name off the list once it passes.
cd "$(dirname "$0")/../.." || exit 1
OUT=${1:-/tmp/tfo-ci}; JOBS=${2:-3}; mkdir -p "$OUT"; : > "$OUT/ci.txt"
KNOWN=" "
SI=${SHARD%/*}; SN=${SHARD#*/}; [ -z "$SHARD" ] && { SI=1; SN=1; }
i=0
ls tools/harness/check-*.mjs | while read -r f; do
  i=$((i+1)); [ $(( (i-1) % SN + 1 )) -eq "$SI" ] || continue
  n=$(basename "$f" .mjs)
  case "$KNOWN" in *" $n "*) echo "$n SKIP" >> "$OUT/ci.txt"; continue ;; esac
  echo "$f"
done | xargs -P "$JOBS" -I{} bash -c 'n=$(basename {} .mjs); TZ=America/New_York timeout 1500 node {} > "'"$OUT"'/$n.txt" 2>&1; echo "$n EXIT $?" >> "'"$OUT"'/ci.txt"'
for n in $(grep " EXIT " "$OUT/ci.txt" | grep -v " EXIT 0" | cut -d' ' -f1); do
  mv "$OUT/$n.txt" "$OUT/$n.first.txt"
  TZ=America/New_York timeout 1500 node "tools/harness/$n.mjs" > "$OUT/$n.txt" 2>&1; e=$?
  sed -i "s/^$n EXIT .*/$n EXIT $e (rerun alone)/" "$OUT/ci.txt"
done
FAILED=$(grep " EXIT " "$OUT/ci.txt" | grep -v " EXIT 0" | cut -d' ' -f1)
RERUN=$(grep -c "EXIT 0 (rerun alone)" "$OUT/ci.txt")
SUM="$(grep -c ' EXIT 0' "$OUT/ci.txt") passed ($RERUN on a rerun alone), $(grep -c ' SKIP' "$OUT/ci.txt") skipped, $(echo -n "$FAILED" | grep -c .) failed"
[ -n "$GITHUB_ACTIONS" ] && echo "::notice title=checks ${SHARD:-all}::$SUM: $(grep -v ' EXIT 0$' "$OUT/ci.txt" | tr '\n' ';')"
echo "$(grep -c ' EXIT 0' "$OUT/ci.txt") passed ($RERUN on a rerun alone), $(grep -c ' SKIP' "$OUT/ci.txt") skipped (known), $(echo -n "$FAILED" | grep -c .) failed"
for n in $FAILED; do
  echo "── $n"; grep -E "FAIL|Error" "$OUT/$n.txt" | head -12
  [ -n "$GITHUB_ACTIONS" ] && grep -E "FAIL|Error" "$OUT/$n.txt" | head -6 | sed 's/\x1b\[[0-9;]*m//g' | while read -r l; do echo "::error title=$n::$l"; done
done
[ -z "$FAILED" ]
