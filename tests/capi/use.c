/* What a C program may do right and wrong. Built with the sanitizers for addresses and undefined behavior. */
#include "lava.h"

#include <assert.h>
#include <pthread.h>
#include <stdio.h>
#include <string.h>

static LavaTree *parse(const char *source, const LavaOptions *options, LavaError *error) {
  return lava_parse(source, strlen(source), options, error);
}

/* A tree may go to another thread, and be freed there. */
static void *use_and_free(void *given) {
  LavaTree *tree = given;
  LavaText text = lava_text(tree, 1);
  bool is_right = text.length == 2 && lava_analyze(tree, NULL) && tree->reference_count == 1;
  lava_tree_free(tree);
  return is_right ? given : NULL;
}

/* The deepest source of the slowest form fits in the 2 MB that the header asks for. */
static void *read_deep(void *unused) {
  static char deep[2100 * 10 + 1];
  for (int i = 0; i < 2100; i++) memcpy(deep + 10 * i, "class A{a=", 10);
  LavaError error;
  bool is_right = !lava_parse(deep, strlen(deep), NULL, &error) && strstr(error.message, "Too many levels");
  return is_right ? deep : unused;
}

static bool is_utf8_end(const char *text) {
  size_t i = strlen(text);
  size_t back = 0;
  while (i > 0 && ((unsigned char)text[i - 1] & 0xC0) == 0x80) i--, back++;
  if (i == 0) return false;
  unsigned char lead = (unsigned char)text[i - 1];
  return back == (lead >= 0xF0 ? 3u : lead >= 0xE0 ? 2u : lead >= 0xC0 ? 1u : 0u);
}

int main(void) {
  assert(lava_version() == LAVA_VERSION && strcmp(lava_piece_kind_name(LAVA_PIECE_GROUP), "group") == 0);
  LavaError error;
  LavaTree *tree = parse("a = 'b\\x63' + 0xFF", NULL, NULL);
  assert(tree && tree->nodes[tree->node_count - 1].kind == LAVA_KIND_PROGRAM);
  LavaText text = lava_text(tree, 1);
  assert(text.length == 2 && memcmp(text.bytes, "bc", 2) == 0);
  assert(tree->nodes[2].kind == LAVA_KIND_NUMBER && lava_number(tree->nodes[2].as.number.value) == 255);
  assert(strcmp(lava_kind_name(tree->nodes[2].kind), "number") == 0);
  assert(lava_analyze(tree, NULL) && tree->scope_count == 1 && tree->reference_count == 1);
  assert(lava_analyze(tree, &error) && tree->scope_count == 1);
  lava_tree_free(tree);

  assert(!parse("a = ;", NULL, &error));
  assert(error.offset == 4 && error.line == 1 && error.column == 5 && strcmp(error.message, "Unexpected `;`") == 0);
  assert(!parse("a = ;", NULL, NULL));

  LavaOptions recovers = {.recovers = true};
  tree = parse("let a = ;\nlet b;\nx y;\nlet b", &recovers, &error);
  assert(tree && tree->error_count == 2 && lava_tree_error(tree, 1, &error) && error.line == 3 && error.message[0]);
  assert(tree->nodes[1].kind == LAVA_KIND_SKIPPED && tree->nodes[1].start == 7 && tree->nodes[1].end == 7);
  assert(lava_analyze(tree, &error) && tree->scope_count == 1 && tree->symbol_count == 2 && tree->error_count == 3);
  assert(lava_tree_error(tree, 2, &error) && error.line == 4 && error.column == 5 && !lava_tree_error(tree, 3, &error));
  assert(lava_tree_error(tree, 0, &error) && error.line == 1 && error.column == 9 && lava_tree_error(tree, 0, NULL));
  lava_tree_free(tree);

  tree = parse("let a; let a", NULL, &error);
  assert(tree && !lava_analyze(tree, &error) && error.offset == 11 && tree->scope_count == 0);
  lava_tree_free(tree);

  LavaOptions typed = {.goal = LAVA_GOAL_MODULE, .dialect = LAVA_DIALECT_TYPESCRIPT};
  tree = parse("let a: B", &typed, &error);
  assert(lava_analyze(tree, &error) && tree->reference_count == 1 && tree->reference_meanings[0] == LAVA_TYPE && tree->symbols[0].meanings == LAVA_VALUE);
  lava_tree_free(tree);

  /* An empty source, a message that is longer than its room, and many trees at once. */
  tree = lava_parse(NULL, 0, NULL, &error);
  assert(tree && tree->node_count == 1);
  lava_tree_free(tree);
  char name[1005];
  memset(name, 'a', sizeof name);
  memcpy(name, "let ", 4);
  memcpy(name + 500, ";let ", 5);
  tree = lava_parse(name, 1001, NULL, &error);
  assert(tree && !lava_analyze(tree, &error) && strlen(error.message) == sizeof error.message - 1);
  LavaTree *more[100];
  for (int i = 0; i < 100; i++) more[i] = parse("function f(a) { return a }", NULL, NULL);
  for (int i = 0; i < 100; i++) lava_tree_free(more[i]);
  lava_tree_free(tree);
  lava_tree_free(NULL);

  pthread_t thread;
  void *result;
  pthread_attr_t attributes;
  assert(pthread_attr_init(&attributes) == 0 && pthread_attr_setstacksize(&attributes, 2 << 20) == 0);
  assert(pthread_create(&thread, &attributes, read_deep, NULL) == 0 && pthread_join(thread, &result) == 0 && result);
  tree = parse("a = 'b\\x63'", NULL, NULL);
  assert(pthread_create(&thread, NULL, use_and_free, tree) == 0 && pthread_join(thread, &result) == 0 && result);

  /* An id that is none, and a node without a text, change nothing. */
  tree = parse("a = 'b\\x63', ''", NULL, NULL);
  assert(!lava_text(tree, LAVA_NONE).bytes && !lava_text(tree, tree->node_count).bytes);
  assert(!lava_text(tree, tree->node_count - 1).bytes);
  assert(lava_text(tree, 1).length == 2);
  assert(lava_text(tree, 3).bytes && lava_text(tree, 3).length == 0);
  assert(lava_analyze(tree, NULL));
  const LavaScope *scopes = tree->scopes;
  assert(lava_analyze(tree, NULL) && tree->scopes == scopes);
  lava_tree_free(tree);

  /* Each goal is what the header says, and a script is what NULL means. */
  assert(!parse("await a", NULL, &error) && !parse("return 1", NULL, &error));
  LavaOptions goal = {.goal = LAVA_GOAL_FUNCTION_BODY};
  tree = parse("return 1", &goal, NULL);
  assert(tree && tree->nodes[tree->node_count - 1].as.program.goal.kind == LAVA_GOAL_FUNCTION_BODY);
  lava_tree_free(tree);
  goal = (LavaOptions){.goal = LAVA_GOAL_FUNCTION, .body_start = 12};
  tree = parse("function () {}", &goal, NULL);
  assert(tree && tree->nodes[tree->node_count - 1].as.program.goal.body_start == 12);
  lava_tree_free(tree);
  goal = (LavaOptions){.goal = LAVA_GOAL_EXPRESSION};
  tree = parse("a, b", &goal, NULL);
  assert(tree && tree->nodes[tree->node_count - 1].as.program.goal.kind == LAVA_GOAL_EXPRESSION);
  lava_tree_free(tree);
  assert(strcmp(lava_kind_name(LAVA_KIND_COUNT), "unknown") == 0);
  assert(!lava_parse("a", (size_t)UINT32_MAX + 1, NULL, &error) && strstr(error.message, "4 GB"));

  LavaOptions jsx = {.has_jsx = true};
  tree = parse("<a-b/>", &jsx, NULL);
  assert(tree->nodes[0].kind == LAVA_KIND_JSX_NAME && lava_text(tree, 0).length == 3);
  lava_tree_free(tree);

  assert(!lava_parse(NULL, 5, NULL, &error) && error.message[0]);
  LavaOptions unknown = {.goal = 77};
  assert(!parse("a", &unknown, &error) && error.message[0]);
  char wide[700] = "let a = 1; let x";
  for (size_t i = strlen(wide); i + 2 < sizeof wide - 60; i += 2) memcpy(wide + i, "\xC3\xA9", 2);
  char twice[1500];
  snprintf(twice, sizeof twice, "%s; %s", wide, wide + 11);
  tree = parse(twice, NULL, NULL);
  assert(tree && !lava_analyze(tree, &error) && is_utf8_end(error.message));
  lava_tree_free(tree);
  /* What the code around an `eval` allows, one permission at a time. */
  const char *const allowed[] = {"await a", "yield", "new.target", "super.a", "super()"};
  LavaEvalPlace places[] = {{.has_await = true}, {.has_yield = true}, {.has_new_target = true}, {.has_super_property = true}, {.has_super_call = true}};
  for (int i = 0; i < 5; i++) {
    for (int j = 0; j < 5; j++) {
      LavaOptions inner = {.place = places[j]};
      tree = parse(allowed[i], &inner, NULL);
      /* `yield` is a name in other sloppy code. */
      assert((tree != NULL) == (i == j || i == 1));
      if (tree) assert(i != 1 || (tree->nodes[0].kind == LAVA_KIND_REFERENCE) == (j != 1));
      lava_tree_free(tree);
    }
  }
  LavaOptions strict = {.place = {.is_strict = true}};
  assert(!parse("with (a) b", &strict, NULL));
  tree = parse("a", &strict, NULL);
  assert(tree->is_strict);
  lava_tree_free(tree);
  LavaOptions field = {.place = {.refuses_arguments = true}};
  assert(!parse("arguments", &field, NULL));
  const char *const names[] = {"a", "b\xC3\xA9"};
  LavaOptions inside = {.private_names = names, .private_name_count = 2};
  assert(!parse("this.#a", NULL, NULL) && !parse("this.#c", &inside, NULL));
  tree = parse("this.#a + this.#b\xC3\xA9", &inside, NULL);
  assert(tree);

  /* Without lava_analyze there are no scopes, and wrong ids do no harm. */
  assert(lava_scope_of(tree, 0) == LAVA_NONE && lava_symbol_named(tree, 0, "a", 1) == LAVA_NONE && !lava_symbol_name(tree, 0).bytes);
  assert(lava_analyze(tree, NULL));
  assert(lava_scope_of(tree, tree->node_count) == LAVA_NONE && lava_symbol_named(tree, 9, "a", 1) == LAVA_NONE && !lava_symbol_name(tree, 0).bytes);
  assert(lava_scope_of(tree, tree->node_count - 1) == 0);
  assert(lava_children(tree, LAVA_NONE, NULL, 0) == 0 && lava_big_int(tree, LAVA_NONE, NULL, 0) == 0);
  lava_tree_free(tree);

  /* The caller of a function body gives names. */
  goal = (LavaOptions){.goal = LAVA_GOAL_FUNCTION_BODY};
  tree = parse("require('a'); let b", &goal, NULL);
  const char *const parameters[] = {"exports", "require"};
  assert(lava_analyze_body(tree, parameters, 2, NULL) && tree->symbol_count == 3 && tree->references[0].symbol != LAVA_NONE);
  assert(lava_symbol_name(tree, tree->references[0].symbol).length == 7);
  lava_tree_free(tree);
  tree = parse("let exports", &goal, NULL);
  assert(!lava_analyze_body(tree, parameters, 2, &error) && strstr(error.message, "already"));
  lava_tree_free(tree);

  /* Counts as snprintf does. */
  tree = parse("f(1, 2); 0xFFFFFFFFFFFFFFFFFFn", NULL, NULL);
  LavaId some[2] = {77, 77};
  LavaId big = tree->node_count - 3;
  char digits[4] = {'x', 'x', 'x', 'x'};
  assert(tree->nodes[big].kind == LAVA_KIND_BIG_INT && lava_big_int(tree, big, digits, 3) == 22 && memcmp(digits, "472x", 4) == 0);
  assert(tree->nodes[3].kind == LAVA_KIND_CALL && lava_children(tree, 3, some, 1) == 3 && some[0] == 0 && some[1] == 77);
  assert(lava_module_record(tree, NULL));
  assert(tree->request_count == 0 && tree->export_count == 0);
  lava_tree_free(tree);

  LavaOptions module = {.goal = LAVA_GOAL_MODULE};
  tree = parse("export let a; import.meta", &module, NULL);
  assert(tree->has_module_syntax && tree->import_expression_count == 1);
  assert(lava_module_record(tree, NULL));
  const LavaExportEntry *exports = tree->exports;
  assert(tree->export_count == 1 && exports->specifier == LAVA_NONE && lava_text(tree, exports->name).bytes[0] == 'a');
  assert(lava_module_record(tree, NULL));
  assert(tree->exports == exports && lava_analyze(tree, NULL) && tree->exports == exports);
  lava_tree_free(tree);

  tree = parse("import source a from 'b'", &module, NULL);
  assert(lava_module_record(tree, NULL));
  assert(tree->import_count == 1 && tree->imports[0].kind == LAVA_IMPORT_KIND_SOURCE && tree->requests[0].phase == LAVA_IMPORT_PHASE_SOURCE);
  lava_tree_free(tree);
  tree = parse("var a; var a", NULL, NULL);
  assert(lava_analyze(tree, NULL) && tree->redeclaration_count == 1 && tree->nodes[tree->redeclarations[0].node].start == 11);
  lava_tree_free(tree);

  const char *group = "(?<\\u0061b>c)";
  LavaPattern *pattern = lava_pattern_parse(group, strlen(group), LAVA_PATTERN_MODE_PLAIN, &error);
  assert(pattern && pattern->group_count == 1 && pattern->pieces[pattern->piece_count - 1].kind == LAVA_PIECE_DISJUNCTION);
  char small[1];
  assert(lava_group_name(group, strlen(group), 3, small, 1) == 2 && small[0] == 'a');
  for (uint32_t at = 0; at < 20; at++) assert(at == 3 || lava_group_name(group, strlen(group), at, NULL, 0) == 0);
  lava_pattern_free(pattern);
  lava_pattern_free(NULL);
  assert(!lava_pattern_parse("a(", 2, LAVA_PATTERN_MODE_SETS, &error) && error.message[0]);
  assert(!lava_pattern_parse("a", 1, 9, &error) && strstr(error.message, "mode"));
  assert(!lava_pattern_parse(NULL, 1, 0, NULL) && !lava_pattern_parse("(", 1, 0, NULL));
  pattern = lava_pattern_parse(NULL, 0, 0, NULL);
  assert(pattern && pattern->piece_count == 2);
  lava_pattern_free(pattern);
  uint32_t line, column;
  lava_locate("a\n\xC3\xA9" "b", 5, 4, &line, &column);
  assert(line == 2 && column == 2);
  puts("C uses it right");
}
