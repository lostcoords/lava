#!/bin/sh
# Strips the types of TypeScript's tests with the tree, and with Node. Needs the files of tests/typescript.sh.
set -eu
cd "$(git rev-parse --show-toplevel)"
# It reads the files that these list.
[ -f target/typescript-cases/list.txt ] || tests/typescript.sh > /dev/null
node tests/strip/check.mjs
