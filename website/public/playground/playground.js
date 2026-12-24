import { cut, Parser } from "/tokens.js";

/** @typedef {import("/tokens.js").Token} Token */

const NAMES = {
  Program: "file", Identifier: "name", TypedIdentifier: "name with a type", PrivateIdentifier: "private name", ArrowFunctionExpression: "arrow function",
  FunctionDeclaration: "function", FunctionExpression: "function", VariableDeclaration: "declaration", VariableDeclarator: "variable",
  ConditionalExpression: "a ? b : c", BinaryExpression: "operation", LogicalExpression: "operation", UnaryExpression: "operation",
  MemberExpression: "property", TemplateLiteral: "template string", TemplateElement: "part of the template", BlockStatement: "block",
  JSXElement: "element", JSXOpeningElement: "opening tag", JSXClosingElement: "closing tag", JSXAttribute: "attribute",
  JSXExpressionContainer: "braces", JSXIdentifier: "name in a tag", JSXText: "text", ExpressionStatement: "statement", ImportDeclaration: "import",
  ImportSpecifier: "imported name", ExportNamedDeclaration: "export", ObjectLiteral: "null", TSTypeAnnotation: "type annotation",
};
const DECLARED = {
  var: "variable", let: "variable", const: "constant", catchParameter: "caught error", functionName: "function", className: "class",
  enumMember: "enum member", typeAlias: "type", typeParameter: "type parameter",
};
const LIMIT = 200_000; // characters: more is only parsed, as a page can not show so many colors
const FLOW = 900; // milliseconds
const SHOWN = 200; // nodes in the list

const input = document.getElementById("source");
const editor = input.parentElement;
const code = document.getElementById("code");
const canvas = document.getElementById("shape");
const pen = canvas.getContext("2d");
const title = document.getElementById("title");
const meaning = document.getElementById("meaning");
const list = document.getElementById("path");
const time = document.getElementById("time");

const parser = new Parser(await import("/lava/src/browser.js"));
let text = "";
/** @type {Token[]} */
let tokens = [];
/** @type {HTMLElement[]} */
let spans = [];
let picked = -1;
/** @type {Map<number, import("/tokens.js").Uses>} */
let uses = new Map();
/** The other tokens that mean the same as the one that is picked. @type {number[]} */
let same = [];
/** @type {{ start: number, end: number } | null} */
let around = null;
// Parts of the height for each pixel: where the lava is, comes from and goes to.
let surface = new Float32Array(0);
let origin = surface;
let target = surface;
let melted = 0;
let frame = 0;
let timer = 0;

/** @param {{ start: number, end: number }} range @returns {string} */
const excerpt = (range) => text.slice(range.start, Math.min(range.end, range.start + 60)).replace(/\s+/g, " ");
/** @param {string} kind @returns {string} */
const labelOf = (kind) => NAMES[kind] ?? kind.replace(/^(TS|JSX)|(Expression|Statement|Declaration|Literal|Keyword)$/g, "").replace(/(?<=[a-z])(?=[A-Z])/g, " ").toLowerCase();

/** @param {string} kind @returns {string} */
function colorOf(kind) {
  if (kind === "symbol") return "";
  if (kind === "word" || kind === "comment") return kind;
  return /String|Template|JSXText|RegExp/.test(kind) ? "text" : "name";
}

/** Writes the code again, with a color for each token. @param {number[]} bad Where the errors are. */
function paint(bad) {
  const parts = [];
  let at = 0;
  const wrong = new Set(bad.map((place) => {
    const after = tokens.findIndex((token) => place < token.end);
    // At the end of the code there is no token.
    return after < 0 ? tokens.length - 1 : after;
  }));
  spans = tokens.map((token, i) => {
    const span = document.createElement("span");
    span.className = `${colorOf(token.kind)}${wrong.has(i) ? " bad" : ""}`;
    span.textContent = text.slice(token.start, token.end);
    span.dataset.token = String(i);
    parts.push(text.slice(at, token.start), span);
    at = token.end;
    return span;
  });
  code.replaceChildren(...parts, `${text.slice(at)}\n`);
}

/** The depth at each pixel of the width, by the tokens there. @returns {Float32Array} */
function depths() {
  const columns = new Float32Array(canvas.clientWidth);
  tokens.forEach((token, i) => {
    const end = Math.max(1, Math.ceil(((i + 1) * columns.length) / tokens.length));
    for (let x = Math.floor((i * columns.length) / tokens.length); x < end; x++) columns[x] = Math.max(columns[x], token.depth);
  });
  const deepest = Math.max(5, ...columns);
  return columns.map((depth) => depth / deepest);
}

/** The mean of the values up to `radius` away. @param {Float32Array} values @param {number} radius @returns {Float32Array} */
function blur(values, radius) {
  if (radius < 1) return values;
  const sums = new Float64Array(values.length + 1);
  values.forEach((value, i) => { sums[i + 1] = sums[i] + value; });
  return values.map((_, i) => {
    const from = Math.max(0, i - radius);
    const to = Math.min(values.length, i + radius + 1);
    return (sums[to] - sums[from]) / (to - from);
  });
}

/** Lets the lava flow from the shape it has to that of the new code. */
function melt() {
  target = depths();
  origin = surface.length === target.length ? surface : new Float32Array(target.length);
  melted = matchMedia("(prefers-reduced-motion: reduce)").matches ? -Infinity : performance.now();
  if (frame === 0) flow();
}

/** One picture of the flow. It is a liquid at the start, and has the exact steps at the end. */
function flow() {
  const part = Math.min(1, (performance.now() - melted) / FLOW);
  const heat = (1 - part) ** 2;
  const mixed = target.map((to, x) => to + (origin[x] - to) * (1 - part) ** 3);
  const radius = Math.round(22 * (1 - part));
  surface = blur(blur(mixed, radius), radius).map((value, x) => value + heat * 0.05 * value * Math.sin(x / 26 - part * 14));
  draw();
  frame = part < 1 ? requestAnimationFrame(flow) : 0;
}

/** Draws the lava, the part of it that is lit, and the token that is picked. */
function draw() {
  const width = canvas.clientWidth;
  const height = canvas.clientHeight;
  canvas.width = width * devicePixelRatio;
  canvas.height = height * devicePixelRatio;
  pen.scale(devicePixelRatio, devicePixelRatio);
  if (tokens.length === 0) return;
  /** @param {number} from @param {number} to @param {string} color */
  const fill = (from, to, color) => {
    pen.fillStyle = color;
    for (let x = Math.floor(from); x < to; x++) pen.fillRect(x, height - 8 - surface[x] * (height - 24), 1, height);
  };
  const step = width / tokens.length;
  fill(0, width, around ? "#5c2015" : "#ff4b2e");
  if (around) {
    const first = tokens.findIndex((token) => token.start >= around.start);
    const last = tokens.findLastIndex((token) => token.end <= around.end);
    fill(first * step, Math.min(width, (last + 1) * step), "#ff4b2e");
  }
  for (const i of same) fill(i * step, Math.min(width, i * step + Math.max(3, step)), "#ffb199");
  if (picked >= 0) fill(picked * step, Math.min(width, picked * step + Math.max(3, step)), "#ffe2b8");
}

/** Lights up what is inside `range`. @param {{ start: number, end: number } | null} range */
function light(range) {
  around = range;
  tokens.forEach((token, i) => {
    spans[i].classList.toggle("around", range !== null && token.start >= range.start && token.end <= range.end);
  });
  draw();
}

/** Scrolls the code to a token that is out of sight, and does not move it for one that is seen. @param {HTMLElement} span */
function reveal(span) {
  const [left, top] = [span.offsetLeft - editor.offsetLeft, span.offsetTop - editor.offsetTop];
  const isSeen = (from, size, scrolled, room) => from >= scrolled && from + size <= scrolled + room;
  if (!isSeen(top, span.offsetHeight, editor.scrollTop, editor.clientHeight)) editor.scrollTop = top - editor.clientHeight / 2;
  // The start of a line is the best to see, when the token fits there.
  if (isSeen(left, Math.min(span.offsetWidth, 80), editor.scrollLeft, editor.clientWidth)) return;
  editor.scrollLeft = left + 80 < editor.clientWidth ? 0 : left - editor.clientWidth / 2;
}

/** Shows token `i` in the code, in the lava and in the list. @param {number} i @param {boolean} mayScroll */
function pick(i, mayScroll) {
  if (i === picked || !tokens[i]?.inner || spans.length === 0) return;
  spans[picked]?.classList.remove("here");
  for (const one of same) spans[one].classList.remove("same");
  picked = i;
  const token = tokens[i];
  const known = uses.get(token.start);
  same = known ? tokens.flatMap((one, k) => (k !== i && known.places.has(one.start) ? [k] : [])) : [];
  for (const one of same) spans[one].classList.add("same");
  const whole = excerpt(token);
  const shown = whole.length > 24 ? `${whole.slice(0, 24)}…` : whole.trim() || "space";
  const often = known && (known.count === 0 ? "not used here" : known.count === 1 ? "used once" : `used ${known.count} times`);
  const what = known ? `${known.kind ? (DECLARED[known.kind] ?? known.kind) : "not declared here"}, ${often}` : token.kind === "word" ? "keyword" : /^TS\w+Keyword$/.test(token.kind) ? "type" : labelOf(token.kind);
  meaning.textContent = `${shown}: ${what}`;
  spans[i].classList.add("here");
  if (mayScroll) reveal(spans[i]);
  title.textContent = "It is inside:";
  const nodes = [];
  for (let node = token.inner; node && nodes.length < SHOWN; node = node.parent) nodes.unshift(node);
  if (token.depth > SHOWN) title.textContent += ` (the last ${SHOWN} of ${token.depth})`;
  list.replaceChildren(...nodes.map((node) => {
    const item = document.createElement("li");
    const name = document.createElement("div");
    const part = document.createElement("span");
    name.textContent = labelOf(node.kind);
    part.textContent = excerpt(node);
    item.append(name, part);
    item.onmouseenter = () => light(node);
    item.onmouseleave = () => light(null);
    return item;
  }));
  // The token itself is last.
  list.scrollTop = list.scrollHeight;
  draw();
}

function measure() {
  const ms = parser.time(text);
  const value = document.createElement("b");
  value.textContent = ms < 1 ? `${(ms * 1000).toFixed(1)} µs` : `${ms.toFixed(2)} ms`;
  time.replaceChildren("Parsed in ", value, " in your browser");
}

function show() {
  clearTimeout(timer);
  text = input.value;
  picked = -1;
  same = [];
  around = null;
  meaning.textContent = "";
  list.replaceChildren();
  title.textContent = "";
  const isLong = text.length > LIMIT;
  editor.classList.toggle("plain", isLong);
  const parsed = parser.parse(text, !isLong);
  tokens = parsed.tokens;
  uses = parsed.uses;
  const { errors } = parsed;
  if (errors.length > 0) {
    const more = errors.length > 1 ? ` and ${errors.length - 1} more` : "";
    time.textContent = `${errors[0].why}${more}`;
  } else {
    // It parses many times, so not at each key.
    timer = setTimeout(measure, 300);
  }
  if (isLong) {
    title.textContent = "Too long to draw.";
    code.replaceChildren();
    draw();
    return;
  }
  // Nothing of it could be read.
  if (tokens.length === 0) cut(text, 0, text.length, tokens);
  paint(errors.flatMap(({ at }) => (at === null ? [] : [at])));
  if (tokens.every((token) => !token.inner)) {
    melt();
    return;
  }
  let deepest = 0;
  tokens.forEach((token, i) => { if (token.depth > tokens[deepest].depth) deepest = i; });
  // A name that is used shows the most.
  const most = Math.max(0, ...Array.from(uses.values(), (one) => one.places.size));
  const name = tokens.findLastIndex((token) => uses.has(token.start) && token.start === Math.min(...uses.get(token.start).places) && uses.get(token.start).places.size === most);
  pick(most > 1 ? name : deepest, false);
  melt();
}

input.oninput = show;
input.onmousemove = (event) => {
  const span = document.elementsFromPoint(event.clientX, event.clientY).find((element) => element.dataset?.token);
  if (span) pick(+span.dataset.token, false);
};
input.onkeyup = input.onclick = () => {
  const caret = input.selectionStart;
  pick(tokens.findIndex((token) => token.start <= caret && caret < token.end), false);
};
canvas.onpointermove = canvas.onpointerdown = (event) => {
  const box = canvas.getBoundingClientRect();
  pick(Math.floor(((event.clientX - box.left) / box.width) * tokens.length), true);
};
document.getElementById("react").onclick = async () => {
  input.value = await (await fetch("/playground/react.js")).text();
  editor.scrollTo(0, 0);
  show();
};
addEventListener("resize", melt);
show();
document.documentElement.dataset.ready = "";
