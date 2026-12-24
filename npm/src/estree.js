import { decodeEntities } from "./entities.js";
import { ENUMS, NODES } from "./nodes.js";
import { typedNodes } from "./tsestree.js";

const NODE = 24; // bytes
const NONE = 0xffffffff;
const KIND = Object.fromEntries(NODES.map(([name], i) => [name, i]));
const TOKENS = ENUMS["Token.Kind"];
const VARIABLES = ["var", "let", "const", "using", "await using"];
const METHODS = ["constructor", "method", "get", "set"];
const PHASES = [null, "source", "defer"];

/**
 * Builds ESTree nodes from a tree in WebAssembly memory, in the format of acorn for JavaScript and of typescript-estree
 * for TypeScript.
 */
export class Builder {
  /**
   * @param {{ nodes: number, count: number, lists: number }} tree Where it is.
   * @param {Uint8Array} raw
   * @param {Uint32Array} words
   * @param {string} source
   * @param {((byte: number) => number) | null} units The place in `source` of a byte, unless both are the same.
   * @param {(id: number) => string | null} text The value of a node that has escapes.
   * @param {boolean} isTyped Whether to write the ESTree of typescript-estree, which has more fields.
   */
  constructor(tree, raw, words, source, units, text, isTyped) {
    /** @type {object[] | null} The nodes by their number, for those who need them. */
    this.made = null;
    /** Whether parentheses are nodes, as with `preserveParens` of acorn. */
    this.hasParens = false;
    /** What stands for the wrong statements and members of a source that was read with `recover`. */
    this.skipped = new Set();
    this.isTyped = isTyped;
    this.table = isTyped ? TYPED : BUILD;
    this.nodes = tree.nodes / 4;
    this.lists = tree.lists / 4;
    this.last = tree.count - 1;
    this.raw = raw;
    this.words = words;
    this.source = source;
    this.units = units;
    this.text = text;
  }

  program() {
    return this.build(this.last);
  }

  /** @param {number} id The node, or `NONE`. */
  build(id) {
    if (id === NONE) return null;
    const at = this.nodes + id * (NODE / 4);
    const [start, end] = [this.unit(this.words[at]), this.unit(this.words[at + 1])];
    const node = this.table[this.raw[at * 4 + 8]](this, at + 3, start, end, id);
    if (this.made !== null) this.made[id] = node;
    return node;
  }

  unit(byte) {
    return this.units === null ? byte : this.units(byte);
  }

  kindOf(id) {
    return this.raw[(this.nodes + id * (NODE / 4)) * 4 + 8];
  }

  startOf(id) {
    return this.unit(this.words[this.nodes + id * (NODE / 4)]);
  }

  endOf(id) {
    return this.unit(this.words[this.nodes + id * (NODE / 4) + 1]);
  }

  /** Where the parts of a node are, in words. */
  partsOf(id) {
    return this.nodes + id * (NODE / 4) + 3;
  }

  ids(list) {
    const at = this.lists + list;
    return this.words.slice(at + 1, at + 1 + this.words[at]);
  }

  list(list) {
    const at = this.lists + list;
    const count = this.words[at];
    const result = new Array(count);
    for (let i = 0; i < count; i++) result[i] = this.build(this.words[at + 1 + i]);
    return this.right(result);
  }

  /** Those that are not wrong: ESTree has no node for the others. */
  right(nodes) {
    return this.skipped.size === 0 ? nodes : nodes.filter((one) => !this.skipped.has(one));
  }

  /** The byte `place` of the parts at `at`. */
  byte(at, place) {
    return this.raw[at * 4 + place];
  }

  /** The first place from `at` on that is neither white space nor a comment. */
  skip(at) {
    const source = this.source;
    for (;;) {
      if (source.startsWith("//", at)) while (at < source.length && !/[\n\r\u2028\u2029]/.test(source[at])) at++;
      else if (source.startsWith("/*", at)) at = source.indexOf("*/", at + 2) + 2;
      else if (/\s/.test(source[at])) at++;
      else return at;
    }
  }

  name(id, start, end, hasEscape) {
    return hasEscape ? this.text(id) : this.source.slice(start, end);
  }

  /** The function of a method, which starts at its parameters. */
  method(id, end) {
    const at = this.partsOf(id);
    const node = this.function("FunctionExpression", at, this.startOf(this.words[at + 1]), end, null);
    if (this.made !== null) this.made[id] = node;
    return node;
  }

  function(type, at, start, end, id) {
    const { words } = this;
    const [signature, body] = [words[at + 1], words[at + 2]];
    const parts = this.partsOf(signature);
    const kind = this.byte(parts, 8);
    return {
      type, start, end, id, expression: false, generator: kind >= 2, async: (kind & 1) === 1,
      params: this.list(words[parts]), body: this.build(body),
    };
  }

  class(type, at, start, end) {
    const { words } = this;
    const [name, parent] = [words[at], words[at + 1]];
    const before = parent !== NONE ? this.endOf(parent) : name !== NONE ? this.endOf(name) : start + "class".length;
    const [id, superClass] = [this.build(name), this.build(parent)];
    return { type, start, end, id, superClass, body: { type: "ClassBody", start: this.skip(before), end, body: this.list(words[at + 2]) } };
  }

  /** What is inside an element, where `{...a}` is no attribute. */
  children(list) {
    const nodes = this.list(list);
    return nodes.map((one) => {
      const { type, start, end } = one;
      return type === "JSXSpreadAttribute" ? { type: "JSXSpreadChild", start, end, expression: one.argument } : one;
    });
  }

  /** The name of a tag, which is a variable, a member or a name of HTML. */
  tagName(id) {
    const at = this.partsOf(id);
    const [start, end] = [this.startOf(id), this.endOf(id)];
    const kind = this.kindOf(id);
    if (kind === KIND.Instantiation) return this.tagName(this.words[at]);
    if (kind === KIND.JsxNamespacedName) return this.build(id);
    if (kind === KIND.Member) {
      return { type: "JSXMemberExpression", start, end, object: this.tagName(this.words[at]), property: this.tagName(this.words[at + 1]) };
    }
    const node = { type: "JSXIdentifier", start, end, name: this.source.slice(start, end) };
    if (this.made !== null) this.made[id] = node;
    return node;
  }

  /** A type. Literals, templates and `this` are other nodes than in an expression. */
  type(id) {
    const node = this.build(id);
    if (node === null) return null;
    const { type, start, end } = node;
    const kind = this.kindOf(id);
    if (type === "TSImportType") return node;
    if (kind === KIND.TypeName || kind === KIND.QualifiedName || kind === KIND.Skipped) return { type: "TSTypeReference", start, end, typeName: node, typeArguments: undefined };
    if (type === "Literal" && node.raw === "null") return { type: "TSNullKeyword", start, end };
    if (type === "Literal" || type === "UnaryExpression") return { type: "TSLiteralType", start, end, literal: node };
    if (type === "ThisExpression") return { type: "TSThisType", start, end };
    if (type !== "TemplateLiteral") return node;
    if (node.expressions.length === 0) return { type: "TSLiteralType", start, end, literal: node };
    const [parts] = [this.ids(this.words[this.partsOf(id)])];
    return { type: "TSTemplateLiteralType", start, end, quasis: node.quasis, types: node.expressions.map((_, i) => this.type(parts[2 * i + 1])) };
  }

  types(list) {
    return Array.from(this.ids(list), (id) => this.type(id));
  }

  /** The `<T>` of an `Instantiation`. */
  typeArguments(id) {
    const at = this.partsOf(id);
    return { type: "TSTypeParameterInstantiation", start: this.unit(this.words[at + 2]), end: this.endOf(id), params: this.types(this.words[at + 1]) };
  }

  /** The `<T>` between a name and the end of its node. */
  argumentsAfter(list, from, end) {
    const params = this.types(list);
    return params.length === 0 ? undefined : { type: "TSTypeParameterInstantiation", start: this.skip(from), end, params };
  }

  /** The `ImportAttribute`s of a `ModuleSource`. */
  attributes(source) {
    return source === NONE ? [] : this.list(this.words[this.partsOf(source) + 1]);
  }
}

const identifier = (b, at, start, end, id) => ({ type: "Identifier", start, end, name: b.name(id, start, end, b.byte(at, 0)) });
const literal = (value) => (b, at, start, end) => ({ type: "Literal", start, end, value, raw: b.source.slice(start, end) });
const binary = (type) => (b, at, start, end) =>
  ({ type, start, end, left: b.build(b.words[at]), operator: TOKENS[b.byte(at, 8)], right: b.build(b.words[at + 1]) });
const property = (b, at, start, end) => {
  const [key, value] = [b.build(b.words[at]), b.build(b.words[at + 1])];
  return { type: "Property", start, end, method: false, shorthand: b.byte(at, 9) === 1, computed: b.byte(at, 8) === 1, key, value, kind: "init" };
};
const forEach = (type, isAwait) => (b, at, start, end) => {
  const [left, right, body] = [b.build(b.words[at]), b.build(b.words[at + 1]), b.build(b.words[at + 2])];
  return type === "ForInStatement" ? { type, start, end, left, right, body } : { type, start, end, await: isAwait, left, right, body };
};
const jump = (type) => (b, at, start, end) => ({ type, start, end, label: b.build(b.words[at]) });
const argumentOf = (type) => (b, at, start, end) => ({ type, start, end, argument: b.build(b.words[at]) });
const meta = (first, second) => (b, at, start, end) => ({
  type: "MetaProperty", start, end,
  meta: { type: "Identifier", start, end: start + first.length, name: first },
  property: { type: "Identifier", start: end - second.length, end, name: second },
});
const number = new DataView(new ArrayBuffer(8));

const BY_NAME = {
  Program: (b, at, start, end) => ({
    type: "Program", start: 0, end: b.source.length, body: b.list(b.words[at]), sourceType: b.byte(at, 4) === 1 ? "module" : "script",
  }),
  Reference: identifier,
  Binding: identifier,
  Name: identifier,
  Label: identifier,
  PrivateName: (b, at, start, end, id) => {
    const name = b.name(id, start, end, b.byte(at, 0));
    return { type: "PrivateIdentifier", start, end, name: name[0] === "#" ? name.slice(1) : name };
  },

  This: (b, at, start, end) => ({ type: "ThisExpression", start, end }),
  Super: (b, at, start, end) => ({ type: "Super", start, end }),
  Null: literal(null),
  True: literal(true),
  False: literal(false),
  Number: (b, at, start, end) => {
    number.setUint32(0, b.words[at], true);
    number.setUint32(4, b.words[at + 1], true);
    return { type: "Literal", start, end, value: number.getFloat64(0, true), raw: b.source.slice(start, end) };
  },
  BigInt: (b, at, start, end) => {
    const raw = b.source.slice(start, end);
    const value = BigInt(raw.slice(0, -1).replaceAll("_", ""));
    return { type: "Literal", start, end, value, raw, bigint: String(value) };
  },
  String: (b, at, start, end, id) => ({
    type: "Literal", start, end, value: b.byte(at, 0) ? b.text(id) : b.source.slice(start + 1, end - 1), raw: b.source.slice(start, end),
  }),
  RegExp: (b, at, start, end) => {
    const flagsAt = b.unit(b.words[at]);
    const [pattern, flags] = [b.source.slice(start + 1, flagsAt - 1), b.source.slice(flagsAt, end)];
    let value = null;
    // An engine may not know a flag or a part of the pattern yet.
    try {
      value = new RegExp(pattern, flags);
    } catch {}
    return { type: "Literal", start, end, value, raw: b.source.slice(start, end), regex: { pattern, flags } };
  },
  Template: (b, at, start, end) => {
    const [expressions, quasis] = [[], []];
    b.ids(b.words[at]).forEach((id, i) => (i % 2 === 0 ? quasis : expressions).push(b.build(id)));
    return { type: "TemplateLiteral", start, end, expressions, quasis };
  },
  TemplateElement: (b, at, start, end, id) => {
    const tail = b.source[end - 1] === "`";
    const to = end - (tail ? 1 : 2);
    const text = b.source.slice(start + 1, to);
    const raw = text.includes("\r") ? text.replace(/\r\n?/g, "\n") : text;
    const cooked = b.byte(at, 1) ? null : b.byte(at, 0) ? b.text(id) : raw;
    return b.isTyped ? { type: "TemplateElement", start, end, value: { raw, cooked }, tail } : { type: "TemplateElement", start: start + 1, end: to, value: { raw, cooked }, tail };
  },
  TaggedTemplate: (b, at, start, end) =>
    ({ type: "TaggedTemplateExpression", start, end, tag: b.build(b.words[at]), quasi: b.build(b.words[at + 1]) }),

  Array: (b, at, start, end) => ({ type: "ArrayExpression", start, end, elements: b.list(b.words[at]) }),
  Hole: () => null,
  Spread: argumentOf("SpreadElement"),
  Object: (b, at, start, end) => ({ type: "ObjectExpression", start, end, properties: b.list(b.words[at]) }),
  Property: property,
  ObjectMethod: (b, at, start, end) => {
    const kind = METHODS[b.byte(at, 8)];
    const isAccessor = kind === "get" || kind === "set";
    const key = b.build(b.words[at]);
    const value = b.method(b.words[at + 1], end);
    return { type: "Property", start, end, method: !isAccessor, shorthand: false, computed: b.byte(at, 9) === 1, key, kind: isAccessor ? kind : "init", value };
  },

  // For what is missing the name that acorn-loose gives. A wrong statement is an empty one where there must be one, as after `if (a)`.
  Skipped: (b, at, start, end) => {
    if (start === end) return { type: "Identifier", start, end, name: "✖" };
    const node = { type: "EmptyStatement", start, end };
    b.skipped.add(node);
    return node;
  },

  Parenthesized: (b, at, start, end) => {
    const expression = b.build(b.words[at]);
    return b.hasParens ? { type: "ParenthesizedExpression", start, end, expression } : expression;
  },
  Sequence: (b, at, start, end) => ({ type: "SequenceExpression", start, end, expressions: b.list(b.words[at]) }),
  Unary: (b, at, start, end) =>
    ({ type: "UnaryExpression", start, end, operator: TOKENS[b.byte(at, 4)], prefix: true, argument: b.build(b.words[at]) }),
  Update: (b, at, start, end) =>
    ({ type: "UpdateExpression", start, end, operator: TOKENS[b.byte(at, 4)], prefix: b.byte(at, 5) === 1, argument: b.build(b.words[at]) }),
  Binary: binary("BinaryExpression"),
  Logical: binary("LogicalExpression"),
  Assignment: (b, at, start, end) => {
    const [left, right] = [b.build(b.words[at]), b.build(b.words[at + 1])];
    return { type: "AssignmentExpression", start, end, operator: TOKENS[b.byte(at, 8)], left, right };
  },
  Conditional: (b, at, start, end) => {
    const [test, consequent, alternate] = [b.build(b.words[at]), b.build(b.words[at + 1]), b.build(b.words[at + 2])];
    return { type: "ConditionalExpression", start, end, test, consequent, alternate };
  },
  Member: (b, at, start, end) => {
    const [object, name] = [b.build(b.words[at]), b.build(b.words[at + 1])];
    return { type: "MemberExpression", start, end, object, property: name, computed: false, optional: b.byte(at, 8) === 1 };
  },
  Index: (b, at, start, end) => {
    const [object, index] = [b.build(b.words[at]), b.build(b.words[at + 1])];
    return { type: "MemberExpression", start, end, object, property: index, computed: true, optional: b.byte(at, 8) === 1 };
  },
  Call: (b, at, start, end) => {
    const [callee, args] = [b.build(b.words[at]), b.list(b.words[at + 1])];
    return { type: "CallExpression", start, end, callee, arguments: args, optional: b.byte(at, 8) === 1 };
  },
  New: (b, at, start, end) => ({ type: "NewExpression", start, end, callee: b.build(b.words[at]), arguments: b.list(b.words[at + 1]) }),
  Chain: (b, at, start, end) => ({ type: "ChainExpression", start, end, expression: b.build(b.words[at]) }),
  Await: argumentOf("AwaitExpression"),
  Yield: (b, at, start, end) => ({ type: "YieldExpression", start, end, delegate: b.byte(at, 4) === 1, argument: b.build(b.words[at]) }),
  ImportCall: (b, at, start, end) => {
    const node = { type: "ImportExpression", start, end, source: b.build(b.words[at]), options: b.build(b.words[at + 1]) };
    const phase = PHASES[b.byte(at, 8)];
    if (phase) node.phase = phase;
    return node;
  },
  ImportMeta: meta("import", "meta"),
  NewTarget: meta("new", "target"),

  FunctionDeclaration: (b, at, start, end) => b.function("FunctionDeclaration", at, start, end, b.build(b.words[at])),
  FunctionExpression: (b, at, start, end) => b.function("FunctionExpression", at, start, end, b.build(b.words[at])),
  Arrow: (b, at, start, end) => {
    const parts = b.partsOf(b.words[at]);
    const params = b.list(b.words[parts]);
    const isExpression = b.kindOf(b.words[at + 1]) !== KIND.FunctionBody;
    return {
      type: "ArrowFunctionExpression", start, end, id: null, expression: isExpression, generator: false, async: b.byte(parts, 8) === 1, params,
      body: b.build(b.words[at + 1]),
    };
  },
  FunctionBody: (b, at, start, end) => ({ type: "BlockStatement", start, end, body: b.list(b.words[at]) }),

  ClassDeclaration: (b, at, start, end) => b.class("ClassDeclaration", at, start, end),
  ClassExpression: (b, at, start, end) => b.class("ClassExpression", at, start, end),
  Method: (b, at, start, end) => {
    const key = b.build(b.words[at]);
    const value = b.method(b.words[at + 1], end);
    return { type: "MethodDefinition", start, end, static: b.byte(at, 10) === 1, computed: b.byte(at, 9) === 1, key, kind: METHODS[b.byte(at, 8)], value };
  },
  Field: (b, at, start, end) => {
    const type = b.byte(at, 10) ? "AccessorProperty" : "PropertyDefinition";
    const [key, value] = [b.build(b.words[at]), b.build(b.words[at + 1])];
    return { type, start, end, static: b.byte(at, 9) === 1, computed: b.byte(at, 8) === 1, key, value };
  },
  StaticBlock: (b, at, start, end) => ({ type: "StaticBlock", start, end, body: b.list(b.words[at]) }),
  Decorated: (b, at, start) => {
    const decorators = b.list(b.words[at]);
    const item = b.build(b.words[at + 1]);
    item.start = start;
    item.decorators = decorators;
    return item;
  },
  Decorator: (b, at, start, end) => ({ type: "Decorator", start, end, expression: b.build(b.words[at]) }),

  ArrayPattern: (b, at, start, end) => ({ type: "ArrayPattern", start, end, elements: b.list(b.words[at]) }),
  ObjectPattern: (b, at, start, end) => ({ type: "ObjectPattern", start, end, properties: b.list(b.words[at]) }),
  PatternProperty: property,
  Default: (b, at, start, end) => ({ type: "AssignmentPattern", start, end, left: b.build(b.words[at]), right: b.build(b.words[at + 1]) }),
  Rest: argumentOf("RestElement"),

  Directive: (b, at, start, end) => {
    const expression = b.build(b.words[at]);
    return { type: "ExpressionStatement", start, end, expression, directive: expression.raw.slice(1, -1) };
  },
  ExpressionStatement: (b, at, start, end) => ({ type: "ExpressionStatement", start, end, expression: b.build(b.words[at]) }),
  Block: (b, at, start, end) => ({ type: "BlockStatement", start, end, body: b.list(b.words[at]) }),
  Empty: (b, at, start, end) => ({ type: "EmptyStatement", start, end }),
  Debugger: (b, at, start, end) => ({ type: "DebuggerStatement", start, end }),
  Variables: (b, at, start, end) =>
    ({ type: "VariableDeclaration", start, end, declarations: b.list(b.words[at]), kind: VARIABLES[b.byte(at, 4)] }),
  Declarator: (b, at, start, end) => ({ type: "VariableDeclarator", start, end, id: b.build(b.words[at]), init: b.build(b.words[at + 1]) }),
  If: (b, at, start, end) => {
    const [test, consequent, alternate] = [b.build(b.words[at]), b.build(b.words[at + 1]), b.build(b.words[at + 2])];
    return { type: "IfStatement", start, end, test, consequent, alternate };
  },
  For: (b, at, start, end) => {
    const clauses = b.partsOf(b.words[at]);
    const [init, test, update] = [b.build(b.words[clauses]), b.build(b.words[clauses + 1]), b.build(b.words[clauses + 2])];
    return { type: "ForStatement", start, end, init, test, update, body: b.build(b.words[at + 1]) };
  },
  ForIn: forEach("ForInStatement"),
  ForOf: forEach("ForOfStatement", false),
  ForAwait: forEach("ForOfStatement", true),
  While: (b, at, start, end) => ({ type: "WhileStatement", start, end, test: b.build(b.words[at]), body: b.build(b.words[at + 1]) }),
  DoWhile: (b, at, start, end) => ({ type: "DoWhileStatement", start, end, body: b.build(b.words[at]), test: b.build(b.words[at + 1]) }),
  Return: argumentOf("ReturnStatement"),
  Throw: argumentOf("ThrowStatement"),
  Break: jump("BreakStatement"),
  Continue: jump("ContinueStatement"),
  Labeled: (b, at, start, end) => {
    const label = b.build(b.words[at]);
    return { type: "LabeledStatement", start, end, body: b.build(b.words[at + 1]), label };
  },
  With: (b, at, start, end) => ({ type: "WithStatement", start, end, object: b.build(b.words[at]), body: b.build(b.words[at + 1]) }),
  Switch: (b, at, start, end) =>
    ({ type: "SwitchStatement", start, end, discriminant: b.build(b.words[at]), cases: b.list(b.words[at + 1]) }),
  Case: (b, at, start, end) => {
    const test = b.build(b.words[at]);
    return { type: "SwitchCase", start, end, consequent: b.list(b.words[at + 1]), test };
  },
  Try: (b, at, start, end) => {
    const [block, handler, finalizer] = [b.build(b.words[at]), b.build(b.words[at + 1]), b.build(b.words[at + 2])];
    return { type: "TryStatement", start, end, block, handler, finalizer };
  },
  Catch: (b, at, start, end) => ({ type: "CatchClause", start, end, param: b.build(b.words[at]), body: b.build(b.words[at + 1]) }),

  Import: (b, at, start, end) => {
    const [specifiers, source] = [b.list(b.words[at]), b.build(b.words[at + 1])];
    const node = { type: "ImportDeclaration", start, end, specifiers, source, attributes: b.attributes(b.words[at + 1]) };
    const phase = PHASES[b.byte(at, 8)];
    if (phase) node.phase = phase;
    return node;
  },
  ModuleSource: (b, at) => b.build(b.words[at]),
  ImportAttribute: (b, at, start, end) => ({ type: "ImportAttribute", start, end, key: b.build(b.words[at]), value: b.build(b.words[at + 1]) }),
  ImportDefault: (b, at, start, end) => ({ type: "ImportDefaultSpecifier", start, end, local: b.build(b.words[at]) }),
  ImportNamespace: (b, at, start, end) => ({ type: "ImportNamespaceSpecifier", start, end, local: b.build(b.words[at]) }),
  ImportSpecifier: (b, at, start, end) =>
    ({ type: "ImportSpecifier", start, end, imported: b.build(b.words[at]), local: b.build(b.words[at + 1]) }),
  ExportDeclaration: (b, at, start, end) =>
    ({ type: "ExportNamedDeclaration", start, end, declaration: b.build(b.words[at]), specifiers: [], source: null, attributes: [] }),
  ExportDefault: (b, at, start, end) => ({ type: "ExportDefaultDeclaration", start, end, declaration: b.build(b.words[at]) }),
  ExportNames: (b, at, start, end) => {
    const [specifiers, source] = [b.list(b.words[at]), b.build(b.words[at + 1])];
    return { type: "ExportNamedDeclaration", start, end, declaration: null, specifiers, source, attributes: b.attributes(b.words[at + 1]) };
  },
  ExportAll: (b, at, start, end) => {
    const [exported, source] = [b.build(b.words[at]), b.build(b.words[at + 1])];
    return { type: "ExportAllDeclaration", start, end, exported, source, attributes: b.attributes(b.words[at + 1]) };
  },
  ExportSpecifier: (b, at, start, end) =>
    ({ type: "ExportSpecifier", start, end, local: b.build(b.words[at]), exported: b.build(b.words[at + 1]) }),
};

const jsx = {
  JsxElement: (b, at, start, end) => {
    const [openingElement, children] = [b.build(b.words[at]), b.children(b.words[at + 1])];
    const name = b.words[at + 2];
    // The children fill all of the room between the tags.
    const from = children.at(-1)?.end ?? openingElement.end;
    const closingElement = name === NONE ? null : { type: "JSXClosingElement", start: from, end, name: b.tagName(name) };
    return { type: "JSXElement", start, end, openingElement, closingElement, children };
  },
  JsxOpening: (b, at, start, end) => {
    const name = b.words[at];
    const node = { type: "JSXOpeningElement", start, end, attributes: b.list(b.words[at + 1]), name: b.tagName(name), selfClosing: b.byte(at, 8) === 1 };
    if (b.isTyped) node.typeArguments = b.kindOf(name) === KIND.Instantiation ? b.typeArguments(name) : undefined;
    return node;
  },
  JsxFragment: (b, at, start, end) => {
    const children = b.children(b.words[at]);
    const opened = b.skip(start + 1) + 1;
    return {
      type: "JSXFragment", start, end, openingFragment: { type: "JSXOpeningFragment", start, end: opened },
      closingFragment: { type: "JSXClosingFragment", start: children.at(-1)?.end ?? opened, end }, children,
    };
  },
  JsxName: (b, at, start, end) => ({ type: "JSXIdentifier", start, end, name: b.source.slice(start, end) }),
  JsxNamespacedName: (b, at, start, end) =>
    ({ type: "JSXNamespacedName", start, end, namespace: b.build(b.words[at]), name: b.build(b.words[at + 1]) }),
  JsxAttribute: (b, at, start, end) => ({ type: "JSXAttribute", start, end, name: b.build(b.words[at]), value: b.build(b.words[at + 1]) }),
  JsxText: (b, at, start, end) => {
    const raw = b.source.slice(start, end);
    return { type: "JSXText", start, end, value: b.byte(at, 0) ? decodeEntities(raw) : raw, raw };
  },
  JsxString: (b, at, start, end) => {
    const text = b.source.slice(start + 1, end - 1);
    return { type: "Literal", start, end, value: b.byte(at, 0) ? decodeEntities(text) : text, raw: b.source.slice(start, end) };
  },
  JsxExpression: (b, at, start, end) => {
    const expression = b.build(b.words[at]) ?? { type: "JSXEmptyExpression", start: start + 1, end: end - 1 };
    return { type: "JSXExpressionContainer", start, end, expression };
  },
  JsxSpread: (b, at, start, end) => ({ type: "JSXSpreadAttribute", start, end, argument: b.build(b.words[at]) }),
};
Object.assign(BY_NAME, jsx);

/** One function for each kind of node, in the order of the kinds. */
const tableOf = (byName) => NODES.map(([name]) => byName[name] ?? (() => { throw new Error(`No ESTree for ${name}`); }));
const BUILD = tableOf(BY_NAME);
const TYPED = tableOf({ ...BY_NAME, ...typedNodes(BY_NAME, KIND) });
