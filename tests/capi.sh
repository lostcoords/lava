#!/bin/sh
# Builds the C interface and compares each field of each node, scope, symbol and comment that C reads with those of Blood.
set -eu
cd "$(git rev-parse --show-toplevel)"
# It reads the files that these list.
[ -f target/trees/list.txt ] || tests/trees.sh > /dev/null
[ -f target/typescript-cases/list.txt ] || tests/typescript.sh > /dev/null
node capi/generate.mjs --check
out=target/capi
rm -rf $out && mkdir -p $out
blood build capi --emit staticlib --release -o $out/liblava_abi.a > /dev/null
node tests/capi/dump.mjs > $out/dump.c
flags="-std=c11 -Wall -Wextra -Werror -O2 -Icapi/include"
blood build lava.capi_dump.main --release -o $out/blood_dump > /dev/null
blood build lava.capi_patterns.main --release -o $out/blood_patterns > /dev/null
clang $flags $out/dump.c capi/src/lava.c $out/liblava_abi.a -o $out/dump
clang $flags -fsanitize=address,undefined -g tests/capi/use.c capi/src/lava.c $out/liblava_abi.a -o $out/use
clang $flags examples/calls.c capi/src/lava.c $out/liblava_abi.a -o $out/calls
echo '#include "lava.h"' | clang++ -std=c++11 -Wall -Wextra -Werror -Icapi/include -fsyntax-only -x c++ -
$out/use
printf 'f(1, 2)' > $out/calls.js
[ "$($out/calls $out/calls.js)" = "f with 2 arguments at byte 0" ]
node tests/capi/compare.mjs
