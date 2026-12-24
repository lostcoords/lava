import { execFileSync } from "node:child_process";
import { cpSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { basename, resolve } from "node:path";
import { loadavg, tmpdir } from "node:os";

const ROUNDS = 2;
const FILES = ["typescript/lib/typescript.js", "terser/dist/bundle.min.js", "react/react.js", "typescript/lib/lib.dom.d.ts",
  "checker/checker.ts", "excalidraw/App.tsx", "excalidraw/icons.tsx"].map((file) => `target/corpus/${file}`);
// Outside the repository: Blood would load the copies too.
const OUT = `${tmpdir()}/lava-placements`;

/** Builds the parser's race program from `src` once, and keeps what the linker got. */
function build(name, src) {
  const folder = `${OUT}/${name}`;
  rmSync(folder, { recursive: true, force: true });
  mkdirSync(`${folder}/benchmarks`, { recursive: true });
  cpSync(src, `${folder}/src`, { recursive: true, filter: (path) => !path.endsWith("_tests.blood") });
  for (const file of ["time.blood", "parser.blood"]) cpSync(`benchmarks/lava/${file}`, `${folder}/benchmarks/${file}`);
  writeFileSync(`${folder}/package.blood`, 'Package { name: "lava" }\n');
  const env = { ...process.env, BLOOD_CC: resolve("benchmarks/placements/link.sh"), KEEP: `${folder}/link` };
  execFileSync("blood", ["build", "lava.race.parser.main", "-o", `${folder}/plain`], { cwd: folder, env });
}

/** The same numbers for the same seed: https://en.wikipedia.org/wiki/Xorshift. */
function shuffled(items, seed) {
  let state = seed * 2654435761 >>> 0;
  const result = [...items];
  for (let i = result.length - 1; i > 0; i--) {
    state ^= state << 13;
    state ^= state >>> 17;
    state ^= state << 5;
    const j = (state >>> 0) % (i + 1);
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

/** Links the kept objects with the functions in the order of `seed`. */
function link(name, seed) {
  const kept = `${OUT}/${name}/link`;
  const objects = readdirSync(kept).filter((file) => file.endsWith(".o")).map((file) => `${kept}/${file}`);
  const symbols = execFileSync("nm", objects, { encoding: "utf8", maxBuffer: 1 << 28 }).split("\n")
    .map((line) => line.split(" ")).filter((parts) => parts.length === 3 && /^[tT]$/.test(parts[1])).map((parts) => parts[2]);
  writeFileSync(`${kept}/order`, `${shuffled([...new Set(symbols)].sort(), seed).join("\n")}\n`);
  const given = readFileSync(`${kept}/arguments`, "utf8").split("\n").filter((line) => line && !line.startsWith("@"));
  given.splice(given.indexOf("-o"), 2);
  const program = `${OUT}/${name}/${seed}`;
  execFileSync("clang", [...objects, ...given, `-Wl,-order_file,${kept}/order`, "-o", program]);
  return program;
}

const [orders, ...versions] = process.argv.slice(2);
const names = versions.map((version) => version.split("=")[0]);
for (const version of versions) build(...version.split("="));
const programs = names.flatMap((name) => Array.from({ length: +orders }, (_, i) => ({ name, program: link(name, i + 1) })));
const tokens = FILES.map((file) => readFileSync(`target/tokens/${file.replaceAll("/", "_")}.txt`, "utf8").split("\n").length - 1);
const best = new Map();
for (let round = 0; round < ROUNDS; round++) {
  for (const { program } of programs) {
    FILES.forEach((file, i) => {
      const cycles = +execFileSync(program, [file], { encoding: "utf8" }).split(" ")[3] / tokens[i];
      const key = `${file} ${program}`;
      best.set(key, Math.min(best.get(key) ?? Infinity, cycles));
    });
  }
}
for (const file of FILES) {
  const table = {};
  for (const name of names) {
    const cycles = programs.filter((one) => one.name === name).map((one) => best.get(`${file} ${one.program}`)).sort((a, b) => a - b);
    table[name] = { "median cycles/token": cycles[cycles.length >> 1].toFixed(2), range: `${cycles[0].toFixed(2)} to ${cycles.at(-1).toFixed(2)}` };
  }
  console.log(basename(file));
  console.table(table);
}
console.log(`${orders} orders, ${ROUNDS} rounds of 21 runs, load ${loadavg()[0].toFixed(1)}`);
