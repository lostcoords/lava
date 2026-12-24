import { mkdirSync, writeFileSync } from "node:fs";
import { randomOf } from "../random.mjs";
import { hexOf } from "../trees/reference.mjs";

// Writes random literals, each with the value that Node gives it. Usage: random.mjs [SEED]
const COUNT = 200_000;
const { random, pick } = randomOf(Number(process.argv[2] ?? 1));
const several = (most, make) => Array.from({ length: random(most + 1) }, make).join("");
const digits = (set, most) => pick(set) + several(most, () => (random(8) ? "" : "_") + pick(set));

const PIECES = [
  "a", "b", " ", "é", "€", "😀", "\u2028", "\\n", "\\t", "\\r", "\\b", "\\v", "\\f", "\\\\", "\\'", '\\"', "\\`", "\\a", "\\é", "\\😀",
  "\\0", "\\x41", "\\xe9", "\\u0061", "\\u20ac", "\\ud83d", "\\ude00", "\\ud83d\\ude00", "\\u{1f600}", "\\u{d83d}", "\\u{0}", "\\u{10FFFF}",
  "\\\n", "\\\r\n", "\\\r", "\\\u2028", "w".repeat(20), "-".repeat(70),
];
const LEGACY = ["\\1", "\\7", "\\12", "\\377", "\\400", "\\08", "\\8", "\\9", "\\47", "\\777"];
const IN_TEMPLATE = ["\n", "\r", "\r\n", "$", "{", "'", '"', "\\${", "$\\{"];
const NAME_PIECES = ["a", "é", "$", "_", "\\u0061", "\\u{62}", "\\u{1d49c}", "𝒜", "w".repeat(30)];
const DECIMAL = [..."0123456789"];

const MAKERS = [
  () => `'${several(8, () => pick([...PIECES, ...LEGACY]))}'`,
  () => `"${several(8, () => pick([...PIECES, ...LEGACY]))}"`,
  () => `\`${several(8, () => pick([...PIECES, ...IN_TEMPLATE]))}\``,
  () => `${pick(NAME_PIECES)}${several(5, () => pick([...NAME_PIECES, "1"]))}`,
  () => digits(DECIMAL, 25),
  () => `${digits(DECIMAL, 12)}.${random(3) ? digits(DECIMAL, 20) : ""}`,
  () => `${random(2) ? digits(DECIMAL, 20) : ""}.${digits(DECIMAL, 20)}${pick(["", "e", "E"])}`,
  () => `${digits(DECIMAL, 20)}${pick(["e", "E"])}${pick(["", "+", "-"])}${digits(DECIMAL, 2)}`,
  () => pick(["0x", "0X"]) + digits([..."0123456789abcdefABCDEF"], pick([4, 20, 300])),
  () => pick(["0o", "0O"]) + digits([..."01234567"], pick([4, 40])),
  () => pick(["0b", "0B"]) + digits([..."01"], pick([8, 80, 1100])),
  () => `0${several(12, () => pick(DECIMAL))}`,
];

function valueOf(source, kind) {
  try {
    const value = (0, eval)(kind === 3 ? `Object.keys({ ${source}: 1 })[0]` : `(${source})`);
    if (typeof value === "string") return hexOf(value);
    const bits = Buffer.alloc(8);
    bits.writeDoubleBE(value);
    return bits.toString("hex");
  } catch {
    return null;
  }
}

const cases = [];
const made = MAKERS.map(() => 0);
while (cases.length < COUNT) {
  const kind = random(MAKERS.length);
  const source = MAKERS[kind]();
  const value = valueOf(source, kind);
  if (value === null) continue;
  made[kind]++;
  cases.push(`${kind === 3 ? `({ ${source}: 1 })` : `(${source})`}\0${value}`);
}
if (made.some((count) => count < COUNT / 100)) throw new Error(`too few of one kind: ${made}`);
mkdirSync("target/values", { recursive: true });
writeFileSync("target/values/cases.txt", cases.join("\0"));
