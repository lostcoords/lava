/** The language of a source. `dts` is a TypeScript declaration file (`.d.ts`). */
export type Lang = "js" | "jsx" | "ts" | "tsx" | "dts";
/**
 * The kind of a source. `commonjs` is parsed as a function body, `function` is a single function expression as
 * `new Function` builds it, and `expression` is a single expression.
 */
export type SourceType = "module" | "script" | "commonjs" | "function" | "expression";

export interface Options {
  /** The file name. Its extension decides the defaults of `lang` and `sourceType`. The file is not read. */
  path?: string;
  /** Default: from the extension of `path`, else `"js"`. */
  lang?: Lang;
  /** Default: `"commonjs"` if `path` ends in `.cjs` or `.cts`, else `"module"`. */
  sourceType?: SourceType;
  /**
   * True to continue after syntax errors, for editors and similar tools. The errors are then in `errors` and no
   * `LavaError` is thrown. Statements and members with an error are omitted from the tree. A missing operand, name or
   * type is an empty `Identifier` with the name `"✖"`. Default: `false`.
   */
  recover?: boolean;
  /** True to keep `(a)` as a `ParenthesizedExpression` and `(T)` as a `TSParenthesizedType`. Default: `false`. */
  preserveParens?: boolean;
  /** For the source type `"function"`: the offset of the `{` that must open the body. */
  bodyStart?: number;
  /** The context of a direct `eval`, when the source is its code. */
  evalPlace?: EvalPlace;
  /** For the code of a direct `eval` inside a class: the private names in scope, such as `"#a"`. */
  privateNames?: string[];
}

export interface EvalPlace {
  isStrict?: boolean;
  hasAwait?: boolean;
  hasYield?: boolean;
  hasNewTarget?: boolean;
  hasSuperProperty?: boolean;
  hasSuperCall?: boolean;
  /** True in a class field initializer, where `arguments` is an early error. */
  refusesArguments?: boolean;
}

export interface AnalyzeOptions extends Options {
  /**
   * For the source type `"commonjs"`: the parameter names of the function around the source, such as
   * `["exports", "require"]`.
   */
  parameters?: string[];
}

export interface ParseResult {
  /** The ESTree AST, in the format of acorn for JavaScript and of typescript-estree for TypeScript. */
  program: Program;
  comments: Comment[];
  /** The syntax errors, in source order. Always empty without `recover`, as the first error is thrown. */
  errors: LavaError[];
  /** The imports and exports of a module. `null` for other source types. */
  module: ModuleRecord | null;
  /**
   * True if the source uses syntax that only modules allow: `import` and `export` declarations, or, in a module,
   * `import.meta` or an `await` outside functions.
   */
  hasModuleSyntax: boolean;
  isStrict: boolean;
  /** The `import()` and `import.meta` nodes, ordered by their end offset. */
  importExpressions: (ImportExpression | MetaProperty)[];
}

export interface ModuleRecord {
  /** One per `import ... from`, `import "a"` and `export ... from` statement. `source` is the module specifier. */
  requests: { source: string; phase: "source" | "defer" | null; isType: boolean; node: Node }[];
  /** One per local name that an `import` statement binds. `name` is `null` unless `kind` is `"name"`. */
  imports: { source: string; kind: ImportKind; name: string | null; local: string; isType: boolean; node: Node }[];
  /**
   * One per exported name in each `export` statement, and one per `export *`. For a variable of this module, `source`
   * is `null` and `sourceName` is the variable, or `null` for the value of an `export default`.
   */
  exports: {
    kind: "default" | "star" | "name";
    name: string | null;
    source: string | null;
    sourceKind: ImportKind | null;
    sourceName: string | null;
    isType: boolean;
    node: Node;
  }[];
}

export type ImportKind = "default" | "namespace" | "source" | "name";

export interface AnalyzeResult extends ParseResult {
  /** A scope comes after its parent. The first one is the program scope. */
  scopes: Scope[];
  symbols: Symbol[];
  /** In source order. */
  references: Reference[];
  /** Declarations of a symbol other than `Symbol.declaration`, as in `var a; var a`. */
  redeclarations: { symbol: Symbol; node: Identifier | Expression }[];
}

/**
 * Parses `source`. Throws a `LavaError` for the first syntax error found, unless `recover` is set. Offsets are string
 * indexes (UTF-16 code units).
 */
export function parse(source: string, options?: Options): ParseResult;

/**
 * Parses `source` like `parse`, and resolves its scopes. Also reports the early errors that need scopes, such as
 * `let a; let a`.
 */
export function analyze(source: string, options?: AnalyzeOptions): AnalyzeResult;

/**
 * Parses a RegExp pattern, without its slashes. Throws a `LavaError` on a syntax error. Of the `flags`, only `u` and
 * `v` matter. The AST has the format of @eslint-community/regexpp, so its types apply:
 * `parsePattern("a+", "u") as import("@eslint-community/regexpp").AST.Pattern`.
 */
export function parsePattern(source: string, flags?: string): PatternNode;

export interface PatternNode {
  type: string;
  parent: PatternNode | null;
  start: number;
  end: number;
  raw: string;
  [field: string]: unknown;
}

/** The line and column of an offset in `source`, both counted from 1. A column is one Unicode code point. */
export function locate(source: string, offset: number): { line: number; column: number };

export class LavaError extends SyntaxError {
  /** The offset in the source, as a string index. */
  readonly start: number;
  /** Counted from 1. */
  readonly line: number;
  /** Counted from 1, in Unicode code points. */
  readonly column: number;
}

export interface Comment {
  type: "Line" | "Block" | "Hashbang";
  value: string;
  start: number;
  end: number;
  /** The end of the previous token for a trailing comment, else the start of the next token. */
  attachedTo: number;
  isTrailing: boolean;
  /** The meaning of the comment to tools: `"pure"` for `#__PURE__`, `"license"` for `@license`, `"prose"` for none. */
  content:
    | "prose" | "license" | "jsdoc" | "jsdocLicense" | "pure" | "noSideEffects" | "propertyKey" | "webpack" | "turbopack" | "vite" | "coverage"
    | "coverageFile";
}

export interface Scope {
  kind:
    | "program" | "function" | "arrow" | "functionBody" | "class" | "field" | "staticBlock" | "block" | "catch" | "namespace" | "enum" | "interface"
    | "typeAlias" | "signature" | "conditional" | "mapped";
  /** The node that opens the scope. */
  node: Node;
  parent: Scope | null;
  isStrict: boolean;
  /** True if the scope or a scope inside it contains a call `eval(...)`. */
  hasDirectEval: boolean;
  symbols: Symbol[];
  references: Reference[];
}

export interface Symbol {
  name: string | null;
  /** The kind of the declaration that provides the value, or of the first declaration if none does. */
  kind:
    | "var" | "let" | "const" | "class" | "function" | "parameter" | "catchParameter" | "import" | "functionName" | "className"
    | "enum" | "enumMember" | "namespace" | "interface" | "typeAlias" | "typeParameter";
  /**
   * In TypeScript, an interface and a variable with the same name are one symbol, with the meanings `"type"` and
   * `"value"`.
   */
  meanings: readonly Meaning[];
  scope: Scope;
  /**
   * The node of the declared name. Of several declarations, this is the one that `kind` describes; for functions and
   * parameters, the last one. An enum member may have a key that is not an `Identifier`. `null` for a name from the
   * option `parameters`, and then `name` is `null` too.
   */
  declaration: Identifier | Expression | null;
  /**
   * For a function declared in a block in sloppy mode: the `var` of the enclosing function or script that also receives
   * the function.
   */
  hoisted: Symbol | null;
  references: Reference[];
}

export interface Reference {
  name: string;
  node: Identifier | JSXIdentifier;
  scope: Scope;
  /** `null` if no declaration was found, as for a global or the implicit `arguments` of a function. */
  symbol: Symbol | null;
  access: "read" | "write" | "readWrite";
  /**
   * The meanings that the name is looked up with. In TypeScript, `export { a }` looks up all three. In JavaScript,
   * always `["value"]`.
   */
  meanings: readonly Meaning[];
}

export type Meaning = "value" | "type" | "namespace";

export interface BaseNode {
  start: number;
  end: number;
}

// The fields with a `?` are only in some sources: most of them in TypeScript, where typescript-estree has them.

export interface Program extends BaseNode {
  type: "Program";
  body: (Statement | ModuleDeclaration)[];
  sourceType: "script" | "module";
}

export interface Identifier extends BaseNode {
  type: "Identifier";
  name: string;
  decorators?: Decorator[];
  optional?: boolean;
  typeAnnotation?: TSTypeAnnotation | undefined;
}

export interface PrivateIdentifier extends BaseNode {
  type: "PrivateIdentifier";
  name: string;
}

export interface ThisExpression extends BaseNode {
  type: "ThisExpression";
}

export interface Super extends BaseNode {
  type: "Super";
}

export interface Literal extends BaseNode {
  type: "Literal";
  value: string | number | bigint | boolean | RegExp | null;
  raw: string;
  regex?: { pattern: string; flags: string };
  bigint?: string;
}

export interface TemplateLiteral extends BaseNode {
  type: "TemplateLiteral";
  quasis: TemplateElement[];
  expressions: Expression[];
}

export interface TemplateElement extends BaseNode {
  type: "TemplateElement";
  value: { raw: string; cooked: string | null };
  tail: boolean;
}

export interface TaggedTemplateExpression extends BaseNode {
  type: "TaggedTemplateExpression";
  tag: Expression;
  quasi: TemplateLiteral;
  typeArguments?: TSTypeParameterInstantiation | undefined;
}

export interface ArrayExpression extends BaseNode {
  type: "ArrayExpression";
  elements: (Expression | SpreadElement | null)[];
}

export interface SpreadElement extends BaseNode {
  type: "SpreadElement";
  argument: Expression;
}

export interface ObjectExpression extends BaseNode {
  type: "ObjectExpression";
  properties: (Property | SpreadElement)[];
}

export interface Property extends BaseNode {
  type: "Property";
  key: Expression | PrivateIdentifier;
  value: Expression | Pattern;
  kind: "init" | "get" | "set";
  method: boolean;
  shorthand: boolean;
  computed: boolean;
  optional?: false;
}

export interface SequenceExpression extends BaseNode {
  type: "SequenceExpression";
  expressions: Expression[];
}

/** Only with `preserveParens`. */
export interface ParenthesizedExpression extends BaseNode {
  type: "ParenthesizedExpression";
  expression: Expression;
}

export interface UnaryExpression extends BaseNode {
  type: "UnaryExpression";
  operator: "-" | "+" | "!" | "~" | "typeof" | "void" | "delete";
  prefix: true;
  argument: Expression;
}

export interface UpdateExpression extends BaseNode {
  type: "UpdateExpression";
  operator: "++" | "--";
  prefix: boolean;
  argument: Expression;
}

export interface BinaryExpression extends BaseNode {
  type: "BinaryExpression";
  operator: BinaryOperator;
  left: Expression | PrivateIdentifier;
  right: Expression;
}

export interface LogicalExpression extends BaseNode {
  type: "LogicalExpression";
  operator: "||" | "&&" | "??";
  left: Expression;
  right: Expression;
}

export interface AssignmentExpression extends BaseNode {
  type: "AssignmentExpression";
  operator: AssignmentOperator;
  left: Expression | Pattern;
  right: Expression;
}

export interface ConditionalExpression extends BaseNode {
  type: "ConditionalExpression";
  test: Expression;
  consequent: Expression;
  alternate: Expression;
}

export interface MemberExpression extends BaseNode {
  type: "MemberExpression";
  object: Expression | Super;
  property: Expression | PrivateIdentifier;
  computed: boolean;
  optional: boolean;
}

export interface CallExpression extends BaseNode {
  type: "CallExpression";
  callee: Expression | Super;
  arguments: (Expression | SpreadElement)[];
  optional: boolean;
  typeArguments?: TSTypeParameterInstantiation | undefined;
}

export interface NewExpression extends BaseNode {
  type: "NewExpression";
  callee: Expression | Super;
  arguments: (Expression | SpreadElement)[];
  typeArguments?: TSTypeParameterInstantiation | undefined;
}

export interface ChainExpression extends BaseNode {
  type: "ChainExpression";
  expression: CallExpression | MemberExpression | TSNonNullExpression;
}

export interface AwaitExpression extends BaseNode {
  type: "AwaitExpression";
  argument: Expression;
}

export interface YieldExpression extends BaseNode {
  type: "YieldExpression";
  argument: Expression | null;
  delegate: boolean;
}

export interface ImportExpression extends BaseNode {
  type: "ImportExpression";
  source: Expression;
  options: Expression | null;
  phase?: "source" | "defer" | null;
}

export interface MetaProperty extends BaseNode {
  type: "MetaProperty";
  meta: Identifier;
  property: Identifier;
}

export interface FunctionDeclaration extends BaseNode {
  type: "FunctionDeclaration";
  id: Identifier | null;
  params: Parameter[];
  body: BlockStatement;
  async: boolean;
  generator: boolean;
  expression: false;
  declare?: boolean;
  returnType?: TSTypeAnnotation | undefined;
  typeParameters?: TSTypeParameterDeclaration | undefined;
}

export interface FunctionExpression extends BaseNode {
  type: "FunctionExpression";
  id: Identifier | null;
  params: Parameter[];
  body: BlockStatement;
  async: boolean;
  generator: boolean;
  expression: false;
  declare?: boolean;
  returnType?: TSTypeAnnotation | undefined;
  typeParameters?: TSTypeParameterDeclaration | undefined;
}

export interface ArrowFunctionExpression extends BaseNode {
  type: "ArrowFunctionExpression";
  id: null;
  params: Parameter[];
  body: BlockStatement | Expression;
  async: boolean;
  generator: false;
  expression: boolean;
  returnType?: TSTypeAnnotation | undefined;
  typeParameters?: TSTypeParameterDeclaration | undefined;
}

export interface ClassDeclaration extends BaseNode {
  type: "ClassDeclaration";
  id: Identifier | null;
  superClass: Expression | null;
  body: ClassBody;
  decorators?: Decorator[];
  abstract?: boolean;
  declare?: boolean;
  implements?: TSClassImplements[];
  superTypeArguments?: TSTypeParameterInstantiation | undefined;
  typeParameters?: TSTypeParameterDeclaration | undefined;
}

export interface ClassExpression extends BaseNode {
  type: "ClassExpression";
  id: Identifier | null;
  superClass: Expression | null;
  body: ClassBody;
  decorators?: Decorator[];
  abstract?: boolean;
  declare?: boolean;
  implements?: TSClassImplements[];
  superTypeArguments?: TSTypeParameterInstantiation | undefined;
  typeParameters?: TSTypeParameterDeclaration | undefined;
}

export interface ClassBody extends BaseNode {
  type: "ClassBody";
  body: ClassElement[];
}

export interface MethodDefinition extends BaseNode {
  type: "MethodDefinition";
  key: Expression | PrivateIdentifier;
  value: FunctionExpression | TSEmptyBodyFunctionExpression;
  kind: "constructor" | "method" | "get" | "set";
  computed: boolean;
  static: boolean;
  decorators?: Decorator[];
  accessibility?: Accessibility | undefined;
  optional?: boolean;
  override?: boolean;
}

export interface TSAbstractMethodDefinition extends BaseNode {
  type: "TSAbstractMethodDefinition";
  key: Expression | PrivateIdentifier;
  value: FunctionExpression | TSEmptyBodyFunctionExpression;
  kind: "constructor" | "method" | "get" | "set";
  computed: boolean;
  static: boolean;
  decorators?: Decorator[];
  accessibility?: Accessibility | undefined;
  optional?: boolean;
  override?: boolean;
}

export interface PropertyDefinition extends BaseNode {
  type: "PropertyDefinition";
  key: Expression | PrivateIdentifier;
  value: Expression | null;
  computed: boolean;
  static: boolean;
  decorators?: Decorator[];
  accessibility?: Accessibility | undefined;
  declare?: boolean;
  definite?: boolean;
  optional?: boolean;
  override?: boolean;
  readonly?: boolean;
  typeAnnotation?: TSTypeAnnotation | undefined;
}

export interface AccessorProperty extends BaseNode {
  type: "AccessorProperty";
  key: Expression | PrivateIdentifier;
  value: Expression | null;
  computed: boolean;
  static: boolean;
  decorators?: Decorator[];
  accessibility?: Accessibility | undefined;
  declare?: boolean;
  definite?: boolean;
  optional?: boolean;
  override?: boolean;
  readonly?: boolean;
  typeAnnotation?: TSTypeAnnotation | undefined;
}

export interface TSAbstractPropertyDefinition extends BaseNode {
  type: "TSAbstractPropertyDefinition";
  key: Expression | PrivateIdentifier;
  value: Expression | null;
  computed: boolean;
  static: boolean;
  decorators?: Decorator[];
  accessibility?: Accessibility | undefined;
  declare?: boolean;
  definite?: boolean;
  optional?: boolean;
  override?: boolean;
  readonly?: boolean;
  typeAnnotation?: TSTypeAnnotation | undefined;
}

export interface TSAbstractAccessorProperty extends BaseNode {
  type: "TSAbstractAccessorProperty";
  key: Expression | PrivateIdentifier;
  value: Expression | null;
  computed: boolean;
  static: boolean;
  decorators?: Decorator[];
  accessibility?: Accessibility | undefined;
  declare?: boolean;
  definite?: boolean;
  optional?: boolean;
  override?: boolean;
  readonly?: boolean;
  typeAnnotation?: TSTypeAnnotation | undefined;
}

export interface StaticBlock extends BaseNode {
  type: "StaticBlock";
  body: Statement[];
}

export interface Decorator extends BaseNode {
  type: "Decorator";
  expression: Expression;
}

export interface ArrayPattern extends BaseNode {
  type: "ArrayPattern";
  elements: (Pattern | null)[];
  decorators?: Decorator[];
  optional?: boolean;
  typeAnnotation?: TSTypeAnnotation | undefined;
}

export interface ObjectPattern extends BaseNode {
  type: "ObjectPattern";
  properties: (Property | RestElement)[];
  decorators?: Decorator[];
  optional?: boolean;
  typeAnnotation?: TSTypeAnnotation | undefined;
}

export interface AssignmentPattern extends BaseNode {
  type: "AssignmentPattern";
  left: Pattern;
  right: Expression;
  decorators?: Decorator[];
  optional?: boolean;
  typeAnnotation?: TSTypeAnnotation | undefined;
}

export interface RestElement extends BaseNode {
  type: "RestElement";
  argument: Pattern;
  decorators?: Decorator[];
  optional?: boolean;
  typeAnnotation?: TSTypeAnnotation | undefined;
  value?: undefined;
}

export interface ExpressionStatement extends BaseNode {
  type: "ExpressionStatement";
  expression: Expression;
  directive?: string | undefined;
}

export interface BlockStatement extends BaseNode {
  type: "BlockStatement";
  body: Statement[];
}

export interface EmptyStatement extends BaseNode {
  type: "EmptyStatement";
}

export interface DebuggerStatement extends BaseNode {
  type: "DebuggerStatement";
}

export interface VariableDeclaration extends BaseNode {
  type: "VariableDeclaration";
  declarations: VariableDeclarator[];
  kind: "var" | "let" | "const" | "using" | "await using";
  declare?: boolean;
}

export interface VariableDeclarator extends BaseNode {
  type: "VariableDeclarator";
  id: Pattern;
  init: Expression | null;
  definite?: boolean;
}

export interface IfStatement extends BaseNode {
  type: "IfStatement";
  test: Expression;
  consequent: Statement;
  alternate: Statement | null;
}

export interface ForStatement extends BaseNode {
  type: "ForStatement";
  init: VariableDeclaration | Expression | null;
  test: Expression | null;
  update: Expression | null;
  body: Statement;
}

export interface ForInStatement extends BaseNode {
  type: "ForInStatement";
  left: VariableDeclaration | Expression | Pattern;
  right: Expression;
  body: Statement;
}

export interface ForOfStatement extends BaseNode {
  type: "ForOfStatement";
  left: VariableDeclaration | Expression | Pattern;
  right: Expression;
  body: Statement;
  await: boolean;
}

export interface WhileStatement extends BaseNode {
  type: "WhileStatement";
  test: Expression;
  body: Statement;
}

export interface DoWhileStatement extends BaseNode {
  type: "DoWhileStatement";
  body: Statement;
  test: Expression;
}

export interface ReturnStatement extends BaseNode {
  type: "ReturnStatement";
  argument: Expression | null;
}

export interface ThrowStatement extends BaseNode {
  type: "ThrowStatement";
  argument: Expression;
}

export interface BreakStatement extends BaseNode {
  type: "BreakStatement";
  label: Identifier | null;
}

export interface ContinueStatement extends BaseNode {
  type: "ContinueStatement";
  label: Identifier | null;
}

export interface LabeledStatement extends BaseNode {
  type: "LabeledStatement";
  label: Identifier;
  body: Statement;
}

export interface WithStatement extends BaseNode {
  type: "WithStatement";
  object: Expression;
  body: Statement;
}

export interface SwitchStatement extends BaseNode {
  type: "SwitchStatement";
  discriminant: Expression;
  cases: SwitchCase[];
}

export interface SwitchCase extends BaseNode {
  type: "SwitchCase";
  test: Expression | null;
  consequent: Statement[];
}

export interface TryStatement extends BaseNode {
  type: "TryStatement";
  block: BlockStatement;
  handler: CatchClause | null;
  finalizer: BlockStatement | null;
}

export interface CatchClause extends BaseNode {
  type: "CatchClause";
  param: Pattern | null;
  body: BlockStatement;
}

export interface ImportDeclaration extends BaseNode {
  type: "ImportDeclaration";
  specifiers: (ImportSpecifier | ImportDefaultSpecifier | ImportNamespaceSpecifier)[];
  source: Literal;
  attributes: ImportAttribute[];
  phase?: "source" | "defer" | null;
  importKind?: "type" | "value";
}

export interface ImportAttribute extends BaseNode {
  type: "ImportAttribute";
  key: Identifier | Literal;
  value: Literal;
}

export interface ImportDefaultSpecifier extends BaseNode {
  type: "ImportDefaultSpecifier";
  local: Identifier;
}

export interface ImportNamespaceSpecifier extends BaseNode {
  type: "ImportNamespaceSpecifier";
  local: Identifier;
}

export interface ImportSpecifier extends BaseNode {
  type: "ImportSpecifier";
  imported: Identifier | Literal;
  local: Identifier;
  importKind?: "type" | "value";
}

export interface ExportNamedDeclaration extends BaseNode {
  type: "ExportNamedDeclaration";
  declaration: Statement | null;
  specifiers: ExportSpecifier[];
  source: Literal | null;
  attributes: ImportAttribute[];
  exportKind?: "type" | "value";
}

export interface ExportDefaultDeclaration extends BaseNode {
  type: "ExportDefaultDeclaration";
  declaration: Statement | Expression;
  exportKind?: "value";
}

export interface ExportAllDeclaration extends BaseNode {
  type: "ExportAllDeclaration";
  exported: Identifier | Literal | null;
  source: Literal;
  attributes: ImportAttribute[];
  exportKind?: "type" | "value";
}

export interface ExportSpecifier extends BaseNode {
  type: "ExportSpecifier";
  local: Identifier | Literal;
  exported: Identifier | Literal;
  exportKind?: "type" | "value";
}

export interface JSXElement extends BaseNode {
  type: "JSXElement";
  openingElement: JSXOpeningElement;
  closingElement: JSXClosingElement | null;
  children: JSXChild[];
}

export interface JSXFragment extends BaseNode {
  type: "JSXFragment";
  openingFragment: JSXOpeningFragment;
  closingFragment: JSXClosingFragment;
  children: JSXChild[];
}

export interface JSXOpeningElement extends BaseNode {
  type: "JSXOpeningElement";
  name: JSXTagName;
  attributes: (JSXAttribute | JSXSpreadAttribute)[];
  selfClosing: boolean;
  typeArguments?: TSTypeParameterInstantiation | undefined;
}

export interface JSXClosingElement extends BaseNode {
  type: "JSXClosingElement";
  name: JSXTagName;
}

export interface JSXOpeningFragment extends BaseNode {
  type: "JSXOpeningFragment";
}

export interface JSXClosingFragment extends BaseNode {
  type: "JSXClosingFragment";
}

export interface JSXIdentifier extends BaseNode {
  type: "JSXIdentifier";
  name: string;
}

export interface JSXMemberExpression extends BaseNode {
  type: "JSXMemberExpression";
  object: JSXIdentifier | JSXMemberExpression;
  property: JSXIdentifier;
}

export interface JSXNamespacedName extends BaseNode {
  type: "JSXNamespacedName";
  namespace: JSXIdentifier;
  name: JSXIdentifier;
}

export interface JSXAttribute extends BaseNode {
  type: "JSXAttribute";
  name: JSXIdentifier | JSXNamespacedName;
  value: Literal | JSXExpressionContainer | JSXElement | JSXFragment | null;
}

export interface JSXSpreadAttribute extends BaseNode {
  type: "JSXSpreadAttribute";
  argument: Expression;
}

export interface JSXSpreadChild extends BaseNode {
  type: "JSXSpreadChild";
  expression: Expression;
}

export interface JSXExpressionContainer extends BaseNode {
  type: "JSXExpressionContainer";
  expression: Expression | JSXEmptyExpression;
}

export interface JSXEmptyExpression extends BaseNode {
  type: "JSXEmptyExpression";
}

export interface JSXText extends BaseNode {
  type: "JSXText";
  value: string;
  raw: string;
}

export interface TSAsExpression extends BaseNode {
  type: "TSAsExpression";
  expression: Expression;
  typeAnnotation: TypeNode;
}

export interface TSSatisfiesExpression extends BaseNode {
  type: "TSSatisfiesExpression";
  expression: Expression;
  typeAnnotation: TypeNode;
}

export interface TSTypeAssertion extends BaseNode {
  type: "TSTypeAssertion";
  expression: Expression;
  typeAnnotation: TypeNode;
}

export interface TSNonNullExpression extends BaseNode {
  type: "TSNonNullExpression";
  expression: Expression;
}

export interface TSInstantiationExpression extends BaseNode {
  type: "TSInstantiationExpression";
  expression: Expression;
  typeArguments: TSTypeParameterInstantiation;
}

export interface TSParameterProperty extends BaseNode {
  type: "TSParameterProperty";
  parameter: Pattern;
  accessibility: Accessibility | undefined;
  decorators: Decorator[];
  override: boolean;
  readonly: boolean;
  static: false;
}

export interface TSDeclareFunction extends BaseNode {
  type: "TSDeclareFunction";
  id: Identifier | null;
  params: Parameter[];
  body: undefined;
  async: boolean;
  generator: boolean;
  expression: false;
  declare: boolean;
  returnType: TSTypeAnnotation | undefined;
  typeParameters: TSTypeParameterDeclaration | undefined;
}

export interface TSEmptyBodyFunctionExpression extends BaseNode {
  type: "TSEmptyBodyFunctionExpression";
  id: null;
  params: Parameter[];
  body: null;
  async: boolean;
  generator: boolean;
  expression: false;
  declare: boolean;
  returnType: TSTypeAnnotation | undefined;
  typeParameters: TSTypeParameterDeclaration | undefined;
}

export interface TSClassImplements extends BaseNode {
  type: "TSClassImplements";
  expression: Expression;
  typeArguments: TSTypeParameterInstantiation | undefined;
}

export interface TSInterfaceHeritage extends BaseNode {
  type: "TSInterfaceHeritage";
  expression: Expression;
  typeArguments: TSTypeParameterInstantiation | undefined;
}

export interface TSInterfaceDeclaration extends BaseNode {
  type: "TSInterfaceDeclaration";
  id: Identifier;
  body: TSInterfaceBody;
  extends: TSInterfaceHeritage[];
  declare: boolean;
  typeParameters: TSTypeParameterDeclaration | undefined;
}

export interface TSInterfaceBody extends BaseNode {
  type: "TSInterfaceBody";
  body: TypeElement[];
}

export interface TSTypeAliasDeclaration extends BaseNode {
  type: "TSTypeAliasDeclaration";
  id: Identifier;
  typeAnnotation: TypeNode;
  declare: boolean;
  typeParameters: TSTypeParameterDeclaration | undefined;
}

export interface TSEnumDeclaration extends BaseNode {
  type: "TSEnumDeclaration";
  id: Identifier;
  body: TSEnumBody;
  const: boolean;
  declare: boolean;
}

export interface TSEnumBody extends BaseNode {
  type: "TSEnumBody";
  members: TSEnumMember[];
}

export interface TSEnumMember extends BaseNode {
  type: "TSEnumMember";
  id: Expression;
  initializer: Expression | undefined;
  computed: boolean;
}

export interface TSModuleDeclaration extends BaseNode {
  type: "TSModuleDeclaration";
  id: Identifier | Literal | TSQualifiedName | MemberExpression;
  body: TSModuleBlock | undefined;
  kind: "namespace" | "module" | "global";
  global: boolean;
  declare: boolean;
}

export interface TSModuleBlock extends BaseNode {
  type: "TSModuleBlock";
  body: (Statement | ModuleDeclaration)[];
}

export interface TSImportEqualsDeclaration extends BaseNode {
  type: "TSImportEqualsDeclaration";
  id: Identifier;
  moduleReference: EntityName | TSExternalModuleReference;
  importKind: "type" | "value";
}

export interface TSExternalModuleReference extends BaseNode {
  type: "TSExternalModuleReference";
  expression: Literal;
}

export interface TSExportAssignment extends BaseNode {
  type: "TSExportAssignment";
  expression: Expression;
}

export interface TSNamespaceExportDeclaration extends BaseNode {
  type: "TSNamespaceExportDeclaration";
  id: Identifier;
}

export interface TSTypeAnnotation extends BaseNode {
  type: "TSTypeAnnotation";
  typeAnnotation: TypeNode;
}

export interface TSTypeParameterDeclaration extends BaseNode {
  type: "TSTypeParameterDeclaration";
  params: TSTypeParameter[];
}

export interface TSTypeParameterInstantiation extends BaseNode {
  type: "TSTypeParameterInstantiation";
  params: TypeNode[];
}

export interface TSTypeParameter extends BaseNode {
  type: "TSTypeParameter";
  name: Identifier;
  constraint: TypeNode | undefined;
  default: TypeNode | undefined;
  in: boolean;
  out: boolean;
  const: boolean;
}

export interface TSAnyKeyword extends BaseNode {
  type: "TSAnyKeyword";
}

export interface TSBigIntKeyword extends BaseNode {
  type: "TSBigIntKeyword";
}

export interface TSBooleanKeyword extends BaseNode {
  type: "TSBooleanKeyword";
}

export interface TSIntrinsicKeyword extends BaseNode {
  type: "TSIntrinsicKeyword";
}

export interface TSNeverKeyword extends BaseNode {
  type: "TSNeverKeyword";
}

export interface TSNullKeyword extends BaseNode {
  type: "TSNullKeyword";
}

export interface TSNumberKeyword extends BaseNode {
  type: "TSNumberKeyword";
}

export interface TSObjectKeyword extends BaseNode {
  type: "TSObjectKeyword";
}

export interface TSStringKeyword extends BaseNode {
  type: "TSStringKeyword";
}

export interface TSSymbolKeyword extends BaseNode {
  type: "TSSymbolKeyword";
}

export interface TSUndefinedKeyword extends BaseNode {
  type: "TSUndefinedKeyword";
}

export interface TSUnknownKeyword extends BaseNode {
  type: "TSUnknownKeyword";
}

export interface TSVoidKeyword extends BaseNode {
  type: "TSVoidKeyword";
}

export interface TSThisType extends BaseNode {
  type: "TSThisType";
}

export interface TSQualifiedName extends BaseNode {
  type: "TSQualifiedName";
  left: EntityName;
  right: Identifier;
}

export interface TSTypeReference extends BaseNode {
  type: "TSTypeReference";
  typeName: EntityName;
  typeArguments: TSTypeParameterInstantiation | undefined;
}

export interface TSTypeQuery extends BaseNode {
  type: "TSTypeQuery";
  exprName: EntityName | TSImportType;
  typeArguments: TSTypeParameterInstantiation | undefined;
}

export interface TSImportType extends BaseNode {
  type: "TSImportType";
  source: TypeNode | Literal;
  options: ObjectExpression | null;
  qualifier: EntityName | null;
  typeArguments: TSTypeParameterInstantiation | null;
}

export interface TSLiteralType extends BaseNode {
  type: "TSLiteralType";
  literal: Literal | TemplateLiteral | UnaryExpression;
}

export interface TSTemplateLiteralType extends BaseNode {
  type: "TSTemplateLiteralType";
  quasis: TemplateElement[];
  types: TypeNode[];
}

export interface TSArrayType extends BaseNode {
  type: "TSArrayType";
  elementType: TypeNode;
}

export interface TSIndexedAccessType extends BaseNode {
  type: "TSIndexedAccessType";
  objectType: TypeNode;
  indexType: TypeNode;
}

export interface TSTupleType extends BaseNode {
  type: "TSTupleType";
  elementTypes: TypeNode[];
}

export interface TSNamedTupleMember extends BaseNode {
  type: "TSNamedTupleMember";
  label: Identifier;
  elementType: TypeNode;
  optional: boolean;
}

export interface TSOptionalType extends BaseNode {
  type: "TSOptionalType";
  typeAnnotation: TypeNode;
}

export interface TSRestType extends BaseNode {
  type: "TSRestType";
  typeAnnotation: TypeNode;
}

export interface TSUnionType extends BaseNode {
  type: "TSUnionType";
  types: TypeNode[];
}

export interface TSIntersectionType extends BaseNode {
  type: "TSIntersectionType";
  types: TypeNode[];
}

/** Only with `preserveParens`. */
export interface TSParenthesizedType extends BaseNode {
  type: "TSParenthesizedType";
  typeAnnotation: TypeNode;
}

export interface TSConditionalType extends BaseNode {
  type: "TSConditionalType";
  checkType: TypeNode;
  extendsType: TypeNode;
  trueType: TypeNode;
  falseType: TypeNode;
}

export interface TSInferType extends BaseNode {
  type: "TSInferType";
  typeParameter: TSTypeParameter;
}

export interface TSTypeOperator extends BaseNode {
  type: "TSTypeOperator";
  operator: "keyof" | "unique" | "readonly";
  typeAnnotation: TypeNode;
}

export interface TSTypePredicate extends BaseNode {
  type: "TSTypePredicate";
  parameterName: Identifier | TSThisType;
  typeAnnotation: TSTypeAnnotation | null;
  asserts: boolean;
}

export interface TSFunctionType extends BaseNode {
  type: "TSFunctionType";
  params: Parameter[];
  returnType: TSTypeAnnotation | undefined;
  typeParameters: TSTypeParameterDeclaration | undefined;
}

export interface TSConstructorType extends BaseNode {
  type: "TSConstructorType";
  params: Parameter[];
  returnType: TSTypeAnnotation | undefined;
  typeParameters: TSTypeParameterDeclaration | undefined;
  abstract: boolean;
}

export interface TSMappedType extends BaseNode {
  type: "TSMappedType";
  key: Identifier;
  constraint: TypeNode;
  nameType: TypeNode | null;
  typeAnnotation: TypeNode | undefined;
  optional: boolean | "+" | "-";
  readonly: true | "+" | "-" | undefined;
}

export interface TSTypeLiteral extends BaseNode {
  type: "TSTypeLiteral";
  members: TypeElement[];
}

export interface TSPropertySignature extends BaseNode {
  type: "TSPropertySignature";
  key: Expression;
  typeAnnotation: TSTypeAnnotation | undefined;
  computed: boolean;
  optional: boolean;
  readonly: boolean;
  static: false;
  accessibility: undefined;
}

export interface TSMethodSignature extends BaseNode {
  type: "TSMethodSignature";
  key: Expression;
  params: Parameter[];
  returnType: TSTypeAnnotation | undefined;
  typeParameters: TSTypeParameterDeclaration | undefined;
  kind: "method" | "get" | "set";
  computed: boolean;
  optional: boolean;
  readonly: false;
  static: boolean;
  accessibility: undefined;
}

export interface TSCallSignatureDeclaration extends BaseNode {
  type: "TSCallSignatureDeclaration";
  params: Parameter[];
  returnType: TSTypeAnnotation | undefined;
  typeParameters: TSTypeParameterDeclaration | undefined;
}

export interface TSConstructSignatureDeclaration extends BaseNode {
  type: "TSConstructSignatureDeclaration";
  params: Parameter[];
  returnType: TSTypeAnnotation | undefined;
  typeParameters: TSTypeParameterDeclaration | undefined;
}

export interface TSIndexSignature extends BaseNode {
  type: "TSIndexSignature";
  parameters: Identifier[];
  typeAnnotation: TSTypeAnnotation | undefined;
  readonly: boolean;
  static: boolean;
  accessibility: Accessibility | undefined;
}

export type BinaryOperator =
  | "==" | "!=" | "===" | "!==" | "<" | "<=" | ">" | ">=" | "<<" | ">>" | ">>>" | "+" | "-" | "*" | "/" | "%" | "**" | "|" | "^" | "&" | "in"
  | "instanceof";

export type AssignmentOperator =
  | "=" | "+=" | "-=" | "*=" | "/=" | "%=" | "**=" | "<<=" | ">>=" | ">>>=" | "|=" | "^=" | "&=" | "||=" | "&&=" | "??=";

export type Accessibility = "public" | "protected" | "private";

export type EntityName = Identifier | ThisExpression | TSQualifiedName | TSImportType;

export type Pattern = Identifier | ObjectPattern | ArrayPattern | RestElement | AssignmentPattern | Expression;

export type Parameter = Pattern | TSParameterProperty;

export type ClassElement =
  | MethodDefinition
  | PropertyDefinition
  | AccessorProperty
  | StaticBlock
  | TSAbstractMethodDefinition
  | TSAbstractPropertyDefinition
  | TSAbstractAccessorProperty
  | TSIndexSignature;

export type ModuleDeclaration =
  | ImportDeclaration
  | ExportNamedDeclaration
  | ExportDefaultDeclaration
  | ExportAllDeclaration
  | TSExportAssignment
  | TSNamespaceExportDeclaration;

export type JSXTagName = JSXIdentifier | JSXMemberExpression | JSXNamespacedName;

export type JSXChild = JSXText | JSXExpressionContainer | JSXSpreadChild | JSXElement | JSXFragment;

export type TypeElement =
  | TSPropertySignature
  | TSMethodSignature
  | TSCallSignatureDeclaration
  | TSConstructSignatureDeclaration
  | TSIndexSignature;

export type Expression =
  | Identifier
  | Literal
  | TemplateLiteral
  | MetaProperty
  | JSXElement
  | JSXFragment
  | TSTypeAssertion
  | ThisExpression
  | TaggedTemplateExpression
  | ArrayExpression
  | ObjectExpression
  | SequenceExpression
  | ParenthesizedExpression
  | UnaryExpression
  | UpdateExpression
  | BinaryExpression
  | LogicalExpression
  | AssignmentExpression
  | ConditionalExpression
  | MemberExpression
  | CallExpression
  | NewExpression
  | ChainExpression
  | AwaitExpression
  | YieldExpression
  | ImportExpression
  | FunctionExpression
  | ArrowFunctionExpression
  | ClassExpression
  | TSAsExpression
  | TSSatisfiesExpression
  | TSNonNullExpression
  | TSInstantiationExpression;

export type Statement =
  | ExpressionStatement
  | BlockStatement
  | EmptyStatement
  | DebuggerStatement
  | IfStatement
  | ForStatement
  | ForInStatement
  | ForOfStatement
  | WhileStatement
  | DoWhileStatement
  | ReturnStatement
  | ThrowStatement
  | BreakStatement
  | ContinueStatement
  | LabeledStatement
  | WithStatement
  | SwitchStatement
  | TryStatement
  | VariableDeclaration
  | FunctionDeclaration
  | ClassDeclaration
  | TSDeclareFunction
  | TSInterfaceDeclaration
  | TSTypeAliasDeclaration
  | TSEnumDeclaration
  | TSModuleDeclaration
  | TSImportEqualsDeclaration;

export type TypeNode =
  | TSAnyKeyword
  | TSBigIntKeyword
  | TSBooleanKeyword
  | TSIntrinsicKeyword
  | TSNeverKeyword
  | TSNullKeyword
  | TSNumberKeyword
  | TSObjectKeyword
  | TSStringKeyword
  | TSSymbolKeyword
  | TSUndefinedKeyword
  | TSUnknownKeyword
  | TSVoidKeyword
  | TSThisType
  | TSImportType
  | TSLiteralType
  | TSTemplateLiteralType
  | TSArrayType
  | TSIndexedAccessType
  | TSTupleType
  | TSOptionalType
  | TSRestType
  | TSUnionType
  | TSIntersectionType
  | TSParenthesizedType
  | TSConditionalType
  | TSInferType
  | TSFunctionType
  | TSConstructorType
  | TSMappedType
  | TSTypeReference
  | TSTypeQuery
  | TSTypeOperator
  | TSTypePredicate
  | TSTypeLiteral
  | TSNamedTupleMember;

export type Node =
  | Program
  | Identifier
  | PrivateIdentifier
  | ThisExpression
  | Super
  | Literal
  | TemplateLiteral
  | TemplateElement
  | TaggedTemplateExpression
  | ArrayExpression
  | SpreadElement
  | ObjectExpression
  | Property
  | SequenceExpression
  | ParenthesizedExpression
  | UnaryExpression
  | UpdateExpression
  | BinaryExpression
  | LogicalExpression
  | AssignmentExpression
  | ConditionalExpression
  | MemberExpression
  | CallExpression
  | NewExpression
  | ChainExpression
  | AwaitExpression
  | YieldExpression
  | ImportExpression
  | MetaProperty
  | FunctionDeclaration
  | FunctionExpression
  | ArrowFunctionExpression
  | ClassDeclaration
  | ClassExpression
  | ClassBody
  | MethodDefinition
  | TSAbstractMethodDefinition
  | PropertyDefinition
  | AccessorProperty
  | TSAbstractPropertyDefinition
  | TSAbstractAccessorProperty
  | StaticBlock
  | Decorator
  | ArrayPattern
  | ObjectPattern
  | AssignmentPattern
  | RestElement
  | ExpressionStatement
  | BlockStatement
  | EmptyStatement
  | DebuggerStatement
  | VariableDeclaration
  | VariableDeclarator
  | IfStatement
  | ForStatement
  | ForInStatement
  | ForOfStatement
  | WhileStatement
  | DoWhileStatement
  | ReturnStatement
  | ThrowStatement
  | BreakStatement
  | ContinueStatement
  | LabeledStatement
  | WithStatement
  | SwitchStatement
  | SwitchCase
  | TryStatement
  | CatchClause
  | ImportDeclaration
  | ImportAttribute
  | ImportDefaultSpecifier
  | ImportNamespaceSpecifier
  | ImportSpecifier
  | ExportNamedDeclaration
  | ExportDefaultDeclaration
  | ExportAllDeclaration
  | ExportSpecifier
  | JSXElement
  | JSXFragment
  | JSXOpeningElement
  | JSXClosingElement
  | JSXOpeningFragment
  | JSXClosingFragment
  | JSXIdentifier
  | JSXMemberExpression
  | JSXNamespacedName
  | JSXAttribute
  | JSXSpreadAttribute
  | JSXSpreadChild
  | JSXExpressionContainer
  | JSXEmptyExpression
  | JSXText
  | TSAsExpression
  | TSSatisfiesExpression
  | TSTypeAssertion
  | TSNonNullExpression
  | TSInstantiationExpression
  | TSParameterProperty
  | TSDeclareFunction
  | TSEmptyBodyFunctionExpression
  | TSClassImplements
  | TSInterfaceHeritage
  | TSInterfaceDeclaration
  | TSInterfaceBody
  | TSTypeAliasDeclaration
  | TSEnumDeclaration
  | TSEnumBody
  | TSEnumMember
  | TSModuleDeclaration
  | TSModuleBlock
  | TSImportEqualsDeclaration
  | TSExternalModuleReference
  | TSExportAssignment
  | TSNamespaceExportDeclaration
  | TSTypeAnnotation
  | TSTypeParameterDeclaration
  | TSTypeParameterInstantiation
  | TSTypeParameter
  | TSAnyKeyword
  | TSBigIntKeyword
  | TSBooleanKeyword
  | TSIntrinsicKeyword
  | TSNeverKeyword
  | TSNullKeyword
  | TSNumberKeyword
  | TSObjectKeyword
  | TSStringKeyword
  | TSSymbolKeyword
  | TSUndefinedKeyword
  | TSUnknownKeyword
  | TSVoidKeyword
  | TSThisType
  | TSQualifiedName
  | TSTypeReference
  | TSTypeQuery
  | TSImportType
  | TSLiteralType
  | TSTemplateLiteralType
  | TSArrayType
  | TSIndexedAccessType
  | TSTupleType
  | TSNamedTupleMember
  | TSOptionalType
  | TSRestType
  | TSUnionType
  | TSIntersectionType
  | TSParenthesizedType
  | TSConditionalType
  | TSInferType
  | TSTypeOperator
  | TSTypePredicate
  | TSFunctionType
  | TSConstructorType
  | TSMappedType
  | TSTypeLiteral
  | TSPropertySignature
  | TSMethodSignature
  | TSCallSignatureDeclaration
  | TSConstructSignatureDeclaration
  | TSIndexSignature;
