#!/bin/sh
# The values of random strings, templates, names and numbers against Node. Usage: values.sh [SEED]
set -eu
cd "$(git rev-parse --show-toplevel)"
node tests/values/random.mjs "$@"
blood run --release lava.values.main
