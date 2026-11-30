#!/usr/bin/env bash
# One command to undo the 11/30/2026 Wire promotion: restores the whole tree of the pre-promotion commit (ed37eac: calculator home at /,
# Wire preview at /wire-preview/) as a NEW commit on main, then pushes. History is kept; GitHub Pages redeploys in about a minute.
#   bash scripts/rollback-wire.sh            restore and push
#   NO_PUSH=1 bash scripts/rollback-wire.sh  restore and commit only (used to test it in a throwaway clone)
set -euo pipefail
PRE=ed37eac
cd "$(dirname "$0")/.."
git fetch -q origin
git checkout -q main
git pull -q --ff-only origin main
git read-tree -u --reset "$PRE"            # index and worktree become exactly the pre-promotion tree, added files removed
git diff --cached --quiet "$PRE" || { echo "tree does not match $PRE"; exit 1; }
git commit -q -m "Roll back the Wire promotion: restore the tree of $PRE (calculator home at /, Wire preview at /wire-preview/)"
[ "${NO_PUSH:-0}" = 1 ] && { echo "committed $(git rev-parse --short HEAD), not pushed"; exit 0; }
git push origin main
echo "rolled back to the $PRE tree as $(git rev-parse --short HEAD). Check https://totalmonthlypricing.com/ shows the calculator."
