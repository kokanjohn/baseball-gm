#!/usr/bin/env bash
# r359 §122.260 GitHub's full run for a commit (default: the last one pushed): each job's state, and the
# failing lines of any job that failed (the run writes them as annotations).
#   bash tools/harness/ci-status.sh [COMMIT]
cd "$(dirname "$0")/../.." || exit 1
C=$(git rev-parse "${1:-origin/main}")   # a full sha: GitHub reads "HEAD" as its default branch
R=repos/kokanjohn/baseball-gm
echo "commit $(git log -1 --format='%h %s' "$C" | cut -c1-80)"
gh api "$R/commits/$C/check-runs?per_page=50" --jq '.check_runs[] | [.id, .name, .status, (.conclusion // "-")] | @tsv' |
while IFS=$'\t' read -r id name st co; do
  printf '  %-28s %s %s\n' "$name" "$st" "$co"
  gh api "$R/check-runs/$id/annotations" --jq '.[] | select(.annotation_level=="notice") | "      " + .message' | head -3
  if [ "$co" = failure ]; then
    gh api "$R/check-runs/$id/annotations" --jq '.[] | select(.annotation_level=="failure") | "      " + .title + ": " + .message' | head -20
  fi
done
