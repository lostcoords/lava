#!/bin/sh
# Breaks files of TypeScript's tests, and checks the errors and the tree of each. Usage: recovery.sh [SEED]
set -eu
cd "$(git rev-parse --show-toplevel)"
[ -f target/typescript-cases/list.txt ] || tests/typescript.sh > /dev/null
node tests/recovery/break.mjs "$@"
blood run --release lava.recovery.main
