import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { LavaError, analyze, parse } from "../../npm/src/index.js";
import { randomOf } from "../random.mjs";
import { checkerOf } from "./shapes.mjs";

// Reads broken files: the tree must be one that `npm/src/index.d.ts` knows, and what nobody touched must stay as it was.
const require = createRequire(new URL("../../target/estree/", import.meta.url));
const check = checkerOf(require("typescript"), readFileSync("npm/src/index.d.ts", "utf8"));
const count = { broken: 0, errors: 0, "with one wrong statement": 0, "all others stay": 0, wrong: 0 };

function report(source, problem) {
  if (++count.wrong <= 8) console.log(`WRONG ${problem}: ${JSON.stringify(source.slice(0, 160))}`);
}

/** Every node of a tree. */
function nodesOf(program) {
  const nodes = new Set();
  const visit = (value) => {
    if (typeof value !== "object" || !value) return;
    if (value.type) nodes.add(value);
    Object.values(value).forEach(visit);
  };
  visit(program);
  return nodes;
}

function isRefused(source, options) {
  try {
    parse(source, options);
    return false;
  } catch (error) {
    if (error instanceof LavaError) return true;
    throw error;
  }
}

for (const source of readFileSync("target/recovery/cases.txt", "utf8").split("\0")) {
  // Those that nest too deep are for tests/npm/faults.mjs.
  if (source.length > 20_000) continue;
  const options = { lang: "ts", recover: true };
  const { program, errors, symbols, references, scopes } = analyze(source, options);
  const found = parse(source, options).errors;
  if (found.length > 0 !== isRefused(source, { lang: "ts" })) report(source, "an error that parse does not see, or the other way");
  if (found.length > errors.length) report(source, "analyze lost an error");
  if (errors.some(({ start }, i) => start > source.length || start < (errors[i - 1]?.start ?? 0))) report(source, "errors out of order");
  const problem = check(program);
  if (problem) report(source, problem);
  const nodes = nodesOf(program);
  const isKnown = references.every(({ node }) => nodes.has(node)) && scopes.every(({ node }) => nodes.has(node))
    && symbols.every(({ declaration }) => !declaration || nodes.has(declaration));
  if (!isKnown) report(source, "a scope, symbol or reference has a node of no tree");
  count.broken++;
  count.errors += errors.length;
}

/** A statement without its places. */
const textOf = (node) => JSON.stringify(node, (key, value) => (key === "start" || key === "end" ? undefined : typeof value === "bigint" ? String(value) : value));

const { random } = randomOf(1);
for (const line of readFileSync("target/typescript-cases/list.txt", "utf8").split("\n")) {
  const [path, , goal, , kind] = line.split(" ");
  if (kind !== "tree" || path.endsWith("x")) continue;
  const source = readFileSync(path, "utf8");
  const options = { path, sourceType: goal === "Script" ? "script" : "module" };
  if (isRefused(source, options)) continue;
  const { body } = parse(source, options).program;
  if (body.length < 3) continue;
  const at = 1 + random(body.length - 2);
  const { start, end } = body[at];
  // Two numbers side by side are right nowhere but in a text or a comment.
  const spaces = [...source.slice(start, end).matchAll(/ /g)];
  if (spaces.length === 0) continue;
  const place = start + spaces[random(spaces.length)].index;
  const broken = `${source.slice(0, place)} 1 1 ${source.slice(place)}`;
  const { program, errors } = parse(broken, { ...options, recover: true });
  if (errors.length === 0) continue;
  count["with one wrong statement"]++;
  const [before, after] = [body.slice(0, at), body.slice(at + 1)];
  const isSame = textOf(program.body.slice(0, at)) === textOf(before) && textOf(program.body.slice(-after.length)) === textOf(after);
  if (isSame) count["all others stay"]++;
}
console.log("recovery", count);
// The others are broken where they start, as in `function foo() 1 1 { };`.
const LOST = 14;
process.exit(count.wrong || count["with one wrong statement"] - count["all others stay"] > LOST ? 1 : 0);
