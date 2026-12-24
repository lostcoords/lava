/** Writes 30,000 files of TypeScript's tests with one to three wrong edits each to target/recovery/cases.txt, and 6,000
 * with one typo for which TypeScript has one error to typos.txt. */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { randomOf } from "../random.mjs";

const ts = createRequire(import.meta.url)("../../target/corpus/typescript/lib/typescript.js");

const { random, pick } = randomOf(Number(process.argv[2] ?? 1));
const files = readFileSync("target/typescript-cases/list.txt", "utf8").split("\n").map((line) => line.split(" "))
  .filter((parts) => parts[4] === "tree" && !parts[0].endsWith("x"));
const WORDS = ["(", ")", "{", "}", "[", "`", "'", "/", ";", ",", ":", ".", "=", "=>", "?", "<", "export", "declare", "case", "class A {", "function (", "let a;", "type A ="];

/** One edit that a person may make: remove, add, repeat or swap a word. */
function edit(words) {
  const at = random(words.length);
  const other = random(words.length);
  const kind = random(4);
  if (kind === 0) words.splice(at, 1 + random(3));
  else if (kind === 1) words.splice(at, 0, ` ${pick(WORDS)} `);
  else if (kind === 2) words[at] = words[other];
  else [words[at], words[other]] = [words[other], words[at]];
}

const cases = [];
while (cases.length < 30_000) {
  const source = readFileSync(pick(files)[0], "utf8").replaceAll("\0", "");
  if (source.length > 6000) continue;
  const words = source.split(/(\b|\s+)/);
  for (let i = random(3); i >= 0; i--) edit(words);
  cases.push(words.join(""));
}
// What nests or repeats must not take time by its square.
const deep = ["f(", "{", "if (a) {\n", "`${", "(a, b ", "/[\n", "a<b>(", "let a = ;\n", "}\n", "a b\n", "'\n", "f(\nlet a = 1;\n", "class A { x y\n"];
for (const one of deep) cases.push(one.repeat(20_000));
const pairs = [["(", "]"], ["[", ")"], ["`${", "}"], ["/[", ""], ["(", "}"]];
for (const [open, close] of pairs) cases.push(`x y ${open.repeat(100_000)}${close.repeat(100_000)}`);
cases.push("a<{b: ".repeat(1000), "switch (a) { case b: ".repeat(3000));
mkdirSync("target/recovery", { recursive: true });
writeFileSync("target/recovery/cases.txt", cases.join("\0"));

/** The places of all tokens. */
function tokensOf(file) {
  const tokens = [];
  const visit = (node) => {
    const parts = node.getChildren(file);
    if (parts.length === 0 && node.end > node.getStart(file)) tokens.push([node.getStart(file), node.end]);
    parts.forEach(visit);
  };
  visit(file);
  return tokens;
}

/** Leaves a token out, mostly a bracket or a comma, or adds one. */
function typo(source, tokens) {
  const small = tokens.filter(([start, end]) => /^[()[\]{},;:=.]$/.test(source.slice(start, end)));
  const [start, end] = pick(random(3) > 0 && small.length > 0 ? small : tokens);
  if (random(6) > 0) return source.slice(0, start) + source.slice(end);
  return `${source.slice(0, end)} ${pick(["(", ")", "{", "}", ",", "x"])}${source.slice(end)}`;
}

const parse = (source) => ts.createSourceFile("a.ts", source, ts.ScriptTarget.ESNext, true);
const typos = [];
while (typos.length < 6000) {
  const source = readFileSync(pick(files)[0], "utf8").replaceAll("\0", "");
  if (source.length < 200 || source.length > 6000) continue;
  const tokens = tokensOf(parse(source));
  if (tokens.length < 20) continue;
  const wrong = typo(source, tokens);
  if (parse(wrong).parseDiagnostics.length === 1) typos.push(wrong);
}
writeFileSync("target/recovery/typos.txt", typos.join("\0"));
