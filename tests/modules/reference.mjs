import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { hexOf } from "../trees/reference.mjs";

// https://tc39.es/ecma262/#sec-static-semantics-importentries, #sec-static-semantics-exportentries and #sec-parsemodule.
const ts = createRequire(import.meta.url)("../../target/corpus/typescript/lib/typescript.js");
const K = ts.SyntaxKind;
const has = (node, kind) => node.modifiers?.some((modifier) => modifier.kind === kind);

function* boundNames(name) {
  if (ts.isIdentifier(name)) yield name;
  else for (const element of name.elements) if (!ts.isOmittedExpression(element)) yield* boundNames(element.name);
}

function* declaredNames(statement) {
  if (ts.isVariableStatement(statement)) for (const one of statement.declarationList.declarations) yield* boundNames(one.name);
  else if (ts.isModuleDeclaration(statement)) { if (ts.isIdentifier(statement.name)) yield statement.name; }
  else yield statement.name;
}

// TypeScript does not know `import source`: a Blood test has it.
const phaseOf = (clause) => (clause?.phaseModifier === K.DeferKeyword ? "defer" : "evaluation");
const type = (isType) => (isType ? " type" : "");
const text = (name) => hexOf(name.text);

function record(file) {
  const [requests, imports, exports, calls] = [[], [], [], []];
  for (const statement of file.statements) {
    if (ts.isImportDeclaration(statement)) {
      const { importClause: clause, moduleSpecifier: from } = statement;
      const isType = Boolean(clause?.isTypeOnly);
      requests.push(`request ${text(from)} ${phaseOf(clause)}${type(isType)}`);
      const add = (name, local, isOne = isType) => imports.push({ from, name, local: text(local), isType: isOne });
      if (clause?.name) add("default", clause.name);
      const { namedBindings: names } = clause ?? {};
      if (names && ts.isNamespaceImport(names)) add("namespace", names.name);
      else for (const one of names?.elements ?? []) add(`name ${text(one.propertyName ?? one.name)}`, one.name, isType || one.isTypeOnly);
    } else if (ts.isExportDeclaration(statement)) {
      const { exportClause: clause, moduleSpecifier: from, isTypeOnly: isType } = statement;
      if (from) requests.push(`request ${text(from)} evaluation${type(isType)}`);
      if (!clause) exports.push({ from, name: "star", isType });
      else if (ts.isNamespaceExport(clause)) exports.push({ from, name: "namespace", as: text(clause.name), isType });
      else {
        for (const one of clause.elements) {
          const local = text(one.propertyName ?? one.name);
          const entry = { as: text(one.name), isType: isType || one.isTypeOnly };
          exports.push(from ? { from, name: `name ${local}`, ...entry } : { local, isName: true, ...entry });
        }
      }
    } else if (ts.isExportAssignment(statement)) {
      if (!statement.isExportEquals) exports.push({ local: "", as: hexOf("default"), isType: false });
    } else if (has(statement, K.ExportKeyword) && !ts.isImportEqualsDeclaration(statement)) {
      const isType = ts.isInterfaceDeclaration(statement) || ts.isTypeAliasDeclaration(statement);
      if (has(statement, K.DefaultKeyword)) exports.push({ local: statement.name ? text(statement.name) : "", as: hexOf("default"), isType });
      else for (const name of declaredNames(statement)) if (ts.isIdentifier(name)) exports.push({ local: text(name), as: text(name), isType });
    }
  }
  const visit = (node) => {
    if (ts.isCallExpression(node) && (node.expression.kind === K.ImportKeyword || ts.isMetaProperty(node.expression) && node.expression.name.text !== "meta")) calls.push([node.end, "call", node.getStart()]);
    if (ts.isMetaProperty(node) && node.keywordToken === K.ImportKeyword && node.name.text === "meta") calls.push([node.end, "meta", node.getStart()]);
    ts.forEachChild(node, visit);
  };
  visit(file);
  const byLocal = new Map(imports.filter(({ name }) => name !== "namespace").map((one) => [one.local, one]));
  // In TypeScript a declaration may have the name of an import, and it is the one that is exported.
  const line = ({ from, name, local, as, isType, isName }) => {
    const other = isName ? byLocal.get(local) : undefined;
    if (other) [from, name, isType] = [other.from, other.name, isType || other.isType];
    const target = from ? `from ${text(from)} ${name}` : `local ${local}`;
    return `export ${as ?? "-"} ${target}${type(isType)}`;
  };
  const toByte = (at) => Buffer.byteLength(file.text.slice(0, at));
  return [
    ...requests, ...imports.map(({ from, name, local, isType }) => `import ${text(from)} ${name} as ${local}${type(isType)}`),
    ...exports.map(line), ...calls.sort((a, b) => a[0] - b[0]).map(([, kind, at]) => `${kind} ${toByte(at)}`),
  ];
}

const paths = ["tests/modules/cases.mjs Module JavaScript"];
for (const line of readFileSync("target/typescript-cases/list.txt", "utf8").split("\n")) {
  const [path, , goal, dialect, kind] = line.split(" ");
  if (goal === "Module" && kind === "tree") paths.push(`${path} ${goal} ${dialect}`);
}
mkdirSync("target/modules", { recursive: true });
const out = paths.map((one, i) => {
  const [path] = one.split(" ");
  const file = ts.createSourceFile(path, readFileSync(path, "utf8"), ts.ScriptTarget.ESNext, true);
  writeFileSync(`target/modules/${i}.txt`, record(file).join("\n"));
  return `${one} target/modules/${i}.txt`;
});
writeFileSync("target/modules/list.txt", out.join("\n"));
