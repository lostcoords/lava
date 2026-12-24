// Writes the site to target/site: website/public, the package in npm/, and the tokens of react.js that the lava shows, as our parser reads them.
import { cpSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { Parser } from "./public/tokens.js";

process.chdir(new URL("..", import.meta.url).pathname);
const FROM = 1870; // the line where the lava starts
const COUNT = 1500; // tokens, two minutes

const text = readFileSync("website/public/playground/react.js", "utf8");
const parsed = new Parser(await import("../npm/src/index.js")).parse(text);
if (parsed.errors.length > 0) throw new Error(parsed.errors[0].why);

const lines = text.split("\n");
const starts = [];
lines.reduce((at, line) => { starts.push(at); return at + line.length + 1; }, 0);
const first = parsed.tokens.findIndex((token) => token.start >= starts[FROM - 1] && token.kind !== "comment");
const tokens = parsed.tokens.slice(first).filter((token) => token.kind !== "comment").slice(0, COUNT);
const lineOf = (token) => starts.findLastIndex((start) => start <= token.start);
const top = lineOf(tokens[0]);
const data = {
  FIRST_LINE: top + 1,
  DEPTH: tokens.map((token) => token.depth),
  LINE: tokens.map((token) => lineOf(token) - top),
  COLUMN: tokens.map((token) => token.start - starts[lineOf(token)] - lines[lineOf(token)].search(/\S/)),
  TEXT: lines.slice(top, lineOf(tokens.at(-1)) + 1).map((line) => line.trim()),
};

rmSync("target/site", { recursive: true, force: true });
cpSync("website/public", "target/site", { recursive: true });
cpSync("npm/src", "target/site/lava/src", { recursive: true, filter: (path) => !path.endsWith(".d.ts") });
cpSync("npm/lava.wasm", "target/site/lava/lava.wasm");
const notice = "// Lines of React 17.0.2, MIT license: see THIRD_PARTY_NOTICES.txt\n";
writeFileSync("target/site/react-tokens.js", notice + Object.entries(data).map(([name, value]) => `export const ${name} = ${JSON.stringify(value)};\n`).join(""));
console.log(`target/site: ${tokens.length} tokens, lines ${top + 1} to ${lineOf(tokens.at(-1)) + 1}, deepest ${Math.max(...data.DEPTH)}`);
