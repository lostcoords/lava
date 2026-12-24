# C and npm

`capi/generate.mjs` writes the types of `lava.h` and `npm/src/nodes.js` from the types in `src/`.

- **Drive:** `node capi/generate.mjs` after a change to a public type, then `tests/capi.sh` and `tests/npm.sh`.
- **Proof:** C reads the same fields as Blood from every node of 493 files, and `tests/capi/use.c` runs with sanitizers.
- **Proof:** the ESTree equals that of acorn and typescript-estree, and fits `index.d.ts`.
- **Gotcha:** a new kind of node needs a place in `npm/src/estree.js` or `npm/src/tsestree.js`, and in a file that the checks read.
