#!/bin/sh
# Types, ownership, lints and the length of lines.
set -eu
cd "$(git rev-parse --show-toplevel)"
blood check .
blood lint src tests benchmarks examples capi
if grep -rnE --include='*.blood' --exclude=id_table.blood '^.{121,}$' src tests benchmarks examples capi; then
  echo "these lines are longer than 120" >&2
  exit 1
fi
