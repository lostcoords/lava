import { readFileSync } from "node:fs";
import { createRequire } from "node:module";

// Asks TypeScript what each name in a file with types refers to, and which names it does not let be declared twice.
const ts = createRequire(import.meta.url)("../../target/corpus/typescript/lib/typescript.js");
const OPTIONS = {
  noLib: true, noResolve: true, types: [], target: ts.ScriptTarget.ESNext, module: ts.ModuleKind.ESNext, noEmit: true,
  jsx: ts.JsxEmit.Preserve, allowImportingTsExtensions: true, ignoreDeprecations: "6.0",
};
// A name that is declared twice, as the binder and the checker say it.
const TWICE = new Set([2300, 2451, 2440, 2481, 2323, 2528, 2567, 2661, 2814, 2813, 2393, 2395, 2484, 18012]);

// A name that nothing declares, for `export { a }`.
const NOT_FOUND = new Set([2304, 2552, 2503]);

const STATIC = new Set([2302, 2304, 2562, 2467]);

/** The byte of each UTF-16 unit, or nothing when they are the same. */
function bytesOf(text) {
  if (Buffer.byteLength(text) === text.length) return (at) => at;
  const bytes = new Uint32Array(text.length + 1);
  let byte = 0;
  for (let i = 0; i < text.length; ) {
    const size = text.codePointAt(i) > 0xffff ? 2 : 1;
    bytes.fill(byte, i, i + size);
    byte += Buffer.byteLength(text.slice(i, i + size));
    i += size;
  }
  bytes[text.length] = byte;
  return (at) => bytes[at];
}

function meaningOf(node) {
  const parent = node.parent;
  if (ts.isTypePredicateNode(parent)) return ts.SymbolFlags.Value;
  // `getMeaningFromLocation` gives the bits 1, 2 and 4.
  const bits = ts.getMeaningFromLocation(node);
  const { Value, Type, Namespace, Alias } = ts.SymbolFlags;
  return (bits & 1 ? Value : 0) | (bits & 2 ? Type : 0) | (bits & 4 ? Namespace : 0) | Alias;
}

const nameOf = (declaration, file) => {
  const name = ts.getNameOfDeclaration(declaration);
  return (name && ts.isComputedPropertyName(name) ? name : (name ?? declaration)).getStart(file);
};

const count = { files: 0, references: 0, wrong: 0, "a part of the other": 0, "declared for all files": 0, "an error of types": 0, "refused by the parser": 0, "refused by both": 0, "refused by lava": 0, "refused by TypeScript": 0 };
const shown = [];
let last = "";
/** One of each file is enough to see what is wrong. */
function say(line) {
  count.wrong++;
  const [path] = line.split(":");
  if (path !== last && shown.length < +(process.env.SHOW ?? 40)) shown.push(line);
  last = path;
}
for (const block of readFileSync("target/scopes/types.txt", "utf8").split("\f")) {
  const [path, ...lines] = block.split("\n");
  const text = readFileSync(path, "utf8");
  const file = ts.createSourceFile(path, text, ts.ScriptTarget.ESNext, true);
  const host = {
    ...ts.createCompilerHost(OPTIONS), getSourceFile: (name) => (name === path ? file : undefined), fileExists: (name) => name === path,
    readFile: () => undefined, writeFile: () => {},
  };
  const program = ts.createProgram([path], OPTIONS, host);
  const checker = program.getTypeChecker();
  const toByte = bytesOf(text);
  count.files++;
  const errors = [...program.getSyntacticDiagnostics(file), ...program.getSemanticDiagnostics(file)];
  const twice = errors.filter(({ code }) => TWICE.has(code));
  const [, at, message] = /^error (\d+) (.*)$/.exec(lines[0]) ?? [];
  // What the parser refuses is for tests/typescript.sh.
  if (at !== undefined && !/Duplicate(Name|Export)|UndeclaredExport/.test(message)) {
    count["refused by the parser"]++;
    continue;
  }
  if (at !== undefined) {
    if (twice.length || errors.some((one) => NOT_FOUND.has(one.code) && toByte(one.start) === +at)) count["refused by both"]++;
    else {
      count["refused by lava"]++;
      say(`${path}: lava says "${message}" at ${at}, TypeScript ${twice.map((one) => `${one.code} at ${toByte(one.start)}`).join() || "nothing"}`);
    }
    continue;
  }
  if (twice.length) {
    count["refused by TypeScript"]++;
    if (process.env.ALL) console.log(`${path}: TypeScript says ${twice[0].code} at ${toByte(twice[0].start)}: ${ts.flattenDiagnosticMessageText(twice[0].messageText, " ")}`);
    continue;
  }
  const names = new Map();
  const visit = (node) => {
    if (ts.isIdentifier(node) && node.end > node.pos) names.set(toByte(node.getStart(file)), node);
    ts.forEachChild(node, visit);
  };
  visit(file);
  for (const line of lines) {
    if (line === "") continue;
    const [start, ...declared] = line.split(" ").map(Number);
    count.references++;
    const node = names.get(start);
    if (!node) { say(`${path}: no name at ${start}`); continue; }
    const symbol = checker.resolveName(node.text, node, meaningOf(node), false);
    const wanted = [...new Set((symbol?.declarations ?? []).map((one) => toByte(nameOf(one, file))))].sort((a, b) => a - b);
    declared.sort((a, b) => a - b);
    if (declared.join() === wanted.join()) continue;
    // It keeps the members of a class with its type parameters, and what is exported apart from what is not.
    const isPart = declared.length > 0 && wanted.length > 0 && (declared.every((one) => wanted.includes(one)) || wanted.every((one) => declared.includes(one)));
    if (isPart) { count["a part of the other"]++; continue; }
    // `declare global { }` is for all files.
    if (!declared.length && symbol.declarations.every((one) => ts.findAncestor(one, ts.isGlobalScopeAugmentation))) { count["declared for all files"]++; continue; }
    // A type parameter of a class in its static members and its parent.
    if (!wanted.length && errors.some((one) => STATIC.has(one.code) && toByte(one.start) === start)) { count["an error of types"]++; continue; }
    const { line: row } = file.getLineAndCharacterOfPosition(node.getStart(file));
    say(`${path}:${row + 1}: ${node.text} at ${start} is [${declared}], TypeScript says [${wanted}]`);
  }
}
for (const line of shown) console.log(line);
console.log(Object.entries(count).map(([what, number]) => `${number} ${what}`).join(", "));
// Two modules of one name in quotes, a namespace that exports what is only a type, and `catch ({ a }) { var a }`, which
// is an error of JavaScript. What only TypeScript refuses are mostly members of a class with one name.
const KNOWN = { wrong: 3, "refused by lava": 1, "refused by TypeScript": 58 };
const isRight = Object.entries(KNOWN).every(([what, number]) => count[what] <= number) && count.references > 260_000;
process.exit(isRight ? 0 : 1);
