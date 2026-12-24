#!/bin/sh
# Every token of the corpus against the scanner of TypeScript.
set -eu
cd "$(git rev-parse --show-toplevel)"
corpus=target/corpus
node --stack-size=8000 tests/tokens/reference.mjs \
  tests/tokens/cases.js tests/tokens/cases.jsx $corpus/excalidraw/App.tsx $corpus/excalidraw/icons.tsx \
  $corpus/checker/checker.ts $corpus/react/react.js $corpus/terser/dist/bundle.min.js $corpus/typescript/lib/lib.dom.d.ts $corpus/typescript/lib/typescript.js
blood run --release lava.tokens.main
