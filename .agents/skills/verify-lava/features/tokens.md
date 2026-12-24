# Tokens

`Lexer` in `src/lexer/lexer.blood` gives one token at a time.

- **Drive:** `tests/tokens.sh`, then `$V test -k token`.
- **Proof:** start, end, kind and line break of every token equal those of TypeScript's scanner on `cases.js` and three corpus
  files. Its tree says where a RegExp or a template continues, so no code of ours guesses.
- **Gotcha:** the corpus misses rare forms: `a?.5:b` and a line break inside a comment are only in
  `tests/tokens/cases.js`. Add a new form there. HTML-like comments and errors differ from TypeScript, so they are Blood tests.
- **Quick path:** `$V sweep 300 "plain scans"` compares it with the plain scans. A bug there can also just send tokens to the
  plain scans: the tests pass and only the time changes, so run `benchmarks/placements.sh` too.
- **JSX:** the same run covers `cases.jsx` and Excalidraw's `App.tsx` and `icons.tsx`; `$V test -k JSX` has the errors.
