#include "lava.h"

#include <stdlib.h>
#include <string.h>

/* From abi.blood. */
extern uint32_t lava_abi_version(void);
extern uint64_t lava_abi_parse(const uint8_t *source, size_t length, uint32_t goal, uint32_t dialect, bool has_jsx,
                               uint32_t body_start, uint64_t *out, uint32_t *error, uint8_t *message, size_t room,
                               uint32_t place, const uint8_t *private_names, size_t private_names_length,
                               bool recovers);
extern uint32_t lava_abi_error(uint64_t handle, uint32_t index, uint32_t *error, uint8_t *message, size_t room);
extern uint32_t lava_abi_facts(uint64_t handle, uint64_t *out);
extern bool lava_abi_analyze(uint64_t handle, uint64_t *out, uint32_t *error, uint8_t *message, size_t room,
                             const uint8_t *parameters, size_t parameters_length);
extern uint32_t lava_abi_symbol_named(uint64_t handle, uint32_t scope, const uint8_t *name, size_t length);
extern bool lava_abi_symbol_name(uint64_t handle, uint32_t symbol, uint64_t *out);
extern uint32_t lava_abi_link(uint64_t handle, uint32_t kind, uint32_t node);
extern bool lava_abi_text(uint64_t handle, uint32_t node, uint64_t *out);
extern uint64_t lava_abi_big_int(uint64_t handle, uint32_t node, uint8_t *into, size_t room);
extern uint64_t lava_abi_children(uint64_t handle, uint32_t node, uint32_t *into, size_t room);
extern bool lava_abi_module_record(uint64_t handle, uint64_t *out);
extern void lava_abi_free(uint64_t handle);
extern uint64_t lava_abi_pattern(const uint8_t *source, size_t length, uint32_t mode, uint64_t *out, uint32_t *error,
                                 uint8_t *message, size_t room);
extern void lava_abi_pattern_free(uint64_t handle);
extern uint64_t lava_abi_group_name(const uint8_t *source, size_t length, uint32_t at, uint8_t *into, size_t room);
extern void lava_abi_locate(const uint8_t *source, size_t length, uint32_t offset, uint32_t *out);

/* A tree is the first field of this, so one pointer is both. */
typedef struct {
  LavaTree tree;
  uint64_t handle;
  bool has_record;
} Owner;

/* A place and a length, as abi.blood writes them. */
typedef struct {
  uint64_t at;
  uint64_t length;
} Array;

#define PLACE(array) ((const void *)(uintptr_t)(array).at)

uint32_t lava_version(void) { return lava_abi_version(); }

static void fail(LavaError *error, const char *message) {
  *error = (LavaError){.line = 1, .column = 1};
  strncpy(error->message, message, sizeof error->message - 1);
}

static void set_error(LavaError *error, const uint32_t found[4]) {
  error->offset = found[0];
  error->line = found[1];
  error->column = found[2];
  error->message[found[3]] = '\0';
  /* A fault of the library writes nothing. More than 65,535 trees at once is one. */
  if (!found[3]) fail(error, "lava stopped: too many trees or too little memory");
}

/* The names with a zero after each, or NULL without memory. */
static char *join(const char *const *names, size_t count, size_t *length) {
  *length = 0;
  for (size_t i = 0; i < count; i++) *length += strlen(names[i]) + 1;
  char *joined = malloc(*length + 1);
  if (!joined) return NULL;
  char *at = joined;
  for (size_t i = 0; i < count; i++) {
    size_t size = strlen(names[i]) + 1;
    memcpy(at, names[i], size);
    at += size;
  }
  return joined;
}

static uint32_t bits_of(LavaEvalPlace place) {
  return (uint32_t)place.is_strict | (uint32_t)place.has_await << 1 | (uint32_t)place.has_yield << 2 |
         (uint32_t)place.has_new_target << 3 | (uint32_t)place.has_super_property << 4 |
         (uint32_t)place.has_super_call << 5 | (uint32_t)place.refuses_arguments << 6;
}

LavaTree *lava_parse(const char *source, size_t length, const LavaOptions *options, LavaError *error) {
  LavaOptions given = options ? *options : (LavaOptions){0};
  Owner *owner = calloc(1, sizeof(Owner));
  size_t names_length;
  char *names = join(given.private_names, given.private_name_count, &names_length);
  LavaError unused;
  LavaError *place = error ? error : &unused;
  const char *fault = !owner || !names     ? "Out of memory"
                      : length > UINT32_MAX ? "The source is larger than 4 GB"
                      : !source && length   ? "There is no source"
                                            : NULL;
  /* It stays so when the library stops at a fault of its own. */
  uint32_t found[4] = {0};
  Array out[4] = {{0}};
  if (fault) {
    fail(place, fault);
  } else {
    owner->handle = lava_abi_parse((const uint8_t *)source, length, given.goal, given.dialect, given.has_jsx,
                                   given.body_start, &out[0].at, found, (uint8_t *)place->message,
                                   sizeof place->message - 1, bits_of(given.place), (uint8_t *)names, names_length,
                                   given.recovers);
    if (!owner->handle) set_error(place, found);
  }
  free(names);
  if (fault || !owner->handle) {
    free(owner);
    return NULL;
  }
  LavaTree *tree = &owner->tree;
  tree->nodes = PLACE(out[0]);
  tree->node_count = (uint32_t)out[0].length;
  tree->lists = PLACE(out[1]);
  tree->comments = PLACE(out[2]);
  tree->comment_count = (uint32_t)out[2].length;
  tree->source = PLACE(out[3]);
  tree->source_length = out[3].length;
  uint32_t facts = lava_abi_facts(owner->handle, &out[0].at);
  tree->import_expressions = PLACE(out[0]);
  tree->import_expression_count = (uint32_t)out[0].length;
  tree->has_module_syntax = facts & 1;
  tree->is_strict = facts & 2;
  tree->error_count = lava_abi_error(owner->handle, LAVA_NONE, found, NULL, 0);
  return tree;
}

static uint64_t handle_of(const LavaTree *tree) { return ((const Owner *)tree)->handle; }

bool lava_tree_error(const LavaTree *tree, uint32_t index, LavaError *error) {
  if (index >= tree->error_count) return false;
  LavaError unused;
  if (!error) error = &unused;
  uint32_t found[4] = {0};
  lava_abi_error(handle_of(tree), index, found, (uint8_t *)error->message, sizeof error->message - 1);
  set_error(error, found);
  return true;
}

void lava_tree_free(LavaTree *tree) {
  if (!tree) return;
  lava_abi_free(handle_of(tree));
  free(tree);
}

bool lava_analyze(LavaTree *tree, LavaError *error) { return lava_analyze_body(tree, NULL, 0, error); }

bool lava_analyze_body(LavaTree *tree, const char *const *parameters, size_t count, LavaError *error) {
  LavaError unused;
  LavaError *place = error ? error : &unused;
  if (tree->scopes) return true;
  size_t length;
  char *names = join(parameters, count, &length);
  if (!names) {
    fail(place, "Out of memory");
    return false;
  }
  Array out[5] = {{0}};
  uint32_t found[4] = {0};
  bool is_right = lava_abi_analyze(handle_of(tree), &out[0].at, found, (uint8_t *)place->message,
                                   sizeof place->message - 1, (uint8_t *)names, length);
  free(names);
  if (!is_right) {
    set_error(place, found);
    return false;
  }
  tree->scopes = PLACE(out[0]);
  tree->scope_count = (uint32_t)out[0].length;
  tree->symbols = PLACE(out[1]);
  tree->symbol_count = (uint32_t)out[1].length;
  tree->references = PLACE(out[2]);
  tree->reference_count = (uint32_t)out[2].length;
  tree->redeclarations = PLACE(out[3]);
  tree->redeclaration_count = (uint32_t)out[3].length;
  tree->reference_meanings = out[4].length ? PLACE(out[4]) : NULL;
  tree->error_count = lava_abi_error(handle_of(tree), LAVA_NONE, found, NULL, 0);
  return true;
}

LavaScopeId lava_scope_of(const LavaTree *tree, LavaId node) { return lava_abi_link(handle_of(tree), 0, node); }
LavaSymbolId lava_symbol_of(const LavaTree *tree, LavaId node) { return lava_abi_link(handle_of(tree), 1, node); }
LavaReferenceId lava_reference_of(const LavaTree *tree, LavaId node) { return lava_abi_link(handle_of(tree), 2, node); }

LavaSymbolId lava_symbol_named(const LavaTree *tree, LavaScopeId scope, const char *name, size_t length) {
  return lava_abi_symbol_named(handle_of(tree), scope, (const uint8_t *)name, length);
}

/* An empty text may have no place. */
static LavaText text_of(bool has_text, Array text) {
  return has_text ? (LavaText){text.length ? PLACE(text) : (const void *)"", text.length} : (LavaText){0};
}

LavaText lava_symbol_name(const LavaTree *tree, LavaSymbolId symbol) {
  Array out = {0};
  bool has_name = lava_abi_symbol_name(handle_of(tree), symbol, &out.at);
  return text_of(has_name, out);
}

bool lava_module_record(LavaTree *tree, LavaError *error) {
  /* An empty array may have no place. */
  if (((Owner *)tree)->has_record) return true;
  Array out[3] = {{0}};
  if (!lava_abi_module_record(handle_of(tree), &out[0].at)) {
    if (error) set_error(error, (uint32_t[4]){0});
    return false;
  }
  ((Owner *)tree)->has_record = true;
  tree->requests = PLACE(out[0]);
  tree->request_count = (uint32_t)out[0].length;
  tree->imports = PLACE(out[1]);
  tree->import_count = (uint32_t)out[1].length;
  tree->exports = PLACE(out[2]);
  tree->export_count = (uint32_t)out[2].length;
  return true;
}

LavaText lava_text(const LavaTree *tree, LavaId node) {
  Array out = {0};
  bool has_text = lava_abi_text(handle_of(tree), node, &out.at);
  return text_of(has_text, out);
}

size_t lava_big_int(const LavaTree *tree, LavaId node, char *into, size_t room) {
  return lava_abi_big_int(handle_of(tree), node, (uint8_t *)into, room);
}

size_t lava_children(const LavaTree *tree, LavaId node, LavaId *into, size_t room) {
  return lava_abi_children(handle_of(tree), node, into, room);
}

void lava_locate(const char *source, size_t length, uint32_t offset, uint32_t *line, uint32_t *column) {
  uint32_t place[2] = {1, 1};
  lava_abi_locate((const uint8_t *)source, length, offset, place);
  *line = place[0];
  *column = place[1];
}

/* As Owner. */
typedef struct {
  LavaPattern pattern;
  uint64_t handle;
} PatternOwner;

LavaPattern *lava_pattern_parse(const char *source, size_t length, LavaPatternMode mode, LavaError *error) {
  PatternOwner *owner = calloc(1, sizeof(PatternOwner));
  LavaError unused;
  LavaError *place = error ? error : &unused;
  const char *fault = !owner                ? "Out of memory"
                      : length >= UINT32_MAX ? "The source is larger than 4 GB"
                      : !source && length    ? "There is no source"
                                             : NULL;
  if (fault) {
    fail(place, fault);
    free(owner);
    return NULL;
  }
  Array out[3] = {{0}};
  uint32_t found[4] = {0};
  owner->handle = lava_abi_pattern((const uint8_t *)source, length, mode, &out[0].at, found, (uint8_t *)place->message,
                                   sizeof place->message - 1);
  if (!owner->handle) {
    set_error(place, found);
    free(owner);
    return NULL;
  }
  owner->pattern.pieces = PLACE(out[0]);
  owner->pattern.piece_count = (uint32_t)out[0].length;
  owner->pattern.lists = PLACE(out[1]);
  owner->pattern.group_count = (uint32_t)out[2].at;
  return &owner->pattern;
}

void lava_pattern_free(LavaPattern *pattern) {
  if (!pattern) return;
  lava_abi_pattern_free(((PatternOwner *)pattern)->handle);
  free(pattern);
}

size_t lava_group_name(const char *source, size_t length, uint32_t at, char *into, size_t room) {
  return lava_abi_group_name((const uint8_t *)source, length, at, (uint8_t *)into, room);
}

static const char *const KINDS[] = {
/* generated from src/ by generate.mjs */
    "program",
    "reference",
    "binding",
    "name",
    "private_name",
    "label",
    "this",
    "super",
    "null",
    "true",
    "false",
    "number",
    "big_int",
    "string",
    "reg_exp",
    "template",
    "template_element",
    "tagged_template",
    "array",
    "hole",
    "spread",
    "object",
    "property",
    "object_method",
    "parenthesized",
    "sequence",
    "unary",
    "update",
    "binary",
    "logical",
    "assignment",
    "conditional",
    "member",
    "index",
    "call",
    "new",
    "chain",
    "await",
    "yield",
    "import_call",
    "import_meta",
    "new_target",
    "function_declaration",
    "function_expression",
    "arrow",
    "signature",
    "function_body",
    "class_declaration",
    "class_expression",
    "method",
    "field",
    "static_block",
    "decorated",
    "decorator",
    "array_pattern",
    "object_pattern",
    "pattern_property",
    "default",
    "rest",
    "directive",
    "expression_statement",
    "block",
    "empty",
    "debugger",
    "variables",
    "declarator",
    "if",
    "for",
    "for_clauses",
    "for_in",
    "for_of",
    "for_await",
    "while",
    "do_while",
    "return",
    "throw",
    "break",
    "continue",
    "labeled",
    "with",
    "switch",
    "case",
    "try",
    "catch",
    "import",
    "module_source",
    "import_attribute",
    "import_default",
    "import_namespace",
    "import_specifier",
    "export_declaration",
    "export_default",
    "export_names",
    "export_all",
    "export_specifier",
    "jsx_element",
    "jsx_opening",
    "jsx_fragment",
    "jsx_name",
    "jsx_namespaced_name",
    "jsx_attribute",
    "jsx_text",
    "jsx_string",
    "jsx_expression",
    "jsx_spread",
    "typed",
    "as",
    "satisfies",
    "non_null",
    "instantiation",
    "type_assertion",
    "computed_key",
    "return_type",
    "type_parameters",
    "type_parameter",
    "this_parameter",
    "modified",
    "class_head",
    "implements",
    "function_overload",
    "interface",
    "interface_head",
    "type_alias",
    "enum",
    "enum_member",
    "namespace",
    "module_block",
    "import_equals",
    "external_module",
    "export_equals",
    "export_namespace",
    "keyword_type",
    "type_name",
    "qualified_name",
    "type_reference",
    "array_type",
    "indexed_type",
    "tuple_type",
    "tuple_member",
    "optional_type",
    "rest_type",
    "union_type",
    "intersection_type",
    "parenthesized_type",
    "conditional_type",
    "type_extends",
    "function_type",
    "type_operator",
    "type_query",
    "infer_type",
    "import_type",
    "type_predicate",
    "mapped_type",
    "mapped_key",
    "type_literal",
    "property_signature",
    "method_signature",
    "call_signature",
    "index_signature",
    "skipped",
/* end of the generated part */
};

static const char *const PIECES[] = {
/* pieces, generated too */
    "disjunction",
    "alternative",
    "quantifier",
    "start",
    "end",
    "word_boundary",
    "not_word_boundary",
    "look",
    "character",
    "dot",
    "class_escape",
    "property",
    "class",
    "range",
    "strings",
    "string",
    "group",
    "plain_group",
    "reference",
    "named_reference",
/* end of the pieces */
};

const char *lava_piece_kind_name(LavaPieceKind kind) { return kind < LAVA_PIECE_COUNT ? PIECES[kind] : "unknown"; }

const char *lava_kind_name(LavaKind kind) { return kind < LAVA_KIND_COUNT ? KINDS[kind] : "unknown"; }
