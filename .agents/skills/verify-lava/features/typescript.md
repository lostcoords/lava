# TypeScript

`tests/typescript` splits TypeScript's own tests into files and asks its compiler about each one.

- **Drive:** `tests/typescript.sh`. The wrong ones go to `target/typescript-cases/wrong.txt`.
- **Proof:** `refused or other trees: 0, accepted: 0`. The trees are compared node by node.
- **Drive:** `tests/strip.sh`, after it. It strips the same files with the tree and with Node; the wrong ones go to
  `target/strip/wrong.txt`.
- **Gotcha:** the errors that only the checker of TypeScript finds are counted, not compared. `KNOWN_ACCEPTED` in
  `tests/typescript/main.blood` is the most that may be accepted: lower it when it improves.
- **Gotcha:** a change to a rule needs a case in `tests/trees/cases.ts` or `src/parser/ts/typescript_tests.blood`. TypeScript must accept
  `cases.ts` first: `tests/trees.sh` says so when it does not.
