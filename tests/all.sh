#!/bin/sh
# Runs every check, and stops at the first that fails. The logs are in target/checks/. Takes about 5 minutes, after tools/fetch.sh.
set -eu
cd "$(git rev-parse --show-toplevel)"
# A build can link old code without it: https://github.com/anomalyco/blood/issues/2519
export BLOOD_QUERY_V2_COLD=1
mkdir -p target/checks
run() {
  name=$1
  shift
  if "$@" > "target/checks/$name.log" 2>&1; then
    echo "ok    $name: $(tail -n 1 "target/checks/$name.log" | cut -c 1-120)"
  else
    echo "WRONG $name: see target/checks/$name.log" >&2
    tail -n 12 "target/checks/$name.log" | cut -c 1-300 >&2
    exit 1
  fi
}
run check tools/check.sh
run blood blood test . --release
# Trees, tokens and TypeScript first: others read the files that they list.
for name in stack tokens trees typescript modules values strip scopes recovery capi npm patterns verdicts; do run "$name" "tests/$name.sh"; done
