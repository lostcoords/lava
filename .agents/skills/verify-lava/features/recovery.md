# Recovery

`parse_recovering` in `src/parser/recover.blood` gives a tree and a list of errors for a source that is wrong.

- **Drive:** `tests/recovery.sh SEED`, `$V test -k "costs only itself"`, `$V test -k "one mistake"`.
- **Proof:** `0 wrong`: on 30,000 broken files the first error is not later than that of `parse`, each node lies in its parent, and none
  takes more than 20 ms.
- **Proof:** of 6,000 typos for which TypeScript has one error, about 560 give more here. `MOST_MORE` in `tests/recovery/main.blood`
  is the limit: lower it when it improves.
- **Gotcha:** one error does not mean a good tree. Assert the items too, as `recovered` does in `src/parser/recover_tests.blood`.
- **Gotcha:** `parse` must not get slower for it: run `benchmarks/placements.sh`.
