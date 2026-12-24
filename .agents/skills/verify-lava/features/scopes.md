# Scopes

`analyze` in `src/semantic/binder.blood` gives scopes, symbols and references, or the first name that is declared twice.

- **Drive:** `tests/scopes.sh`, then `tests/verdicts.sh` and `$V test -k scope`.
- **Proof:** the declarations of every reference equal those of `resolveName` of TypeScript, and each node leads to its scope,
  symbol or reference and back.
- **Gotcha:** TypeScript does not hoist the functions of blocks, merges parameters with the names of the body and keeps `var` and a
  function of one name apart. Such code goes into `src/semantic/semantics_tests.blood`, not into `tests/scopes/cases.js`.
- **Node:** it judges more forms than test262. Random sources found `catch ([a]) { var a }`, which every test had missed.
