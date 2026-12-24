#!/bin/sh
# Builds the package for JavaScript, checks its types, and compares its trees with those of acorn and typescript-estree, and
# its patterns with those of regexpp, and its scopes with those of typescript-eslint.
set -eu
cd "$(git rev-parse --show-toplevel)"
# It reads the files that these make.
[ -f target/typescript-cases/list.txt ] || tests/typescript.sh > /dev/null
[ -f target/patterns/cases.txt ] || tests/patterns.sh > /dev/null
[ -f target/recovery/cases.txt ] || tests/recovery.sh > /dev/null
node capi/generate.mjs --check
sh npm/build.sh > /dev/null
mkdir -p target/estree
cp tests/npm/package.json tests/npm/package-lock.json target/estree/
npm ci --prefix target/estree --ignore-scripts --silent
node target/corpus/typescript/lib/tsc.js --noEmit --strict --target esnext --module nodenext --skipLibCheck false tests/npm/types.ts
node tests/npm/faults.mjs
node --stack-size=30000 tests/npm/compare.mjs
node --stack-size=30000 tests/npm/scopes.mjs
node --stack-size=30000 tests/npm/recover.mjs
