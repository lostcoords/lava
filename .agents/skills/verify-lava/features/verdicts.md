# Verdicts

`tests/verdicts` parses every case of test262 and checks accept or reject against its metadata.

- **Drive:** `tests/verdicts.sh`. The wrong ones go to `target/verdicts/wrong.txt`.
- **Proof:** no valid case is refused, and no more invalid ones are accepted than `tests/verdicts/main.blood` allows.
- **Gotcha:** lower the numbers in that file when they improve, or a later loss goes unseen.
