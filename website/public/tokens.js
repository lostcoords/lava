/**
 * @typedef {{ kind: string, start: number, end: number, parent: Node | null }} Node
 * @typedef {{ start: number, end: number, kind: string, inner: Node | null, depth: number }} Token `inner` is the smallest node around it.
 * @typedef {{ kind: string | null, count: number, places: Set<number> }} Uses What a name is, how often it is used, and where it stands. Without a
 *   `kind` nothing in the text declares it.
 * @typedef {{ errors: { at: number | null, why: string }[], tokens: Token[], uses: Map<number, Uses> }} Parsed `uses` has the place of each name.
 */

const OPTIONS = { lang: "tsx" };

/** Tokens, from the trees of the package in `npm/`. */
export class Parser {
  /** @param {typeof import("../../npm/src/index.js")} lava */
  constructor(lava) {
    this.lava = lava;
  }

  /**
   * The milliseconds of one parse. It repeats for 20 ms, as the clock of a browser is coarse.
   * @param {string} text Without errors.
   * @returns {number}
   */
  time(text) {
    const start = performance.now();
    let end = start;
    let runs = 0;
    while (end - start < 20) {
      this.lava.parse(text, OPTIONS);
      runs++;
      end = performance.now();
    }
    return (end - start) / runs;
  }

  /**
   * The tokens of `text`, each with the nodes around it, and all errors.
   * @param {string} text
   * @param {boolean} hasTokens Whether to look for the tokens, or for errors only.
   * @returns {Parsed}
   */
  parse(text, hasTokens = true) {
    try {
      const result = this.lava.analyze(text, { ...OPTIONS, recover: true });
      const errors = result.errors.map(({ start, message }) => ({ at: start, why: message }));
      return { errors, tokens: hasTokens ? tokensOf(text, nodesOf(text, result.program)) : [], uses: usesOf(result) };
    } catch {
      // Code with hundreds of levels can be too much for the stack of the browser.
      return { errors: [{ at: null, why: "Nested too deeply for a browser" }], tokens: [], uses: new Map() };
    }
  }
}

/** For the place of each name, all that means the same. @returns {Map<number, Uses>} */
function usesOf({ symbols, references, redeclarations }) {
  const uses = new Map();
  const add = (known, node) => {
    known.places.add(node.start);
    uses.set(node.start, known);
  };
  const bySymbol = new Map(symbols.map((symbol) => [symbol, { kind: symbol.kind, count: symbol.references.length, places: new Set() }]));
  for (const [symbol, known] of bySymbol) if (symbol.declaration) add(known, symbol.declaration);
  for (const { symbol, node } of redeclarations) add(bySymbol.get(symbol), node);
  const byName = new Map();
  for (const { symbol, name, node } of references) {
    if (!symbol && !byName.has(name)) byName.set(name, { kind: null, count: 0, places: new Set() });
    if (!symbol) byName.get(name).count++;
    add(symbol ? bySymbol.get(symbol) : byName.get(name), node);
  }
  return uses;
}

/**
 * Adds the words, symbols and comments between two places. Strings, templates and patterns are nodes, so they are never here.
 * @param {string} text
 * @param {number} from
 * @param {number} to
 * @param {Token[]} out
 */
export function cut(text, from, to, out) {
  const next = /\/\/.*|\/\*[^]*?\*\/|[\p{ID_Continue}$#]+|=>|\.\.\.|\?\.(?!\d)|\+\+|--|\$\{|[=!]==?|(?:\*\*|&&|\|\||\?\?|<<|>>>?|[-+*/%&|^<>])=?|\S/gu;
  next.lastIndex = from;
  for (let found = next.exec(text); found && found.index < to; found = next.exec(text)) {
    const kind = /^\/[/*]/.test(found[0]) ? "comment" : /^[\p{ID_Continue}$#]/u.test(found[0]) ? "word" : "symbol";
    out.push({ start: found.index, end: Math.min(to, next.lastIndex), kind, inner: null, depth: 0 });
  }
}

const WHOLE = /^(Identifier|PrivateIdentifier|\w+Literal|TemplateElement|JSXIdentifier|JSXText|ThisExpression|Super|TS\w+Keyword|TSThisType)$/;

/** Every node of an ESTree, parents first. A literal says of what kind it is. @returns {(Node & { id: number })[]} */
function nodesOf(text, program) {
  const nodes = [];
  const visit = (value) => {
    if (Array.isArray(value)) value.forEach(visit);
    if (typeof value?.type !== "string") return;
    const { type, start, end } = value;
    const literal = value.regex ? "regExp" : value.bigint ? "number" : typeof value.value;
    const kind = type === "Literal" ? `${literal[0].toUpperCase()}${literal.slice(1)}Literal` : type;
    // The place of a name counts its type, and only the name is one token.
    const isTyped = type === "Identifier" && value.typeAnnotation && text.startsWith(value.name, start);
    nodes.push({ kind: isTyped ? "TypedIdentifier" : kind, start, end, id: nodes.length, parent: null });
    if (isTyped) nodes.push({ kind, start, end: start + value.name.length, id: nodes.length, parent: null });
    Object.values(value).forEach(visit);
  };
  visit(program);
  return nodes;
}

/**
 * @param {string} text
 * @param {(Node & { id: number })[]} nodes
 * @returns {Token[]}
 */
function tokensOf(text, nodes) {
  if (nodes.length === 0) return [];
  nodes.sort((a, b) => a.start - b.start || b.end - a.end || a.id - b.id);
  const tokens = [];
  let at = 0;
  nodes.forEach((node, i) => {
    const next = nodes[i + 1];
    const isLeaf = node.end > node.start && (!next || next.start >= node.end);
    if (!isLeaf) return;
    cut(text, at, node.start, tokens);
    if (WHOLE.test(node.kind)) tokens.push({ start: node.start, end: node.end, kind: node.kind, inner: null, depth: 0 });
    else cut(text, node.start, node.end, tokens);
    at = node.end;
  });
  cut(text, at, text.length, tokens);

  const open = [];
  let i = 0;
  return tokens.flatMap((token) => {
    for (; i < nodes.length && nodes[i].start <= token.start; i++) {
      const node = nodes[i];
      if (node.end <= node.start) continue;
      while (open.length > 0 && open.at(-1).end <= node.start) open.pop();
      // Two nodes on the same text count once.
      const outer = open.at(-1);
      if (outer && outer.start === node.start && outer.end === node.end) open.pop();
      node.parent = open.at(-1) ?? null;
      open.push(node);
    }
    while (open.length > 0 && open.at(-1).end <= token.start) open.pop();
    token.inner = open.at(-1) ?? null;
    token.depth = open.length;
    // `>>` is one token between values, and ends two lists of types elsewhere.
    const isList = text[token.start] === ">" && token.kind === "symbol" && !/^(Binary|Assignment)Expression$/.test(token.inner?.kind);
    if (!isList || token.end - token.start === 1) return [token];
    return Array.from(text.slice(token.start, token.end), (_, k) => ({ ...token, start: token.start + k, end: token.start + k + 1 }));
  });
}
