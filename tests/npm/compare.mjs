import { readFileSync, readdirSync } from "node:fs";
import { createRequire } from "node:module";
import { LavaError, analyze, locate, parse, parsePattern } from "../../npm/src/index.js";
import { checkerOf } from "./shapes.mjs";

// Compares the trees of the package with those of acorn and typescript-estree, places too, and checks that `npm/src/index.d.ts` tells the truth.
const require = createRequire(new URL("../../target/estree/", import.meta.url));
const acorn = require("acorn");
const JsxParser = acorn.Parser.extend(require("acorn-jsx")());
const estree = require("@typescript-eslint/typescript-estree");
const { RegExpParser } = require("@eslint-community/regexpp");
const check = checkerOf(require("typescript"), readFileSync("npm/src/index.d.ts", "utf8"));

// typescript-estree: `a?.<b>()` has its types twice, and the raw text of a template keeps `\r`, which ECMA-262 does not.
const KNOWN = new Set(["target/typescript-cases/5830.ts"]);
const count = { javascript: 0, typescript: 0, references: 0, comments: 0, patterns: 0, modules: 0, refused: 0, wrong: 0 };

function report(path, problem) {
  if (++count.wrong <= 12) console.log(`WRONG ${path}: ${problem}`);
}

/** The first thing that differs, or nothing. A field that is `undefined` is as none. */
function difference(ours, theirs, path = "") {
  if (Object.is(ours, theirs)) return;
  if (typeof ours !== "object" || typeof theirs !== "object" || !ours || !theirs) return `${path}: ${String(ours)}, not ${String(theirs)}`;
  if (ours instanceof RegExp) return String(ours) === String(theirs) ? undefined : path;
  if (ours.type !== theirs.type) return `${path}: ${ours.type}, not ${theirs.type}`;
  if (theirs.range && (ours.start !== theirs.range[0] || ours.end !== theirs.range[1])) return `${path}: ${ours.start}-${ours.end}, not ${theirs.range}`;
  if (theirs.raw?.includes?.("\r") && "cooked" in theirs) return ours.cooked === theirs.cooked ? undefined : `${path}.cooked`;
  for (const key of new Set([...Object.keys(ours), ...Object.keys(theirs)])) {
    if (theirs.range && ["start", "end", "range"].includes(key)) continue;
    // acorn-jsx gives a fragment the fields of an element.
    if (theirs.type === "JSXOpeningFragment" && !(key in ours)) continue;
    const found = difference(ours[key], theirs[key], `${path}.${key}`);
    if (found) return found;
  }
}

/** The result of `read`, or nothing when the source is wrong. */
function attempt(read) {
  try {
    return read();
  } catch (error) {
    if (error instanceof LavaError || error.name === "SyntaxError" || error.name === "TSError") return null;
    throw error;
  }
}

function* files(folder) {
  for (const entry of readdirSync(folder, { withFileTypes: true })) {
    if (entry.isDirectory()) yield* files(`${folder}/${entry.name}`);
    else if (entry.name.endsWith(".js") && !entry.name.includes("_FIXTURE")) yield `${folder}/${entry.name}`;
  }
}

function compareJavaScript(path, source, lang = "js") {
  const sourceType = /^flags:.*\bmodule\b/m.test(source) ? "module" : "script";
  const comments = [];
  const theirs = attempt(() => (lang === "jsx" ? JsxParser : acorn.Parser).parse(source, { ecmaVersion: "latest", sourceType, onComment: comments }));
  const ours = attempt(() => parse(source, { sourceType, lang }));
  if (theirs && !ours) return report(path, "acorn accepts it");
  if (!theirs || !ours) return count.refused++;
  count.javascript++;
  const problem = difference(ours.program, theirs) ?? check(ours.program);
  if (problem) return report(path, problem);
  compareParentheses(path, source, sourceType, lang);
  const known = comments.filter(({ start }) => !source.startsWith("#!", start)).map(({ type, value, start, end }) => ({ type, value, start, end }));
  const found = ours.comments.filter(({ type }) => type !== "Hashbang");
  count.comments += found.length;
  const wrong = known.length !== found.length ? "their number" : difference(found.map(({ type, value, start, end }) => ({ type, value, start, end })), known);
  if (wrong) report(path, `comments: ${wrong}`);
  if (sourceType === "module") compareModule(path, ours);
  const semantics = attempt(() => analyze(source, { sourceType, lang }));
  if (semantics) checkScopes(path, semantics);
}

function compareParentheses(path, source, sourceType, lang) {
  if (!source.includes("(")) return;
  const Reader = lang === "jsx" ? JsxParser : acorn.Parser;
  const theirs = Reader.parse(source, { ecmaVersion: "latest", sourceType, preserveParens: true });
  const { program } = parse(source, { sourceType, lang, preserveParens: true });
  const problem = difference(program, theirs) ?? check(program);
  if (problem) report(path, `with parentheses: ${problem}`);
}

/** The record of a module against one that is made from its tree, as https://tc39.es/ecma262/#sec-static-semantics-importentries says. */
function compareModule(path, { program, module }) {
  count.modules++;
  const nameOf = (node) => node.name ?? node.value;
  const bound = (node) => {
    if (node === null) return [];
    if (node.type === "Identifier") return [node.name];
    if (node.type === "AssignmentPattern") return bound(node.left);
    if (node.type === "RestElement") return bound(node.argument);
    return (node.elements ?? node.properties.map((one) => one.value ?? one)).flatMap(bound);
  };
  const known = { requests: [], imports: [], exports: [] };
  for (const node of program.body) {
    const source = node.source?.value ?? null;
    if (node.source) known.requests.push([source, node.phase ?? null]);
    if (node.type === "ImportDeclaration") {
      for (const { type, imported, local } of node.specifiers) {
        const kind = type === "ImportSpecifier" ? "name" : type === "ImportNamespaceSpecifier" ? "namespace" : node.phase === "source" ? "source" : "default";
        known.imports.push([source, kind, imported ? nameOf(imported) : null, local.name]);
      }
    } else if (node.type === "ExportAllDeclaration") {
      known.exports.push([source, node.exported ? nameOf(node.exported) : null, null]);
    } else if (node.type === "ExportDefaultDeclaration") {
      known.exports.push([null, "default", /Declaration$/.test(node.declaration.type) ? (node.declaration.id?.name ?? null) : null]);
    } else if (node.type === "ExportNamedDeclaration") {
      const { declaration, specifiers } = node;
      for (const name of declaration?.declarations?.flatMap(({ id }) => bound(id)) ?? (declaration ? [declaration.id.name] : [])) known.exports.push([null, name, name]);
      for (const { local, exported } of specifiers) known.exports.push([source, nameOf(exported), nameOf(local)]);
    }
  }
  const found = {
    requests: module.requests.map(({ source, phase }) => [source, phase]),
    imports: module.imports.map(({ source, kind, name, local }) => [source, kind, name, local]),
    exports: module.exports.map((one) => [one.source, one.kind === "default" ? "default" : one.name, one.sourceKind === "default" ? "default" : one.sourceName]),
  };
  const problem = difference(found, known);
  if (problem) report(path, `module${problem}`);
}

const PATTERNS = new RegExpParser({ ecmaVersion: 2025 });
function comparePattern(source, flags) {
  const [unicode, unicodeSets] = [flags.includes("u"), flags.includes("v")];
  const theirs = attempt(() => PATTERNS.parsePattern(source, 0, source.length, { unicode, unicodeSets }));
  const ours = attempt(() => parsePattern(source, flags));
  if (!theirs || !ours) return;
  count.patterns++;
  const problem = patternDifference(ours, theirs, "", new Set());
  if (problem) report(`/${source}/${flags}`, problem);
}

/** As `difference`, but a parent and what a reference refers to are compared by their place. */
function patternDifference(ours, theirs, path) {
  // regexpp rounds at each digit of a count.
  if (ours > Number.MAX_SAFE_INTEGER && theirs > Number.MAX_SAFE_INTEGER) return;
  if (typeof ours !== "object" || typeof theirs !== "object" || !ours || !theirs) return Object.is(ours, theirs) ? undefined : `${path}: ${String(ours)}, not ${String(theirs)}`;
  for (const key of new Set([...Object.keys(ours), ...Object.keys(theirs)])) {
    const placeOf = (value) => (value ? [value].flat().map((one) => `${one.type} ${one.start}-${one.end}`).join() : String(value));
    const found = ["parent", "resolved", "references"].includes(key)
      ? (placeOf(ours[key]) === placeOf(theirs[key]) ? undefined : `${path}.${key}: ${placeOf(ours[key])}, not ${placeOf(theirs[key])}`)
      : patternDifference(ours[key], theirs[key], `${path}.${key}`);
    if (found) return found;
  }
}

/** Whether scopes, symbols and references point to nodes of the tree with their name. */
function checkScopes(path, { program, scopes, symbols, references }) {
  const nodes = new Set();
  const visit = (value) => {
    if (typeof value !== "object" || !value) return;
    if (value.type) nodes.add(value);
    Object.values(value).forEach(visit);
  };
  visit(program);
  count.references += references.length;
  const isRight = references.every(({ node, name, symbol }) => nodes.has(node) && node.name === name && (!symbol || symbol.name === name))
    && symbols.every(({ declaration }) => declaration === null || nodes.has(declaration)) && scopes.every(({ node }) => nodes.has(node));
  if (!isRight) report(path, "a scope, symbol or reference has a node of no tree");
}

function compareTypeScript(path, source, sourceType) {
  const isDeclarations = /\.d\.[mc]?ts$/.test(path);
  const jsx = path.endsWith("x");
  const options = { range: true, jsx, sourceType, filePath: path, suppressDeprecatedPropertyWarnings: true };
  const theirs = attempt(() => estree.parse(source, options));
  const ours = attempt(() => parse(source, { sourceType, lang: isDeclarations ? "dts" : jsx ? "tsx" : "ts" }));
  if (!theirs || !ours) return count.refused++;
  count.typescript++;
  const problem = (KNOWN.has(path) ? undefined : difference(ours.program, theirs)) ?? check(ours.program);
  if (problem) report(path, problem);
  const semantics = attempt(() => analyze(source, { path, sourceType }));
  if (semantics) checkScopes(path, semantics);
}

const LIBRARIES = ["react/react.js", "terser/dist/bundle.min.js", "typescript/lib/typescript.js"].map((file) => `target/corpus/${file}`);
for (const path of [...LIBRARIES, ...files("target/test262/test")]) compareJavaScript(path, readFileSync(path, "utf8"));
const ELEMENTS = [
  "<a/>", "<a></a>", "<></>", "< ><b/> x </ >", '<a b="&amp;&copy;&nope;&#65;&#x41;" c={1} {...d} e/>', "<a.b.c>&lt; {/* c */} {x}</a.b.c>",
  '<a:b c:d="1"></a:b>', "<A>\n  é😀 {y}\n</A>", "<this.x/>", "<a b=<c/>/>", "<a-b>{f(<i/>)}</a-b>", "<a></ /*x*/ a>",
];
for (const source of ELEMENTS) compareJavaScript(source, source, "jsx");
for (const file of ["App.tsx", "icons.tsx"]) compareTypeScript(`target/corpus/excalidraw/${file}`, readFileSync(`target/corpus/excalidraw/${file}`, "utf8"), "module");
for (const path of ["target/corpus/checker/checker.ts", "target/corpus/typescript/lib/lib.dom.d.ts"]) compareTypeScript(path, readFileSync(path, "utf8"), "module");
for (const line of readFileSync("target/typescript-cases/list.txt", "utf8").trim().split("\n")) {
  const [path, , goal] = line.split(" ");
  compareTypeScript(path, readFileSync(path, "utf8"), goal === "Script" ? "script" : "module");
}
for (const one of readFileSync("target/patterns/cases.txt", "utf8").split("\x1e")) {
  const [flags, , source] = one.split("\x1f");
  comparePattern(source, flags);
}
for (const source of ["a|b", "(?<n>a)\\k<n>", "(?:(?<n>a)|(?<n>b))\\k<n>", "(?i-ms:a)", "(?i:a)", "é😀+?", "[😀-😂é]", "[\\u{1F600}-\\u{1F602}]", "\\p{L}\\P{Script=Greek}"]) {
  for (const flags of ["", "u", "v"]) comparePattern(source, flags);
}
for (const source of ["[a&&b&&[c]]", "[a--\\q{ab|c}]", "[^\\d--[0-3]]", "\\p{RGI_Emoji}"]) comparePattern(source, "v");
// What the code around an `eval` allows, and names that come from outside.
const isRefused = (read) => attempt(read) === null;
const script = { sourceType: "script" };
/** Whether an error is where `locate` says. */
const refusal = (source, options) => {
  try {
    parse(source, options);
  } catch ({ start, line, column }) {
    const place = locate(source, start);
    return place.line === line && place.column === column && line === 3;
  }
};
const types = parse("let a: ((b) | c)[]", { lang: "ts", preserveParens: true }).program;
if (JSON.stringify(types).split("TSParenthesizedType").length !== 3 || check(types)) report("parentheses", "around types");
const isRight = isRefused(() => parse("new.target", script)) && !isRefused(() => parse("new.target", { ...script, evalPlace: { hasNewTarget: true } }))
  && isRefused(() => parse("a.#b", script)) && !isRefused(() => parse("a.#b", { ...script, privateNames: ["#b"] }))
  && isRefused(() => parse("with (a) b", { ...script, evalPlace: { isStrict: true } }))
  && analyze("a", { sourceType: "commonjs", parameters: ["a", "é"] }).references[0].symbol?.kind === "parameter"
  && isRefused(() => analyze("let a", { sourceType: "commonjs", parameters: ["a"] }))
  && refusal("a\r\n\u2028 é😀 =", script) && analyze("var a; var a", script).redeclarations[0].node.start === 11 && parse("import('a')", script).importExpressions[0].type === "ImportExpression";
const { symbols: [user], references: [asked] } = analyze("interface User {} const User = 1; let a: User", { lang: "ts" });
if (user.meanings.join() !== "value,type" || asked.meanings.join() !== "type" || asked.symbol !== user) report("types", "a name that is a type and a value");
if (!isRight) report("options", "of an eval, of parameters or of a redeclaration");
// A body starts where a string says, not where its bytes do.
const made = "function anonymous(é\n) {\nreturn é\n}";
if (parse(made, { sourceType: "function", bodyStart: made.indexOf("{") }).program.type !== "Program") report("function", "no program");
console.log(count, `types never seen: ${check.missing().join(" ") || "none"}`);
process.exit(count.wrong ? 1 : 0);
