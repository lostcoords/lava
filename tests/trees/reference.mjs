import { createRequire } from "node:module";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";

const ts = createRequire(import.meta.url)("../../target/corpus/typescript/lib/typescript.js");
const K = ts.SyntaxKind;

const LEAVES = new Map([
  [K.ThisKeyword, "This"],
  [K.NullKeyword, "Null"],
  [K.TrueKeyword, "True"],
  [K.FalseKeyword, "False"],
  [K.NumericLiteral, "Number"],
  [K.BigIntLiteral, "BigInt"],
  [K.StringLiteral, "String"],
  [K.RegularExpressionLiteral, "RegExp"],
  [K.SuperKeyword, "Super"],
  [K.TemplateHead, "TemplateElement"],
  [K.TemplateMiddle, "TemplateElement"],
  [K.TemplateTail, "TemplateElement"],
]);
const LOGICAL = new Set([K.BarBarToken, K.AmpersandAmpersandToken, K.QuestionQuestionToken]);

const isChainEnd = (node) => ts.isOptionalChain(node) && !(ts.isOptionalChain(node.parent) && node.parent.expression === node);
const isAssignment = (kind) => kind >= K.FirstAssignment && kind <= K.LastAssignment;

const VARIABLES = new Map([[ts.NodeFlags.None, "Var"], [ts.NodeFlags.Let, "Let"], [ts.NodeFlags.Const, "Const"],
  [ts.NodeFlags.Using, "Using"], [ts.NodeFlags.AwaitUsing, "AwaitUsing"]]);

const MAKES_NAME = new Set([
  K.ImportClause, K.NamespaceImport, K.ImportSpecifier,
  K.VariableDeclaration, K.BindingElement, K.Parameter, K.FunctionDeclaration, K.FunctionExpression,
  K.ClassDeclaration, K.ClassExpression, K.EnumDeclaration, K.ImportEqualsDeclaration,
]);

const isMethod = (node) => ts.isMethodDeclaration(node) || ts.isAccessor(node) || ts.isPropertyDeclaration(node) || ts.isTypeElement(node);

function nameKind(node) {
  const parent = node.parent;
  if (ts.isPropertyAccessExpression(parent) && parent.name === node) return "Name";
  if (ts.isLabeledStatement(parent) || ts.isBreakOrContinueStatement(parent)) return "Label";
  if (ts.isBindingElement(parent) && parent.propertyName === node) return "Name";
  if (ts.isPropertyAssignment(parent) && parent.name === node) return "Name";
  if (isMethod(parent) && parent.name === node) return "Name";
  if (ts.isExportSpecifier(parent)) return isLocalExport(parent, node) ? "Reference" : "Name";
  if (ts.isImportSpecifier(parent) && parent.propertyName === node) return "Name";
  if (ts.isNamespaceExport(parent) || ts.isImportAttribute(parent)) return "Name";
  if (ts.isTypeElement(parent) && parent.name === node) return "Name";
  if (MAKES_NAME.has(parent.kind) && parent.name === node) return "Binding";
  return "Reference";
}

const isWrapper = (node) => ts.isParenthesizedExpression(node) || ts.isNonNullExpression(node) || ts.isAsExpression(node)
  || ts.isSatisfiesExpression(node) || ts.isTypeAssertionExpression(node);

/** Whether a `break` or `continue` in it names the label. No label in it can have the same name, but in a function. */
function isUsedLabel(labeled) {
  const uses = (node) => !ts.isFunctionLike(node) && !ts.isClassStaticBlockDeclaration(node)
    && ((ts.isBreakOrContinueStatement(node) && node.label?.text === labeled.label.text) || ts.forEachChild(node, uses) === true);
  return uses(labeled.statement);
}

/** Whether a reference is written, or read and written. TypeScript sees no write in `(a as A) = b`, and no read in `a ||= b`. */
function accessOf(node) {
  let whole = node;
  while (isWrapper(whole.parent)) whole = whole.parent;
  const kind = ts.getAssignmentTargetKind(whole);
  if (kind === 0) return "";
  const { parent } = whole;
  const isLogical = ts.isBinaryExpression(parent) && ts.isLogicalOrCoalescingAssignmentOperator(parent.operatorToken.kind);
  return kind === 2 || isLogical ? "read_write" : "write";
}

/** The name of a variable of this file, not of another module. */
function isLocalExport(specifier, name) {
  return !specifier.parent.parent.moduleSpecifier && (specifier.propertyName ?? specifier.name) === name;
}

/** A node of ours that TypeScript does not have. */
const made = (kind, start, end, children, detail = "") => ({ made: [kind, detail, children], start, end });

const some = (...nodes) => nodes.filter((node) => node);

const tokenOf = (node, kind) => node.getChildren().find((child) => child.kind === kind);

const computed = (name) => (ts.isComputedPropertyName(name) ? name.expression : name);

/** A name with the value it has when none is given. */
function withDefault(target, start, value) {
  return value ? made("Default", start, value.end, [target, value]) : target;
}

function bindingElement(node) {
  if (node.dotDotDotToken) return ["Rest", "", [node.name]];
  const start = node.name.getStart();
  const value = withDefault(node.name, start, node.initializer);
  if (ts.isArrayBindingPattern(node.parent)) return value.made ? [value.made[0], "", value.made[2]] : null;
  const isShorthand = !node.propertyName;
  const key = isShorthand ? made("Name", start, node.name.end, []) : computed(node.propertyName);
  const isComputed = !isShorthand && ts.isComputedPropertyName(node.propertyName);
  const detail = [isComputed ? "computed" : "", isShorthand ? "shorthand" : ""].filter(Boolean).join(" ");
  return ["PatternProperty", detail, [key, value]];
}

/** Our kind, detail and children of a node of TypeScript, or null when the grammar does not have it yet. */
function shape(node, isInner = false) {
  if (node.made) return node.made;
  if (!isInner && ts.isStatement(node) && isExported(node)) return exported(node);
  const leaf = LEAVES.get(node.kind);
  if (leaf === "RegExp") return [leaf, `flags ${node.getStart() + node.text.lastIndexOf("/") + 1}`, []];
  if (leaf) return [leaf, "", []];
  if (KEYWORD_TYPES.has(node.kind)) return ["KeywordType", ts.tokenToString(node.kind), []];
  const optional = node.questionDotToken ? "optional" : "";
  switch (node.kind) {
    case K.Identifier: {
      if (node.getText().includes("\\")) return null;
      const kind = nameKind(node);
      return [kind, kind === "Reference" ? accessOf(node) : "", []];
    }
    case K.OmittedExpression: return ["Hole", "", []];
    case K.ArrayLiteralExpression: return ["Array", "", node.elements];
    case K.SpreadElement: return ["Spread", "", [node.expression]];
    case K.ParenthesizedExpression: return ["Parenthesized", "", [node.expression]];
    case K.DeleteExpression: return ["Unary", "delete", [node.expression]];
    case K.TypeOfExpression: return ["Unary", "typeof", [node.expression]];
    case K.VoidExpression: return ["Unary", "void", [node.expression]];
    case K.PostfixUnaryExpression: return ["Update", ts.tokenToString(node.operator), [node.operand]];
    case K.PrefixUnaryExpression: {
      const text = ts.tokenToString(node.operator);
      return text === "++" || text === "--" ? ["Update", `prefix ${text}`, [node.operand]] : ["Unary", text, [node.operand]];
    }
    case K.ConditionalExpression: return ["Conditional", "", [node.condition, node.whenTrue, node.whenFalse]];
    case K.PropertyAccessExpression: return ["Member", optional, [node.expression, node.name]];
    case K.ElementAccessExpression: return ["Index", optional, [node.expression, node.argumentExpression]];
    case K.CallExpression:
      return importCall(node) ?? ["Call", optional, [instantiated(node, node.expression), ...node.arguments]];
    case K.NewExpression: return ["New", "", [instantiated(node, node.expression), ...(node.arguments ?? [])]];
    case K.ClassDeclaration: return decorated(node, () => modified(node, classShape(node, "ClassDeclaration")));
    case K.Decorator: return ["Decorator", "", [node.expression]];
    case K.ImportDeclaration: return importShape(node);
    case K.NamespaceImport: return ["ImportNamespace", "", [node.name]];
    case K.ImportSpecifier: return specifier(node, "ImportSpecifier");
    case K.ExportSpecifier: return specifier(node, "ExportSpecifier");
    case K.ImportAttribute: return ["ImportAttribute", "", [node.name, node.value]];
    case K.ExportDeclaration: return exportShape(node);
    case K.ExportAssignment: return [node.isExportEquals ? "ExportEquals" : "ExportDefault", "", [node.expression]];
    case K.ClassExpression: return decorated(node, () => classShape(node, "ClassExpression"));
    case K.Constructor:
    case K.PropertyDeclaration: return decorated(node, () => classMember(node));
    case K.ClassStaticBlockDeclaration: return ["StaticBlock", "", node.body.statements];
    case K.PrivateIdentifier: return ["PrivateName", "", []];
    case K.NoSubstitutionTemplateLiteral: return ["Template", "", [{ ...made("TemplateElement", node.getStart(), node.end, []), part: node }]];
    case K.TemplateExpression: return ["Template", "", [node.head, ...node.templateSpans.flatMap((span) => [span.expression, span.literal])]];
    case K.TaggedTemplateExpression: return ["TaggedTemplate", "", [instantiated(node, node.tag), node.template]];
    case K.MetaProperty: return metaProperty(node);
    case K.FunctionDeclaration: return modified(node, [node.body ? "FunctionDeclaration" : "FunctionOverload", "", some(node.name, ...functionParts(node))]);
    case K.FunctionExpression: return ["FunctionExpression", "", some(node.name, ...functionParts(node))];
    case K.ArrowFunction: return ["Arrow", "", functionParts(node)];
    case K.AwaitExpression: return ["Await", "", [node.expression]];
    case K.YieldExpression: return ["Yield", node.asteriskToken ? "delegate" : "", some(node.expression)];
    case K.ObjectLiteralExpression: return ["Object", "", node.properties];
    case K.SpreadAssignment: return ["Spread", "", [node.expression]];
    case K.PropertyAssignment:
    case K.ShorthandPropertyAssignment: return property(node, "Property", node.initializer);
    case K.MethodDeclaration:
    case K.GetAccessor:
    case K.SetAccessor: return ts.isObjectLiteralExpression(node.parent) ? objectMethod(node) : decorated(node, () => classMember(node));
    case K.Block: return ["Block", "", node.statements];
    case K.DebuggerStatement: return ["Debugger", "", []];
    case K.VariableStatement: return modified(node, shape(node.declarationList));
    case K.VariableDeclarationList: {
      const kind = VARIABLES.get(node.flags & ts.NodeFlags.BlockScoped);
      return kind ? ["Variables", kind, node.declarations] : null;
    }
    case K.VariableDeclaration: {
      if (ts.isCatchClause(node.parent)) return null;
      return ["Declarator", "", some(typed(node.name, node), node.initializer)];
    }
    case K.ArrayBindingPattern: return ["ArrayPattern", "", node.elements.map(arrayItem)];
    case K.ObjectBindingPattern: return ["ObjectPattern", "", node.elements];
    case K.BindingElement: return bindingElement(node);
    case K.IfStatement: return ["If", "", some(node.expression, node.thenStatement, node.elseStatement)];
    case K.WhileStatement: return ["While", "", [node.expression, node.statement]];
    case K.DoStatement: return ["DoWhile", "", [node.statement, node.expression]];
    case K.WithStatement: return ["With", "", [node.expression, node.statement]];
    case K.ReturnStatement: return ["Return", "", some(node.expression)];
    case K.ThrowStatement: return ["Throw", "", [node.expression]];
    case K.BreakStatement: return ["Break", "", some(node.label)];
    case K.ContinueStatement: return ["Continue", "", some(node.label)];
    case K.LabeledStatement: return ["Labeled", isUsedLabel(node) ? "used" : "", [node.label, node.statement]];
    case K.SwitchStatement: return ["Switch", "", [node.expression, ...node.caseBlock.clauses]];
    case K.CaseClause: return ["Case", "", [node.expression, ...node.statements]];
    case K.DefaultClause: return ["Case", "", node.statements];
    case K.TryStatement: return ["Try", "", some(node.tryBlock, node.catchClause, node.finallyBlock)];
    case K.CatchClause: return ["Catch", "", some(node.variableDeclaration && typed(node.variableDeclaration.name, node.variableDeclaration), node.block)];
    case K.ForInStatement: return ["ForIn", "", [pattern(node.initializer), node.expression, node.statement]];
    case K.ForOfStatement: return [node.awaitModifier ? "ForAwait" : "ForOf", "", [pattern(node.initializer), node.expression, node.statement]];
    case K.ForStatement: {
      const open = tokenOf(node, K.OpenParenToken);
      const close = tokenOf(node, K.CloseParenToken);
      const clauses = some(node.initializer, node.condition, node.incrementor);
      return ["For", "", [made("ForClauses", open.getStart(), close.end, clauses), node.statement]];
    }
    case K.EmptyStatement: return ["Empty", "", []];
    case K.ExpressionStatement: return ["ExpressionStatement", "", [node.expression]];
    case K.SourceFile: return ["Program", "", withDirectives(node.statements)];
    case K.BinaryExpression: {
      const kind = node.operatorToken.kind;
      if (kind === K.CommaToken) return ["Sequence", "", sequence(node)];
      const name = isAssignment(kind) ? "Assignment" : LOGICAL.has(kind) ? "Logical" : "Binary";
      return [name, ts.tokenToString(kind), [kind === K.EqualsToken ? pattern(node.left) : node.left, node.right]];
    }
    default: return jsxShape(node) ?? typeShape(node);
  }
}

const KEYWORD_TYPES = new Set([
  K.AnyKeyword, K.UnknownKeyword, K.NumberKeyword, K.BigIntKeyword, K.BooleanKeyword, K.StringKeyword, K.SymbolKeyword,
  K.ObjectKeyword, K.VoidKeyword, K.NeverKeyword, K.UndefinedKeyword, K.IntrinsicKeyword,
]);

const isLast = (opening) => ts.isJsxSelfClosingElement(opening);

/** The name of an element: a variable, unless it starts with a small letter or has a hyphen. */
function tagName(node) {
  const at = (kind) => made(kind, node.getStart(), node.end, []);
  if (ts.isJsxNamespacedName(node)) return node;
  if (ts.isPropertyAccessExpression(node)) return made("Member", node.getStart(), node.end, [tagObject(node.expression), leafOf("Name", node.name)]);
  if (node.kind === K.ThisKeyword) return at("This");
  return at(/^[a-z]|-/.test(node.text) ? "JsxName" : "Reference");
}

/** In `<a.b>` the first name is a variable, whatever its letters. */
function tagObject(node) {
  if (!ts.isIdentifier(node) || node.text.includes("-")) return tagName(node);
  return leafOf("Reference", node);
}

function openingTag(node) {
  const name = tagName(node.tagName);
  const types = node.typeArguments;
  const whole = types ? made("Instantiation", name.start ?? name.getStart(), angleEnd(node, types), [name, ...types], typesStart(node)) : name;
  return made("JsxOpening", node.getStart(), node.end, [whole, ...node.attributes.properties], isLast(node) ? "closed" : "");
}

const attributeName = (name) => (ts.isJsxNamespacedName(name) ? name : leafOf("JsxName", name));

function jsxShape(node) {
  switch (node.kind) {
    case K.JsxElement: return ["JsxElement", "", [openingTag(node.openingElement), ...node.children, tagName(node.closingElement.tagName)]];
    case K.JsxSelfClosingElement: return ["JsxElement", "", [openingTag(node)]];
    case K.JsxFragment: return ["JsxFragment", "", node.children];
    case K.JsxNamespacedName: return ["JsxNamespacedName", "", [leafOf("JsxName", node.namespace), leafOf("JsxName", node.name)]];
    case K.JsxText: return ["JsxText", "", []];
    case K.JsxExpression: return [node.dotDotDotToken ? "JsxSpread" : "JsxExpression", "", some(node.expression)];
    case K.JsxSpreadAttribute: return ["JsxSpread", "", [node.expression]];
    case K.JsxAttribute: {
      const { initializer } = node;
      const value = initializer && ts.isStringLiteral(initializer) ? leafOf("JsxString", initializer) : initializer;
      return ["JsxAttribute", "", some(attributeName(node.name), value)];
    }
    default: return null;
  }
}

/** What only TypeScript has: types, their declarations, and expressions with types. */
function typeShape(node) {
  const isOptional = node.questionToken && "optional";
  const isReadonly = node.modifiers?.some((modifier) => modifier.kind === K.ReadonlyKeyword) && "readonly";
  const isComputed = node.name && ts.isComputedPropertyName(node.name) && "computed";
  switch (node.kind) {
    case K.AsExpression: return ["As", "", [node.expression, node.type]];
    case K.SatisfiesExpression: return ["Satisfies", "", [node.expression, node.type]];
    case K.NonNullExpression: return ["NonNull", "", [node.expression]];
    case K.TypeAssertionExpression: return ["TypeAssertion", "", [node.type, node.expression]];
    case K.ExpressionWithTypeArguments: return ["Instantiation", typesStart(node), [node.expression, ...node.typeArguments]];
    case K.ThisType: return ["This", "", []];
    case K.LiteralType: return shape(node.literal);
    case K.TemplateLiteralType: return ["Template", "", [node.head, ...node.templateSpans.flatMap((span) => [span.type, span.literal])]];
    case K.TypeReference: return typeReference(node, entity(node.typeName));
    case K.ArrayType: return ["ArrayType", "", [node.elementType]];
    case K.IndexedAccessType: return ["IndexedType", "", [node.objectType, node.indexType]];
    case K.TupleType: return ["TupleType", "", node.elements];
    case K.NamedTupleMember: {
      const member = ["TupleMember", words(isOptional), [leafOf("Name", node.name), node.type]];
      return node.dotDotDotToken ? ["RestType", "", [made(member[0], node.name.getStart(), node.end, member[2], member[1])]] : member;
    }
    case K.OptionalType: return ["OptionalType", "", [node.type]];
    case K.RestType: return ["RestType", "", [node.type]];
    case K.UnionType: return ["UnionType", "", node.types];
    case K.IntersectionType: return ["IntersectionType", "", node.types];
    case K.ParenthesizedType: return ["ParenthesizedType", "", [node.type]];
    case K.ConditionalType: {
      const condition = made("TypeExtends", node.checkType.getStart(), node.extendsType.end, [node.checkType, node.extendsType]);
      return ["ConditionalType", "", [condition, node.trueType, node.falseType]];
    }
    case K.FunctionType: return ["FunctionType", "", [signature(node)]];
    case K.ConstructorType: return ["FunctionType", words("constructor", node.modifiers && "abstract"), [signature(node)]];
    case K.TypeOperator: return ["TypeOperator", ts.tokenToString(node.operator), [node.type]];
    case K.TypeQuery: return ["TypeQuery", "", [entity(node.exprName, undefined, "Reference"), ...(node.typeArguments ?? [])]];
    case K.InferType: return ["InferType", "", [node.typeParameter]];
    case K.ImportType: return importType(node);
    case K.TypePredicate: {
      const parameter = ts.isIdentifier(node.parameterName) ? leafOf("Reference", node.parameterName) : node.parameterName;
      return ["TypePredicate", words(node.assertsModifier && "asserts"), some(parameter, node.type)];
    }
    case K.MappedType: {
      const { name, constraint } = node.typeParameter;
      const end = (node.nameType ?? constraint).end;
      const key = made("MappedKey", name.getStart(), end, some(leafOf("Binding", name), constraint, node.nameType), words(node.nameType && "as"));
      return ["MappedType", words(mark(node.readonlyToken, "readonly"), mark(node.questionToken, "optional")), some(key, node.type)];
    }
    case K.TypeLiteral: return ["TypeLiteral", "", node.members];
    case K.TypeParameter: {
      const plain = ["TypeParameter", words(node.constraint && "constraint", node.default && "default"),
        some(leafOf("Binding", node.name), node.constraint, node.default)];
      return modified(node, plain);
    }
    case K.PropertySignature: return ["PropertySignature", words(isComputed, isOptional, isReadonly), some(computed(node.name), node.type)];
    case K.MethodSignature: return methodSignature(node, computed(node.name), "Method");
    case K.CallSignature: return ["CallSignature", "", [signature(node)]];
    case K.ConstructSignature: return ["CallSignature", "constructor", [signature(node)]];
    case K.IndexSignature: {
      const isStatic = node.modifiers?.some((modifier) => modifier.kind === K.StaticKeyword) && "static";
      return ["IndexSignature", words(isReadonly, isStatic), some(...node.parameters.map(parameter), node.type)];
    }
    case K.InterfaceDeclaration: return modified(node, ["Interface", "", some(leafOf("Binding", node.name), interfaceHead(node), ...node.members)]);
    case K.TypeAliasDeclaration: return modified(node, ["TypeAlias", "", some(leafOf("Binding", node.name), typeParameters(node), node.type)]);
    case K.EnumDeclaration: return modified(node, ["Enum", words(node.modifiers?.some((modifier) => modifier.kind === K.ConstKeyword) && "const"), [node.name, ...node.members]]);
    case K.EnumMember: {
      const name = isComputed ? key(node.name) : ts.isIdentifier(node.name) ? leafOf("Name", node.name) : node.name;
      return ["EnumMember", "", some(name, node.initializer)];
    }
    case K.ModuleDeclaration: return modified(node, moduleShape(node));
    case K.ModuleBlock: return ["ModuleBlock", "", node.statements];
    case K.ImportEqualsDeclaration: return ["ImportEquals", words(node.isTypeOnly && "type"), [node.name, node.moduleReference]];
    case K.ExternalModuleReference: return ["ExternalModule", "", [node.expression]];
    // Only of `import a = b.c`, where it is a value.
    case K.QualifiedName: return ["Member", "", [node.left, leafOf("Name", node.right)]];
    case K.NamespaceExportDeclaration: return ["ExportNamespace", "", [leafOf("Name", node.name)]];
    default: return null;
  }
}

const leafOf = (kind, node) => made(kind, node.getStart(), node.end, []);

const mark = (token, name) => token && `${token.kind === K.PlusToken ? "+" : token.kind === K.MinusToken ? "-" : ""}${name}`;

const textOf = (node) => node.getSourceFile().text;

/** Where the `>` ends that closes a list of types. */
const angleEnd = (node, list) => ts.skipTrivia(textOf(node), list.end) + 1;

/** `a<T>` in a call, `new` or before a template. */
function instantiated(node, expression) {
  if (!node.typeArguments) return expression;
  return made("Instantiation", expression.getStart(), angleEnd(node, node.typeArguments), [expression, ...node.typeArguments], typesStart(node));
}

/** Where the `<` is that opens the types. */
const typesStart = (node) => `types ${textOf(node).lastIndexOf("<", node.typeArguments.pos - 1)}`;

/** A name of types: `a`, `a.b` or `import("a").b`. The first name is one of `kind`. */
function entity(node, left, kind = "TypeName") {
  if (ts.isIdentifier(node)) return left ? made("QualifiedName", left.start, node.end, [left, leafOf("Name", node)]) : leafOf(node.text === "this" ? "This" : kind, node);
  if (ts.isImportTypeNode(node)) return node;
  const [first, last] = ts.isQualifiedName(node) ? [node.left, node.right] : [node.expression, node.name];
  return made("QualifiedName", left?.start ?? node.getStart(), node.end, [entity(first, left, kind), leafOf("Name", last)]);
}

/** A name alone has no node around it. */
function typeReference(node, name) {
  return node.typeArguments ? ["TypeReference", "", [name, ...node.typeArguments]] : name.made ?? shape(name);
}

function importType(node) {
  const start = tokenOf(node, K.ImportKeyword).getStart();
  const base = made("ImportType", start, tokenOf(node, K.CloseParenToken).end, some(node.argument, ...(node.attributes?.elements ?? [])));
  const name = node.qualifier ? entity(node.qualifier, base) : base;
  if (node.isTypeOf) return ["TypeQuery", "", [name, ...(node.typeArguments ?? [])]];
  return typeReference(node, name);
}

/** A parent of an interface, or what a class implements. */
function parentType(node) {
  const [kind, detail, children] = typeReference(node, entity(node.expression));
  return made(kind, node.getStart(), node.end, children, detail);
}

function typeParameters(node) {
  if (!node.typeParameters) return undefined;
  const start = tokenOf(node, K.LessThanToken).getStart();
  return made("TypeParameters", start, angleEnd(node, node.typeParameters), node.typeParameters);
}

function interfaceHead(node) {
  const parents = node.heritageClauses?.flatMap((clause) => clause.types) ?? [];
  const parameters = typeParameters(node);
  if (!parameters && !parents.length) return undefined;
  const start = parameters?.start ?? node.heritageClauses[0].getStart();
  return made("InterfaceHead", start, parents.at(-1)?.end ?? parameters.end, some(parameters, ...parents.map(parentType)));
}

function methodSignature(node, name, kind) {
  const has = (word) => node.modifiers?.some((modifier) => modifier.kind === word);
  const isComputed = node.name && ts.isComputedPropertyName(node.name) && "computed";
  return ["MethodSignature", words(kind, isComputed, ts.isTypeElement(node) && node.questionToken && "optional", has(K.StaticKeyword) && "static"), [name, signature(node)]];
}

function moduleShape(node) {
  let name = ts.isStringLiteral(node.name) ? node.name : leafOf(node.flags & ts.NodeFlags.GlobalAugmentation ? "Name" : "Binding", node.name);
  let { body } = node;
  for (; body && ts.isModuleDeclaration(body); body = body.body) {
    name = made("QualifiedName", node.name.getStart(), body.name.end, [name, leafOf("Name", body.name)]);
  }
  const kind = node.flags & ts.NodeFlags.GlobalAugmentation ? "Global" : node.flags & ts.NodeFlags.Namespace ? "Namespace" : "Module";
  return ["Namespace", kind, some(name, body)];
}

const TYPE_WORDS = new Map([
  [K.PublicKeyword, "public"], [K.PrivateKeyword, "private"], [K.ProtectedKeyword, "protected"], [K.ReadonlyKeyword, "readonly"],
  [K.OverrideKeyword, "override"], [K.AbstractKeyword, "abstract"], [K.DeclareKeyword, "declare"],
  [K.InKeyword, "in"], [K.OutKeyword, "out"],
]);

/** The words of `node` that only TypeScript has. */
function typeWords(node) {
  const isParameter = ts.isTypeParameterDeclaration(node);
  const list = node.modifiers?.filter((modifier) => TYPE_WORDS.has(modifier.kind) || (isParameter && modifier.kind === K.ConstKeyword)) ?? [];
  const names = new Set(list.map((modifier) => TYPE_WORDS.get(modifier.kind) ?? "const"));
  return { last: list.at(-1), detail: [...TYPE_WORDS.values(), "const"].filter((name) => names.has(name)).join(" ") };
}

/** Our shape of `node` inside a `Modified`, when it has such words. A member starts with its words. */
function modified(node, inner, isMember = false) {
  const { last, detail } = typeWords(node);
  if (!last) return inner;
  const start = isMember ? memberStart(node) : ts.skipTrivia(textOf(node), last.end);
  return ["Modified", detail, [made(inner[0], start, node.end, inner[2], inner[1])]];
}

/** The start of a member after its decorators. */
function memberStart(node) {
  const last = node.modifiers?.findLast(ts.isDecorator);
  return last ? ts.skipTrivia(textOf(node), last.end) : node.getStart();
}

/** A name of a member as a node that covers its brackets too. */
const key = (name) => (ts.isComputedPropertyName(name) ? made("ComputedKey", name.getStart(), name.end, [name.expression]) : name);

/** `target` with the type, `?` or `!` that `node` has after it. */
function typed(target, node) {
  const sign = node.questionToken ?? node.exclamationToken;
  if (!sign && !node.type) return target;
  const detail = words(node.questionToken && "optional", node.exclamationToken && "definite");
  return made("Typed", target.start ?? target.getStart(), node.type?.end ?? sign.end, some(target, node.type), detail);
}

const words = (...parts) => parts.filter(Boolean).join(" ");

function functionKind(node) {
  const isAsync = node.modifiers?.some((modifier) => modifier.kind === K.AsyncKeyword);
  return isAsync ? (node.asteriskToken ? "AsyncGenerator" : "Async") : node.asteriskToken ? "Generator" : "Normal";
}

function parameter(node) {
  const text = textOf(node);
  const start = node.name.getStart();
  const isThis = node.name.escapedText === "this";
  const target = isThis ? made("ThisParameter", start, node.end, some(node.type)) : typed(node.name, node);
  let item = withDefault(target, start, node.initializer);
  if (node.dotDotDotToken) item = made("Rest", node.dotDotDotToken.getStart(), node.end, [target]);
  const { last, detail } = typeWords(node);
  if (last) item = made("Modified", memberStart(node), node.end, [item], detail);
  const decorators = node.modifiers?.filter(ts.isDecorator) ?? [];
  return decorators.length ? made("Decorated", node.getStart(), node.end, [...decorators, item]) : item;
}

function signature(node) {
  const open = tokenOf(node, K.OpenParenToken);
  const generic = typeParameters(node);
  const start = generic?.start ?? (open ?? node.parameters[0]).getStart();
  const end = open ? tokenOf(node, K.CloseParenToken).end : node.parameters[0].end;
  const sign = node.type && tokenOf(node, ts.isFunctionTypeNode(node) || ts.isConstructorTypeNode(node) ? K.EqualsGreaterThanToken : K.ColonToken);
  const returns = sign && made("ReturnType", sign.getStart(), node.type.end, [node.type]);
  return made("Signature", start, returns?.end ?? end, some(generic, ...node.parameters.map(parameter), returns), functionKind(node));
}

/** Statements with the string literals at their start as directives. */
function withDirectives(statements) {
  let isStart = true;
  return statements.map((node) => {
    isStart &&= ts.isExpressionStatement(node) && ts.isStringLiteral(node.expression);
    return isStart ? made("Directive", node.getStart(), node.end, [node.expression]) : node;
  });
}

const functionBody = (body) => made("FunctionBody", body.getStart(), body.end, withDirectives(body.statements));

function functionParts(node) {
  return some(signature(node), node.body && (ts.isBlock(node.body) ? functionBody(node.body) : node.body));
}

/** Our shape of a class or member without its decorators, inside a node that has them. */
function decorated(node, shapeOf) {
  const decorators = node.modifiers?.filter(ts.isDecorator) ?? [];
  const inner = shapeOf();
  if (!decorators.length || !inner) return inner;
  const start = ts.skipTrivia(node.getSourceFile().text, decorators.at(-1).end);
  return ["Decorated", "", [...decorators, made(inner[0], start, node.end, inner[2], inner[1])]];
}

function moduleSource(node) {
  const end = node.attributes?.end ?? node.moduleSpecifier.end;
  return made("ModuleSource", node.moduleSpecifier.getStart(), end, [node.moduleSpecifier, ...(node.attributes?.elements ?? [])]);
}

function metaProperty(node) {
  if (node.keywordToken === K.NewKeyword) return ["NewTarget", "", []];
  return node.name.text === "meta" ? ["ImportMeta", "", []] : null;
}

/** `import.defer(a)`: TypeScript has a call of a meta property. */
function importCall(node) {
  const callee = node.expression;
  if (callee.kind === K.ImportKeyword) return ["ImportCall", "Evaluation", node.arguments];
  const isDefer = ts.isMetaProperty(callee) && callee.keywordToken === K.ImportKeyword && callee.name.text === "defer";
  return isDefer ? ["ImportCall", "Defer", node.arguments] : null;
}

function importShape(node) {
  const clause = node.importClause;
  const names = clause?.namedBindings;
  const first = clause?.name && made("ImportDefault", clause.name.getStart(), clause.name.end, [clause.name]);
  const others = names && (ts.isNamespaceImport(names) ? [names] : names.elements);
  const phase = clause?.phaseModifier === K.DeferKeyword ? "Defer" : "Evaluation";
  return ["Import", words(phase, clause?.phaseModifier === K.TypeKeyword && "type"), some(first, ...(others ?? []), moduleSource(node))];
}

/** `a` or `a as b`: both names, though TypeScript has one node for the first form. */
function specifier(node, kind) {
  const detail = words(node.isTypeOnly && "type");
  const one = (as) => made(as, node.name.getStart(), node.name.end, []);
  const isText = ts.isStringLiteral(node.name);
  if (node.propertyName) return [kind, detail, [node.propertyName, node.name]];
  if (kind === "ImportSpecifier") return [kind, detail, [one("Name"), node.name]];
  return [kind, detail, [node.name, one(isText ? "String" : "Name")]];
}

function exportShape(node) {
  const detail = words(node.isTypeOnly && "type");
  const source = node.moduleSpecifier && moduleSource(node);
  if (node.exportClause && ts.isNamedExports(node.exportClause)) return ["ExportNames", detail, some(...node.exportClause.elements, source)];
  return ["ExportAll", detail, some(node.exportClause?.name, source)];
}

const isExported = (node) => node.modifiers?.some((modifier) => modifier.kind === K.ExportKeyword);

/** The declaration behind `export` or `export default`, which TypeScript keeps as words of the declaration. */
function exported(node) {
  const text = node.getSourceFile().text;
  const after = (end) => ts.skipTrivia(text, end);
  const words = node.modifiers.filter((modifier) => modifier.kind === K.ExportKeyword || modifier.kind === K.DefaultKeyword);
  const decorators = node.modifiers.filter(ts.isDecorator);
  const wrap = (shape, start) => made(shape[0], start, node.end, shape[2], shape[1]);
  const kind = words.length > 1 ? "ExportDefault" : "ExportDeclaration";
  const start = after(words.at(-1).end);
  if (!decorators.length) return [kind, "", [wrap(shape(node, true), start)]];
  const bare = modified(node, classShape(node, "ClassDeclaration"));
  if (decorators[0].pos > words[0].pos) {
    return [kind, "", [wrap(["Decorated", "", [...decorators, wrap(bare, after(decorators.at(-1).end))]], start)]];
  }
  return [kind, "", [made("Decorated", node.getStart(), node.end, [...decorators, wrap(bare, start)])]];
}

function classShape(node, kind) {
  const [parents, others] = [K.ExtendsKeyword, K.ImplementsKeyword].map((token) => node.heritageClauses?.find((clause) => clause.token === token));
  const parent = parents?.types[0];
  let head = parent && (parent.typeArguments ? parent : parent.expression);
  const parameters = typeParameters(node);
  if (parameters || others) {
    const implemented = others && made("Implements", others.getStart(), others.end, others.types.map(parentType));
    const start = parameters?.start ?? node.heritageClauses[0].getStart();
    head = made("ClassHead", start, (implemented ?? parent ?? parameters).end, some(parameters, head, implemented));
  }
  return [kind, "", some(node.name, head, ...node.members.filter((member) => !ts.isSemicolonClassElement(member)))];
}

function classMember(node) {
  const has = (kind) => node.modifiers?.some((modifier) => modifier.kind === kind);
  const isComputed = node.name && ts.isComputedPropertyName(node.name) && "computed";
  const isStatic = has(K.StaticKeyword) && "static";
  if (ts.isPropertyDeclaration(node)) {
    const name = node.type || node.questionToken || node.exclamationToken ? typed(key(node.name), node) : computed(node.name);
    return modified(node, ["Field", words(isComputed, isStatic, has(K.AccessorKeyword) && "accessor"), some(name, node.initializer)], true);
  }
  const isConstructor = ts.isConstructorDeclaration(node);
  const word = isConstructor && (tokenOf(node, K.ConstructorKeyword) ?? tokenOf(node, K.StringLiteral));
  const wordKind = word?.kind === K.StringLiteral ? "String" : "Name";
  const kind = isConstructor && !isStatic ? "Constructor" : METHODS.get(node.kind) ?? "Method";
  const name = isConstructor ? { ...leafOf(wordKind, word), part: word } : computed(node.name);
  const target = node.questionToken ? typed(key(node.name), { questionToken: node.questionToken }) : name;
  if (!node.body) return modified(node, methodSignature(node, target, kind), true);
  const [head, body] = functionParts(node);
  const value = made("FunctionExpression", head.start, node.end, [head, body]);
  return modified(node, ["Method", words(kind, isComputed, isStatic), [target, value]], true);
}

const METHODS = new Map([[K.MethodDeclaration, "Method"], [K.GetAccessor, "Get"], [K.SetAccessor, "Set"]]);

function objectMethod(node) {
  const isComputed = ts.isComputedPropertyName(node.name) && "computed";
  const [head, body] = functionParts(node);
  const value = made("FunctionExpression", head.start, node.end, [head, body]);
  return ["ObjectMethod", words(METHODS.get(node.kind), isComputed), [computed(node.name), value]];
}

function property(node, kind, value) {
  const isShorthand = ts.isShorthandPropertyAssignment(node);
  const start = node.name.getStart();
  const key = isShorthand ? made("Name", start, node.name.end, []) : computed(node.name);
  const detail = words(ts.isComputedPropertyName(node.name) && "computed", isShorthand && "shorthand");
  return [kind, detail, [key, isShorthand ? withDefault(node.name, start, node.objectAssignmentInitializer) : value]];
}

/** The pattern that an expression is when something assigns to it. */
function pattern(node) {
  const as = (kind, children) => made(kind, node.getStart(), node.end, children);
  if (ts.isArrayLiteralExpression(node)) return as("ArrayPattern", node.elements.map(patternItem));
  if (ts.isObjectLiteralExpression(node)) return as("ObjectPattern", node.properties.map(patternItem));
  return node;
}

function patternItem(node) {
  const as = (kind, children, detail) => made(kind, node.getStart(), node.end, children, detail);
  if (ts.isSpreadElement(node) || ts.isSpreadAssignment(node)) return as("Rest", [pattern(node.expression)]);
  if (ts.isBinaryExpression(node) && node.operatorToken.kind === K.EqualsToken) return as("Default", [pattern(node.left), node.right]);
  if (ts.isPropertyAssignment(node) || ts.isShorthandPropertyAssignment(node)) {
    const [kind, detail, children] = property(node, "PatternProperty", node.initializer && patternItem(node.initializer));
    return as(kind, children, detail);
  }
  return pattern(node);
}

/** An item of an array pattern without a default is its name alone. */
function arrayItem(node) {
  return ts.isBindingElement(node) && !node.dotDotDotToken && !node.initializer ? node.name : node;
}

function sequence(node) {
  const isSequence = ts.isBinaryExpression(node) && node.operatorToken.kind === K.CommaToken;
  return isSequence ? [...sequence(node.left), node.right] : [node];
}

/** The byte of every UTF-16 unit of a text, or null when they are the same. */
function byteOffsets(text) {
  if (Buffer.byteLength(text) === text.length) return null;
  const offsets = new Uint32Array(text.length + 1);
  let byte = 0;
  for (let i = 0; i < text.length; ) {
    const size = text.codePointAt(i) > 0xffff ? 2 : 1;
    offsets.fill(byte, i, i + size);
    byte += Buffer.byteLength(text.slice(i, i + size));
    i += size;
  }
  offsets[text.length] = byte;
  return offsets;
}

const COMMENTS = new Map([
  [K.ShebangTrivia, "hashbang"],
  [K.SingleLineCommentTrivia, "line"],
  [K.MultiLineCommentTrivia, "block"],
]);

/** What only a parser knows and the scanner must be told, by place. */
export function rescans(file) {
  // `texts`: where a text of JSX follows the token that ends there. `strings`: the same for a string, and where that starts.
  const found = { regexps: new Set(), templates: new Set(), texts: new Set(), strings: new Map(), hyphens: new Set() };
  const visit = (node) => {
    if (node.kind === K.RegularExpressionLiteral) found.regexps.add(node.getStart(file));
    if (ts.isTemplateMiddleOrTemplateTail(node)) found.templates.add(node.getStart(file));
    if (ts.isJsxElement(node) || ts.isJsxFragment(node)) {
      for (const child of node.children) found.texts.add(child.pos);
      found.texts.add((node.closingElement ?? node.closingFragment).pos);
    }
    if (ts.isJsxAttribute(node) && node.initializer && ts.isStringLiteral(node.initializer)) {
      found.strings.set(node.initializer.pos, node.initializer.getStart(file));
    }
    if (ts.isIdentifier(node) && node.text.includes("-")) found.hyphens.add(node.getStart(file));
    ts.forEachChild(node, visit);
  };
  visit(file);
  return found;
}

/** One line per comment. */
function comments(file, toByte) {
  const { regexps, templates, texts, strings } = rescans(file);
  // This scanner gives white space too, so a string follows right after a token.
  const stringStarts = new Set(strings.values());
  const scanner = ts.createScanner(ts.ScriptTarget.ESNext, false, file.languageVariant, file.text);
  const out = [];
  const scan = () => {
    if (texts.has(scanner.getTokenEnd())) return scanner.scanJsxToken();
    return stringStarts.has(scanner.getTokenEnd()) ? scanner.scanJsxAttributeValue() : scanner.scan();
  };
  let [before, waiting] = [null, []];
  /** TypeScript gives a comment in `a /* b *\/ + c` to both tokens: here it belongs to the second one. */
  const link = (next, isEnd) => {
    const trailing = before === null ? [] : (ts.getTrailingCommentRanges(file.text, before) ?? []).map(({ pos }) => pos);
    let from = before ?? 0;
    const gaps = waiting.map(({ start, end }) => file.text.slice(from, ([, from] = [start, end])[0]));
    const isLast = isEnd || /[\n\r\u2028\u2029]/.test(gaps.join("") + file.text.slice(from, next));
    for (const { name, start, end } of waiting) {
      const place = isLast && trailing.includes(start) ? `after ${toByte(before)}` : `before ${toByte(next)}`;
      out.push(`Comment ${name} ${toByte(start)} ${toByte(end)} ${place}`);
    }
    waiting = [];
  };
  for (;;) {
    // After a string of JSX the scanner still has the start of the token before.
    const isString = stringStarts.has(scanner.getTokenEnd());
    const kind = scan();
    const start = isString ? scanner.getTokenFullStart() : scanner.getTokenStart();
    if (kind === K.EndOfFileToken) {
      link(file.text.length, true);
      break;
    }
    if (regexps.has(start)) scanner.reScanSlashToken();
    if (templates.has(start)) scanner.reScanTemplateToken(true);
    const name = COMMENTS.get(kind);
    if (name) waiting.push({ name, start, end: scanner.getTokenEnd() });
    else if (kind !== K.NewLineTrivia && kind !== K.WhitespaceTrivia) {
      link(start, false);
      before = scanner.getTokenEnd();
    }
  }
  return out;
}

/** UTF-8, with a lone half of a surrogate pair as three bytes: https://wtf-8.codeberg.page/. */
export function hexOf(text) {
  if (text.isWellFormed()) return Buffer.from(text).toString("hex");
  const bytes = [];
  for (const char of text) {
    const c = char.codePointAt(0);
    if (c >= 0xd800 && c <= 0xdfff) bytes.push(0xe0 | (c >> 12), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
    else bytes.push(...Buffer.from(char));
  }
  return Buffer.from(bytes).toString("hex");
}

/** The bits of a number, and the bytes of a text with an escape. A plain name never has one here: `shape` stops at those. */
function valueOf(given) {
  if (given.kind === K.NoSubstitutionTemplateLiteral) return "";
  const node = given.part ?? (ts.isLiteralTypeNode(given) ? given.literal : given);
  if (given.made && !given.part) return "";
  if (ts.isNumericLiteral(node)) {
    const bits = Buffer.alloc(8);
    bits.writeDoubleBE(+node.text);
    return ` <${bits.toString("hex")}>`;
  }
  if (ts.isPrivateIdentifier(node)) return node.getText().includes("\\") ? " escape" : "";
  const isText = ts.isStringLiteral(node) || ts.isTemplateLiteralToken(node);
  if (!isText || !/[\\\r]/.test(node.getText()) || node.templateFlags & ts.TokenFlags.ContainsInvalidEscape) return "";
  // Only the quoted word of a constructor has no text.
  return ` <${hexOf(node.text ?? "constructor")}>`;
}

/** One line per node, children first, then the comments. */
function lines(file) {
  const offsets = byteOffsets(file.text);
  const toByte = (at) => (offsets ? offsets[at] : at);
  const out = [];
  const visit = (node) => {
    const known = shape(node);
    if (!known) throw new Error(`${K[node.kind]} at ${node.pos}`);
    const [kind, detail, children] = known;
    const ids = [...children].map(visit);
    const from = node.made ? node.start : ts.isSourceFile(node) ? 0 : kind === "JsxText" ? node.pos : kind === "Hole" ? node.end : node.getStart(file);
    const [start, end] = [toByte(from), toByte(node.end)];
    out.push(`${kind} ${start} ${end} [${ids.join(" ")}] ${detail.replace(/[0-9]+$/, (at) => toByte(+at))}`.trimEnd() + valueOf(node));
    if (!node.made && isChainEnd(node)) out.push(`Chain ${start} ${end} [${out.length - 1}]`);
    return out.length - 1;
  };
  visit(file);
  return out.concat(comments(file, toByte));
}

/** The lines of a file, or its first error, and how to read it: goal and dialect. */
export function reference(path, text) {
  const file = ts.createSourceFile(path, text, ts.ScriptTarget.ESNext, true);
  const [error] = file.parseDiagnostics;
  const isJs = /jsx?$/.test(path);
  const isScript = isJs ? !path.endsWith(".mjs") : !ts.isExternalModule(file);
  const dialect = isJs ? "JavaScript" : file.isDeclarationFile ? "Declarations" : "TypeScript";
  const how = `${isScript ? "Script" : "Module"} ${dialect}`;
  return { file, how, error, tree: () => lines(file) };
}

function main(paths) {
  mkdirSync("target/trees", { recursive: true });
  const list = paths.map((path) => {
    const { file, how, error, tree } = reference(path, readFileSync(path, "utf8"));
    if (error) throw new Error(`${path}: ${error.messageText} at ${file.text.slice(error.start - 40, error.start + 40)}`);
    const nodes = tree();
    const out = `target/trees/${path.replaceAll("/", "_")}.txt`;
    writeFileSync(out, nodes.join("\n"));
    console.log(`${path}: ${nodes.length} nodes and comments`);
    return `${path} ${out} ${how}`;
  });
  writeFileSync("target/trees/list.txt", list.join("\n"));
}

if (process.argv[1] === import.meta.filename) main(process.argv.slice(2));
