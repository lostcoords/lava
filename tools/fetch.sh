#!/bin/sh
set -eu
cd "$(git rev-parse --show-toplevel)"
package() {
  [ "$(cat "target/corpus/$1/.version" 2>/dev/null)" = "$2" ] && return
  rm -rf "target/corpus/$1" && mkdir -p "target/corpus/$1"
  curl -fsSL "https://registry.npmjs.org/$1/-/$1-$2.tgz" -o "target/corpus/$1.tgz"
  tar -xzf "target/corpus/$1.tgz" --strip-components 1 -C "target/corpus/$1"
  echo "$2" > "target/corpus/$1/.version"
}
package typescript 6.0.3
package terser 5.51.4
excalidraw=817d8c553c3389650f8b4503984a6d4a5d2f0c11
if [ "$(cat target/corpus/excalidraw/.version 2>/dev/null)" != "$excalidraw" ]; then
  mkdir -p target/corpus/excalidraw
  for file in App.tsx icons.tsx; do
    curl -fsSL "https://raw.githubusercontent.com/excalidraw/excalidraw/$excalidraw/packages/excalidraw/components/$file" \
      -o "target/corpus/excalidraw/$file"
  done
  echo "$excalidraw" > target/corpus/excalidraw/.version
fi
react=17.0.2
if [ "$(cat target/corpus/react/.version 2>/dev/null)" != "$react" ]; then
  mkdir -p target/corpus/react
  curl -fsSL "https://cdn.jsdelivr.net/npm/react@$react/cjs/react.development.js" -o target/corpus/react/react.js
  echo "$react" > target/corpus/react/.version
fi
# From https://github.com/oxc-project/bench-javascript-parser
files=e25ab06730f743838b2c693d2126ea0162a661c6
if [ "$(cat target/corpus/checker/.version 2>/dev/null)" != "$files" ]; then
  mkdir -p target/corpus/checker
  curl -fsSL "https://raw.githubusercontent.com/yuku-toolchain/parser-benchmark-files/$files/checker.ts" -o target/corpus/checker/checker.ts
  echo "$files" > target/corpus/checker/.version
fi
sha=e4a5a93b463b02653ce963c58c9fabbfaec528d3
mkdir -p target/test262
git -C target/test262 init -q
if [ "$(git -C target/test262 rev-parse -q --verify HEAD)" != "$sha" ]; then
  git -C target/test262 fetch -q --depth 1 https://github.com/tc39/test262 "$sha"
  git -C target/test262 checkout -q FETCH_HEAD
fi
# The tests of the compiler in target/corpus/typescript
sha=050880ce59e30b356b686bd3144efe24f875ebc8
mkdir -p target/typescript
git -C target/typescript init -q
if [ "$(git -C target/typescript rev-parse -q --verify HEAD)" != "$sha" ]; then
  git -C target/typescript sparse-checkout set --no-cone /tests/cases/conformance/ /tests/cases/compiler/
  git -C target/typescript fetch -q --depth 1 --filter=blob:none https://github.com/microsoft/TypeScript "$sha"
  git -C target/typescript config remote.origin.url https://github.com/microsoft/TypeScript
  git -C target/typescript config remote.origin.promisor true
  git -C target/typescript checkout -q FETCH_HEAD
fi
echo "corpus, test262 and the tests of TypeScript are in target/"
