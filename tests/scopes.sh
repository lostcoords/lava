#!/bin/sh
# What every reference refers to, against TypeScript: in JavaScript, and in the tests of TypeScript and its libraries.
# With ALL=1 it lists what only TypeScript refuses.
set -eu
cd "$(git rev-parse --show-toplevel)"
corpus=target/corpus
files="tests/scopes/cases.js tests/scopes/cases.mjs tests/scopes/cases.jsx $corpus/react/react.js"
files="$files $corpus/terser/dist/bundle.min.js $corpus/typescript/lib/typescript.js"
mkdir -p target/scopes
# They list files.
[ -f target/trees/list.txt ] || tests/trees.sh > /dev/null
[ -f target/typescript-cases/list.txt ] || tests/typescript.sh > /dev/null
blood run --release lava.scopes_of_types.main
node --stack-size=8000 tests/scopes/types.mjs
blood run --release lava.scopes.main -- $files
node --stack-size=8000 tests/scopes/check.mjs $files
