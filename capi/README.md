# lava for C

```c
#include <stdio.h>
#include <string.h>
#include "lava.h"

int main(void) {
  const char *code = "let total = price * 2;";

  LavaError error;
  LavaTree *tree = lava_parse(code, strlen(code), NULL, &error);
  if (!tree) {
    printf("Error on line %u: %s\n", error.line, error.message);
    return 1;
  }

  for (uint32_t i = 0; i < tree->node_count; i++) {
    LavaNode node = tree->nodes[i];
    printf("%s at %u\n", lava_kind_name(node.kind), node.start);
  }

  lava_tree_free(tree);
  return 0;
}
```

Output:

```text
binding at 4
reference at 12
number at 20
binary at 12
declarator at 4
variables at 0
program at 0
```

## Build

You need Blood 0.0.22. Save the program as `hello.c` in the root of this repository:

```sh
mkdir -p target
blood build capi --emit staticlib --release -o target/liblava_abi.a
clang -std=c11 -O2 -Icapi/include hello.c capi/src/lava.c target/liblava_abi.a -o target/hello
target/hello
```

## Functions

| Function | Gives |
| --- | --- |
| `lava_parse` | The tree and its comments |
| `lava_analyze` | Scopes, symbols, references, and errors such as `let a; let a` |
| `lava_tree_error` | The errors of a broken source, if you set `recovers` in `LavaOptions` |
| `lava_module_record` | Imports and exports |
| `lava_pattern_parse` | The tree of a RegExp pattern |
| `lava_text`, `lava_number`, `lava_big_int` | Values of names and literals |
| `lava_children`, `lava_locate`, `lava_kind_name` | Children, line and column, name of a kind |

[`lava.h`](include/lava.h) documents all of them. [`examples/calls.c`](../examples/calls.c) is a longer example.

The parser needs 2 MB of stack. Threads on macOS have 512 KB by default: use `pthread_attr_setstacksize`.

`generate.mjs` writes the types in `lava.h`. After a change, run `tests/capi.sh`.
