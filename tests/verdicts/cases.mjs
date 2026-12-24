import { mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";

// Writes the cases of test262, by its INTERPRETING.md: goal, mode, verdict and path.
const ROOT = "target/test262/test";

/** The value of a top-level YAML key, with the indented lines below it. */
function field(meta, key) {
  const lines = meta.split(/[\n\r]/);
  const at = lines.findIndex((line) => line.startsWith(key));
  if (at < 0) return "";
  const end = lines.findIndex((line, i) => i > at && line !== "" && !/^[ -]/.test(line));
  return lines.slice(at, end < 0 ? undefined : end).join("\n").slice(key.length);
}

/** Most tests run twice: as they are, and in strict mode. */
function modes(flags) {
  if (flags.includes("module")) return ["Module sloppy"];
  if (flags.includes("onlyStrict")) return ["Script strict"];
  if (flags.includes("noStrict") || flags.includes("raw")) return ["Script sloppy"];
  return ["Script sloppy", "Script strict"];
}

const lines = [];
function visit(folder) {
  for (const entry of readdirSync(folder, { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : 1))) {
    const path = `${folder}/${entry.name}`;
    if (entry.isDirectory()) visit(path);
    // A fixture is a part of another test.
    else if (path.endsWith(".js") && !path.includes("_FIXTURE")) {
      const meta = readFileSync(path, "utf8").split("/*---")[1].split("---*/")[0];
      const verdict = field(meta, "negative:").includes("phase: parse") ? "reject" : "accept";
      const flags = field(meta, "flags:").split(/[^\w-]+/);
      for (const mode of modes(flags)) lines.push(`${mode} ${verdict} ${path}\n`);
    }
  }
}
visit(ROOT);
mkdirSync("target/verdicts", { recursive: true });
writeFileSync("target/verdicts/list.txt", lines.join(""));
console.log(`${lines.length} cases`);
