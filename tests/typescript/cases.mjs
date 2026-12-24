import { createRequire } from "node:module";
import { mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { reference } from "../trees/reference.mjs";

// Splits the tests of TypeScript into files and asks its compiler about each one, alone and without a library:
// `reject` when its parser finds an error, `grammar` when its checker finds one of the grammar, else `tree`.
const ts = createRequire(import.meta.url)("../../target/corpus/typescript/lib/typescript.js");
const ROOT = "target/typescript/tests/cases";
const OUT = "target/typescript-cases";

const OPTIONS = {
  noLib: true, noResolve: true, types: [], target: ts.ScriptTarget.ESNext, module: ts.ModuleKind.ESNext,
  allowImportingTsExtensions: true, noEmit: true, jsx: ts.JsxEmit.Preserve, ignoreDeprecations: "6.0",
};

/** The files of a test: `// @filename: a.ts` starts each one. */
function* units(path, text) {
  const parts = text.split(/^\s*\/\/\s*@filename\s*:\s*(.*?)\s*$/gim);
  if (parts.length === 1) return yield [path, text];
  for (let i = 1; i < parts.length; i += 2) yield [parts[i], parts[i + 1].replace(/^\r?\n/, "")];
}

/** Errors of the parser about valid JavaScript, such as `010`, and about comments. */
const NOT_SYNTAX = new Set([1084, 1121, 1453, 1489, 2458, 18030]);

/** What lava refuses, with reason: Node knows no `assert`, a module is strict, a script has no `using` at its top. */
const REFUSED = /importAssertionsDeprecated|topLevelVarHoistingCommonJS|usingDeclarations\.14/;

/** A name, module or type that this file alone can not have: no reason to refuse the file. */
const NOT_FOUND = new Set([2304, 2307, 2318, 2503, 2552, 2580, 2591]);

function checkerErrors(file) {
  const host = {
    ...ts.createCompilerHost(OPTIONS), getSourceFile: (name) => (name === file.fileName ? file : undefined),
    fileExists: (name) => name === file.fileName, readFile: () => undefined, writeFile: () => {},
  };
  const program = ts.createProgram([file.fileName], OPTIONS, host);
  return program.getSemanticDiagnostics(file).filter((error) => !NOT_FOUND.has(error.code));
}

function* tests(folder) {
  for (const entry of readdirSync(folder, { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : 1))) {
    const path = `${folder}/${entry.name}`;
    if (entry.isDirectory()) yield* tests(path);
    else if (/\.tsx?$/.test(path)) yield path;
  }
}

rmSync(OUT, { recursive: true, force: true });
mkdirSync(OUT, { recursive: true });
const list = [];
const count = { tree: 0, reject: 0, grammar: 0, skipped: 0 };
for (const path of tests(ROOT)) {
  const text = readFileSync(path, "utf8");
  for (const [name, source] of units(path, text)) {
    if (!/\.([mc]?ts|tsx)$/.test(name)) continue;
    const file = `${OUT}/${list.length}${/(\.d)?\.([mc]?ts|tsx)$/.exec(name)[0]}`;
    const { file: parsed, how, error, tree } = reference(file, source);
    let kind = error ? "reject" : "tree";
    let errors = error ? [error] : [];
    if (NOT_SYNTAX.has(error?.code) || REFUSED.test(path)) {
      count.skipped++;
      continue;
    }
    if (!error) {
      try {
        errors = checkerErrors(parsed);
        // The codes of the grammar are below 2000.
        if (errors.some(({ code }) => code < 2000)) kind = "grammar";
        writeFileSync(`${file}.txt`, tree().join("\n"));
      } catch (problem) {
        console.error(`${path}: ${problem.message}`);
        count.skipped++;
        continue;
      }
    }
    writeFileSync(file, source);
    count[kind]++;
    const toByte = (at) => Buffer.byteLength(source.slice(0, at));
    const why = errors.map(({ code, start, length }) => `${code}:${toByte(start)}:${toByte(start + length)}`).join() || "-";
    list.push(`${file} ${file}.txt ${how} ${kind} ${why} ${path}`);
  }
}
writeFileSync(`${OUT}/list.txt`, list.join("\n"));
console.log(count);
