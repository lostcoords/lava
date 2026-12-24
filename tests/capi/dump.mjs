import { layout, pieces, snake } from "../../capi/generate.mjs";

// Writes a C program that prints a tree as `Show` of Blood does, with numbers for enums and ids.
const { readFileSync } = await import("node:fs");
const header = readFileSync("capi/include/lava.h", "utf8");
const PARTS = { Modifiers: ["ignore_case", "multiline", "dot_all"] };
/** The lines of a `switch` that print each kind with its fields. */
const casesOf = (all, prefix, variable, text, start) => all.map(([name, fields]) => {
  const member = new RegExp(`\\{ ([^}]*) \\} (${snake(name)}_?);`).exec(text);
  const names = fields.length === 0 ? [] : [...member[1].matchAll(/(\w+);/g)].map(([, field]) => field);
  const values = fields.flatMap(([, type], i) => {
    const field = `${variable}->as.${member[2]}.${names[i]}`;
    if (PARTS[type]) return PARTS[type].map((one) => `${field}.${one}`);
    if (type === "NumberValue") return [`${field}.low`, `${field}.high`];
    if (type === "Goal") return [`${field}.kind`, `(${field}.kind == LAVA_GOAL_FUNCTION ? ${field}.body_start : 0)`];
    if (type === "TypeModifiers") return ["accessibility", "is_readonly", "is_override", "is_abstract", "is_declare", "is_in", "is_out", "is_const"].map((one) => `${field}.${one}`);
    return [field];
  });
  return `    case ${prefix}_${snake(name).toUpperCase()}: printf("${start(name)}${" %u".repeat(values.length)}\\n", ${variable}->start, ${variable}->end${values.map((one) => `, (unsigned)${one}`).join("")}); break;`;
});
const [, ofNodes, ofPieces] = /^([^]*\} LavaNode;)([^]*)$/.exec(header);
const cases = casesOf(layout(), "LAVA_KIND", "n", ofNodes, (name) => `${name} %u %u`);
const pieceCases = casesOf(pieces(), "LAVA_PIECE", "p", ofPieces, (name) => `piece %u %u ${name}`);
console.log(`#include "lava.h"
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

static void print_node(const LavaNode *n) {
  switch (n->kind) {
${cases.join("\n")}
    default: printf("kind %u\\n", n->kind);
  }
}

static void print_piece(const LavaPiece *p) {
  switch (p->kind) {
${pieceCases.join("\n")}
    default: printf("kind %u\\n", p->kind);
  }
}

static char *read_file(const char *path, size_t *length) {
  FILE *file = fopen(path, "rb");
  if (!file) exit(2);
  fseek(file, 0, SEEK_END);
  *length = (size_t)ftell(file);
  rewind(file);
  char *text = malloc(*length + 1);
  *length = fread(text, 1, *length, file);
  text[*length] = 0;
  fclose(file);
  return text;
}

/* A flag, a pattern and its tree on each line, with tabs between them. */
static int print_patterns(char *text) {
  for (char *line = strtok(text, "\\n"); line; line = strtok(NULL, "\\n")) {
    char *source = strchr(line, '\\t') + 1;
    size_t length = (size_t)(strchr(source, '\\t') - source);
    LavaPattern *pattern = lava_pattern_parse(source, length, *line == 'u' ? LAVA_PATTERN_MODE_UNICODE : *line == 'v' ? LAVA_PATTERN_MODE_SETS : LAVA_PATTERN_MODE_PLAIN, NULL);
    if (!pattern) return 3;
    printf("pattern %u\\n", pattern->group_count);
    uint32_t end = 1;
    for (uint32_t i = 0; i < pattern->piece_count; i++) {
      const LavaPiece *p = &pattern->pieces[i];
      print_piece(p);
      uint32_t at = p->kind == LAVA_PIECE_GROUP ? p->as.group.name : p->kind == LAVA_PIECE_NAMED_REFERENCE ? p->as.named_reference.name : LAVA_NONE;
      char name[64];
      if (at != LAVA_NONE) printf("group_name %.*s\\n", (int)lava_group_name(source, length, at, name, sizeof name), name);
    }
    /* The lists have no length of their own: each one ends where the next starts. */
    for (uint32_t i = 0; i < pattern->piece_count; i++) {
      const LavaPiece *p = &pattern->pieces[i];
      LavaListId list = p->kind == LAVA_PIECE_DISJUNCTION ? p->as.disjunction.alternatives : p->kind == LAVA_PIECE_ALTERNATIVE ? p->as.alternative.terms : p->kind == LAVA_PIECE_CLASS ? p->as.class_.items : p->kind == LAVA_PIECE_STRINGS ? p->as.strings.strings : p->kind == LAVA_PIECE_STRING ? p->as.string.characters : 0;
      uint32_t items;
      lava_pattern_list(pattern, list, &items);
      if (list + 1 + items > end) end = list + 1 + items;
    }
    printf("lists");
    for (uint32_t i = 0; i < end; i++) printf(" %u", pattern->lists[i]);
    printf("\\n");
    lava_pattern_free(pattern);
  }
  return 0;
}

static void print_record(const LavaTree *tree) {
  static const char *const KINDS[] = {"default", "namespace", "source", "name"};
  static const char *const NAMES[] = {"default", "star", "name"};
  for (uint32_t i = 0; i < tree->request_count; i++) {
    const LavaModuleRequest *r = &tree->requests[i];
    printf("request %u %u %u %u\\n", r->statement, r->specifier, r->phase, r->is_type);
  }
  for (uint32_t i = 0; i < tree->import_count; i++) {
    const LavaImportEntry *r = &tree->imports[i];
    printf("import %u %u %s %u %u %u\\n", r->statement, r->specifier, KINDS[r->kind], r->name, r->local, r->is_type);
  }
  for (uint32_t i = 0; i < tree->export_count; i++) {
    const LavaExportEntry *r = &tree->exports[i];
    printf("export %u %s %u ", r->statement, NAMES[r->kind], r->name);
    if (r->specifier == LAVA_NONE) printf("local %u %u\\n", r->source_name, r->is_type);
    else printf("module %u %s %u %u\\n", r->specifier, KINDS[r->source_kind], r->source_name, r->is_type);
  }
}

int main(int count, char **arguments) {
  size_t length;
  if (count == 2) return print_patterns(read_file(arguments[1], &length));
  if (count != 5) return 2;
  char *source = read_file(arguments[1], &length);
  LavaOptions options = {.goal = (LavaGoalKind)atoi(arguments[2]), .dialect = (LavaDialect)atoi(arguments[3]), .has_jsx = atoi(arguments[4])};
  LavaError error;
  LavaTree *tree = lava_parse(source, length, &options, &error);
  if (!tree) return printf("error %u %u:%u %s\\n", error.offset, error.line, error.column, error.message), 0;
  if (tree->source_length != length || memcmp(tree->source, source, length)) return 3;
  free(source);
  for (uint32_t i = 0; i < tree->node_count; i++) print_node(&tree->nodes[i]);
  for (uint32_t i = 0; i < tree->comment_count; i++) {
    const LavaComment *c = &tree->comments[i];
    printf("comment %u %u %u %u %u %u\\n", c->start, c->end, c->attached_to, c->kind, c->content, c->is_trailing);
  }
  printf("facts %u %u\\n", tree->has_module_syntax, tree->is_strict);
  for (uint32_t i = 0; i < tree->import_expression_count; i++) printf("import_expression %u\\n", tree->import_expressions[i]);
  if (!lava_module_record(tree, &error)) return 4;
  print_record(tree);
  bool is_small = tree->node_count < 100000;
  LavaId *children = malloc(tree->node_count * sizeof *children);
  for (uint32_t i = 0; is_small && i < tree->node_count; i++) {
    size_t known = lava_children(tree, i, children, tree->node_count);
    if (known) printf("children %u", i);
    for (size_t j = 0; j < known; j++) printf(" %u", children[j]);
    if (known) printf("\\n");
    char digits[400];
    size_t size = lava_big_int(tree, i, digits, sizeof digits);
    if (size) printf("big_int %u %.*s\\n", i, (int)size, digits);
  }
  free(children);
  {
    if (!lava_analyze(tree, &error)) {
      printf("error %u %s\\n", error.offset, error.message);
      is_small = false;
    }
    for (uint32_t i = 0; i < tree->scope_count; i++) printf("scope %u %u %u %u %u\\n", tree->scopes[i].node, tree->scopes[i].parent, tree->scopes[i].kind, tree->scopes[i].is_strict, tree->scopes[i].has_direct_eval);
    for (uint32_t i = 0; i < tree->symbol_count; i++) printf("symbol %u %u %u %u %u %u\\n", tree->symbols[i].declaration, tree->symbols[i].scope, tree->symbols[i].hoisted, tree->symbols[i].kind, tree->symbols[i].meanings, tree->symbols[i].first_reference);
    for (uint32_t i = 0; i < tree->reference_count; i++) printf("reference %u %u %u %u %u\\n", tree->references[i].node, tree->references[i].scope, tree->references[i].symbol, tree->references[i].next, tree->reference_meanings ? tree->reference_meanings[i] : LAVA_VALUE);
    for (uint32_t i = 0; i < tree->redeclaration_count; i++) printf("redeclaration %u %u\\n", tree->redeclarations[i].symbol, tree->redeclarations[i].node);
    for (uint32_t i = 0; is_small && i < tree->node_count; i++) {
      LavaId scope = lava_scope_of(tree, i), symbol = lava_symbol_of(tree, i), reference = lava_reference_of(tree, i);
      if (scope != LAVA_NONE || symbol != LAVA_NONE || reference != LAVA_NONE) printf("link %u %u %u %u\\n", i, scope, symbol, reference);
    }
    for (uint32_t i = 0; is_small && i < tree->symbol_count; i++) {
      LavaText name = lava_symbol_name(tree, i);
      printf("name %u ", i);
      for (size_t j = 0; j < name.length; j++) printf("%02x", name.bytes[j]);
      printf(" %u\\n", lava_symbol_named(tree, tree->symbols[i].scope, (const char *)name.bytes, name.length));
    }
  }
  lava_tree_free(tree);
  return 0;
}`);
