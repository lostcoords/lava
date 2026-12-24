#!/bin/sh
# Times versions of the parser, each with its functions in several random orders: see benchmarks/README.md.
# benchmarks/placements.sh ORDERS NAME=FOLDER_OF_SRC...
set -eu
cd "$(git rev-parse --show-toplevel)"
# A build can link old code without it: https://github.com/anomalyco/blood/issues/2519
export BLOOD_QUERY_V2_COLD=1
tests/tokens.sh > /dev/null
exec node benchmarks/placements/run.mjs "$@"
