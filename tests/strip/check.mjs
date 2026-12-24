import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { stripTypeScriptTypes } from "node:module";

// Strips the types of TypeScript's own tests with lava's tree and with Node, and compares the texts.
process.removeAllListeners("warning");
mkdirSync("target/strip", { recursive: true });
const files = readFileSync("target/typescript-cases/list.txt", "utf8").split("\n").map((line) => line.split(" "))
  .filter(([path, , , , kind]) => kind === "tree" && !/\.d\.ts$|x$/.test(path));

const cases = files.map(([path, , goal, dialect, , , test], i) => {
  const source = readFileSync(path, "utf8");
  let wanted;
  try {
    wanted = stripTypeScriptTypes(source);
  } catch (error) {
    wanted = error.code === "ERR_UNSUPPORTED_TYPESCRIPT_SYNTAX" ? "refused" : undefined;
  }
  return { path, test, wanted, out: `target/strip/${i}.txt`, line: `${path} ${goal} ${dialect} target/strip/${i}.txt` };
}).filter(({ wanted }) => wanted !== undefined);
writeFileSync("target/strip/list.txt", cases.map(({ line }) => line).join("\n"));
execFileSync("blood", ["run", "--release", "lava.strip.main"], { stdio: "inherit" });

/**
 * Where Node 26.10.0 is wrong or keeps more: it blanks `export` of `@a export abstract class`, takes a name on the line after
 * `namespace` for its own, and keeps a comment between a name and its type.
 */
const KNOWN = /esDecorators-classDeclaration-exportModifier|asiPreventsParsingAsNamespace|emitOneLineVariableDeclaration/;

/** Whether both have the same text at the same places, but for a `;` that Node puts where a line would go on with the next. */
function isSame(got, wanted) {
  if (got.length !== wanted.length) return false;
  for (let i = 0; i < got.length; i++) {
    if (got[i] !== wanted[i] && !(wanted[i] === ";" && got[i] === " ") && (got[i].trim() || wanted[i].trim())) return false;
  }
  return true;
}

/** The same text at other places: a letter that is not ASCII gives more spaces, and Node moves the `)` before a long type. */
const isMoved = (got, wanted) => got.replace(/[\s;]+/g, "") === wanted.replace(/[\s;]+/g, "");

const wrong = [];
let moved = 0;
let refused = 0;
let errors = 0;
for (const { path, test, wanted, out } of cases) {
  // Node drops a byte order mark.
  const got = readFileSync(out, "utf8").replace(/^\uFEFF/, "");
  // An early error, which Node only finds when it runs the text. `tests/typescript.sh` judges them.
  if (got === "error") {
    errors++;
    continue;
  }
  if (KNOWN.test(test)) continue;
  if (wanted === "refused") refused++;
  if (isSame(got, wanted)) continue;
  if (isMoved(got, wanted)) moved++;
  else wrong.push(`${path} ${out} ${got === "refused" ? "refused" : wanted === "refused" ? "not refused" : "other text"}`);
}
writeFileSync("target/strip/wrong.txt", wrong.join("\n"));
console.log(`${cases.length} files, ${refused} refused by both, ${errors} with an early error, ${wrong.length} wrong, ${moved} at other places`);
process.exitCode = wrong.length > 0 ? 1 : 0;
