#!/bin/sh
# The imports and exports of modules against the rules of ECMA-262 on TypeScript's tree. Needs the files of tests/typescript.sh.
set -eu
cd "$(git rev-parse --show-toplevel)"
# It reads the files that these list.
[ -f target/typescript-cases/list.txt ] || tests/typescript.sh > /dev/null
node tests/modules/reference.mjs
blood run --release lava.modules.main
