import { existsSync, readFileSync, writeFileSync } from "node:fs";

// Writes the parts of `lava.h` and `npm/src/nodes.js` that follow from the types of `src/`. Usage: generate.mjs [--check]
const read = (path) => readFileSync(path, "utf8");
export const snake = (name) => name.replace(/(?<=[a-z0-9])(?=[A-Z])|(?<=[A-Z])(?=[A-Z][a-z])/g, "_").toLowerCase();

/** The text between the braces after `head`. */
function body(source, head) {
  const start = source.indexOf(`${head} {`) + head.length + 2;
  if (start < head.length + 2) throw new Error(`no ${head}`);
  let depth = 1;
  let at = start;
  for (; depth > 0; at++) depth += source[at] === "{" ? 1 : source[at] === "}" ? -1 : 0;
  return source.slice(start, at - 1).replace(/\/\/.*$/gm, "").replace(/@std\.Name\(text: "[^"]*"\)/g, "");
}

/** The variants of an enum in their order, each with its fields. */
function variants(source, name) {
  const found = body(source, `pub enum ${name}`).matchAll(/([A-Z]\w*)\s*(?:\{([^}]*)\})?/g);
  return [...found].map(([, variant, fields]) => ({ name: variant, fields: fieldsOf(fields ?? "") }));
}

const fieldsOf = (text) => [...text.matchAll(/(?:pub |priv )?(\w+): (Option<[\w.]+>|[\w.]+)/g)].map(([, name, type]) => ({ name, type: type.replace("lava.", "") }));

const node = read("src/ast/node.blood");
const semantics = read("src/semantic/semantics.blood");
const piece = read("src/regexp/piece.blood");
const abi = read("capi/src/abi.blood");
const NODES = variants(node, "Node.Data");
const PIECES = variants(piece, "Piece.Data");
export const ENUMS = {
  "Token.Kind": ["Token", variants(read("src/lexer/token.blood"), "Token.Kind")],
  Dialect: ["Dialect", variants(node, "Dialect")],
  FunctionKind: ["FunctionKind", variants(node, "FunctionKind")],
  MethodKind: ["MethodKind", variants(node, "MethodKind")],
  VariableKind: ["VariableKind", variants(node, "VariableKind")],
  ImportPhase: ["ImportPhase", variants(node, "ImportPhase")],
  Accessibility: ["Accessibility", variants(node, "Accessibility")],
  Access: ["Access", variants(node, "Access")],
  Mark: ["Mark", variants(node, "Mark")],
  MappedMark: ["MappedMark", variants(node, "MappedMark")],
  NamespaceKind: ["NamespaceKind", variants(node, "NamespaceKind")],
  "Comment.Kind": ["CommentKind", variants(read("src/lexer/trivia.blood"), "Comment.Kind")],
  "Comment.Content": ["CommentContent", variants(read("src/lexer/annotation.blood"), "Comment.Content")],
  "Scope.Kind": ["ScopeKind", variants(semantics, "Scope.Kind")],
  "Symbol.Kind": ["SymbolKind", variants(semantics, "Symbol.Kind")],
  ImportKind: ["ImportKind", variants(abi, "ImportKind")],
  ExportKind: ["ExportKind", variants(abi, "ExportKind")],
  "Pattern.Mode": ["PatternMode", variants(read("src/regexp/pattern.blood"), "Pattern.Mode")],
  LookKind: ["LookKind", variants(piece, "LookKind")],
  ClassKind: ["ClassKind", variants(piece, "ClassKind")],
  SetOperation: ["SetOperation", variants(piece, "SetOperation")],
};

// Words of C and C++ that can not be the name of a field.
const TAKEN = new Set(["if", "for", "while", "return", "break", "continue", "default", "switch", "case", "this", "new", "throw", "try", "catch",
  "class", "template", "namespace", "enum", "operator", "export", "import", "interface", "true", "false", "null", "super", "with", "yield", "await"]);
const field = (name) => (TAKEN.has(name) ? `${name}_` : name);

const TYPES = { NodeId: "LavaId", ListId: "LavaListId", bool: "bool", u32: "uint32_t", Goal: "LavaGoal", TypeModifiers: "LavaTypeModifiers", NumberValue: "LavaNumber",
  ScopeId: "LavaScopeId", SymbolId: "LavaSymbolId", ReferenceId: "LavaReferenceId", NameId: "uint32_t", PieceId: "LavaPieceId", Meanings: "LavaMeanings", "std.NonMaxU32": "uint32_t", Modifiers: "LavaPatternModifiers" };
function cType(type) {
  const inner = /^Option<([\w.]+)>$/.exec(type)?.[1];
  const name = TYPES[inner ?? type] ?? `Lava${ENUMS[type][0]}`;
  return inner ? `${name} /* or LAVA_NONE */` : name;
}
// What Blood keeps for itself: no function of the interface takes it.
const HIDDEN = new Map([["name: NameId", "reserved0"], ["is_plain_function: bool", "reserved1"]]);
const cFields = (fields) => fields.map(({ name, type }) => ({ name: HIDDEN.get(`${name}: ${type}`) ?? name, type })).map(({ name, type }) => `${cType(type).replace(/ (\/\*.*)/, "")} ${field(name)};${/Option/.test(type) ? " /* or LAVA_NONE */" : ""}`);

/** An enum of one byte, as C has none before C23. */
function cEnum([name, all]) {
  const prefix = `LAVA_${snake(name).toUpperCase()}`;
  const values = all.map((one, i) => `  ${prefix}_${snake(one.name).replace("java_script", "javascript").replace("type_script", "typescript").toUpperCase()} = ${i},`);
  return `typedef uint8_t Lava${name};\nenum {\n${values.join("\n")}\n};`;
}

/** The kinds of pieces with their fields, for tests/capi. */
export const pieces = () => PIECES.map(({ name, fields }) => [name, fields.map((one) => [one.name, one.type])]);

function header() {
  const kinds = NODES.map((one, i) => `  LAVA_KIND_${snake(one.name).toUpperCase()} = ${i},`).join("\n");
  const members = NODES.filter((one) => one.fields.length > 0)
    .map((one) => `    struct { ${cFields(one.fields).join(" ")} } ${field(snake(one.name))};`).join("\n");
  const record = (source, name, as = name) => `typedef struct {\n${cFields(fieldsOf(body(source, `pub struct ${name}`))).map((line) => `  ${line}`).join("\n")}\n} Lava${as};`;
  const kindsOfPieces = PIECES.map((one, i) => `  LAVA_PIECE_${snake(one.name).toUpperCase()} = ${i},`).join("\n");
  const parts = PIECES.filter((one) => one.fields.length > 0)
    .map((one) => `    struct { ${cFields(one.fields).join(" ")} } ${field(snake(one.name))};`).join("\n");
  return `${Object.values(ENUMS).map(cEnum).join("\n\n")}

typedef uint8_t LavaKind;
enum {
${kinds}
  LAVA_KIND_COUNT = ${NODES.length},
};

typedef struct {
${cFields(fieldsOf(body(node, "pub struct TypeModifiers"))).map((line) => `  ${line}`).join("\n")}
} LavaTypeModifiers;

typedef struct {
  LavaGoalKind kind;
  uint32_t body_start; /* only for LAVA_GOAL_FUNCTION */
} LavaGoal;

/* An AST node, of 24 bytes. \`kind\` selects the member of \`as\`. A kind without fields has no member. */
typedef struct {
  uint32_t start;
  uint32_t end;
  LavaKind kind;
  union {
${members}
  } as;
} LavaNode;

${["Scope", "Symbol", "Reference", "Redeclaration"].map((name) => record(semantics, name)).join("\n\n")}

${record(read("src/parser/goal.blood"), "EvalPlace")}

/* An \`import ... from\`, \`import "a"\` or \`export ... from\` statement. \`specifier\` is the string node. */
${record(abi, "ModuleRequest")}

/* A local name that an \`import\` binds. \`name\` is only set for LAVA_IMPORT_KIND_NAME. */
${record(abi, "ImportEntry")}

/* An exported name, or an \`export *\`. For a variable of this module, \`specifier\` is LAVA_NONE and \`source_name\` is the
 * variable, or LAVA_NONE for the value of an \`export default\`. For a re-export, \`source_kind\` and \`source_name\`
 * describe the export of the other module. */
${record(abi, "ExportEntry")}

typedef uint8_t LavaPieceKind;
enum {
${kindsOfPieces}
  LAVA_PIECE_COUNT = ${PIECES.length},
};

${record(piece, "Modifiers", "PatternModifiers")}

/* A node of a RegExp pattern. \`kind\` selects the member of \`as\`. A kind without fields has no member. */
typedef struct {
  uint32_t start;
  uint32_t end;
  LavaPieceKind kind;
  union {
${parts}
  } as;
} LavaPiece;`;
}

const SIZES = { NodeId: 4, ListId: 4, u32: 4, bool: 1, TypeModifiers: 1, NumberValue: 4, Goal: 4 };
const BYTES = { TypeModifiers: 8, NumberValue: 8, Goal: 8 };

/** For each kind its name and its fields: name, type and where it stands after the kind. */
export function layout() {
  return NODES.map(({ name, fields }) => {
    let at = 0;
    const placed = fields.map(({ name: one, type }) => {
      const bare = /^Option<(\w+)>$/.exec(type)?.[1] ?? type;
      const align = SIZES[bare] ?? 1;
      at = Math.ceil(at / align) * align;
      const place = at;
      at += BYTES[bare] ?? align;
      return [one, type, place];
    });
    return [name, placed];
  });
}

function put(path, begin, end, text) {
  const old = read(path);
  const [from, to] = [old.indexOf(begin) + begin.length, old.indexOf(end)];
  if (from < begin.length || to < 0) throw new Error(`no marks in ${path}`);
  const now = `${old.slice(0, from)}\n${text}\n${old.slice(to)}`;
  if (now === old) return;
  if (process.argv[2] === "--check") throw new Error(`${path} does not follow from src/: run node capi/generate.mjs`);
  writeFileSync(path, now);
}

export const camel = (name) => name.replace(/_(\w)/g, (_, letter) => letter.toUpperCase());
/** In JavaScript `type` is the kind of a node, so the type in an `As` has its name of ESTree. */
export const jsName = (name) => (name === "type" ? "typeAnnotation" : camel(name));

/** The texts of tokens, as `@std.Name` gives them, else their name. */
function tokenTexts() {
  const text = read("src/lexer/token.blood");
  const names = new Map([...text.matchAll(/@std\.Name\(text: "([^"]*)"\) (\w+)/g)].map(([, one, name]) => [name, one]));
  return ENUMS["Token.Kind"][1].map(({ name }) => names.get(name) ?? snake(name));
}

function nodesJs() {
  const enums = Object.fromEntries(Object.entries(ENUMS).map(([type, [, all]]) => [type, type === "Token.Kind" ? tokenTexts() : all.map((one) => camel(snake(one.name)))]));
  const nodes = layout().map(([name, fields]) => `  ${JSON.stringify([name, fields.map(([one, type, place]) => [jsName(one), type, place])])},`);
  return `// Written by capi/generate.mjs from the types of src/.
export const ENUMS = ${JSON.stringify(enums)};

/** For each kind its name and fields: name, type, and where the field stands after the first word. */
export const NODES = [
${nodes.join("\n")}
];`;
}

/** The version stands in four files. */
function checkVersion() {
  const [, version] = /version: "([^"]+)"/.exec(read("package.blood"));
  const number = `0x${version.split(".").map((one) => (+one).toString(16).padStart(2, "0")).join("")}`;
  const places = { "capi/src/abi.blood": `{ ${number} }`, "capi/include/lava.h": `LAVA_VERSION ${number}`, "npm/package.json": `"version": "${version}"` };
  for (const [path, text] of Object.entries(places)) if (!read(path).includes(text)) throw new Error(`${path} is not of version ${version}`);
}

if (process.argv[1] === import.meta.filename) {
  checkVersion();
  put("capi/include/lava.h", "/* generated from src/ by generate.mjs */", "/* end of the generated part */", header());
  put("capi/src/lava.c", "/* generated from src/ by generate.mjs */", "/* end of the generated part */", NODES.map(({ name }) => `    "${snake(name)}",`).join("\n"));
  put("capi/src/lava.c", "/* pieces, generated too */", "/* end of the pieces */", PIECES.map(({ name }) => `    "${snake(name)}",`).join("\n"));
  const path = "npm/src/nodes.js";
  const now = `${nodesJs()}\n`;
  const old = existsSync(path) ? read(path) : "";
  if (now !== old && process.argv[2] === "--check") throw new Error(`${path} does not follow from src/: run node capi/generate.mjs`);
  writeFileSync(path, now);
}
