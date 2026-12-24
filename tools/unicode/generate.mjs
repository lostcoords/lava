import { readFileSync, writeFileSync } from "node:fs";

const BLOCK = 512;
const LIMIT = 0x110000;
const VERSION = "17.0";

if (process.versions.unicode !== VERSION) {
  throw new Error(`Node has Unicode ${process.versions.unicode}, expected ${VERSION}`);
}

const leaves = [];
const seen = new Map();

function roots(property) {
  const root = [];
  for (let base = 0; base < LIMIT; base += BLOCK) {
    const words = [];
    for (let at = base; at < base + BLOCK; at += 64) {
      let word = 0n;
      for (let bit = 0; bit < 64; bit++) {
        if (property.test(String.fromCodePoint(at + bit))) word |= 1n << BigInt(bit);
      }
      words.push(`0x${word.toString(16)}`);
    }
    const key = words.join();
    if (!seen.has(key)) {
      seen.set(key, seen.size);
      leaves.push(...words);
    }
    root.push(seen.get(key));
  }
  return root;
}

function table(name, type, values, perLine) {
  const lines = [];
  for (let i = 0; i < values.length; i += perLine) lines.push(`    ${values.slice(i, i + perLine).join(", ")},`);
  return `priv const ${name}: [${type}; ${values.length}] = [\n${lines.join("\n")}\n]\n`;
}

const start = roots(/^\p{ID_Start}$/u);
const part = roots(/^\p{ID_Continue}$/u);
if (seen.size > 256) throw new Error(`${seen.size} blocks do not fit in a u8`);

const out = new URL("../../src/spec/id_table.blood", import.meta.url);
// The comment at the top has the license of Unicode, which must stay.
const [notice] = readFileSync(out, "utf8").split("namespace lava\n");
writeFileSync(
  out,
  `${notice}namespace lava

${table("ID_START", "u8", start, 24)}
${table("ID_PART", "u8", part, 24)}
${table("ID_LEAVES", "u64", leaves, 4)}`,
);
console.log(`${seen.size} blocks, ${start.length + part.length + leaves.length * 8} bytes`);
