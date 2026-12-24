#!/bin/sh
# Every node and comment against TypeScript.
set -eu
cd "$(git rev-parse --show-toplevel)"
corpus=target/corpus
node --stack-size=8000 tests/trees/reference.mjs \
  tests/trees/cases.js tests/trees/cases.mjs tests/trees/cases.ts tests/trees/cases.mts tests/trees/cases.d.ts \
  tests/tokens/cases.jsx tests/trees/cases.jsx tests/trees/cases.tsx $corpus/excalidraw/App.tsx $corpus/excalidraw/icons.tsx \
  $corpus/react/react.js $corpus/terser/dist/bundle.min.js $corpus/typescript/lib/typescript.js \
  $corpus/checker/checker.ts $corpus/typescript/lib/lib.*.d.ts
blood run --release lava.trees.main
