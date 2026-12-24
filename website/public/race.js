/** @typedef {[file: string, ours: number, oxc: number, ratio: number]} Race Median milliseconds, and how many times as fast we are. */

// From benchmarks/README.md. `website/check.mjs` compares them.
/** @type {Record<string, { about: string, races: Race[] }>} */
export const KINDS = {
  parse: {
    about: "Turning code into a tree.",
    races: [
      ["typescript", 15.28, 18.96, 1.24],
      ["terser", 1.87, 2.41, 1.29],
      ["react", 0.082, 0.121, 1.48],
      ["three", 1.06, 1.35, 1.27],
      ["d3", 1.63, 2.12, 1.30],
      ["lodash", 0.516, 0.708, 1.37],
      ["jquery", 0.55, 0.737, 1.34],
      ["vue", 1.3, 1.75, 1.35],
      ["react-dom", 1.78, 2.38, 1.34],
      ["antd", 7.94, 9.91, 1.25],
      ["babel", 8.16, 9.78, 1.20],
      ["echarts", 6.66, 8.82, 1.32],
    ],
  },
  "parse + scopes": {
    about: "The same, and finding which variable each name refers to.",
    races: [
      ["typescript", 24.04, 42.35, 1.76],
      ["terser", 2.69, 4.92, 1.83],
      ["react", 0.149, 0.276, 1.85],
      ["three", 1.53, 2.72, 1.78],
      ["d3", 2.59, 4.9, 1.89],
      ["lodash", 0.804, 1.5, 1.87],
      ["jquery", 0.803, 1.5, 1.87],
      ["vue", 2.07, 3.88, 1.87],
      ["react-dom", 2.71, 5.08, 1.88],
      ["antd", 12.24, 21.19, 1.73],
      ["babel", 11.48, 20.42, 1.78],
      ["echarts", 10.29, 19.66, 1.91],
    ],
  },
  TypeScript: {
    about: "Turning TypeScript and TSX into a tree.",
    races: [
      ["lib.dom.d.ts", 1.48, 1.99, 1.35],
      ["checker.ts", 4.26, 5.42, 1.27],
      ["App.tsx", 0.547, 0.771, 1.41],
      ["icons.tsx", 0.1, 0.109, 1.09],
    ],
  },
};

const DURATION = 1600;
let round = 0;

/**
 * Grows both bars of each file at one speed and counts their time. Ours stops first, when its time is over.
 * @param {string} kind
 */
function race(kind) {
  const id = ++round;
  const start = performance.now();
  const isStill = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const rows = document.getElementById("rows");
  document.getElementById("about").textContent = KINDS[kind].about;
  rows.innerHTML = KINDS[kind].races.map(([file, , , ratio]) => `<div class="race"><span>${file}</span>
    <div><p class="me"><i></i><span></span></p><p><i></i><span></span></p></div><b>${ratio.toFixed(2)}×</b></div>`).join("");
  const bars = KINDS[kind].races.flatMap(([, ours, oxc], i) => [ours, oxc].map((ms, k) => {
    const row = rows.children[i];
    const bar = row.querySelectorAll("p")[k];
    return { row, fill: bar.firstElementChild, text: bar.lastElementChild, ms, longest: oxc };
  }));

  function step() {
    if (id !== round) return;
    const part = isStill ? 1 : Math.min(1, (performance.now() - start) / DURATION);
    for (const bar of bars) {
      const ms = Math.min(bar.ms, part * bar.longest);
      bar.fill.style.width = `calc((100% - 92px) * ${ms / bar.longest})`;
      bar.text.textContent = `${ms.toFixed(bar.longest < 1 ? 3 : bar.longest < 10 ? 2 : 1)} ms`;
      if (ms < bar.ms) continue;
      bar.text.className = "done";
      bar.row.classList.add("end");
    }
    if (part < 1) requestAnimationFrame(step);
  }
  step();
}

if (globalThis.document) {
  const tabs = document.getElementById("tabs");
  let kind = "parse";
  for (const name of Object.keys(KINDS)) {
    const tab = document.createElement("button");
    tab.textContent = name;
    tab.ariaPressed = String(name === kind);
    tab.onclick = () => {
      kind = name;
      for (const other of tabs.children) other.ariaPressed = String(other === tab);
      race(kind);
    };
    tabs.append(tab);
  }
  document.getElementById("again").onclick = () => race(kind);
  race(kind);
  new IntersectionObserver((entries, observer) => {
    if (!entries[0].isIntersecting) return;
    observer.disconnect();
    race(kind);
  }, { threshold: 0.3 }).observe(document.getElementById("rows"));
}
