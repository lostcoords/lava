import { LavaError, analyze, parse, parsePattern } from "../../npm/src/index.js";

// With the stack that Node gives by default: code that is nested too deep for it must fail alone, and not what comes after.
const WHOLE = JSON.stringify(parse("a = { b: [1] }").program);
const deep = [["(", "a", ")"], ["() => {", "", "}"], ["class A { a = ", "1", "}"], ["[", "", "]"], ["a ? b : ", "c", ""], ["{", "", "}"]];
const wrong = [];
let [failed, passed] = [0, 0];
for (const count of [500, 1500, 1900, 3000]) {
  for (const [open, inner, close] of deep) {
    for (const use of [parse, analyze]) {
      try {
        use(open.repeat(count) + inner + close.repeat(count));
        passed++;
      } catch (error) {
        if (!(error instanceof LavaError || error instanceof RangeError)) wrong.push(`${open} ${count}: ${error}`);
        failed++;
      }
      try {
        if (JSON.stringify(parse("a = { b: [1] }").program) !== WHOLE) wrong.push(`after ${open} ${count}: another tree`);
      } catch (error) {
        wrong.push(`after ${open} ${count}: ${error}`);
      }
    }
  }
  try {
    parsePattern("(".repeat(count) + ")".repeat(count));
  } catch (error) {
    if (!(error instanceof LavaError || error instanceof RangeError)) wrong.push(`pattern ${count}: ${error}`);
  }
}
if (parsePattern("(a)").alternatives.length !== 1) wrong.push("no pattern after a fault");
console.log(`${passed} deep sources read, ${failed} refused, ${wrong.length} wrong`);
for (const line of wrong.slice(0, 8)) console.log(`  ${line}`);
process.exit(wrong.length || !failed || !passed ? 1 : 0);
