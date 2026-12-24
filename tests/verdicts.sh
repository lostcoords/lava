#!/bin/sh
# Accept or reject on every file of test262. The wrong ones go to target/verdicts/wrong.txt.
set -eu
cd "$(git rev-parse --show-toplevel)"
node tests/verdicts/cases.mjs
blood run --release lava.verdicts.main
