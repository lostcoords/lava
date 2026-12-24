---
name: verify-lava
description: Check a change to lava, the JavaScript and TypeScript parser written in Blood. Run its tests and comparisons, repeat a random test on more seeds, and plant a bug to see a check fail. Use after a change, before calling work done, and in a review.
---

# verify-lava

Run everything from the root of the repository. `README.md` lists the versions of the tools.

```sh
V=.agents/skills/verify-lava/scripts/verify-lava
$V doctor         # tools, versions, corpus and commit
tools/fetch.sh    # once: the files that the comparisons read
```

## Check a change

```sh
tools/check.sh                    # types, lints and line length
$V test                           # all Blood tests, in release
$V test -k "line break"           # the tests with this text in their name
$V sweep 500 LineTerminator       # one random test on 500 seeds
$V break src/spec/line.blood "& 0xFE == 0xA8" "== 0xA8"
tests/all.sh                      # every check, about 5 minutes
```

`break` replaces a text of a file in a scratch copy, never in your files, and runs the Blood tests there. `PASS` means that a
test failed on the planted bug. Run it on the line that you changed. When it prints `FAIL`, no Blood test guards that line: write one,
or name the script in `tests/` that does.

A `-k` that matches no test prints `picked=0`. That is not a pass.

## Which check

| Changed | Run | Compared with |
| --- | --- | --- |
| `src/lexer/`, `src/spec/` | `tests/tokens.sh`, `tests/values.sh` | TypeScript, Node |
| `src/parser/` | `tests/trees.sh`, `tests/verdicts.sh`, `tests/stack.sh` | TypeScript, test262 |
| `src/parser/ts/` | `tests/typescript.sh`, `tests/strip.sh` | TypeScript, Node |
| `src/parser/recover.blood` | `tests/recovery.sh SEED` | TypeScript, and rules that every tree keeps |
| `src/semantic/` | `tests/scopes.sh`, `tests/verdicts.sh` | TypeScript, test262 |
| `src/ast/module.blood` | `tests/modules.sh` | ECMA-262, on the tree of TypeScript |
| `src/regexp/` | `tests/patterns.sh SEED` | Node, and known trees |
| `capi/` | `tests/capi.sh` | The tree in Blood |
| `npm/` | `tests/npm.sh` | acorn, typescript-estree, typescript-eslint |

[features/](features/README.md) has the traps of each.

## Speed

Linking puts functions in another order in each build, which changes the time by up to 12%. So compare two versions of the
parser over several orders:

```sh
mkdir -p /tmp/base && git archive HEAD src | tar x -C /tmp/base
benchmarks/placements.sh 7 base=/tmp/base/src new=src
```

A difference counts when the ranges do not overlap. Give the machine, the number of runs, the median and the range.

## Report

`test`, `sweep` and `break` keep the command, the commit, the output and the exit code in `target/verify/STEP/`; the next run
replaces them. Quote the command and its last line, and list what you did not check. A pipe hides the exit code: `tests/x.sh | tail` always
succeeds.
