const NONE = 0xffffffff;
const ACCESS = [undefined, "public", "protected", "private"];
const METHODS = ["constructor", "method", "get", "set"];
const MARKS = [undefined, true, "+", "-"];
const KEYWORDS = {
  any: "TSAnyKeyword", bigint: "TSBigIntKeyword", boolean: "TSBooleanKeyword", intrinsic: "TSIntrinsicKeyword", never: "TSNeverKeyword",
  number: "TSNumberKeyword", object: "TSObjectKeyword", string: "TSStringKeyword", symbol: "TSSymbolKeyword", undefined: "TSUndefinedKeyword",
  unknown: "TSUnknownKeyword", void: "TSVoidKeyword", null: "TSNullKeyword",
};

/**
 * Builders for the nodes that typescript-estree adds to those of acorn, or gives another shape.
 * https://typescript-eslint.io/packages/typescript-estree/ast-spec
 * @param {Record<string, Function>} plain The builders for JavaScript, by the name of the node kind.
 * @param {Record<string, number>} KIND The number of each node kind, by its name.
 */
export function typedNodes(plain, KIND) {
  /** The node of JavaScript with more fields. */
  const more = (name, fields) => (b, at, start, end, id) => Object.assign(plain[name](b, at, start, end, id), fields(b, at, start, end, id));
  const pattern = () => ({ decorators: [], optional: false, typeAnnotation: undefined });
  const kindOf = (isType) => (isType ? "type" : "value");
  const node = (type, field) => (b, at, start, end) => ({ type, start, end, [field]: b.build(b.words[at]) });
  const nodes = (type, field) => (b, at, start, end) => ({ type, start, end, [field]: b.list(b.words[at]) });

  /** `T` with the place of the `:` before it. */
  const annotation = (b, id, from) => {
    if (id === NONE) return undefined;
    let start = b.skip(from);
    // A `?`, a `!` or a `]` may come first.
    while (b.source[start] !== ":") start = b.skip(start + 1);
    return { type: "TSTypeAnnotation", start, end: b.endOf(id), typeAnnotation: b.type(id) };
  };
  /** The parts of a `Signature`: ESTree has them in the function. */
  const signature = (b, id) => {
    const at = b.partsOf(id);
    const ids = b.ids(b.words[at]);
    const hasTypes = ids.length > 0 && b.kindOf(ids[0]) === KIND.TypeParameters;
    const kind = b.byte(at, 8);
    return {
      params: Array.from(hasTypes ? ids.subarray(1) : ids, (one) => b.build(one)), returnType: b.build(b.words[at + 1]) ?? undefined,
      typeParameters: hasTypes ? b.build(ids[0]) : undefined, isAsync: (kind & 1) === 1, isGenerator: kind >= 2,
    };
  };
  const functionOf = (b, type, start, end, id, signatureId, body) => {
    const { params, returnType, typeParameters, isAsync, isGenerator } = signature(b, signatureId);
    return { type, start, end, id, generator: isGenerator, expression: false, async: isAsync, params, body, declare: false, returnType, typeParameters };
  };
  const functionNode = (type) => (b, at, start, end) =>
    functionOf(b, type, start, end, b.build(b.words[at]), b.words[at + 1], b.build(b.words[at + 2]));
  /** The function of a method, which starts at its parameters. */
  const method = (b, id, end) => {
    const at = b.partsOf(id);
    const node = functionOf(b, "FunctionExpression", b.startOf(b.words[at + 1]), end, null, b.words[at + 1], b.build(b.words[at + 2]));
    if (b.made !== null) b.made[id] = node;
    return node;
  };
  /** `@a export class B { }` starts at `export`. */
  const afterDecorators = (b, result) => {
    const last = result.declaration.decorators?.at(-1);
    if (!last || result.start !== result.declaration.decorators[0].start) return result;
    result.start = b.skip(last.end);
    const after = b.skip(result.start + "export".length);
    result.declaration.start = result.type === "ExportDefaultDeclaration" ? b.skip(after + "default".length) : after;
    return result;
  };
  /** A name of a type where ESTree has an expression. */
  const value = (b, id) => {
    if (b.kindOf(id) !== KIND.QualifiedName) return b.build(id);
    const at = b.partsOf(id);
    const [object, property] = [value(b, b.words[at]), b.build(b.words[at + 1])];
    return { type: "MemberExpression", start: b.startOf(id), end: b.endOf(id), object, property, computed: false, optional: false };
  };
  /** `import("a").b.c<T>`, or nothing when the name does not start with an import. */
  const importType = (b, id, start, end, list) => {
    let left = id;
    while (b.kindOf(left) === KIND.QualifiedName) left = b.words[b.partsOf(left)];
    if (b.kindOf(left) !== KIND.ImportType) return null;
    const names = (one) => {
      const at = b.partsOf(one);
      const [before, right] = [b.words[at], b.build(b.words[at + 1])];
      return before === left ? right : { type: "TSQualifiedName", start: b.startOf(b.words[b.partsOf(before) + 1]), end: b.endOf(one), left: names(before), right };
    };
    const node = b.build(left);
    const typeArguments = (list === NONE ? undefined : b.argumentsAfter(list, b.endOf(id), end)) ?? null;
    return { ...node, start, end, qualifier: id === left ? null : names(id), typeArguments };
  };
  /** `A<T>` after `extends` or `implements`. */
  const heritage = (b, type, id) => {
    const at = b.partsOf(id);
    const [start, end] = [b.startOf(id), b.endOf(id)];
    if (b.kindOf(id) !== KIND.TypeReference) return { type, start, end, expression: value(b, id), typeArguments: undefined };
    const typeArguments = b.argumentsAfter(b.words[at + 1], b.endOf(b.words[at]), end);
    return { type, start, end, expression: value(b, b.words[at]), typeArguments };
  };
  /** An overload may have modifiers and decorators around it. */
  const classMember = (b, id) => {
    let inner = id;
    for (let kind = b.kindOf(id); kind === KIND.Modified || kind === KIND.Decorated; kind = b.kindOf(inner)) {
      inner = b.words[b.partsOf(inner) + (kind === KIND.Decorated ? 1 : 0)];
    }
    if (b.kindOf(inner) === KIND.MethodSignature) b.overload = inner;
    return b.build(id);
  };
  const classNode = (type) => (b, at, start, end) => {
    const [name, head] = [b.words[at], b.words[at + 1]];
    const hasHead = head !== NONE && b.kindOf(head) === KIND.ClassHead;
    const [parameters, parent, implemented] = hasHead ? b.words.subarray(b.partsOf(head), b.partsOf(head) + 3) : [NONE, head, NONE];
    const from = [implemented, parent, parameters, name].find((id) => id !== NONE);
    const isInstance = parent !== NONE && b.kindOf(parent) === KIND.Instantiation;
    return {
      type, start, end, id: b.build(name), superClass: b.build(isInstance ? b.words[b.partsOf(parent)] : parent),
      body: { type: "ClassBody", start: b.skip(from === undefined ? start + "class".length : b.endOf(from)), end, body: b.right(Array.from(b.ids(b.words[at + 2]), (id) => classMember(b, id))) },
      abstract: false, declare: false, decorators: [], superTypeArguments: isInstance ? b.typeArguments(parent) : undefined,
      implements: implemented === NONE ? [] : Array.from(b.ids(b.words[b.partsOf(implemented)]), (one) => heritage(b, "TSClassImplements", one)),
      typeParameters: b.build(parameters) ?? undefined,
    };
  };
  /** A call or a tag whose callee has type arguments. */
  const generic = (name, field) => (b, at, start, end, id) => {
    const callee = b.words[at];
    const isInstance = b.kindOf(callee) === KIND.Instantiation;
    const result = plain[name](b, at, start, end, id);
    if (isInstance) result[field] = result[field].expression;
    result.typeArguments = isInstance ? b.typeArguments(callee) : undefined;
    return result;
  };
  /** `a.b` where only names may stand. */
  const entity = (b, id) => {
    const at = b.partsOf(id);
    const [start, end] = [b.startOf(id), b.endOf(id)];
    const kind = b.kindOf(id);
    if (b.source.slice(start, end) === "this") return { type: "ThisExpression", start, end };
    if (kind !== KIND.Member && kind !== KIND.QualifiedName) return b.build(id);
    return { type: "TSQualifiedName", start, end, left: entity(b, b.words[at]), right: b.build(b.words[at + 1]) };
  };
  /** The `{ with: { a: "b" } }` of an import as the object that ESTree has. */
  const importOptions = (b, source, list) => {
    const comma = b.skip(b.endOf(source));
    const object = b.skip(comma + 1);
    if (b.source[comma] !== "," || b.source[object] !== "{") return null;
    const attributes = b.list(list);
    const key = b.skip(object + 1);
    // `with`, `"with"` or the older `assert`.
    const [word] = /^(["']?)\w+\1/.exec(b.source.slice(key, key + 10));
    const keyEnd = key + word.length;
    const inner = b.skip(b.skip(keyEnd) + 1);
    const innerEnd = b.source.indexOf("}", attributes.at(-1)?.end ?? inner) + 1;
    const objectEnd = b.source.indexOf("}", innerEnd) + 1;
    const plainProperty = (start, to, name, content) =>
      ({ type: "Property", start, end: to, key: name, value: content, kind: "init", method: false, shorthand: false, computed: false, optional: false });
    const properties = attributes.map((one) => plainProperty(one.start, one.end, one.key, one.value));
    const content = { type: "ObjectExpression", start: inner, end: innerEnd, properties };
    const name = /^\w/.test(word) ? { type: "Identifier", start: key, end: keyEnd, name: word, ...pattern() }
      : { type: "Literal", start: key, end: keyEnd, value: word.slice(1, -1), raw: word };
    return { type: "ObjectExpression", start: object, end: objectEnd, properties: [plainProperty(key, innerEnd, name, content)] };
  };
  /** The key of a member. Its brackets, its mark and its type are fields of the member in ESTree. */
  const keyOf = (b, id) => {
    const at = b.partsOf(id);
    if (b.kindOf(id) === KIND.Typed) {
      const mark = b.byte(at, 8);
      return { ...keyOf(b, b.words[at]), optional: mark === 1, definite: mark === 2, typeAnnotation: annotation(b, b.words[at + 1], b.endOf(b.words[at])) };
    }
    const isBracket = b.kindOf(id) === KIND.ComputedKey;
    return { key: b.build(isBracket ? b.words[at] : id), isBracket, optional: false, definite: false, typeAnnotation: undefined };
  };
  /** A method of a class without a body. */
  const overload = (b, id) => {
    const at = b.partsOf(id);
    const [end, signatureId] = [b.endOf(id), b.words[at + 1]];
    const { key, isBracket, optional } = keyOf(b, b.words[at]);
    return {
      type: "MethodDefinition", start: b.startOf(id), end, static: b.byte(at, 11) === 1, computed: isBracket || b.byte(at, 9) === 1, key,
      value: functionOf(b, "TSEmptyBodyFunctionExpression", b.startOf(signatureId), end, null, signatureId, null), kind: METHODS[b.byte(at, 8)],
      accessibility: undefined, decorators: [], optional, override: false,
    };
  };
    const isAbstract = {
    MethodDefinition: "TSAbstractMethodDefinition", PropertyDefinition: "TSAbstractPropertyDefinition", AccessorProperty: "TSAbstractAccessorProperty",
  };

  return {
    Reference: more("Reference", pattern),
    Binding: more("Binding", pattern),
    Name: more("Name", pattern),
    Label: more("Label", pattern),
    TypeName: more("Name", pattern),
    Skipped: (b, at, start, end, id) => (start === end ? { ...plain.Skipped(b, at, start, end, id), ...pattern() } : plain.Skipped(b, at, start, end, id)),
    ImportMeta: metaWith("ImportMeta"),
    NewTarget: metaWith("NewTarget"),
    ArrayPattern: more("ArrayPattern", pattern),
    ObjectPattern: more("ObjectPattern", pattern),
    Default: more("Default", pattern),
    Rest: (b, at, start, end) => {
      const target = b.words[at];
      const typed = b.kindOf(target) === KIND.Typed ? b.partsOf(target) : 0;
      const argument = b.build(typed ? b.words[typed] : target);
      const typeAnnotation = typed ? annotation(b, b.words[typed + 1], b.endOf(b.words[typed])) : undefined;
      return { type: "RestElement", start, end, argument, decorators: [], optional: typed !== 0 && b.byte(typed, 8) === 1, typeAnnotation, value: undefined };
    },
    Property: more("Property", () => ({ optional: false })),
    PatternProperty: more("PatternProperty", () => ({ optional: false })),
    ObjectMethod: (b, at, start, end) => {
      const kind = METHODS[b.byte(at, 8)];
      const isAccessor = kind === "get" || kind === "set";
      const [key, value] = [b.build(b.words[at]), method(b, b.words[at + 1], end)];
      return {
        type: "Property", start, end, method: !isAccessor, shorthand: false, computed: b.byte(at, 9) === 1, key, value, kind: isAccessor ? kind : "init",
        optional: false,
      };
    },
    Call: generic("Call", "callee"),
    New: generic("New", "callee"),
    TaggedTemplate: generic("TaggedTemplate", "tag"),
    ImportCall: more("ImportCall", (b, at) => ({ phase: [null, "source", "defer"][b.byte(at, 8)] })),
    FunctionDeclaration: functionNode("FunctionDeclaration"),
    FunctionExpression: functionNode("FunctionExpression"),
    Arrow: (b, at, start, end) => {
      const body = b.words[at + 1];
      const { params, returnType, typeParameters, isAsync } = signature(b, b.words[at]);
      return {
        type: "ArrowFunctionExpression", start, end, id: null, generator: false, expression: b.kindOf(body) !== KIND.FunctionBody, async: isAsync,
        params, body: b.build(body), returnType, typeParameters,
      };
    },
    ClassDeclaration: classNode("ClassDeclaration"),
    ClassExpression: classNode("ClassExpression"),
    Method: (b, at, start, end) => {
      const { key, isBracket, optional } = keyOf(b, b.words[at]);
      return {
        type: "MethodDefinition", start, end, static: b.byte(at, 10) === 1, computed: isBracket || b.byte(at, 9) === 1, key,
        value: method(b, b.words[at + 1], end), kind: METHODS[b.byte(at, 8)], accessibility: undefined, decorators: [], optional, override: false,
      };
    },
    Field: (b, at, start, end) => {
      const { key, isBracket, optional, definite, typeAnnotation } = keyOf(b, b.words[at]);
      return {
        type: b.byte(at, 10) ? "AccessorProperty" : "PropertyDefinition", start, end, static: b.byte(at, 9) === 1,
        computed: isBracket || b.byte(at, 8) === 1, key, value: b.build(b.words[at + 1]), accessibility: undefined, declare: false, decorators: [],
        definite, optional, override: false, readonly: false, typeAnnotation,
      };
    },
    ExpressionStatement: more("ExpressionStatement", () => ({ directive: undefined })),
    Variables: more("Variables", () => ({ declare: false })),
    Declarator: (b, at, start, end, id) => {
      const target = b.words[at];
      const isDefinite = b.kindOf(target) === KIND.Typed && b.byte(b.partsOf(target), 8) === 2;
      return { ...plain.Declarator(b, at, start, end, id), definite: isDefinite };
    },
    Import: more("Import", (b, at) => ({ importKind: kindOf(b.byte(at, 9)), phase: [null, "source", "defer"][b.byte(at, 8)] })),
    ImportSpecifier: more("ImportSpecifier", (b, at) => ({ importKind: kindOf(b.byte(at, 8)) })),
    ExportSpecifier: more("ExportSpecifier", (b, at) => ({ exportKind: kindOf(b.byte(at, 8)) })),
    ExportDeclaration: (b, at, start, end, id) => {
      const result = plain.ExportDeclaration(b, at, start, end, id);
      const { type, declare } = result.declaration;
      afterDecorators(b, result);
      const isType = type === "TSInterfaceDeclaration" || type === "TSTypeAliasDeclaration" || declare === true;
      return Object.assign(result, { exportKind: kindOf(isType) });
    },
    ExportDefault: (b, at, start, end, id) => afterDecorators(b, { ...plain.ExportDefault(b, at, start, end, id), exportKind: "value" }),
    ExportNames: more("ExportNames", (b, at) => ({ exportKind: kindOf(b.byte(at, 8)) })),
    ExportAll: more("ExportAll", (b, at) => ({ exportKind: kindOf(b.byte(at, 8)) })),
    Decorated: (b, at, start, end, id) => {
      const decorators = b.list(b.words[at]);
      const item = b.build(b.words[at + 1]);
      item.decorators = decorators;
      // A parameter starts at its name.
      if (/^Class|Definition$|Property$|^RestElement$/.test(item.type)) item.start = start;
      return item;
    },

    Typed: (b, at, start, end) => {
      const [target, type, mark] = [b.words[at], b.words[at + 1], b.byte(at, 8)];
      const result = b.build(target);
      result.typeAnnotation = annotation(b, type, b.endOf(target));
      if (mark === 1) result.optional = true;
      result.end = end;
      return result;
    },
    As: (b, at, start, end) => ({ type: "TSAsExpression", start, end, expression: b.build(b.words[at]), typeAnnotation: b.type(b.words[at + 1]) }),
    Satisfies: (b, at, start, end) =>
      ({ type: "TSSatisfiesExpression", start, end, expression: b.build(b.words[at]), typeAnnotation: b.type(b.words[at + 1]) }),
    NonNull: (b, at, start, end) => {
      const inner = b.words[at];
      // `a?.b!` is one chain.
      const isChain = b.kindOf(inner) === KIND.Chain;
      const result = { type: "TSNonNullExpression", start, end, expression: b.build(isChain ? b.words[b.partsOf(inner)] : inner) };
      return isChain ? { type: "ChainExpression", start, end, expression: result } : result;
    },
    TypeAssertion: (b, at, start, end) =>
      ({ type: "TSTypeAssertion", start, end, typeAnnotation: b.type(b.words[at]), expression: b.build(b.words[at + 1]) }),
    Instantiation: (b, at, start, end, id) =>
      ({ type: "TSInstantiationExpression", start, end, expression: b.build(b.words[at]), typeArguments: b.typeArguments(id) }),
    ReturnType: (b, at, start, end) => ({ type: "TSTypeAnnotation", start, end, typeAnnotation: b.type(b.words[at]) }),
    TypeParameters: nodes("TSTypeParameterDeclaration", "params"),
    TypeParameter: (b, at, start, end) => ({
      type: "TSTypeParameter", start, end, name: b.build(b.words[at]), constraint: b.type(b.words[at + 1]) ?? undefined,
      default: b.type(b.words[at + 2]) ?? undefined, in: false, out: false, const: false,
    }),
    ThisParameter: (b, at, start, end) => {
      const typeAnnotation = annotation(b, b.words[at], start + "this".length);
      return { type: "Identifier", start, end, name: "this", ...pattern(), typeAnnotation };
    },
    Modified: (b, at, start, end) => {
      const item = b.build(b.words[at]);
      const [access, isReadonly, isOverride, abstract, isDeclare, isIn, isOut, isConst] = b.raw.subarray(at * 4 + 4, at * 4 + 12);
      const isParameter = ["Identifier", "AssignmentPattern", "RestElement", "ObjectPattern", "ArrayPattern"].includes(item.type);
      if (isParameter) {
        const { decorators } = item;
        item.decorators = [];
        return {
          type: "TSParameterProperty", start, end, accessibility: ACCESS[access], decorators, override: isOverride === 1, parameter: item,
          readonly: isReadonly === 1, static: false,
        };
      }
      item.start = start;
      if (item.type === "TSTypeParameter") return Object.assign(item, { in: isIn === 1, out: isOut === 1, const: isConst === 1 });
      if (access) item.accessibility = ACCESS[access];
      if (isReadonly) item.readonly = true;
      if (isOverride) item.override = true;
      if (isDeclare) item.declare = true;
      if (abstract && isAbstract[item.type]) item.type = isAbstract[item.type];
      else if (abstract) item.abstract = true;
      return item;
    },
    FunctionOverload: (b, at, start, end) => functionOf(b, "TSDeclareFunction", start, end, b.build(b.words[at]), b.words[at + 1], undefined),

    Interface: (b, at, start, end) => {
      const [name, head] = [b.words[at], b.words[at + 1]];
      const [parameters, parents] = head === NONE ? [NONE, null] : b.words.subarray(b.partsOf(head), b.partsOf(head) + 2);
      return {
        type: "TSInterfaceDeclaration", start, end, id: b.build(name),
        body: { type: "TSInterfaceBody", start: b.skip(b.endOf(head === NONE ? name : head)), end, body: b.list(b.words[at + 2]) }, declare: false,
        extends: parents === null ? [] : Array.from(b.ids(parents), (one) => heritage(b, "TSInterfaceHeritage", one)),
        typeParameters: b.build(parameters) ?? undefined,
      };
    },
    TypeAlias: (b, at, start, end) => ({
      type: "TSTypeAliasDeclaration", start, end, id: b.build(b.words[at]), declare: false, typeAnnotation: b.type(b.words[at + 2]),
      typeParameters: b.build(b.words[at + 1]) ?? undefined,
    }),
    Enum: (b, at, start, end) => {
      const name = b.words[at];
      return {
        type: "TSEnumDeclaration", start, end, id: b.build(name), const: b.byte(at, 8) === 1, declare: false,
        body: { type: "TSEnumBody", start: b.skip(b.endOf(name)), end, members: b.list(b.words[at + 1]) },
      };
    },
    EnumMember: (b, at, start, end) => {
      const { key, isBracket } = keyOf(b, b.words[at]);
      return { type: "TSEnumMember", start, end, id: key, computed: isBracket, initializer: b.build(b.words[at + 1]) ?? undefined };
    },
    Namespace: (b, at, start, end) => {
      const kind = ["namespace", "module", "global"][b.byte(at, 8)];
      const body = b.build(b.words[at + 1]) ?? undefined;
      return { type: "TSModuleDeclaration", start, end, id: b.build(b.words[at]), body, declare: false, global: kind === "global", kind };
    },
    ModuleBlock: (b, at, start, end) => {
      const body = b.list(b.words[at]);
      for (const one of body) {
        // No directive for the language, but typescript-estree says that it is.
        if (one.type !== "ExpressionStatement" || typeof one.expression.value !== "string" || one.expression.start !== one.start) break;
        one.directive = one.expression.raw.slice(1, -1);
      }
      return { type: "TSModuleBlock", start, end, body };
    },
    ImportEquals: (b, at, start, end) => ({
      type: "TSImportEqualsDeclaration", start, end, id: b.build(b.words[at]), importKind: kindOf(b.byte(at, 8)), moduleReference: entity(b, b.words[at + 1]),
    }),
    ExternalModule: node("TSExternalModuleReference", "expression"),
    ExportEquals: node("TSExportAssignment", "expression"),
    ExportNamespace: node("TSNamespaceExportDeclaration", "id"),

    KeywordType: (b, at, start, end) => ({ type: KEYWORDS[b.source.slice(start, end)], start, end }),
    QualifiedName: (b, at, start, end, id) => importType(b, id, start, end, NONE) ?? ({ type: "TSQualifiedName", start, end, left: b.build(b.words[at]), right: b.build(b.words[at + 1]) }),
    TypeReference: (b, at, start, end) => {
      const name = b.words[at];
      const imported = importType(b, name, start, end, b.words[at + 1]);
      if (imported) return imported;
      return { type: "TSTypeReference", start, end, typeName: b.build(name), typeArguments: b.argumentsAfter(b.words[at + 1], b.endOf(name), end) };
    },
    ArrayType: (b, at, start, end) => ({ type: "TSArrayType", start, end, elementType: b.type(b.words[at]) }),
    IndexedType: (b, at, start, end) =>
      ({ type: "TSIndexedAccessType", start, end, objectType: b.type(b.words[at]), indexType: b.type(b.words[at + 1]) }),
    TupleType: (b, at, start, end) => ({ type: "TSTupleType", start, end, elementTypes: b.types(b.words[at]) }),
    TupleMember: (b, at, start, end) => ({
      type: "TSNamedTupleMember", start, end, label: b.build(b.words[at]), elementType: b.type(b.words[at + 1]), optional: b.byte(at, 8) === 1,
    }),
    OptionalType: (b, at, start, end) => ({ type: "TSOptionalType", start, end, typeAnnotation: b.type(b.words[at]) }),
    RestType: (b, at, start, end) => ({ type: "TSRestType", start, end, typeAnnotation: b.type(b.words[at]) }),
    UnionType: (b, at, start, end) => ({ type: "TSUnionType", start, end, types: b.types(b.words[at]) }),
    IntersectionType: (b, at, start, end) => ({ type: "TSIntersectionType", start, end, types: b.types(b.words[at]) }),
    ParenthesizedType: (b, at, start, end) => {
      const typeAnnotation = b.type(b.words[at]);
      return b.hasParens ? { type: "TSParenthesizedType", start, end, typeAnnotation } : typeAnnotation;
    },
    ConditionalType: (b, at, start, end) => {
      const test = b.partsOf(b.words[at]);
      return {
        type: "TSConditionalType", start, end, checkType: b.type(b.words[test]), extendsType: b.type(b.words[test + 1]),
        trueType: b.type(b.words[at + 1]), falseType: b.type(b.words[at + 2]),
      };
    },
    FunctionType: (b, at, start, end) => {
      const { params, returnType, typeParameters } = signature(b, b.words[at]);
      const result = { type: b.byte(at, 4) ? "TSConstructorType" : "TSFunctionType", start, end, params, returnType, typeParameters };
      if (b.byte(at, 4)) result.abstract = b.byte(at, 5) === 1;
      return result;
    },
    TypeOperator: (b, at, start, end) => ({
      type: "TSTypeOperator", start, end, operator: /^\w+/.exec(b.source.slice(start, start + 8))[0], typeAnnotation: b.type(b.words[at]),
    }),
    TypeQuery: (b, at, start, end) => {
      const name = b.words[at];
      // The arguments of an import are its own.
      const imported = importType(b, name, b.startOf(name), end, b.words[at + 1]);
      if (imported) return { type: "TSTypeQuery", start, end, exprName: imported, typeArguments: undefined };
      return { type: "TSTypeQuery", start, end, exprName: entity(b, name), typeArguments: b.argumentsAfter(b.words[at + 1], b.endOf(name), end) };
    },
    InferType: node("TSInferType", "typeParameter"),
    ImportType: (b, at, start, end) => ({
      type: "TSImportType", start, end, source: b.build(b.words[at]), options: importOptions(b, b.words[at], b.words[at + 1]), qualifier: null,
      typeArguments: null,
    }),
    TypePredicate: (b, at, start, end) => {
      const [name, type] = [b.words[at], b.type(b.words[at + 1])];
      return {
        type: "TSTypePredicate", start, end, asserts: b.byte(at, 8) === 1, parameterName: b.kindOf(name) === KIND.This ? b.type(name) : b.build(name),
        typeAnnotation: type && { type: "TSTypeAnnotation", start: type.start, end: type.end, typeAnnotation: type },
      };
    },
    MappedType: (b, at, start, end) => {
      const key = b.partsOf(b.words[at]);
      return {
        type: "TSMappedType", start, end, key: b.build(b.words[key]), constraint: b.type(b.words[key + 1]), nameType: b.type(b.words[key + 2]),
        optional: MARKS[b.byte(at, 9)] ?? false, readonly: MARKS[b.byte(at, 8)], typeAnnotation: b.type(b.words[at + 1]) ?? undefined,
      };
    },
    TypeLiteral: nodes("TSTypeLiteral", "members"),
    PropertySignature: (b, at, start, end) => {
      const { key, isBracket } = keyOf(b, b.words[at]);
      return {
        type: "TSPropertySignature", start, end, key, computed: isBracket || b.byte(at, 8) === 1, optional: b.byte(at, 9) === 1,
        readonly: b.byte(at, 10) === 1, static: false, accessibility: undefined, typeAnnotation: annotation(b, b.words[at + 1], b.endOf(b.words[at])),
      };
    },
    MethodSignature: (b, at, start, end, id) => {
      if (b.overload === id) return overload(b, id);
      const { key, isBracket } = keyOf(b, b.words[at]);
      const { params, returnType, typeParameters } = signature(b, b.words[at + 1]);
      return {
        type: "TSMethodSignature", start, end, key, computed: isBracket || b.byte(at, 9) === 1, kind: METHODS[b.byte(at, 8)], optional: b.byte(at, 10) === 1,
        params, returnType, typeParameters, readonly: false, static: b.byte(at, 11) === 1, accessibility: undefined,
      };
    },
    CallSignature: (b, at, start, end) => {
      const { params, returnType, typeParameters } = signature(b, b.words[at]);
      const type = b.byte(at, 4) ? "TSConstructSignatureDeclaration" : "TSCallSignatureDeclaration";
      return { type, start, end, params, returnType, typeParameters };
    },
    IndexSignature: (b, at, start, end) => ({
      type: "TSIndexSignature", start, end, parameters: [b.build(b.words[at])], typeAnnotation: annotation(b, b.words[at + 1], b.endOf(b.words[at])), readonly: b.byte(at, 8) === 1,
      static: b.byte(at, 9) === 1, accessibility: undefined,
    }),
  };

  function metaWith(name) {
    return (b, at, start, end, id) => {
      const result = plain[name](b, at, start, end, id);
      Object.assign(result.meta, pattern());
      Object.assign(result.property, pattern());
      return result;
    };
  }
}
