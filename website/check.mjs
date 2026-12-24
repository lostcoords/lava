// Fails when a number of the site is not in README.md or benchmarks/README.md, a link inside the site leads nowhere, or something is still a draft. Run it after build.mjs.
import { existsSync, readFileSync } from "node:fs";
import { KINDS } from "./public/race.js";

process.chdir(new URL("..", import.meta.url).pathname);
const readme = readFileSync("README.md", "utf8");
const benchmarks = readFileSync("benchmarks/README.md", "utf8");
const problems = [];

const NAMES = { babel: "@babel/standalone", react: "react.js" };
const TABLES = { parse: "Parse", "parse + scopes": "Parse, scopes and early errors", TypeScript: "Parse TypeScript" };
for (const [kind, { races }] of Object.entries(KINDS)) {
  const table = benchmarks.split(`### ${TABLES[kind]}\n`)[1]?.split("\n#")[0] ?? "";
  const rows = table.split("\n").filter((line) => line.startsWith("| ")).slice(2).map((line) => line.slice(2, -2).split(" | "));
  if (rows.length !== races.length) problems.push(`${kind}: the table has ${rows.length} files, the site has ${races.length}`);
  for (const [file, ...shown] of races) {
    const row = rows.find(([label]) => label.split(/,? /)[0] === (NAMES[file] ?? file));
    const found = row?.slice(1).map((cell) => Number.parseFloat(cell.replaceAll("*", "")));
    if (String(found) !== String(shown)) problems.push(`${kind}, ${file}: the site has ${shown}, benchmarks/README.md has ${found}`);
    const [ours, oxc, ratio] = shown;
    if (Math.abs(oxc / ours - ratio) > 0.015) problems.push(`${kind}, ${file}: ${ratio} is not ${oxc} / ${ours}`);
  }
}

for (const page of ["index.html", "playground/index.html"]) {
  const html = readFileSync(`target/site/${page}`, "utf8");
  if (html.includes("data-draft")) problems.push(`${page}: something is still a draft`);
  for (const [, number] of html.matchAll(/<b>([\d,]+)<\/b>/g)) if (!readme.includes(number)) problems.push(`${page}: ${number} is not in README.md`);
  for (const [, path] of html.matchAll(/(?:href|src|content)="(?:https:\/\/lava\.lostcoords\.com)?(\/[^"/][^"]*|\/)"/g)) {
    if (!existsSync(`target/site${path.endsWith("/") ? `${path}index.html` : path}`)) problems.push(`${page}: no ${path}`);
  }
}
if (problems.length > 0) {
  console.error(problems.join("\n"));
  process.exit(1);
}
console.log("The numbers are those of README.md and benchmarks/README.md, and every link inside the site works.");
