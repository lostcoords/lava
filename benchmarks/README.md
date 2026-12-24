# Benchmarks

lava against [oxc](https://github.com/oxc-project/oxc) 0.162.0 on an Apple M2, 24 December 2026. Not measured on Linux or x86-64.

Each time is the median of 7 rounds of 21 runs, with the fastest and slowest round in brackets. The two programs take turns. We picked popular
libraries before measuring, and left none out.

### Parse

| File | lava, ms | oxc, ms | oxc / lava |
| --- | --- | --- | --- |
| typescript 6.0.3, 9.14 MB | 15.28 (15.21 to 16.05) | 18.96 (18.94 to 18.98) | **1.24** |
| terser 5.51.4, 1.10 MB | 1.87 (1.87 to 1.88) | 2.41 (2.40 to 2.54) | **1.29** |
| react.js, 0.07 MB | 0.082 (0.082 to 0.093) | 0.121 (0.120 to 0.131) | **1.48** |
| three 0.188.0, 0.68 MB | 1.06 (1.06 to 1.06) | 1.35 (1.35 to 1.35) | **1.27** |
| d3 7.9.2, 0.59 MB | 1.63 (1.63 to 1.63) | 2.12 (2.11 to 2.12) | **1.30** |
| lodash 4.18.1, 0.55 MB | 0.516 (0.514 to 0.517) | 0.708 (0.707 to 0.725) | **1.37** |
| jquery 4.1.0, 0.26 MB | 0.550 (0.548 to 0.551) | 0.737 (0.735 to 0.771) | **1.34** |
| vue 3.5.48, 0.62 MB | 1.30 (1.30 to 1.41) | 1.75 (1.75 to 1.85) | **1.35** |
| react-dom 19.3.1, 1.18 MB | 1.78 (1.78 to 1.90) | 2.38 (2.38 to 2.39) | **1.34** |
| antd 6.7.4, 5.06 MB | 7.94 (7.91 to 8.37) | 9.91 (9.90 to 9.93) | **1.25** |
| @babel/standalone 8.1.9, 4.15 MB | 8.16 (8.16 to 8.60) | 9.78 (9.74 to 9.82) | **1.20** |
| echarts 6.1.0, 3.85 MB | 6.66 (6.65 to 6.70) | 8.82 (8.79 to 8.83) | **1.32** |

### Parse, scopes and early errors

| File | lava, ms | oxc, ms | oxc / lava |
| --- | --- | --- | --- |
| typescript 6.0.3, 9.14 MB | 24.04 (23.98 to 25.37) | 42.35 (42.30 to 42.46) | **1.76** |
| terser 5.51.4, 1.10 MB | 2.69 (2.67 to 2.84) | 4.92 (4.90 to 5.18) | **1.83** |
| react.js, 0.07 MB | 0.149 (0.138 to 0.161) | 0.276 (0.272 to 0.301) | **1.85** |
| three 0.188.0, 0.68 MB | 1.53 (1.52 to 1.54) | 2.72 (2.71 to 2.73) | **1.78** |
| d3 7.9.2, 0.59 MB | 2.59 (2.58 to 2.60) | 4.90 (4.90 to 4.91) | **1.89** |
| lodash 4.18.1, 0.55 MB | 0.804 (0.801 to 0.810) | 1.50 (1.50 to 1.52) | **1.87** |
| jquery 4.1.0, 0.26 MB | 0.803 (0.801 to 0.867) | 1.50 (1.50 to 1.58) | **1.87** |
| vue 3.5.48, 0.62 MB | 2.07 (2.06 to 2.25) | 3.88 (3.87 to 4.10) | **1.87** |
| react-dom 19.3.1, 1.18 MB | 2.71 (2.70 to 2.85) | 5.08 (5.08 to 5.11) | **1.88** |
| antd 6.7.4, 5.06 MB | 12.24 (12.21 to 13.25) | 21.19 (21.14 to 21.26) | **1.73** |
| @babel/standalone 8.1.9, 4.15 MB | 11.48 (11.43 to 11.56) | 20.42 (20.35 to 20.47) | **1.78** |
| echarts 6.1.0, 3.85 MB | 10.29 (10.21 to 10.94) | 19.66 (19.64 to 19.75) | **1.91** |

### Parse TypeScript

| File | lava, ms | oxc, ms | oxc / lava |
| --- | --- | --- | --- |
| lib.dom.d.ts, 2.35 MB | 1.48 (1.47 to 1.59) | 1.99 (1.98 to 2.10) | **1.35** |
| checker.ts, 3.10 MB | 4.26 (4.25 to 4.51) | 5.42 (5.41 to 5.43) | **1.27** |
| App.tsx, 0.35 MB | 0.547 (0.544 to 0.608) | 0.771 (0.768 to 0.789) | **1.41** |
| icons.tsx, 0.08 MB | 0.100 (0.100 to 0.120) | 0.109 (0.109 to 0.116) | **1.09** |

## Run it yourself

```sh
benchmarks/oxc.sh
```

You need macOS, Blood 0.0.21, Node and Rust. The script downloads the files, builds both parsers and prints these tables.

`placements.sh 9 a=DIR b=DIR` compares versions of lava, each a copy of `src/`. The order of functions in a binary changes its speed by up to
12%, so the script tries several orders. Run `tools/fetch.sh` first.

## Differences in the work

Both parsers decode strings and numbers, attach comments to tokens, check RegExp patterns, and record imports and exports. With scopes, both
also resolve every reference.

| Work | lava | oxc |
| --- | --- | --- |
| `BigInt` as a decimal number | when asked | yes |
| Whether a `@__PURE__` applies, line breaks around a comment | no | yes |
| List of unusual white space, for a linter | no | yes |
| A map from names to symbols for each scope | when asked, without a map | yes |
| Error recovery | when asked, in a second pass | for some errors |

oxc runs in its faster mode when only parsing is timed, without hashes of names. Scopes need them. `SemanticBuilder` has its default options and
`with_check_syntax_error(true)`.

`checker.ts` and the files of Excalidraw come from
[bench-javascript-parser](https://github.com/oxc-project/bench-javascript-parser) and [Excalidraw](https://github.com/excalidraw/excalidraw).
