#!/bin/sh
# Runs a command when no other build or window test is running, in this version of Paperview or the
# Blood one. Steps inside a command that has the lock go ahead.
[ -z "${PAPERVIEW_LOCKED:-}" ] || exec "$@"
# Git's bash on Windows has no flock, and GitHub's machines run one build each.
command -v flock > /dev/null || { export PAPERVIEW_LOCKED=1; exec "$@"; }
mkdir -p "$HOME/.cache"
exec 9> "$HOME/.cache/paperview-build.lock"
flock -n 9 || { echo 'Waiting for another Paperview build or test to finish' >&2; flock 9; }
# Without the lock's file, so a program left running can't hold on to it.
PAPERVIEW_LOCKED=1 "$@" 9>&-
