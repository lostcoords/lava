import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { ENUMS, layout } from "../../capi/generate.mjs";

// Compares what C and Blood print for the files of tests/trees.sh and some of tests/typescript.sh.
const GOALS = ["Script", "Module"];
const DIALECTS = ["JavaScript", "TypeScript", "Declarations"];
const NONE = "4294967295";
// `Show` prints a `Token.Kind` as `Kind`. The kinds of comments, scopes and symbols are numbers already.
const numbers = new Map(Object.entries(ENUMS).filter(([type]) => !/^(Comment|Scope|Symbol)\./.test(type))
  .map(([type, [, all]]) => [type.replace("Token.", ""), all.map((one) => one.name)]));
const run = (program, args) => spawnSync(program, args, { encoding: "utf8", maxBuffer: 1 << 30 });

/** Words of `Show` as the numbers that C prints. */
function plain(text, kind) {
  return text
    .replace(/\w+Id \{ raw: (\d+) \}/g, "$1").replace(/Option\.None/g, NONE).replace(/Option\.Some \{ value: (\d+) \}/g, "$1")
    .replace(/NumberValue \{ low: (\d+), high: (\d+) \}/, "$1 $2").replace(/Goal\.Script/, "0 0").replace(/Goal\.Module/, "1 0")
    .replace(/(\w*Kind|Dialect|ImportPhase|Accessibility|Access|Mark|MappedMark)\.(\w+)/g, (_, type, name) => {
      const index = (numbers.get(type) ?? []).indexOf(name);
      if (index < 0) throw new Error(`${type}.${name} in ${kind}`);
      return index;
    })
    .replace(/\btrue\b/g, "1").replace(/\bfalse\b/g, "0").replace(/TypeModifiers \{ ([^}]*) \}/, "$1").replace(/\b\w+: /g, "").replace(/[{},]/g, " ").replace(/\s+/g, " ").trim();
}

const seen = new Set();
function lineOf(line) {
  const node = /^(\d+) (\d+) Data\.(\w+)(.*)$/.exec(line);
  if (!node) return plain(line);
  seen.add(node[3]);
  return `${node[3]} ${node[1]} ${node[2]} ${plain(node[4], node[3])}`.trim();
}

{
  const [c, blood] = [run("target/capi/dump", ["tests/patterns/trees.txt"]), run("target/capi/blood_patterns", [])];
  const [got, expected] = [c, blood].map(({ stdout }) => stdout.trimEnd().split("\n"));
  const at = expected.findIndex((one, i) => plain(one) !== got[i]);
  if (c.status !== 0 || blood.status !== 0 || expected.length < 2000 || at >= 0 || got.length !== expected.length) {
    throw new Error(`WRONG patterns ${c.status} ${blood.status}: C has "${got[at]}", Blood "${expected[at]}"`);
  }
  console.log(`${expected.filter((one) => one.startsWith("pattern")).length} patterns, ${expected.length} lines, 0 wrong`);
}
const files = readFileSync("target/trees/list.txt", "utf8").split("\n");
const more = readFileSync("target/typescript-cases/list.txt", "utf8").split("\n").filter((_, i) => i % 40 === 0);
let wrong = 0;
let lines = 0;
for (const line of [...files, ...more]) {
  const [path, , goal, dialect] = line.split(" ");
  const c = run("target/capi/dump", [path, GOALS.indexOf(goal), DIALECTS.indexOf(dialect), /x$/.test(path) ? 1 : 0]);
  const blood = run("target/capi/blood_dump", [path, goal, dialect]);
  if (c.status !== 0 || blood.status !== 0) throw new Error(`${path}: ${c.status} ${c.stderr} ${blood.stderr}`);
  const [got, expected] = [c.stdout.trimEnd().split("\n"), blood.stdout.trimEnd().split("\n")];
  lines += got.length;
  const at = expected.findIndex((one, i) => (one.startsWith("error") ? one.slice(0, 240) !== got[i]?.slice(0, 240) : lineOf(one) !== got[i]));
  if (at < 0 && got.length === expected.length) continue;
  wrong++;
  if (wrong <= 8) console.log(`WRONG ${path}: C has "${got[at]}", Blood "${expected[at]}"`);
}
// No right file has a `Skipped`: `use.c` reads one.
const missing = layout().map(([name]) => name).filter((name) => name !== "Skipped" && !seen.has(name));
console.log(`${files.length + more.length} files, ${lines} lines, ${wrong} wrong; kinds that no file has: ${missing.join(" ") || "none"}`);
process.exit(wrong || missing.length ? 1 : 0);
