# Comments

`line_comment_end` in `src/lexer/trivia.blood` finds where a single-line comment ends.

- **Drive:** `$V test -k LineTerminator`, `$V sweep 500 LineTerminator`.
- **Proof:** it agrees with a version that decodes one code point at a time, on sources that mix LF, CR, U+2028,
  U+2029, and the near misses U+2027, `é` and `😀`.
- **Gotcha:** `tests/tokens.sh` also checks where comments end, through the token after them.
