import { mkdirSync, writeFileSync } from "node:fs";
import { randomOf } from "../random.mjs";

// What Node accepts depends on its version.
if (process.version !== "v26.10.0") throw new Error(`Node is ${process.version}, expected v26.10.0`);

// Writes random patterns, each with its flag and whether Node accepts it. Usage: random.mjs [SEED]
const SEED = Number(process.argv[2] ?? 1);
const COUNT = 100_000;

/** Pieces of patterns, right and wrong. */
const PIECES = [
  "a", "b", "1", "0", "9", "(", ")", "(?:", "(?=", "(?!", "(?<=", "(?<!", "(?<a>", "(?<b>", "(?<\\u0061>",
  "(?<\\u{62}>", "(?<\\ud835\\udc9c>", "(?<𝒜>", "(?i:", "(?-i:", "(?i-m:", "(?-:", "(?ii:", "(?i-i:", "(?s-:", "(?x:",
  "(?", "(?<", "(?<1>", "[", "[^", "]", "{", "}", "{1}", "{1,}", "{2,1}", "{1,2}", "{,1}", "{1",
  "{99999999999999999999}", "*", "+", "?", "*?", "|", "^", "$", ".", "-", "\\", "\\b", "\\B", "\\d", "\\D", "\\s",
  "\\W", "\\p{L}", "\\P{L}", "\\p{Script=Latin}", "\\p{sc=Grek}", "\\p{scx=Zyyy}", "\\p{gc=Lu}", "\\p{x}", "\\p{L",
  "\\p", "\\p{RGI_Emoji}", "\\P{RGI_Emoji}", "\\p{ASCII}", "\\p{=L}", "\\p{General_Category=}", "\\p{Latin}", "\\1",
  "\\2", "\\0", "\\00", "\\01", "\\8", "\\10", "\\377", "\\400", "\\k", "\\k<a>", "\\k<b>", "\\k<\\u0061>", "\\k<",
  "\\c", "\\cA", "\\c1", "\\c_", "\\cé", "\\x", "\\x4", "\\x41", "\\u", "\\u00", "\\u0061", "\\u{61}", "\\u{110000}",
  "\\u{0}", "\\u{", "\\ud83d", "\\ude00", "\\ud83d\\ude00", "\\-", "\\/", "\\a", "\\_", "\\é", "\\😀", "é", "😀", "😁",
  "\\q", "\\q{", "\\q{ab|c}", "\\q{}", "\\q{a}", "\\q{a|b}", "&&", "--", "&", "&&&", "!!", "##", "~~", "``", "\\&",
  "\\!", "\\~", "/", "=", "<", ">", "::", "\\n", "\\t", "\\v", "\\f", " ", "\n", "a-z", "z-a", "\\d-a", "a-\\d",
  "😀-😁", "b-a", "_", "k", "c", ",", ";",
];

/** What may stand in a class with the flag `v`. */
const SET_PIECES = [
  "[", "[^", "]", "a", "b", "-", "&&", "--", "\\q{ab}", "\\q{a}", "\\q{", "}", "[a]", "[^a]", "\\p{RGI_Emoji}", "\\d",
  "a-b", "b-a", "|", "&", "\\&", "\\-", "\\b", "\\B", "😀", "(", "{", "!", "!!", "\\p{L}", "1", "^", "^^", "\\u{61}",
  ".", "..", "[\\q{ab}]", "[^\\q{ab}]", "[\\q{ab}&&a]", "[a--\\q{ab}]",
];

const GROUPS = [
  "(", "(", "(?:", "(?<a>", "(?<a>", "(?<b>", "(?<\\u0061>", "(?<c>", "(?=", "(?!", "(?<=", "(?<!", "(?i:", "(?-s:",
  "(?m-i:",
];
const ATOMS = [
  "a", "b", ".", "\\1", "\\2", "\\3", "\\k<a>", "\\k<b>", "\\k<c>", "\\k", "[\\k]", "[a\\k<a>]", "\\b", "^", "$",
  "\\d", "[a-c]", "{", "}", "]", "\\8", "\\01",
];
const QUANTIFIERS = ["", "", "", "", "*", "+", "?", "{1,2}", "{2}?", "{3,1}"];

const { random, pick } = randomOf(SEED);
const several = (count, make) => Array.from({ length: count }, make).join("");

/** Groups that close, with names and alternatives. */
function nested(depth) {
  const alternative = () => several(random(4), () => atom(depth) + pick(QUANTIFIERS));
  return Array.from({ length: 1 + random(3) }, alternative).join("|");
}

function atom(depth) {
  return depth <= 0 || random(3) === 0 ? pick(ATOMS) : `${pick(GROUPS)}${nested(depth - 1)})`;
}

function isAccepted(pattern, flag) {
  try {
    new RegExp(pattern, flag);
    return true;
  } catch {
    return false;
  }
}

const cases = [];
for (let i = 0; i < COUNT; i++) {
  const kind = random(3);
  const flag = kind === 2 ? "v" : pick(["", "u", "v"]);
  let pattern;
  if (kind === 0) pattern = nested(1 + random(4));
  else if (kind === 1) pattern = several(1 + random(6), () => pick(PIECES));
  else pattern = `[${several(1 + random(7), () => pick(SET_PIECES))}]`;
  if (kind === 1 && random(4) === 0) pattern = `[${pattern}]`;
  cases.push([flag, isAccepted(pattern, flag) ? "accept" : "reject", pattern]);
}
mkdirSync("target/patterns", { recursive: true });
// Patterns hold line breaks, so separators of ASCII keep the parts apart.
writeFileSync("target/patterns/cases.txt", cases.map((parts) => parts.join("\x1f")).join("\x1e"));
console.log(`${COUNT} patterns of seed ${SEED}, ${cases.filter((parts) => parts[1] === "accept").length} accepted by Node`);
