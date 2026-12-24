# RegExp patterns

`Pattern.parse` in `src/regexp/` gives the tree of a pattern. The parser uses the same code to check literals.

- **Drive:** `tests/patterns.sh SEED`, `$V test -k pattern`.
- **Proof:** Node accepts and refuses the same 100,000 random patterns, and 2,001 known trees are equal.
- **Gotcha:** the flags change the grammar: test a pattern without a flag, with `u` and with `v`.
