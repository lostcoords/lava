#!/bin/sh
# Random RegExp patterns against Node, accept or reject, and the known trees. Usage: patterns.sh [SEED]
set -eu
cd "$(git rev-parse --show-toplevel)"
node tests/patterns/random.mjs "$@"
blood run --release lava.patterns.main
