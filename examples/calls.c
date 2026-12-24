/* Prints each call of a plain function in a file, with its line: see capi/README.md for how to build it. */
#include "lava.h"

#include <stdio.h>
#include <stdlib.h>

static char *read_file(const char *path, size_t *length) {
  FILE *file = fopen(path, "rb");
  if (!file) return NULL;
  fseek(file, 0, SEEK_END);
  *length = (size_t)ftell(file);
  rewind(file);
  char *text = malloc(*length + 1);
  if (text) *length = fread(text, 1, *length, file);
  fclose(file);
  return text;
}

int main(int count, char **arguments) {
  size_t length = 0;
  char *source = count > 1 ? read_file(arguments[1], &length) : NULL;
  if (!source) return 2;
  LavaError error;
  LavaTree *tree = lava_parse(source, length, NULL, &error);
  free(source);
  if (!tree) {
    fprintf(stderr, "%u:%u %s\n", error.line, error.column, error.message);
    return 1;
  }
  for (uint32_t i = 0; i < tree->node_count; i++) {
    const LavaNode *node = &tree->nodes[i];
    if (node->kind != LAVA_KIND_CALL || tree->nodes[node->as.call.callee].kind != LAVA_KIND_REFERENCE) continue;
    LavaText name = lava_text(tree, node->as.call.callee);
    uint32_t arguments_count;
    lava_list(tree, node->as.call.arguments, &arguments_count);
    printf("%.*s with %u arguments at byte %u\n", (int)name.length, (const char *)name.bytes, arguments_count, node->start);
  }
  lava_tree_free(tree);
  return 0;
}
