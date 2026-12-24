/**
 * Checks a tree against the interfaces of a `.d.ts` file: which fields a node has, and what is in them.
 * @param {typeof import("typescript")} ts @param {string} text
 */
export function checkerOf(ts, text) {
  const types = new Map();
  const file = ts.createSourceFile("index.d.ts", text, ts.ScriptTarget.Latest);
  for (const one of file.statements) if (ts.isInterfaceDeclaration(one) || ts.isTypeAliasDeclaration(one)) types.set(one.name.text, one);
  const seen = new Set();

  /** A test for the values of a type. */
  const tests = new Map();
  function testOf(node) {
    if (!tests.has(node)) tests.set(node, makeTest(node));
    return tests.get(node);
  }
  function makeTest(node) {
    const { SyntaxKind } = ts;
    if (ts.isParenthesizedTypeNode(node)) return testOf(node.type);
    if (ts.isUnionTypeNode(node)) {
      const all = node.types.map(testOf);
      return (value) => all.some((test) => test(value));
    }
    if (ts.isArrayTypeNode(node)) {
      const item = testOf(node.elementType);
      return (value) => Array.isArray(value) && value.every(item);
    }
    if (ts.isLiteralTypeNode(node)) {
      const { literal } = node;
      const known = literal.kind === SyntaxKind.NullKeyword ? null : literal.kind === SyntaxKind.TrueKeyword ? true : literal.kind === SyntaxKind.FalseKeyword ? false : literal.text;
      return (value) => value === known;
    }
    if (ts.isTypeLiteralNode(node)) return (value) => typeof value === "object";
    if (ts.isTypeReferenceNode(node)) {
      const name = node.typeName.text;
      if (name === "RegExp") return (value) => value instanceof RegExp;
      const type = types.get(name);
      return ts.isTypeAliasDeclaration(type) ? (value) => testOf(type.type)(value) : (value) => value?.type === name;
    }
    const names = {
      [SyntaxKind.StringKeyword]: "string", [SyntaxKind.NumberKeyword]: "number", [SyntaxKind.BooleanKeyword]: "boolean",
      [SyntaxKind.BigIntKeyword]: "bigint", [SyntaxKind.UndefinedKeyword]: "undefined",
    };
    return (value) => typeof value === names[node.kind];
  }

  const fields = new Map();
  for (const [name, type] of types) {
    const isNode = ts.isInterfaceDeclaration(type) && type.heritageClauses?.[0].types[0].expression.text === "BaseNode";
    if (isNode) fields.set(name, new Map(type.members.map((one) => [one.name.text, { test: testOf(one.type), isOptional: !!one.questionToken }])));
  }

  /** The first thing that the types do not say, or nothing. */
  function check(node) {
    const known = fields.get(node.type);
    if (!known) return `no type for ${node.type}`;
    seen.add(node.type);
    for (const [name, { test, isOptional }] of known) {
      if (name in node ? !test(node[name]) : !isOptional) return `${node.type}.${name} at ${node.start}: ${node[name]?.type ?? node[name]}`;
    }
    for (const [name, value] of Object.entries(node)) {
      if (name === "start" || name === "end") continue;
      if (!known.has(name)) return `${node.type}.${name} has no type`;
      for (const one of Array.isArray(value) ? value : [value]) {
        const problem = one?.type ? check(one) : undefined;
        if (problem) return problem;
      }
    }
  }
  return Object.assign(check, { missing: () => [...fields.keys()].filter((name) => !seen.has(name)) });
}
