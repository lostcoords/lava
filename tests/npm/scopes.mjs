import { readFileSync, readdirSync } from "node:fs";
import { createRequire } from "node:module";
import { LavaError, analyze } from "../../npm/src/index.js";

// Asks typescript-eslint what each name refers to, and compares the places of its declarations.
const require = createRequire(new URL("../../target/estree/", import.meta.url));
const estree = require("@typescript-eslint/typescript-estree");
const manager = require("@typescript-eslint/scope-manager");
let isShown = true;
const count = { files: 0, references: 0, refused: 0, known: 0, wrong: 0 };

const placesOf = (list) => [...new Set(list)].sort((a, b) => a - b).join() || "none";

/** For the place of each reference, those of the declarations. `hoisted` has the references to a `var` that a function in a block makes. */
function oursOf(source, options) {
  const { symbols, references, redeclarations } = analyze(source, options);
  const targets = new Set(symbols.map((one) => one.hoisted));
  const declared = new Map();
  for (const { symbol, node } of redeclarations) declared.set(symbol, [...(declared.get(symbol) ?? []), node.start]);
  const hoisted = new Set(references.filter(({ symbol }) => symbol && targets.has(symbol)).map(({ node }) => node.start));
  const places = new Map(references.map(({ node, symbol }) =>
    [node.start, placesOf(symbol ? [...(symbol.declaration ? [symbol.declaration.start] : []), ...(declared.get(symbol) ?? [])] : [])]));
  return { places, hoisted };
}

function theirsOf(source, path, sourceType) {
  const tree = estree.parse(source, { range: true, loc: true, sourceType, filePath: path, jsx: path.endsWith("x") });
  const references = manager.analyze(tree, { sourceType, lib: [] }).scopes.flatMap((scope) => scope.references);
  // They count the value of a declaration as a reference too.
  return new Map(references.filter((one) => !one.init).map(({ identifier, resolved }) =>
    [identifier.range[0], placesOf(resolved?.defs.map((one) => one.name.range[0]) ?? [])]));
}

/**
 * What they see in another way: a `var arguments` is the `arguments` of the function, and they leave out
 * https://tc39.es/ecma262/#sec-block-level-function-declarations-web-legacy-compatibility-semantics.
 */
const isKnown = (source, at, theirs, hoisted) =>
  theirs === "none" && (hoisted.has(at) || source.startsWith("arguments", at));
/** TypeScript reads the name `let` before a line break as a declaration, which test262 says it is not. */
const OTHER_TREE = /\/let-(identifier|block)-with-newline\.js$/;

function compare(path, source, options) {
  let [ours, theirs] = [null, null];
  try {
    ours = oursOf(source, options);
  } catch (error) {
    if (!(error instanceof LavaError)) throw error;
  }
  try {
    theirs = theirsOf(source, path, options.sourceType);
  } catch (error) {
    if (error.name !== "TSError") throw error;
  }
  if (!ours || !theirs) return count.refused++;
  count.files++;
  const { places, hoisted } = ours;
  for (const at of new Set([...places.keys(), ...theirs.keys()])) {
    count.references++;
    if (places.get(at) === theirs.get(at)) continue;
    if (isKnown(source, at, theirs.get(at), hoisted)) count.known++;
    else if (++count.wrong <= 12 && isShown) console.log(`WRONG ${path}:${at} ${JSON.stringify(source.slice(at, at + 20))}: ${places.get(at)}, not ${theirs.get(at)}`);
  }
}

function* files(folder) {
  for (const entry of readdirSync(folder, { withFileTypes: true })) {
    if (entry.isDirectory()) yield* files(`${folder}/${entry.name}`);
    else if (entry.name.endsWith(".js") && !entry.name.includes("_FIXTURE")) yield `${folder}/${entry.name}`;
  }
}

const LIBRARIES = ["react/react.js", "terser/dist/bundle.min.js", "typescript/lib/typescript.js"].map((file) => `target/corpus/${file}`);
for (const path of [...LIBRARIES, ...files("target/test262/test/language")]) {
  if (OTHER_TREE.test(path)) continue;
  const source = readFileSync(path, "utf8");
  compare(path, source, { sourceType: /^flags:.*\bmodule\b/m.test(source) ? "module" : "script" });
}
console.log("scopes", count);
const { wrong } = count;
// With types they keep each body of a namespace apart, and an empty one is no value: TypeScript says what we say, see tests/scopes/types.mjs.
const OTHER = 609;
const typed = Object.assign(count, { files: 0, references: 0, refused: 0, known: 0, wrong: 0 });
isShown = false;
const paths = ["checker/checker.ts", "typescript/lib/lib.dom.d.ts", "excalidraw/App.tsx", "excalidraw/icons.tsx"].map((file) => [`target/corpus/${file}`, "module"]);
const cases = readFileSync("target/typescript-cases/list.txt", "utf8").trim().split("\n").map((line) => line.split(" "));
for (const [path, , goal] of cases) paths.push([path, goal === "Script" ? "script" : "module"]);
for (const [path, sourceType] of paths) compare(path, readFileSync(path, "utf8"), { path, sourceType });
console.log("scopes with types", typed);
process.exit(wrong || typed.wrong > OTHER ? 1 : 0);
