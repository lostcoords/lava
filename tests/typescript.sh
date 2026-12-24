#!/bin/sh
# Every file of the tests of TypeScript: the same tree, or an error from both. The wrong ones go to
# target/typescript-cases/wrong.txt.
set -eu
cd "$(git rev-parse --show-toplevel)"
node --stack-size=16000 tests/typescript/cases.mjs
blood run --release lava.typescript.main
