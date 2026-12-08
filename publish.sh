#!/bin/bash
# Rebuild the site from the Obsidian folder and push it to GitHub Pages.
#   ./publish.sh            rebuild, commit, push
#   ./publish.sh --local    rebuild only
set -euo pipefail
cd "$(dirname "$0")"
node build.mjs
[ "${1:-}" = "--local" ] && exit 0
git add -A
if git diff --cached --quiet; then
  echo "No changes to publish."
  exit 0
fi
git commit -q -m "Update guide $(date +%Y-%m-%d)"
git push -q
echo "Pushed. GitHub Pages updates in about a minute."
