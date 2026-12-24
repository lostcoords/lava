import { createRequire } from "node:module";
import { readFileSync } from "node:fs";

// Asks TypeScript what each reference that lava lists refers to.
const ts = createRequire(import.meta.url)("../../target/corpus/typescript/lib/typescript.js");

/** For each byte of `text` in UTF-8, the index of its character. */
function characters(text) {
  const bytes = Buffer.byteLength(text);
  if (bytes === text.length) return undefined;
  const at = new Uint32Array(bytes + 1);
  let byte = 0;
  for (let i = 0; i < text.length; i++) {
    at[byte] = i;
    const code = text.charCodeAt(i);
    byte += code < 0x80 ? 1 : code < 0x800 ? 2 : code >= 0xd800 && code < 0xe000 ? 2 : 3;
  }
  return at;
}

/** Every identifier by where it starts. In `{ a }` the name and the value are one node for TypeScript. */
function identifiers(file) {
  const found = new Map();
  const visit = (node) => {
    if (ts.isIdentifier(node) && node.end > node.pos) found.set(node.getStart(file), node);
    ts.forEachChild(node, visit);
  };
  visit(file);
  return found;
}

function check(path) {
  const text = readFileSync(path, "utf8");
  const options = { allowJs: true, noLib: true, noResolve: true, target: ts.ScriptTarget.ESNext, types: [], jsx: ts.JsxEmit.Preserve };
  const file = ts.createSourceFile(path, text, ts.ScriptTarget.ESNext, true);
  const host = {
    ...ts.createCompilerHost(options),
    getSourceFile: (name) => (name === path ? file : undefined),
    fileExists: (name) => name === path,
  };
  const checker = ts.createProgram([path], options, host).getTypeChecker();
  const at = characters(text);
  const names = identifiers(file);
  // `module` and `exports` have declarations for TypeScript in a CommonJS file, though nothing declares them.
  const isGlobal = (symbol) => !symbol.declarations?.some((node) => ts.isDeclaration(node) && !ts.isSourceFile(node))
    || (symbol.escapedName === "module" && !ts.getNameOfDeclaration(symbol.declarations[0]));

  const wrong = [];
  const [lost, ...lines] = readFileSync(`target/scopes/${path.replaceAll("/", "_")}.txt`, "utf8").split("\n");
  if (lost !== "0 lost") wrong.push(`${path}: ${lost}`);
  for (const line of lines) {
    const [start, ...declared] = line.split(" ").map((byte) => (at ? at[byte] : +byte));
    const node = names.get(start);
    const symbol = checker.resolveName(node.text, node, ts.SymbolFlags.Value | ts.SymbolFlags.Alias, false);
    const wanted = !symbol || isGlobal(symbol) ? [] : symbol.declarations
      .map((declaration) => ts.getNameOfDeclaration(declaration)?.getStart(file) ?? declaration.getStart(file));
    if (declared.sort().join() !== [...new Set(wanted)].sort().join()) {
      const { line: row } = file.getLineAndCharacterOfPosition(start);
      wrong.push(`${path}:${row + 1}: ${node.text} at ${start} is [${declared}], TypeScript says [${wanted}]`);
    }
  }
  console.log(`${wrong.length ? "WRONG" : "same"} ${path}: ${lines.length} references, ${wrong.length} differ`);
  for (const line of wrong.slice(0, 40)) console.log(`  ${line}`);
  return wrong.length === 0;
}

const right = process.argv.slice(2).map(check);
process.exitCode = right.every(Boolean) ? 0 : 1;
