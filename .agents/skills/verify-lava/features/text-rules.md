# Text rules

`src/spec/` holds the rules that several modules share: identifier characters, white space, line breaks and escapes.

- **Drive:** `$V test -k identifier`, `$V test -k "line break"`.
- **Proof:** count and sum of all ID_Start and ID_Continue code points equal those of Unicode's
  `DerivedCoreProperties.txt` 17.0. The table itself comes from Node, so the two sources are independent.
- **Gotcha:** `node tools/unicode/generate.mjs` rewrites `src/spec/id_table.blood` and refuses a Node with another Unicode version.
