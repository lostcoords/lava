const NONE = 0xffffffff;
const PIECE = 7; // words
// In the order of `Piece.Data` in src/regexp/piece.blood.
const KINDS = ["Disjunction", "Alternative", "Quantifier", "Start", "End", "WordBoundary", "NotWordBoundary", "Look", "Character", "Dot", "ClassEscape",
  "Property", "Class", "Range", "Strings", "String", "Group", "PlainGroup", "Reference", "NamedReference"];
const SETS = ["digit", "space", "word"];

/** The names of `\p{...}` alone that are values of `General_Category`. @param {string} name */
function isCategory(name) {
  try {
    return new RegExp(`\\p{gc=${name}}`, "u") !== null;
  } catch {
    return false;
  }
}

/** Builds the AST of @eslint-community/regexpp from a pattern in WebAssembly memory. */
export class PatternBuilder {
  /**
   * @param {{ pieces: number, count: number, lists: number }} tree @param {Uint8Array} raw @param {Uint32Array} words @param {string} source
   * @param {(byte: number) => number} toUnit @param {(at: number) => string} nameOf The name of the group that starts at a byte.
   * @param {number} mode 1 with the flag `u`, 2 with `v`.
   */
  constructor(tree, raw, words, source, toUnit, nameOf, mode) {
    this.pieces = tree.pieces / 4;
    this.lists = tree.lists / 4;
    this.last = tree.count - 1;
    Object.assign(this, { raw, words, source, toUnit, nameOf, mode });
    this.groups = [];
    this.references = [];
  }

  pattern() {
    const node = this.node("Pattern", null, 0, this.source.length);
    node.alternatives = this.alternatives(this.last, node);
    for (const { reference, index } of this.references) {
      const found = this.groups.filter((one) => (typeof index === "string" ? one.name === index : one === this.groups[index - 1]));
      reference.ref = index;
      reference.ambiguous = found.length > 1;
      reference.resolved = found.length > 1 ? found : found[0];
      for (const group of found) group.references.push(reference);
    }
    return node;
  }

  node(type, parent, start, end) {
    return { type, parent, start, end, raw: this.source.slice(start, end) };
  }

  ids(list) {
    const at = this.lists + list;
    return Array.from(this.words.subarray(at + 1, at + 1 + this.words[at]));
  }

  kindOf(id) {
    return KINDS[this.raw[(this.pieces + id * PIECE) * 4 + 8]];
  }

  alternatives(id, parent) {
    const at = this.pieces + id * PIECE + 3;
    const ids = this.kindOf(id) === "Disjunction" ? this.ids(this.words[at]) : [id];
    return ids.map((one) => this.build(one, parent));
  }

  build(id, parent) {
    const { words, raw } = this;
    const from = this.pieces + id * PIECE;
    let [start, end] = [this.toUnit(words[from]), this.toUnit(words[from + 1])];
    const at = from + 3;
    const kind = this.kindOf(id);
    // Without `u` a pair is two characters, which the module gives the same place.
    if (this.mode === 0 && kind === "Character" && this.isLow(end - 1)) {
      if (words[at] >= 0xdc00) start = end - 1;
      else end -= 1;
    } else if (this.mode === 0 && kind === "Range") {
      if (this.isLow(start + 1) || (this.source[start] === "\\" && this.isLow(start + 2))) start += this.source[start] === "\\" ? 2 : 1;
      if (this.isLow(end - 1)) end -= 1;
    }
    const flag = (place) => raw[at * 4 + place] === 1;
    const make = (type, fields) => Object.assign(this.node(type, parent, start, end), fields);
    switch (kind) {
      case "Alternative": {
        const node = make("Alternative", {});
        node.elements = this.ids(words[at]).map((one) => this.build(one, node));
        return node;
      }
      case "Quantifier": {
        const max = words[at + 2];
        const node = make("Quantifier", { min: words[at + 1], max: max === NONE ? Infinity : max, greedy: !flag(12) });
        // The module counts to 2 ** 32 - 2.
        const [, least, , most = least] = (node.min >= NONE - 1 || max === NONE - 1) && /\{(\d+)(,(\d+)?)?\}\??$/.exec(node.raw) || [];
        if (least) node.min = Number(least);
        if (least && max !== NONE) node.max = Number(most);
        node.element = this.build(words[at], node);
        // It may repeat the second half of a pair only.
        const from = node.element.start;
        return Object.assign(node, { start: from, raw: this.source.slice(from, end) });
      }
      case "Start":
      case "End":
        return make("Assertion", { kind: kind.toLowerCase() });
      case "WordBoundary":
      case "NotWordBoundary":
        return make("Assertion", { kind: "word", negate: kind === "NotWordBoundary" });
      case "Look": {
        const look = raw[at * 4 + 4];
        const node = make("Assertion", { kind: look < 2 ? "lookahead" : "lookbehind", negate: look % 2 === 1 });
        node.alternatives = this.alternatives(words[at], node);
        return node;
      }
      case "Character":
        return make("Character", { value: words[at] });
      case "Dot":
        return make("CharacterSet", { kind: "any" });
      case "ClassEscape": {
        const set = raw[at * 4];
        return make("CharacterSet", { kind: SETS[set >> 1], negate: set % 2 === 1 });
      }
      case "Property": {
        const [name, value = null] = this.source.slice(start + 3, end - 1).split("=");
        const isValue = value === null && isCategory(name);
        return make("CharacterSet", { kind: "property", strings: flag(9), key: isValue ? "General_Category" : name, value: isValue ? name : value, negate: flag(8) });
      }
      case "Class":
        return this.class(at, make);
      case "Range": {
        const node = make("CharacterClassRange", {});
        const middle = start + this.lengthOf(start);
        node.min = Object.assign(this.node("Character", node, start, middle), { value: words[at] });
        node.max = Object.assign(this.node("Character", node, middle + 1, end), { value: words[at + 1] });
        return node;
      }
      case "Strings": {
        const node = make("ClassStringDisjunction", {});
        node.alternatives = this.ids(words[at]).map((one) => this.build(one, node));
        return node;
      }
      case "String": {
        const node = make("StringAlternative", {});
        node.elements = this.ids(words[at]).map((one) => this.build(one, node));
        return node;
      }
      case "Group": {
        const node = make("CapturingGroup", { name: words[at + 2] === NONE ? null : this.nameOf(words[at + 2]), references: [] });
        this.groups[words[at + 1] - 1] = node;
        node.alternatives = this.alternatives(words[at], node);
        return node;
      }
      case "PlainGroup": {
        const node = make("Group", {});
        node.modifiers = this.modifiers(node);
        node.alternatives = this.alternatives(words[at], node);
        return node;
      }
      default: {
        const reference = make("Backreference", {});
        this.references.push({ reference, index: kind === "Reference" ? words[at] : this.nameOf(words[at]) });
        return reference;
      }
    }
  }

  class(at, make) {
    const { words, raw } = this;
    const [ids, operation, negate] = [this.ids(words[at]), raw[at * 4 + 4], raw[at * 4 + 5] === 1];
    if (operation === 0) {
      const node = make("CharacterClass", { unicodeSets: this.mode === 2, negate });
      node.elements = ids.map((one) => this.build(one, node));
      return node;
    }
    const node = make("ExpressionCharacterClass", { negate });
    const type = operation === 1 ? "ClassIntersection" : "ClassSubtraction";
    // `a&&b&&c` is `(a&&b)&&c`.
    node.expression = ids.slice(1).reduce((left, id) => {
      const whole = this.node(type, node, 0, 0);
      const first = left ?? this.build(ids[0], whole);
      first.parent = whole;
      const right = this.build(id, whole);
      return Object.assign(whole, { start: first.start, end: right.end, raw: this.source.slice(first.start, right.end), left: first, right });
    }, null);
    return node;
  }

  /** `i-m` in `(?i-m:a)`. */
  modifiers(group) {
    const [all, added, minus, removed] = /^\(\?([ims]*)(-?)([ims]*):/.exec(group.raw);
    if (all === "(?:") return null;
    const start = group.start + 2;
    const node = this.node("Modifiers", group, start, start + all.length - 3);
    const flags = (text, at) => Object.assign(this.node("ModifierFlags", node, at, at + text.length), {
      ignoreCase: text.includes("i"), multiline: text.includes("m"), dotAll: text.includes("s"),
    });
    node.add = flags(added, start);
    node.remove = minus ? flags(removed, start + added.length + 1) : null;
    return node;
  }

  /** Whether the second half of a pair is at `at`. */
  isLow(at) {
    return at > 0 && /^[\ud800-\udbff][\udc00-\udfff]$/.test(this.source.slice(at - 1, at + 1));
  }

  /** How long the character at `at` of a class is. */
  lengthOf(at) {
    const text = this.source.slice(at, at + 16);
    const escape = /^\\(?:u\{[\da-fA-F]+\}|u[dD][89abAB][\da-fA-F]{2}\\u[dD][c-fC-F][\da-fA-F]{2}|u[\da-fA-F]{4}|x[\da-fA-F]{2}|c[\w]|[0-3][0-7]{0,2}|[4-7][0-7]?|[^])/;
    const isPlain = this.mode === 0;
    const found = escape.exec(text);
    if (!found) return isPlain ? 1 : String.fromCodePoint(text.codePointAt(0)).length;
    // Without `u` a pair is two characters, and `\u{` is a `u`.
    if (isPlain && /^\\u(\{|.{4}\\)/.test(found[0])) return found[0][2] === "{" ? 2 : 6;
    return found[0].length;
  }
}
