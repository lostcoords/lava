# Keywords

`Token.Kind` in `src/lexer/token.blood` spells every keyword and symbol once; `word_kind` finds the kind of a word.

- **Drive:** `$V test -k "does not change its kind"`, `$V sweep 300 "does not change its kind"`.
- **Proof:** it agrees with the derived `Token.Kind.from_name` on keywords and near misses. Two keywords in one slot stop the
  build of anything that uses the table.
- **Gotcha:** Keywords come last in `Token.Kind`, from
  `Abstract`. A new one can need another multiplier in `slot_of`.
