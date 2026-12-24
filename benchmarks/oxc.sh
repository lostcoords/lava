#!/bin/sh
# Times lava and oxc in turn on the files of benchmarks/files.txt: parse, and parse with scopes and
# early errors. It prints the tables of benchmarks/README.md.
set -eu
cd "$(git rev-parse --show-toplevel)"
# A build can link old code without it: https://github.com/anomalyco/blood/issues/2519
export BLOOD_QUERY_V2_COLD=1
out=target/benchmarks
mkdir -p $out/files
while read -r sum name url; do
  file=$out/files/$name
  [ -f "$file" ] || curl -fsSL "$url" -o "$file"
  echo "$sum  $file" | shasum -a 256 -c - > /dev/null || { echo "$file is not the file that was timed" >&2; exit 1; }
done < benchmarks/files.txt
cargo build --release --locked --manifest-path benchmarks/oxc/Cargo.toml --target-dir $out/oxc
for step in parser parser_and_scopes; do blood build lava.race.$step.main -o $out/$step; done
exec node benchmarks/oxc/run.mjs
