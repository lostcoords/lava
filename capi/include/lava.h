/* lava: a parser for JavaScript, TypeScript and JSX. C11 or C++11.
 *
 * All offsets are byte offsets in the source. All pointers in a tree belong to the tree and are valid until
 * lava_tree_free. Do not copy a LavaTree struct: the functions need the pointer that lava_parse returned. A tree may
 * move between threads, but only one thread at a time may use it. Different trees can be used in parallel. About 65,000
 * trees and patterns can exist at the same time.
 *
 * A thread that parses needs a stack of 2 MB. Secondary threads on macOS have 512 KB by default: see
 * pthread_attr_setstacksize. */
#ifndef LAVA_H
#define LAVA_H

#include <stdbool.h>
#include <stddef.h>
#include <stdint.h>
#include <string.h>

#ifdef __cplusplus
extern "C" {
#endif

/* The version of this header, with one byte for each number: 0.1.0 is 0x000100. Enum values may change between
 * versions, so compare it with lava_version(), the version of the library. */
#define LAVA_VERSION 0x000100

/* The index of a node in `nodes`. */
typedef uint32_t LavaId;
/* The index of a list in `lists`. Read it with lava_list or lava_pattern_list. */
typedef uint32_t LavaListId;
/* Indexes in `scopes`, `symbols` and `references` of a tree, and in `pieces` of a pattern. */
typedef uint32_t LavaScopeId;
typedef uint32_t LavaSymbolId;
typedef uint32_t LavaReferenceId;
typedef uint32_t LavaPieceId;
/* A bit set of the meanings that a name has or is looked up with. In TypeScript, an interface is a type, a class is a
 * value and a type, and LAVA_NAMESPACE is the meaning of `A` in the type `A.B`. In JavaScript every name is only a
 * value. */
typedef uint8_t LavaMeanings;
#define LAVA_VALUE 1
#define LAVA_TYPE 2
#define LAVA_NAMESPACE 4
/* The value of an id that is missing. */
#define LAVA_NONE UINT32_MAX

typedef uint8_t LavaGoalKind;
enum {
  LAVA_GOAL_SCRIPT = 0,
  LAVA_GOAL_MODULE = 1,
  LAVA_GOAL_FUNCTION_BODY = 2, /* such as a CommonJS file in Node */
  LAVA_GOAL_FUNCTION = 3,      /* a single function expression, as `new Function` builds it */
  LAVA_GOAL_EXPRESSION = 4,
};

/* A double split into two halves, which keeps LavaNode at 24 bytes. Read it with lava_number. */
typedef struct {
  uint32_t low;
  uint32_t high;
} LavaNumber;

/* generated from src/ by generate.mjs */
typedef uint8_t LavaToken;
enum {
  LAVA_TOKEN_END = 0,
  LAVA_TOKEN_IDENTIFIER = 1,
  LAVA_TOKEN_ESCAPED_KEYWORD = 2,
  LAVA_TOKEN_PRIVATE_NAME = 3,
  LAVA_TOKEN_NUMBER_LITERAL = 4,
  LAVA_TOKEN_BIG_INT_LITERAL = 5,
  LAVA_TOKEN_STRING_LITERAL = 6,
  LAVA_TOKEN_REG_EXP_LITERAL = 7,
  LAVA_TOKEN_TEMPLATE_LITERAL = 8,
  LAVA_TOKEN_TEMPLATE_HEAD = 9,
  LAVA_TOKEN_TEMPLATE_MIDDLE = 10,
  LAVA_TOKEN_TEMPLATE_TAIL = 11,
  LAVA_TOKEN_JSX_TEXT = 12,
  LAVA_TOKEN_LEFT_BRACE = 13,
  LAVA_TOKEN_RIGHT_BRACE = 14,
  LAVA_TOKEN_LEFT_PAREN = 15,
  LAVA_TOKEN_RIGHT_PAREN = 16,
  LAVA_TOKEN_LEFT_BRACKET = 17,
  LAVA_TOKEN_RIGHT_BRACKET = 18,
  LAVA_TOKEN_DOT = 19,
  LAVA_TOKEN_ELLIPSIS = 20,
  LAVA_TOKEN_SEMICOLON = 21,
  LAVA_TOKEN_COMMA = 22,
  LAVA_TOKEN_COLON = 23,
  LAVA_TOKEN_QUESTION = 24,
  LAVA_TOKEN_QUESTION_DOT = 25,
  LAVA_TOKEN_ARROW = 26,
  LAVA_TOKEN_AT = 27,
  LAVA_TOKEN_TILDE = 28,
  LAVA_TOKEN_LESS = 29,
  LAVA_TOKEN_GREATER = 30,
  LAVA_TOKEN_LESS_EQUAL = 31,
  LAVA_TOKEN_GREATER_EQUAL = 32,
  LAVA_TOKEN_EQUAL = 33,
  LAVA_TOKEN_NOT_EQUAL = 34,
  LAVA_TOKEN_STRICT_EQUAL = 35,
  LAVA_TOKEN_STRICT_NOT_EQUAL = 36,
  LAVA_TOKEN_PLUS = 37,
  LAVA_TOKEN_MINUS = 38,
  LAVA_TOKEN_STAR = 39,
  LAVA_TOKEN_SLASH = 40,
  LAVA_TOKEN_PERCENT = 41,
  LAVA_TOKEN_STAR_STAR = 42,
  LAVA_TOKEN_PLUS_PLUS = 43,
  LAVA_TOKEN_MINUS_MINUS = 44,
  LAVA_TOKEN_SHIFT_LEFT = 45,
  LAVA_TOKEN_SHIFT_RIGHT = 46,
  LAVA_TOKEN_SHIFT_RIGHT_UNSIGNED = 47,
  LAVA_TOKEN_AMPERSAND = 48,
  LAVA_TOKEN_BAR = 49,
  LAVA_TOKEN_CARET = 50,
  LAVA_TOKEN_BANG = 51,
  LAVA_TOKEN_AND_AND = 52,
  LAVA_TOKEN_OR_OR = 53,
  LAVA_TOKEN_COALESCE = 54,
  LAVA_TOKEN_ASSIGN = 55,
  LAVA_TOKEN_PLUS_ASSIGN = 56,
  LAVA_TOKEN_MINUS_ASSIGN = 57,
  LAVA_TOKEN_STAR_ASSIGN = 58,
  LAVA_TOKEN_SLASH_ASSIGN = 59,
  LAVA_TOKEN_PERCENT_ASSIGN = 60,
  LAVA_TOKEN_STAR_STAR_ASSIGN = 61,
  LAVA_TOKEN_SHIFT_LEFT_ASSIGN = 62,
  LAVA_TOKEN_SHIFT_RIGHT_ASSIGN = 63,
  LAVA_TOKEN_SHIFT_RIGHT_UNSIGNED_ASSIGN = 64,
  LAVA_TOKEN_AMPERSAND_ASSIGN = 65,
  LAVA_TOKEN_BAR_ASSIGN = 66,
  LAVA_TOKEN_CARET_ASSIGN = 67,
  LAVA_TOKEN_AND_AND_ASSIGN = 68,
  LAVA_TOKEN_OR_OR_ASSIGN = 69,
  LAVA_TOKEN_COALESCE_ASSIGN = 70,
  LAVA_TOKEN_ABSTRACT = 71,
  LAVA_TOKEN_ACCESSOR = 72,
  LAVA_TOKEN_ANY = 73,
  LAVA_TOKEN_ARGUMENTS = 74,
  LAVA_TOKEN_AS = 75,
  LAVA_TOKEN_ASSERT = 76,
  LAVA_TOKEN_ASSERTS = 77,
  LAVA_TOKEN_ASYNC = 78,
  LAVA_TOKEN_AWAIT = 79,
  LAVA_TOKEN_BIGINT = 80,
  LAVA_TOKEN_BOOLEAN = 81,
  LAVA_TOKEN_BREAK = 82,
  LAVA_TOKEN_CASE = 83,
  LAVA_TOKEN_CATCH = 84,
  LAVA_TOKEN_CLASS = 85,
  LAVA_TOKEN_CONST = 86,
  LAVA_TOKEN_CONSTRUCTOR = 87,
  LAVA_TOKEN_CONTINUE = 88,
  LAVA_TOKEN_DEBUGGER = 89,
  LAVA_TOKEN_DECLARE = 90,
  LAVA_TOKEN_DEFAULT = 91,
  LAVA_TOKEN_DEFER = 92,
  LAVA_TOKEN_DELETE = 93,
  LAVA_TOKEN_DO = 94,
  LAVA_TOKEN_ELSE = 95,
  LAVA_TOKEN_ENUM = 96,
  LAVA_TOKEN_EVAL = 97,
  LAVA_TOKEN_EXPORT = 98,
  LAVA_TOKEN_EXTENDS = 99,
  LAVA_TOKEN_FALSE = 100,
  LAVA_TOKEN_FINALLY = 101,
  LAVA_TOKEN_FOR = 102,
  LAVA_TOKEN_FROM = 103,
  LAVA_TOKEN_FUNCTION = 104,
  LAVA_TOKEN_GET = 105,
  LAVA_TOKEN_GLOBAL = 106,
  LAVA_TOKEN_IF = 107,
  LAVA_TOKEN_IMPLEMENTS = 108,
  LAVA_TOKEN_IMPORT = 109,
  LAVA_TOKEN_IN = 110,
  LAVA_TOKEN_INFER = 111,
  LAVA_TOKEN_INSTANCEOF = 112,
  LAVA_TOKEN_INTERFACE = 113,
  LAVA_TOKEN_INTRINSIC = 114,
  LAVA_TOKEN_IS = 115,
  LAVA_TOKEN_KEYOF = 116,
  LAVA_TOKEN_LET = 117,
  LAVA_TOKEN_MODULE = 118,
  LAVA_TOKEN_NAMESPACE = 119,
  LAVA_TOKEN_NEVER = 120,
  LAVA_TOKEN_NEW = 121,
  LAVA_TOKEN_NULL = 122,
  LAVA_TOKEN_NUMBER = 123,
  LAVA_TOKEN_OBJECT = 124,
  LAVA_TOKEN_OF = 125,
  LAVA_TOKEN_OUT = 126,
  LAVA_TOKEN_OVERRIDE = 127,
  LAVA_TOKEN_PACKAGE = 128,
  LAVA_TOKEN_PRIVATE = 129,
  LAVA_TOKEN_PROTECTED = 130,
  LAVA_TOKEN_PUBLIC = 131,
  LAVA_TOKEN_READONLY = 132,
  LAVA_TOKEN_REQUIRE = 133,
  LAVA_TOKEN_RETURN = 134,
  LAVA_TOKEN_SATISFIES = 135,
  LAVA_TOKEN_SET = 136,
  LAVA_TOKEN_STATIC = 137,
  LAVA_TOKEN_STRING = 138,
  LAVA_TOKEN_SUPER = 139,
  LAVA_TOKEN_SWITCH = 140,
  LAVA_TOKEN_SYMBOL = 141,
  LAVA_TOKEN_THIS = 142,
  LAVA_TOKEN_THROW = 143,
  LAVA_TOKEN_TRUE = 144,
  LAVA_TOKEN_TRY = 145,
  LAVA_TOKEN_TYPE = 146,
  LAVA_TOKEN_TYPEOF = 147,
  LAVA_TOKEN_UNDEFINED = 148,
  LAVA_TOKEN_UNIQUE = 149,
  LAVA_TOKEN_UNKNOWN = 150,
  LAVA_TOKEN_USING = 151,
  LAVA_TOKEN_VAR = 152,
  LAVA_TOKEN_VOID = 153,
  LAVA_TOKEN_WHILE = 154,
  LAVA_TOKEN_WITH = 155,
  LAVA_TOKEN_YIELD = 156,
};

typedef uint8_t LavaDialect;
enum {
  LAVA_DIALECT_JAVASCRIPT = 0,
  LAVA_DIALECT_TYPESCRIPT = 1,
  LAVA_DIALECT_DECLARATIONS = 2,
};

typedef uint8_t LavaFunctionKind;
enum {
  LAVA_FUNCTION_KIND_NORMAL = 0,
  LAVA_FUNCTION_KIND_ASYNC = 1,
  LAVA_FUNCTION_KIND_GENERATOR = 2,
  LAVA_FUNCTION_KIND_ASYNC_GENERATOR = 3,
};

typedef uint8_t LavaMethodKind;
enum {
  LAVA_METHOD_KIND_CONSTRUCTOR = 0,
  LAVA_METHOD_KIND_METHOD = 1,
  LAVA_METHOD_KIND_GET = 2,
  LAVA_METHOD_KIND_SET = 3,
};

typedef uint8_t LavaVariableKind;
enum {
  LAVA_VARIABLE_KIND_VAR = 0,
  LAVA_VARIABLE_KIND_LET = 1,
  LAVA_VARIABLE_KIND_CONST = 2,
  LAVA_VARIABLE_KIND_USING = 3,
  LAVA_VARIABLE_KIND_AWAIT_USING = 4,
};

typedef uint8_t LavaImportPhase;
enum {
  LAVA_IMPORT_PHASE_EVALUATION = 0,
  LAVA_IMPORT_PHASE_SOURCE = 1,
  LAVA_IMPORT_PHASE_DEFER = 2,
};

typedef uint8_t LavaAccessibility;
enum {
  LAVA_ACCESSIBILITY_NONE = 0,
  LAVA_ACCESSIBILITY_PUBLIC = 1,
  LAVA_ACCESSIBILITY_PROTECTED = 2,
  LAVA_ACCESSIBILITY_PRIVATE = 3,
};

typedef uint8_t LavaAccess;
enum {
  LAVA_ACCESS_READ = 0,
  LAVA_ACCESS_WRITE = 1,
  LAVA_ACCESS_READ_WRITE = 2,
};

typedef uint8_t LavaMark;
enum {
  LAVA_MARK_NONE = 0,
  LAVA_MARK_OPTIONAL = 1,
  LAVA_MARK_DEFINITE = 2,
};

typedef uint8_t LavaMappedMark;
enum {
  LAVA_MAPPED_MARK_NONE = 0,
  LAVA_MAPPED_MARK_PLAIN = 1,
  LAVA_MAPPED_MARK_PLUS = 2,
  LAVA_MAPPED_MARK_MINUS = 3,
};

typedef uint8_t LavaNamespaceKind;
enum {
  LAVA_NAMESPACE_KIND_NAMESPACE = 0,
  LAVA_NAMESPACE_KIND_MODULE = 1,
  LAVA_NAMESPACE_KIND_GLOBAL = 2,
};

typedef uint8_t LavaCommentKind;
enum {
  LAVA_COMMENT_KIND_LINE = 0,
  LAVA_COMMENT_KIND_BLOCK = 1,
  LAVA_COMMENT_KIND_HASHBANG = 2,
  LAVA_COMMENT_KIND_HTML_OPEN = 3,
  LAVA_COMMENT_KIND_HTML_CLOSE = 4,
};

typedef uint8_t LavaCommentContent;
enum {
  LAVA_COMMENT_CONTENT_PROSE = 0,
  LAVA_COMMENT_CONTENT_LICENSE = 1,
  LAVA_COMMENT_CONTENT_JSDOC = 2,
  LAVA_COMMENT_CONTENT_JSDOC_LICENSE = 3,
  LAVA_COMMENT_CONTENT_PURE = 4,
  LAVA_COMMENT_CONTENT_NO_SIDE_EFFECTS = 5,
  LAVA_COMMENT_CONTENT_PROPERTY_KEY = 6,
  LAVA_COMMENT_CONTENT_WEBPACK = 7,
  LAVA_COMMENT_CONTENT_TURBOPACK = 8,
  LAVA_COMMENT_CONTENT_VITE = 9,
  LAVA_COMMENT_CONTENT_COVERAGE = 10,
  LAVA_COMMENT_CONTENT_COVERAGE_FILE = 11,
};

typedef uint8_t LavaScopeKind;
enum {
  LAVA_SCOPE_KIND_PROGRAM = 0,
  LAVA_SCOPE_KIND_FUNCTION = 1,
  LAVA_SCOPE_KIND_ARROW = 2,
  LAVA_SCOPE_KIND_FUNCTION_BODY = 3,
  LAVA_SCOPE_KIND_CLASS = 4,
  LAVA_SCOPE_KIND_FIELD = 5,
  LAVA_SCOPE_KIND_STATIC_BLOCK = 6,
  LAVA_SCOPE_KIND_BLOCK = 7,
  LAVA_SCOPE_KIND_CATCH = 8,
  LAVA_SCOPE_KIND_NAMESPACE = 9,
  LAVA_SCOPE_KIND_ENUM = 10,
  LAVA_SCOPE_KIND_INTERFACE = 11,
  LAVA_SCOPE_KIND_TYPE_ALIAS = 12,
  LAVA_SCOPE_KIND_SIGNATURE = 13,
  LAVA_SCOPE_KIND_CONDITIONAL = 14,
  LAVA_SCOPE_KIND_MAPPED = 15,
};

typedef uint8_t LavaSymbolKind;
enum {
  LAVA_SYMBOL_KIND_VAR = 0,
  LAVA_SYMBOL_KIND_LET = 1,
  LAVA_SYMBOL_KIND_CONST = 2,
  LAVA_SYMBOL_KIND_CLASS = 3,
  LAVA_SYMBOL_KIND_FUNCTION = 4,
  LAVA_SYMBOL_KIND_PARAMETER = 5,
  LAVA_SYMBOL_KIND_CATCH_PARAMETER = 6,
  LAVA_SYMBOL_KIND_IMPORT = 7,
  LAVA_SYMBOL_KIND_FUNCTION_NAME = 8,
  LAVA_SYMBOL_KIND_CLASS_NAME = 9,
  LAVA_SYMBOL_KIND_ENUM = 10,
  LAVA_SYMBOL_KIND_ENUM_MEMBER = 11,
  LAVA_SYMBOL_KIND_NAMESPACE = 12,
  LAVA_SYMBOL_KIND_INTERFACE = 13,
  LAVA_SYMBOL_KIND_TYPE_ALIAS = 14,
  LAVA_SYMBOL_KIND_TYPE_PARAMETER = 15,
};

typedef uint8_t LavaImportKind;
enum {
  LAVA_IMPORT_KIND_DEFAULT = 0,
  LAVA_IMPORT_KIND_NAMESPACE = 1,
  LAVA_IMPORT_KIND_SOURCE = 2,
  LAVA_IMPORT_KIND_NAME = 3,
};

typedef uint8_t LavaExportKind;
enum {
  LAVA_EXPORT_KIND_DEFAULT = 0,
  LAVA_EXPORT_KIND_STAR = 1,
  LAVA_EXPORT_KIND_NAME = 2,
};

typedef uint8_t LavaPatternMode;
enum {
  LAVA_PATTERN_MODE_PLAIN = 0,
  LAVA_PATTERN_MODE_UNICODE = 1,
  LAVA_PATTERN_MODE_SETS = 2,
};

typedef uint8_t LavaLookKind;
enum {
  LAVA_LOOK_KIND_AHEAD = 0,
  LAVA_LOOK_KIND_NOT_AHEAD = 1,
  LAVA_LOOK_KIND_BEHIND = 2,
  LAVA_LOOK_KIND_NOT_BEHIND = 3,
};

typedef uint8_t LavaClassKind;
enum {
  LAVA_CLASS_KIND_DIGIT = 0,
  LAVA_CLASS_KIND_NOT_DIGIT = 1,
  LAVA_CLASS_KIND_SPACE = 2,
  LAVA_CLASS_KIND_NOT_SPACE = 3,
  LAVA_CLASS_KIND_WORD = 4,
  LAVA_CLASS_KIND_NOT_WORD = 5,
};

typedef uint8_t LavaSetOperation;
enum {
  LAVA_SET_OPERATION_UNION = 0,
  LAVA_SET_OPERATION_INTERSECTION = 1,
  LAVA_SET_OPERATION_SUBTRACTION = 2,
};

typedef uint8_t LavaKind;
enum {
  LAVA_KIND_PROGRAM = 0,
  LAVA_KIND_REFERENCE = 1,
  LAVA_KIND_BINDING = 2,
  LAVA_KIND_NAME = 3,
  LAVA_KIND_PRIVATE_NAME = 4,
  LAVA_KIND_LABEL = 5,
  LAVA_KIND_THIS = 6,
  LAVA_KIND_SUPER = 7,
  LAVA_KIND_NULL = 8,
  LAVA_KIND_TRUE = 9,
  LAVA_KIND_FALSE = 10,
  LAVA_KIND_NUMBER = 11,
  LAVA_KIND_BIG_INT = 12,
  LAVA_KIND_STRING = 13,
  LAVA_KIND_REG_EXP = 14,
  LAVA_KIND_TEMPLATE = 15,
  LAVA_KIND_TEMPLATE_ELEMENT = 16,
  LAVA_KIND_TAGGED_TEMPLATE = 17,
  LAVA_KIND_ARRAY = 18,
  LAVA_KIND_HOLE = 19,
  LAVA_KIND_SPREAD = 20,
  LAVA_KIND_OBJECT = 21,
  LAVA_KIND_PROPERTY = 22,
  LAVA_KIND_OBJECT_METHOD = 23,
  LAVA_KIND_PARENTHESIZED = 24,
  LAVA_KIND_SEQUENCE = 25,
  LAVA_KIND_UNARY = 26,
  LAVA_KIND_UPDATE = 27,
  LAVA_KIND_BINARY = 28,
  LAVA_KIND_LOGICAL = 29,
  LAVA_KIND_ASSIGNMENT = 30,
  LAVA_KIND_CONDITIONAL = 31,
  LAVA_KIND_MEMBER = 32,
  LAVA_KIND_INDEX = 33,
  LAVA_KIND_CALL = 34,
  LAVA_KIND_NEW = 35,
  LAVA_KIND_CHAIN = 36,
  LAVA_KIND_AWAIT = 37,
  LAVA_KIND_YIELD = 38,
  LAVA_KIND_IMPORT_CALL = 39,
  LAVA_KIND_IMPORT_META = 40,
  LAVA_KIND_NEW_TARGET = 41,
  LAVA_KIND_FUNCTION_DECLARATION = 42,
  LAVA_KIND_FUNCTION_EXPRESSION = 43,
  LAVA_KIND_ARROW = 44,
  LAVA_KIND_SIGNATURE = 45,
  LAVA_KIND_FUNCTION_BODY = 46,
  LAVA_KIND_CLASS_DECLARATION = 47,
  LAVA_KIND_CLASS_EXPRESSION = 48,
  LAVA_KIND_METHOD = 49,
  LAVA_KIND_FIELD = 50,
  LAVA_KIND_STATIC_BLOCK = 51,
  LAVA_KIND_DECORATED = 52,
  LAVA_KIND_DECORATOR = 53,
  LAVA_KIND_ARRAY_PATTERN = 54,
  LAVA_KIND_OBJECT_PATTERN = 55,
  LAVA_KIND_PATTERN_PROPERTY = 56,
  LAVA_KIND_DEFAULT = 57,
  LAVA_KIND_REST = 58,
  LAVA_KIND_DIRECTIVE = 59,
  LAVA_KIND_EXPRESSION_STATEMENT = 60,
  LAVA_KIND_BLOCK = 61,
  LAVA_KIND_EMPTY = 62,
  LAVA_KIND_DEBUGGER = 63,
  LAVA_KIND_VARIABLES = 64,
  LAVA_KIND_DECLARATOR = 65,
  LAVA_KIND_IF = 66,
  LAVA_KIND_FOR = 67,
  LAVA_KIND_FOR_CLAUSES = 68,
  LAVA_KIND_FOR_IN = 69,
  LAVA_KIND_FOR_OF = 70,
  LAVA_KIND_FOR_AWAIT = 71,
  LAVA_KIND_WHILE = 72,
  LAVA_KIND_DO_WHILE = 73,
  LAVA_KIND_RETURN = 74,
  LAVA_KIND_THROW = 75,
  LAVA_KIND_BREAK = 76,
  LAVA_KIND_CONTINUE = 77,
  LAVA_KIND_LABELED = 78,
  LAVA_KIND_WITH = 79,
  LAVA_KIND_SWITCH = 80,
  LAVA_KIND_CASE = 81,
  LAVA_KIND_TRY = 82,
  LAVA_KIND_CATCH = 83,
  LAVA_KIND_IMPORT = 84,
  LAVA_KIND_MODULE_SOURCE = 85,
  LAVA_KIND_IMPORT_ATTRIBUTE = 86,
  LAVA_KIND_IMPORT_DEFAULT = 87,
  LAVA_KIND_IMPORT_NAMESPACE = 88,
  LAVA_KIND_IMPORT_SPECIFIER = 89,
  LAVA_KIND_EXPORT_DECLARATION = 90,
  LAVA_KIND_EXPORT_DEFAULT = 91,
  LAVA_KIND_EXPORT_NAMES = 92,
  LAVA_KIND_EXPORT_ALL = 93,
  LAVA_KIND_EXPORT_SPECIFIER = 94,
  LAVA_KIND_JSX_ELEMENT = 95,
  LAVA_KIND_JSX_OPENING = 96,
  LAVA_KIND_JSX_FRAGMENT = 97,
  LAVA_KIND_JSX_NAME = 98,
  LAVA_KIND_JSX_NAMESPACED_NAME = 99,
  LAVA_KIND_JSX_ATTRIBUTE = 100,
  LAVA_KIND_JSX_TEXT = 101,
  LAVA_KIND_JSX_STRING = 102,
  LAVA_KIND_JSX_EXPRESSION = 103,
  LAVA_KIND_JSX_SPREAD = 104,
  LAVA_KIND_TYPED = 105,
  LAVA_KIND_AS = 106,
  LAVA_KIND_SATISFIES = 107,
  LAVA_KIND_NON_NULL = 108,
  LAVA_KIND_INSTANTIATION = 109,
  LAVA_KIND_TYPE_ASSERTION = 110,
  LAVA_KIND_COMPUTED_KEY = 111,
  LAVA_KIND_RETURN_TYPE = 112,
  LAVA_KIND_TYPE_PARAMETERS = 113,
  LAVA_KIND_TYPE_PARAMETER = 114,
  LAVA_KIND_THIS_PARAMETER = 115,
  LAVA_KIND_MODIFIED = 116,
  LAVA_KIND_CLASS_HEAD = 117,
  LAVA_KIND_IMPLEMENTS = 118,
  LAVA_KIND_FUNCTION_OVERLOAD = 119,
  LAVA_KIND_INTERFACE = 120,
  LAVA_KIND_INTERFACE_HEAD = 121,
  LAVA_KIND_TYPE_ALIAS = 122,
  LAVA_KIND_ENUM = 123,
  LAVA_KIND_ENUM_MEMBER = 124,
  LAVA_KIND_NAMESPACE = 125,
  LAVA_KIND_MODULE_BLOCK = 126,
  LAVA_KIND_IMPORT_EQUALS = 127,
  LAVA_KIND_EXTERNAL_MODULE = 128,
  LAVA_KIND_EXPORT_EQUALS = 129,
  LAVA_KIND_EXPORT_NAMESPACE = 130,
  LAVA_KIND_KEYWORD_TYPE = 131,
  LAVA_KIND_TYPE_NAME = 132,
  LAVA_KIND_QUALIFIED_NAME = 133,
  LAVA_KIND_TYPE_REFERENCE = 134,
  LAVA_KIND_ARRAY_TYPE = 135,
  LAVA_KIND_INDEXED_TYPE = 136,
  LAVA_KIND_TUPLE_TYPE = 137,
  LAVA_KIND_TUPLE_MEMBER = 138,
  LAVA_KIND_OPTIONAL_TYPE = 139,
  LAVA_KIND_REST_TYPE = 140,
  LAVA_KIND_UNION_TYPE = 141,
  LAVA_KIND_INTERSECTION_TYPE = 142,
  LAVA_KIND_PARENTHESIZED_TYPE = 143,
  LAVA_KIND_CONDITIONAL_TYPE = 144,
  LAVA_KIND_TYPE_EXTENDS = 145,
  LAVA_KIND_FUNCTION_TYPE = 146,
  LAVA_KIND_TYPE_OPERATOR = 147,
  LAVA_KIND_TYPE_QUERY = 148,
  LAVA_KIND_INFER_TYPE = 149,
  LAVA_KIND_IMPORT_TYPE = 150,
  LAVA_KIND_TYPE_PREDICATE = 151,
  LAVA_KIND_MAPPED_TYPE = 152,
  LAVA_KIND_MAPPED_KEY = 153,
  LAVA_KIND_TYPE_LITERAL = 154,
  LAVA_KIND_PROPERTY_SIGNATURE = 155,
  LAVA_KIND_METHOD_SIGNATURE = 156,
  LAVA_KIND_CALL_SIGNATURE = 157,
  LAVA_KIND_INDEX_SIGNATURE = 158,
  LAVA_KIND_SKIPPED = 159,
  LAVA_KIND_COUNT = 160,
};

typedef struct {
  LavaAccessibility accessibility;
  bool is_readonly;
  bool is_override;
  bool is_abstract;
  bool is_declare;
  bool is_in;
  bool is_out;
  bool is_const;
} LavaTypeModifiers;

typedef struct {
  LavaGoalKind kind;
  uint32_t body_start; /* only for LAVA_GOAL_FUNCTION */
} LavaGoal;

/* An AST node, of 24 bytes. `kind` selects the member of `as`. A kind without fields has no member. */
typedef struct {
  uint32_t start;
  uint32_t end;
  LavaKind kind;
  union {
    struct { LavaListId body; LavaGoal goal; } program;
    struct { bool has_escape; bool is_eval_or_arguments; LavaAccess access; } reference;
    struct { bool has_escape; } binding;
    struct { bool has_escape; } name;
    struct { bool has_escape; } private_name;
    struct { bool has_escape; } label;
    struct { LavaNumber value; } number;
    struct { bool has_escape; } string;
    struct { uint32_t flags_start; } reg_exp;
    struct { LavaListId parts; } template_;
    struct { bool has_escape; bool has_bad_escape; } template_element;
    struct { LavaId tag; LavaId template_; } tagged_template;
    struct { LavaListId elements; } array;
    struct { LavaId argument; } spread;
    struct { LavaListId properties; } object;
    struct { LavaId key; LavaId value; bool is_computed; bool is_shorthand; } property;
    struct { LavaId key; LavaId function; LavaMethodKind kind; bool is_computed; } object_method;
    struct { LavaId expression; } parenthesized;
    struct { LavaListId expressions; } sequence;
    struct { LavaId argument; LavaToken operator_; } unary;
    struct { LavaId argument; LavaToken operator_; bool is_prefix; } update;
    struct { LavaId left; LavaId right; LavaToken operator_; } binary;
    struct { LavaId left; LavaId right; LavaToken operator_; } logical;
    struct { LavaId target; LavaId value; LavaToken operator_; } assignment;
    struct { LavaId condition; LavaId consequent; LavaId alternate; } conditional;
    struct { LavaId object; LavaId property; bool is_optional; } member;
    struct { LavaId object; LavaId index; bool is_optional; } index;
    struct { LavaId callee; LavaListId arguments; bool is_optional; } call;
    struct { LavaId callee; LavaListId arguments; } new_;
    struct { LavaId expression; } chain;
    struct { LavaId argument; } await_;
    struct { LavaId argument; /* or LAVA_NONE */ bool is_delegate; } yield_;
    struct { LavaId source; LavaId options; /* or LAVA_NONE */ LavaImportPhase phase; } import_call;
    struct { LavaId name; /* or LAVA_NONE */ LavaId signature; LavaId body; } function_declaration;
    struct { LavaId name; /* or LAVA_NONE */ LavaId signature; LavaId body; } function_expression;
    struct { LavaId signature; LavaId body; } arrow;
    struct { LavaListId parameters; LavaId returns; /* or LAVA_NONE */ LavaFunctionKind kind; } signature;
    struct { LavaListId body; bool is_strict; } function_body;
    struct { LavaId name; /* or LAVA_NONE */ LavaId parent; /* or LAVA_NONE */ LavaListId members; } class_declaration;
    struct { LavaId name; /* or LAVA_NONE */ LavaId parent; /* or LAVA_NONE */ LavaListId members; } class_expression;
    struct { LavaId key; LavaId function; LavaMethodKind kind; bool is_computed; bool is_static; } method;
    struct { LavaId key; LavaId value; /* or LAVA_NONE */ bool is_computed; bool is_static; bool is_accessor; } field;
    struct { LavaListId body; } static_block;
    struct { LavaListId decorators; LavaId item; } decorated;
    struct { LavaId expression; } decorator;
    struct { LavaListId elements; } array_pattern;
    struct { LavaListId properties; } object_pattern;
    struct { LavaId key; LavaId value; bool is_computed; bool is_shorthand; } pattern_property;
    struct { LavaId target; LavaId value; } default_;
    struct { LavaId target; } rest;
    struct { LavaId expression; } directive;
    struct { LavaId expression; } expression_statement;
    struct { LavaListId body; bool has_lexical_declaration; } block;
    struct { LavaListId declarators; LavaVariableKind kind; } variables;
    struct { LavaId target; LavaId value; /* or LAVA_NONE */ } declarator;
    struct { LavaId condition; LavaId consequent; LavaId alternate; /* or LAVA_NONE */ } if_;
    struct { LavaId clauses; LavaId body; bool has_lexical_declaration; } for_;
    struct { LavaId init; /* or LAVA_NONE */ LavaId condition; /* or LAVA_NONE */ LavaId update; /* or LAVA_NONE */ } for_clauses;
    struct { LavaId target; LavaId object; LavaId body; } for_in;
    struct { LavaId target; LavaId iterable; LavaId body; } for_of;
    struct { LavaId target; LavaId iterable; LavaId body; } for_await;
    struct { LavaId condition; LavaId body; } while_;
    struct { LavaId body; LavaId condition; } do_while;
    struct { LavaId argument; /* or LAVA_NONE */ } return_;
    struct { LavaId argument; } throw_;
    struct { LavaId label; /* or LAVA_NONE */ } break_;
    struct { LavaId label; /* or LAVA_NONE */ } continue_;
    struct { LavaId label; LavaId body; bool is_used; } labeled;
    struct { LavaId object; LavaId body; } with_;
    struct { LavaId value; LavaListId cases; bool has_lexical_declaration; } switch_;
    struct { LavaId condition; /* or LAVA_NONE */ LavaListId body; } case_;
    struct { LavaId block; LavaId handler; /* or LAVA_NONE */ LavaId finalizer; /* or LAVA_NONE */ } try_;
    struct { LavaId parameter; /* or LAVA_NONE */ LavaId body; } catch_;
    struct { LavaListId specifiers; LavaId source; LavaImportPhase phase; bool is_type; } import_;
    struct { LavaId value; LavaListId attributes; } module_source;
    struct { LavaId key; LavaId value; } import_attribute;
    struct { LavaId local; } import_default;
    struct { LavaId local; } import_namespace;
    struct { LavaId imported; LavaId local; bool is_type; } import_specifier;
    struct { LavaId declaration; } export_declaration;
    struct { LavaId value; } export_default;
    struct { LavaListId specifiers; LavaId source; /* or LAVA_NONE */ bool is_type; } export_names;
    struct { LavaId name; /* or LAVA_NONE */ LavaId source; bool is_type; } export_all;
    struct { LavaId local; LavaId exported; bool is_type; } export_specifier;
    struct { LavaId opening; LavaListId children; LavaId closing; /* or LAVA_NONE */ } jsx_element;
    struct { LavaId name; LavaListId attributes; bool is_self_closing; } jsx_opening;
    struct { LavaListId children; } jsx_fragment;
    struct { LavaId prefix; LavaId name; } jsx_namespaced_name;
    struct { LavaId name; LavaId value; /* or LAVA_NONE */ } jsx_attribute;
    struct { bool has_entity; } jsx_text;
    struct { bool has_entity; } jsx_string;
    struct { LavaId expression; /* or LAVA_NONE */ } jsx_expression;
    struct { LavaId argument; } jsx_spread;
    struct { LavaId target; LavaId annotation; /* or LAVA_NONE */ LavaMark mark; } typed;
    struct { LavaId expression; LavaId type; } as;
    struct { LavaId expression; LavaId type; } satisfies;
    struct { LavaId expression; } non_null;
    struct { LavaId expression; LavaListId arguments; uint32_t types_start; } instantiation;
    struct { LavaId type; LavaId expression; } type_assertion;
    struct { LavaId expression; } computed_key;
    struct { LavaId type; } return_type;
    struct { LavaListId parameters; } type_parameters;
    struct { LavaId name; LavaId constraint; /* or LAVA_NONE */ LavaId default_; /* or LAVA_NONE */ } type_parameter;
    struct { LavaId annotation; /* or LAVA_NONE */ } this_parameter;
    struct { LavaId item; LavaTypeModifiers modifiers; } modified;
    struct { LavaId parameters; /* or LAVA_NONE */ LavaId parent; /* or LAVA_NONE */ LavaId implements; /* or LAVA_NONE */ } class_head;
    struct { LavaListId types; } implements;
    struct { LavaId name; /* or LAVA_NONE */ LavaId signature; } function_overload;
    struct { LavaId name; LavaId head; /* or LAVA_NONE */ LavaListId members; } interface_;
    struct { LavaId parameters; /* or LAVA_NONE */ LavaListId parents; } interface_head;
    struct { LavaId name; LavaId parameters; /* or LAVA_NONE */ LavaId type; } type_alias;
    struct { LavaId name; LavaListId members; bool is_const; } enum_;
    struct { LavaId name; LavaId value; /* or LAVA_NONE */ } enum_member;
    struct { LavaId name; LavaId body; /* or LAVA_NONE */ LavaNamespaceKind kind; } namespace_;
    struct { LavaListId body; } module_block;
    struct { LavaId local; LavaId target; bool is_type; } import_equals;
    struct { LavaId source; } external_module;
    struct { LavaId value; } export_equals;
    struct { LavaId name; } export_namespace;
    struct { LavaToken keyword; } keyword_type;
    struct { bool has_escape; } type_name;
    struct { LavaId left; LavaId right; } qualified_name;
    struct { LavaId name; LavaListId arguments; } type_reference;
    struct { LavaId element; } array_type;
    struct { LavaId object; LavaId index; } indexed_type;
    struct { LavaListId elements; } tuple_type;
    struct { LavaId name; LavaId type; bool is_optional; } tuple_member;
    struct { LavaId type; } optional_type;
    struct { LavaId type; } rest_type;
    struct { LavaListId types; } union_type;
    struct { LavaListId types; } intersection_type;
    struct { LavaId type; } parenthesized_type;
    struct { LavaId condition; LavaId consequent; LavaId alternate; } conditional_type;
    struct { LavaId type; LavaId parent; } type_extends;
    struct { LavaId signature; bool is_constructor; bool is_abstract; } function_type;
    struct { LavaId type; LavaToken operator_; } type_operator;
    struct { LavaId name; LavaListId arguments; } type_query;
    struct { LavaId parameter; } infer_type;
    struct { LavaId source; LavaListId attributes; } import_type;
    struct { LavaId parameter; LavaId type; /* or LAVA_NONE */ bool is_asserts; } type_predicate;
    struct { LavaId key; LavaId type; /* or LAVA_NONE */ LavaMappedMark readonly; LavaMappedMark optional; } mapped_type;
    struct { LavaId name; LavaId constraint; LavaId renamed; /* or LAVA_NONE */ } mapped_key;
    struct { LavaListId members; } type_literal;
    struct { LavaId key; LavaId type; /* or LAVA_NONE */ bool is_computed; bool is_optional; bool is_readonly; } property_signature;
    struct { LavaId key; LavaId signature; LavaMethodKind kind; bool is_computed; bool is_optional; bool is_static; } method_signature;
    struct { LavaId signature; bool is_constructor; } call_signature;
    struct { LavaId parameter; LavaId type; bool is_readonly; bool is_static; } index_signature;
  } as;
} LavaNode;

typedef struct {
  LavaId node;
  LavaScopeId parent; /* or LAVA_NONE */
  uint32_t first_symbol;
  uint32_t symbol_count;
  uint32_t first_reference;
  uint32_t end_reference;
  LavaScopeKind kind;
  bool is_strict;
  bool has_direct_eval;
} LavaScope;

typedef struct {
  LavaId declaration; /* or LAVA_NONE */
  LavaScopeId scope;
  LavaSymbolId hoisted; /* or LAVA_NONE */
  LavaReferenceId first_reference; /* or LAVA_NONE */
  uint32_t reserved0;
  LavaSymbolKind kind;
  LavaMeanings meanings;
  bool reserved1;
} LavaSymbol;

typedef struct {
  LavaId node;
  LavaScopeId scope;
  LavaSymbolId symbol; /* or LAVA_NONE */
  LavaReferenceId next; /* or LAVA_NONE */
  uint32_t reserved0;
} LavaReference;

typedef struct {
  LavaSymbolId symbol;
  LavaId node;
} LavaRedeclaration;

typedef struct {
  bool is_strict;
  bool has_await;
  bool has_yield;
  bool has_new_target;
  bool has_super_property;
  bool has_super_call;
  bool refuses_arguments;
} LavaEvalPlace;

/* An `import ... from`, `import "a"` or `export ... from` statement. `specifier` is the string node. */
typedef struct {
  LavaId statement;
  LavaId specifier;
  LavaImportPhase phase;
  bool is_type;
} LavaModuleRequest;

/* A local name that an `import` binds. `name` is only set for LAVA_IMPORT_KIND_NAME. */
typedef struct {
  LavaId statement;
  LavaId specifier;
  LavaId name; /* or LAVA_NONE */
  LavaId local;
  LavaImportKind kind;
  bool is_type;
} LavaImportEntry;

/* An exported name, or an `export *`. For a variable of this module, `specifier` is LAVA_NONE and `source_name` is the
 * variable, or LAVA_NONE for the value of an `export default`. For a re-export, `source_kind` and `source_name`
 * describe the export of the other module. */
typedef struct {
  LavaId statement;
  LavaId name; /* or LAVA_NONE */
  LavaId specifier; /* or LAVA_NONE */
  LavaId source_name; /* or LAVA_NONE */
  LavaExportKind kind;
  LavaImportKind source_kind;
  bool is_type;
} LavaExportEntry;

typedef uint8_t LavaPieceKind;
enum {
  LAVA_PIECE_DISJUNCTION = 0,
  LAVA_PIECE_ALTERNATIVE = 1,
  LAVA_PIECE_QUANTIFIER = 2,
  LAVA_PIECE_START = 3,
  LAVA_PIECE_END = 4,
  LAVA_PIECE_WORD_BOUNDARY = 5,
  LAVA_PIECE_NOT_WORD_BOUNDARY = 6,
  LAVA_PIECE_LOOK = 7,
  LAVA_PIECE_CHARACTER = 8,
  LAVA_PIECE_DOT = 9,
  LAVA_PIECE_CLASS_ESCAPE = 10,
  LAVA_PIECE_PROPERTY = 11,
  LAVA_PIECE_CLASS = 12,
  LAVA_PIECE_RANGE = 13,
  LAVA_PIECE_STRINGS = 14,
  LAVA_PIECE_STRING = 15,
  LAVA_PIECE_GROUP = 16,
  LAVA_PIECE_PLAIN_GROUP = 17,
  LAVA_PIECE_REFERENCE = 18,
  LAVA_PIECE_NAMED_REFERENCE = 19,
  LAVA_PIECE_COUNT = 20,
};

typedef struct {
  bool ignore_case;
  bool multiline;
  bool dot_all;
} LavaPatternModifiers;

/* A node of a RegExp pattern. `kind` selects the member of `as`. A kind without fields has no member. */
typedef struct {
  uint32_t start;
  uint32_t end;
  LavaPieceKind kind;
  union {
    struct { LavaListId alternatives; } disjunction;
    struct { LavaListId terms; } alternative;
    struct { LavaPieceId atom; uint32_t min; uint32_t max; /* or LAVA_NONE */ bool is_lazy; } quantifier;
    struct { LavaPieceId body; LavaLookKind kind; } look;
    struct { uint32_t value; } character;
    struct { LavaClassKind kind; } class_escape;
    struct { uint32_t name; uint32_t value; /* or LAVA_NONE */ bool is_negative; bool has_strings; } property;
    struct { LavaListId items; LavaSetOperation operation; bool is_negative; bool has_strings; } class_;
    struct { uint32_t first; uint32_t last; } range;
    struct { LavaListId strings; } strings;
    struct { LavaListId characters; } string;
    struct { LavaPieceId body; uint32_t index; uint32_t name; /* or LAVA_NONE */ } group;
    struct { LavaPieceId body; LavaPatternModifiers added; LavaPatternModifiers removed; } plain_group;
    struct { uint32_t index; } reference;
    struct { uint32_t name; } named_reference;
  } as;
} LavaPiece;
/* end of the generated part */

typedef struct {
  uint32_t start;
  uint32_t end;
  /* The end offset of the previous token for a trailing comment, else the start offset of the next token. */
  uint32_t attached_to;
  LavaCommentKind kind;
  LavaCommentContent content;
  bool is_trailing;
} LavaComment;

typedef struct {
  LavaGoalKind goal;
  LavaDialect dialect;
  bool has_jsx;
  uint32_t body_start; /* only for LAVA_GOAL_FUNCTION */
  LavaEvalPlace place; /* the context of a direct `eval`, when the source is its code */
  /* For the code of a direct `eval` inside a class: the private names in scope, without the `#`. */
  const char *const *private_names;
  size_t private_name_count;
  /* True to get a tree for a source with syntax errors too, for editors and similar tools: see lava_tree_error. */
  bool recovers;
} LavaOptions;

typedef struct {
  uint32_t offset;
  uint32_t line;   /* counted from 1 */
  uint32_t column; /* counted from 1, in Unicode code points */
  char message[244];
} LavaError;

typedef struct {
  /* The tree's own copy of the source. Not zero-terminated. */
  const uint8_t *source;
  size_t source_length;
  /* Children come before their parent. The last node is the program. */
  const LavaNode *nodes;
  uint32_t node_count;
  const uint32_t *lists;
  const LavaComment *comments;
  uint32_t comment_count;
  /* Set by lava_analyze. A scope comes after its parent. References are in reverse source order. */
  const LavaScope *scopes;
  uint32_t scope_count;
  const LavaSymbol *symbols;
  uint32_t symbol_count;
  const LavaReference *references;
  uint32_t reference_count;
  /* All declarations other than LavaSymbol.declaration, in no particular order. */
  const LavaRedeclaration *redeclarations;
  uint32_t redeclaration_count;
  /* The meanings that each reference is looked up with. NULL for JavaScript, where all are LAVA_VALUE. */
  const LavaMeanings *reference_meanings;
  /* Set by lava_module_record. */
  const LavaModuleRequest *requests;
  uint32_t request_count;
  const LavaImportEntry *imports;
  uint32_t import_count;
  const LavaExportEntry *exports;
  uint32_t export_count;
  /* The `import()` and `import.meta` nodes, ordered by their end offset. */
  const LavaId *import_expressions;
  uint32_t import_expression_count;
  /* True if the source uses syntax that only modules allow: `import` and `export` declarations, or, in a module,
   * `import.meta` or an `await` outside functions. */
  bool has_module_syntax;
  /* True if top-level code is strict mode code. */
  bool is_strict;
  /* The number of errors for lava_tree_error. Only with `recovers`. lava_analyze may add errors. */
  uint32_t error_count;
} LavaTree;

/* The AST of a RegExp pattern. Children come before their parent, and the last piece is the root. */
typedef struct {
  const LavaPiece *pieces;
  uint32_t piece_count;
  const uint32_t *lists;
  /* The number of capturing groups. */
  uint32_t group_count;
} LavaPattern;

/* A text that is not zero-terminated. `bytes` is NULL if there is no text. */
typedef struct {
  const uint8_t *bytes;
  size_t length;
} LavaText;

uint32_t lava_version(void);

/* Parses a source of less than 4 GB. `options` may be NULL for a JavaScript script. On a syntax error it returns NULL
 * and fills `error`, which may be NULL. With `recovers` in the options, it returns a tree in that case too. */
LavaTree *lava_parse(const char *source, size_t length, const LavaOptions *options, LavaError *error);
void lava_tree_free(LavaTree *tree);
/* Writes the error `index` of a tree that was parsed with `recovers`. Errors are in source order. Returns false if
 * there is no such error. In the tree, a LAVA_KIND_SKIPPED node stands for a statement or member with a syntax error,
 * or, with an empty range, for a missing operand, name or type. After about 1,000 errors, the rest of the source is
 * skipped. */
bool lava_tree_error(const LavaTree *tree, uint32_t index, LavaError *error);

/* Finds scopes, symbols and references, and reports the early errors that need them, such as `let a; let a`. In
 * TypeScript, declarations that TypeScript merges are not duplicates. Returns false and fills `error`, which may be
 * NULL, on an error. A tree that was parsed with `recovers` always gets its scopes, and its errors are added to those
 * of lava_tree_error. Another call after a successful one does nothing. */
bool lava_analyze(LavaTree *tree, LavaError *error);
/* Like lava_analyze, for a tree of LAVA_GOAL_FUNCTION_BODY. `parameters` are the names of the parameters of the
 * function, without repeats. */
bool lava_analyze_body(LavaTree *tree, const char *const *parameters, size_t count, LavaError *error);

/* The scope that a node opens, the symbol that it declares, and its reference. They return LAVA_NONE if the node has
 * none, or before lava_analyze. */
LavaScopeId lava_scope_of(const LavaTree *tree, LavaId node);
LavaSymbolId lava_symbol_of(const LavaTree *tree, LavaId node);
LavaReferenceId lava_reference_of(const LavaTree *tree, LavaId node);
/* The symbol with this name in `scope`, or LAVA_NONE. Parent scopes are not searched. Takes linear time in the symbols
 * of the scope. */
LavaSymbolId lava_symbol_named(const LavaTree *tree, LavaScopeId scope, const char *name, size_t length);
LavaText lava_symbol_name(const LavaTree *tree, LavaSymbolId symbol);

/* Fills `requests`, `imports` and `exports`, which stay empty if the goal is not LAVA_GOAL_MODULE. Another call does
 * nothing. Returns false only on an internal failure of the library. */
bool lava_module_record(LavaTree *tree, LavaError *error);

/* The value of a string, name or template element, with escapes decoded and without quotes. Other nodes have no text:
 * use their range in `source`. A lone surrogate is encoded as three bytes, which is not valid UTF-8. */
LavaText lava_text(const LavaTree *tree, LavaId node);

const char *lava_kind_name(LavaKind kind);

/* lava_big_int writes the decimal digits of a BigInt, without a terminating zero. lava_children writes the ids of the
 * children of a node, in source order. Both write at most `room` items and return the total count, which is 0 for a
 * node without any. `into` may be NULL if `room` is 0. */
size_t lava_big_int(const LavaTree *tree, LavaId node, char *into, size_t room);
size_t lava_children(const LavaTree *tree, LavaId node, LavaId *into, size_t room);

/* Writes the line and column of a byte offset, both counted from 1. A column is one Unicode code point. */
void lava_locate(const char *source, size_t length, uint32_t offset, uint32_t *line, uint32_t *column);

/* Parses a RegExp pattern, without its slashes. On a syntax error it returns NULL and fills `error`, which may be NULL.
 * A `name` or `value` in a piece is the byte offset where that text starts. In `\p{name=value}`, the name ends at the
 * `=` or the `}`, and the value ends at the `}`. */
LavaPattern *lava_pattern_parse(const char *source, size_t length, LavaPatternMode mode, LavaError *error);
void lava_pattern_free(LavaPattern *pattern);
const char *lava_piece_kind_name(LavaPieceKind kind);
/* Writes the name of a group, with escapes decoded and without a terminating zero. `at` is the `name` of a group or
 * named reference. Writes at most `room` bytes and returns the full length. */
size_t lava_group_name(const char *source, size_t length, uint32_t at, char *into, size_t room);

/* The items of a list of a pattern. Writes their number to `count`. */
static inline const LavaPieceId *lava_pattern_list(const LavaPattern *pattern, LavaListId list, uint32_t *count) {
  *count = pattern->lists[list];
  return pattern->lists + list + 1;
}

/* The items of a list of a tree. Writes their number to `count`. */
static inline const LavaId *lava_list(const LavaTree *tree, LavaListId list, uint32_t *count) {
  *count = tree->lists[list];
  return tree->lists + list + 1;
}

#define LAVA_SIZES                                                                                      \
  (sizeof(LavaNode) == 24 && sizeof(LavaComment) == 16 && sizeof(LavaScope) == 28 && sizeof(LavaSymbol) == 24 && \
   sizeof(LavaReference) == 20 && sizeof(LavaRedeclaration) == 8 && sizeof(LavaModuleRequest) == 12 && \
   sizeof(LavaImportEntry) == 20 && sizeof(LavaExportEntry) == 20 && sizeof(LavaPiece) == 28)

static inline double lava_number(LavaNumber number) {
  uint64_t bits = (uint64_t)number.high << 32 | number.low;
  double value;
  memcpy(&value, &bits, sizeof value);
  return value;
}

#ifdef __cplusplus
}
static_assert(LAVA_SIZES, "lava.h and the library differ");
#else
_Static_assert(LAVA_SIZES, "lava.h and the library differ");
#endif

#endif
