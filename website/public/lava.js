// What the parser reads: depths, lines and columns of tokens of react.js. `website/build.mjs` makes it.
import { DEPTH, LINE, COLUMN, TEXT, FIRST_LINE } from "/react-tokens.js";

const TOKEN = 18; // pixels
const RATE = 0.0125; // tokens in a millisecond
const MELT = 5; // tokens behind the parser where the blocks start to melt
const LIQUID = 24; // and where they are liquid
const CELL = 3; // pixels of the wave
const N = DEPTH.length;
const DEEPEST = Math.max(...DEPTH);
const LEAD = 80;

const canvas = document.getElementById("lava");
const pen = canvas.getContext("2d");
const place = document.getElementById("place");
const all = document.getElementById("all");
const was = document.getElementById("was");
const pause = document.getElementById("pause");
const isStill = matchMedia("(prefers-reduced-motion: reduce)").matches;

const mod = (/** @type {number} */ i) => ((i % N) + N) % N;
const smooth = DEPTH.map((_, i) => {
  let sum = 0;
  let weights = 0;
  for (let k = -7; k <= 7; k++) {
    const weight = Math.exp((-k * k) / 14);
    sum += weight * DEPTH[mod(i + k)];
    weights += weight;
  }
  return sum / weights;
});

let push = new Float32Array(0);
let speed = push;
let sparks = [];
let at = LEAD;
let before = 0;
let head = -1;
let line = -1;
let letter = 0;
let isVisible = true;
let isPaused = false;
let frame = 0;

/**
 * How deep the surface is at `t`, a place between two tokens, and how liquid.
 * @param {number} t
 * @returns {[number, number]}
 */
function surfaceAt(t) {
  const i = Math.floor(t);
  const cooled = Math.max(0, Math.min(1, (at - t - MELT) / (LIQUID - MELT)));
  const melted = cooled * cooled * (3 - 2 * cooled);
  const middle = t - i - 0.5;
  const left = middle < 0 ? i - 1 : i;
  const part = middle < 0 ? middle + 1 : middle;
  const liquid = smooth[mod(left)] * (1 - part) + smooth[mod(left + 1)] * part;
  return [DEPTH[mod(i)] * (1 - melted) + liquid * melted, melted];
}

/**
 * Moves the wave. More than one step of a frame at once makes it grow without end.
 * @param {number} step
 */
function wave(step) {
  const last = push.length - 1;
  for (let i = 0; i <= last; i++) {
    const pull = push[Math.max(0, i - 1)] + push[Math.min(last, i + 1)] - 2 * push[i];
    speed[i] += (pull * 0.16 - push[i] * 0.006) * step;
  }
  for (let i = 0; i <= last; i++) {
    speed[i] *= 0.965 ** step;
    push[i] += speed[i] * step;
  }
}

/**
 * @param {number} x
 * @param {number} force
 */
function hit(x, force) {
  const middle = Math.round(x / CELL);
  for (let i = Math.max(0, middle - 14); i < Math.min(push.length, middle + 14); i++) {
    speed[i] += force * Math.exp(-(((i - middle) / 5) ** 2));
  }
}

/**
 * Shows the line of token `i` and fills it from the left, `part` of the way through the token.
 * @param {number} i
 * @param {number} part
 */
function read(i, part) {
  const text = TEXT[LINE[i]];
  if (LINE[i] !== line) {
    line = LINE[i];
    place.textContent = `react.js:${FIRST_LINE + line}`;
    all.textContent = was.textContent = text;
    letter = all.offsetWidth / (text.length || 1);
  }
  const from = COLUMN[i];
  const to = LINE[mod(i + 1)] === line ? COLUMN[mod(i + 1)] : text.length;
  const x = (from + (to - from) * part) * letter;
  const shift = Math.max(0, x - all.parentElement.clientWidth * 0.8);
  was.style.clipPath = `inset(0 calc(100% - ${x}px) 0 0)`;
  all.style.transform = was.style.transform = `translateX(${-shift}px)`;
}

/** @param {number} now */
function draw(now) {
  const width = canvas.clientWidth;
  const height = canvas.clientHeight;
  const ratio = Math.min(2, devicePixelRatio);
  const elapsed = before === 0 ? 0 : Math.min(42, now - before);
  before = now;
  if (canvas.width !== Math.round(width * ratio) || canvas.height !== Math.round(height * ratio)) {
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
  }
  const cells = Math.ceil(width / CELL) + 2;
  if (push.length !== cells) {
    push = new Float32Array(cells);
    speed = new Float32Array(cells);
  }
  for (let k = 0; k < 3; k++) wave(elapsed / 50);
  if (!isStill) at += elapsed * RATE;

  const front = width * 0.68;
  const x = (/** @type {number} */ t) => front + (t - at) * TOKEN;
  const y = (/** @type {number} */ depth) => height - 18 - (depth / DEEPEST) * (height - 40);
  const top = (/** @type {number} */ px) => {
    const [depth, melted] = surfaceAt(at + (px - front) / TOKEN);
    return y(depth) + melted * (push[Math.max(0, Math.min(cells - 1, Math.round(px / CELL)))] || 0);
  };
  const lava = getComputedStyle(canvas).color;
  const current = Math.floor(at);

  pen.setTransform(ratio, 0, 0, ratio, 0, 0);
  pen.clearRect(0, 0, width, height);
  pen.strokeStyle = "#4a4540";
  pen.lineWidth = 1.5;
  pen.beginPath();
  for (let i = current; x(i) < width; i++) {
    pen.lineTo(x(i), y(DEPTH[mod(i)]));
    pen.lineTo(x(i + 1), y(DEPTH[mod(i)]));
  }
  pen.stroke();
  pen.clearRect(0, 0, front, height);

  pen.fillStyle = lava;
  pen.beginPath();
  pen.moveTo(0, height);
  for (let i = Math.floor(at - front / TOKEN) - 1; i <= current; i++) {
    const left = x(i);
    const right = Math.min(front, x(i + 1));
    if (at - i < MELT) {
      pen.lineTo(left, y(DEPTH[mod(i)]));
      pen.lineTo(right, y(DEPTH[mod(i)]));
    } else {
      for (let px = left; px < right; px += CELL) pen.lineTo(px, top(px));
    }
  }
  pen.lineTo(front, height);
  pen.fill();

  if (current !== head) {
    const up = DEPTH[mod(current)] - DEPTH[mod(current - 1)];
    for (let k = 0; !isStill && head >= 0 && k < Math.min(4, up); k++) {
      const drift = -TOKEN * RATE * 8;
      sparks.push({
        x: front, y: y(DEPTH[mod(current)]), size: 3 + Math.random() * 5,
        right: drift + (Math.random() - 0.5) * 3, down: -2 - Math.random() * 3.5,
      });
    }
    head = current;
  }
  const step = elapsed / 16.7;
  sparks = sparks.filter((spark) => {
    spark.down += 0.13 * step;
    spark.x += spark.right * step;
    spark.y += spark.down * step;
    const isInside = spark.x >= 0 && spark.x < front && spark.y > top(spark.x);
    if (spark.y > height || (spark.down > 0 && isInside)) {
      hit(spark.x, spark.size * 0.3);
      return false;
    }
    pen.fillRect(spark.x - spark.size / 2, spark.y - spark.size / 2, spark.size, spark.size);
    return true;
  });
  read(mod(current), at - current);
  frame = 0;
  run();
}

/** Asks for the next picture, when somebody can see it. */
function run() {
  if (frame === 0 && isVisible && !isPaused && !isStill) frame = requestAnimationFrame(draw);
}

new IntersectionObserver((entries) => {
  isVisible = entries.at(-1).isIntersecting;
  before = 0;
  run();
}).observe(canvas);
pause.onclick = () => {
  isPaused = !isPaused;
  pause.textContent = isPaused ? "play" : "pause";
  before = 0;
  run();
};
addEventListener("resize", () => {
  line = -1;
  if (isStill || isPaused) requestAnimationFrame(draw);
});
// The width of a letter is right only with the font.
document.fonts.ready.then(() => {
  line = -1;
  requestAnimationFrame(draw);
});
