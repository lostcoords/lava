#!/bin/sh
# Builds npm/lava.wasm, and npm/LICENSE with the license of the Unicode data in it. It needs Blood, and `wasm-ld` of LLVM or Zig.
set -eu
cd "$(git rev-parse --show-toplevel)"
# A build can link old code without it: https://github.com/anomalyco/blood/issues/2519
export BLOOD_QUERY_V2_COLD=1
mkdir -p target
# 2,000 levels of the parser do not fit in the 1 MB of stack that Blood gives.
if command -v wasm-ld > /dev/null; then linker=wasm-ld
elif command -v zig > /dev/null; then linker="zig wasm-ld"
else
  echo "npm/build.sh needs a linker for WebAssembly: install lld (brew install lld, apt install lld) or Zig" >&2
  exit 1
fi
printf '#!/bin/sh\nexec %s "$@" -z stack-size=4194304\n' "$linker" > target/wasm-ld
chmod +x target/wasm-ld
BLOOD_WASM_LD="$PWD/target/wasm-ld" blood build capi --emit cdylib --release --target wasm32-unknown-unknown -o npm/lava.wasm
{
  cat LICENSE
  echo
  sed -n '/^namespace/q; s|^// \{0,1\}||; 3,$p' src/spec/id_table.blood
} > npm/LICENSE
