#!/bin/sh
# Runs a heavy command (install, tests, build, e2e, dev server) under a global lock,
# so that parallel agents on this 2-core Mac never run two heavy jobs at once.
# Usage: scripts/lourd.sh <command> [args...]
set -u
DIR="$HOME/.cache/boussole"
LOCK="$DIR/lourd.lock"
mkdir -p "$DIR"
waited=0
while ! mkdir "$LOCK" 2>/dev/null; do
  pid=$(cat "$LOCK/pid" 2>/dev/null || true)
  if [ -n "$pid" ] && ! kill -0 "$pid" 2>/dev/null; then
    rm -rf "$LOCK"   # stale lock left by a killed job
    continue
  fi
  if [ $((waited % 60)) -eq 0 ]; then
    echo "[lourd.sh] waiting for the lock (held by pid ${pid:-?}: $(cat "$LOCK/cmd" 2>/dev/null))" >&2
  fi
  sleep 5
  waited=$((waited + 5))
  if [ "$waited" -ge 3600 ]; then
    echo "[lourd.sh] waited more than 1 h, giving up" >&2
    exit 75
  fi
done
echo $$ > "$LOCK/pid"
echo "$*" > "$LOCK/cmd"
trap 'rm -rf "$LOCK"' EXIT INT TERM

# Same Mac, same rule for every project: other projects on this Mac may take their own lock
# for heavy jobs. Take it too while this command runs, so that two heavy jobs never overlap.
# Its path is local to the Mac, never in the repository: `LOURD_SHARED_LOCK`, or the first line
# of `$DIR/shared-lock`. Skipped when neither is set, or when the lock's parent folder is missing.
SHARED_LOCK="${LOURD_SHARED_LOCK:-}"
if [ -z "$SHARED_LOCK" ] && [ -f "$DIR/shared-lock" ]; then
  SHARED_LOCK=$(head -n 1 "$DIR/shared-lock")
fi
if [ -n "$SHARED_LOCK" ] && [ -d "$(dirname "$SHARED_LOCK")" ]; then
  while ! mkdir "$SHARED_LOCK" 2>/dev/null; do
    mpid=$(cat "$SHARED_LOCK/pid" 2>/dev/null || true)
    if [ -n "$mpid" ] && ! kill -0 "$mpid" 2>/dev/null; then
      rm -rf "$SHARED_LOCK"   # stale lock left by a killed job
      continue
    fi
    if [ $((waited % 60)) -eq 0 ]; then
      echo "[lourd.sh] waiting for another project's heavy job (pid ${mpid:-?})" >&2
    fi
    sleep 5
    waited=$((waited + 5))
    if [ "$waited" -ge 3600 ]; then
      echo "[lourd.sh] waited more than 1 h, giving up" >&2
      exit 75
    fi
  done
  echo $$ > "$SHARED_LOCK/pid"
  date +%s > "$SHARED_LOCK/since"
  trap 'rm -rf "$LOCK" "$SHARED_LOCK"' EXIT INT TERM
fi
nice -n 10 "$@"
