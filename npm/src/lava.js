import { Builder } from "./estree.js";
import { ENUMS } from "./nodes.js";
import { PatternBuilder } from "./pattern.js";

const NONE = 0xffffffff;
const COMMENT = 16; // bytes
const SCOPE = 28;
const SYMBOL = 24;
const REFERENCE = 20;
const ROOM = 512; // of a message
const KEPT = 32 << 20; // bytes of memory between two calls
const GOALS = { script: 0, module: 1, commonjs: 2, function: 3, expression: 4 };
const LANGS = { js: [0, false], jsx: [0, true], ts: [1, false], tsx: [1, true], dts: [2, false] };
// A bit for each, in the order of `lava.EvalPlace`.
const PLACES = ["isStrict", "hasAwait", "hasYield", "hasNewTarget", "hasSuperProperty", "hasSuperCall", "refusesArguments"];
// By their bits: 1, 2 and 4.
const MEANINGS = Array.from({ length: 8 }, (_, bits) => Object.freeze(["value", "type", "namespace"].filter((_, i) => bits & (1 << i))));
const PHASES = [null, "source", "defer"];
const encoder = new TextEncoder();
const decoder = new TextDecoder("utf-8", { ignoreBOM: true });

export class LavaError extends SyntaxError {
  /** @param {string} message @param {number} start @param {number} line @param {number} column */
  constructor(message, start, line, column) {
    super(`${message} (${line}:${column})`);
    this.name = "LavaError";
    this.start = start;
    this.line = line;
    this.column = column;
  }
}

/** The language that the name of a file says. @param {string} path */
function langFromPath(path) {
  if (/\.d\.([^./]+\.)?[cm]?ts$/.test(path)) return "dts";
  return /\.([cm]?ts|tsx|jsx)$/.exec(path)?.[1].replace(/^[cm]/, "") ?? "js";
}

/** What kind of source the name of a file says. @param {string} path */
const sourceTypeFromPath = (path) => (/\.c[jt]s$/.test(path) ? "commonjs" : "module");

/**
 * The line and column of an offset in `source`, both counted from 1. A column is one Unicode code point.
 * @param {string} source @param {number} offset A string index.
 */
export function locate(source, offset) {
  const lines = source.slice(0, offset).split(/\r\n|[\n\r\u2028\u2029]/);
  return { line: lines.length, column: Array.from(lines.at(-1)).length + 1 };
}

const BLOCK = 6; // 64 bytes

/**
 * Gives the UTF-16 unit of the byte where a character starts. It keeps one place in 64 bytes, as one for each byte takes four times the source.
 * @param {string} source @param {number} length In bytes. @returns {(at: number) => number}
 */
function unitsOf(source, length) {
  const count = (length >> BLOCK) + 2;
  const [bytes, units] = [new Uint32Array(count), new Uint32Array(count)];
  const sizeAt = (unit) => {
    const code = source.charCodeAt(unit);
    if (code < 0x80) return 1;
    if (code < 0x800) return 2;
    return code >= 0xd800 && code < 0xdc00 && (source.charCodeAt(unit + 1) & 0xfc00) === 0xdc00 ? 4 : 3;
  };
  let [byte, unit] = [0, 0];
  for (let block = 0; block < count; block++) {
    while (byte < block << BLOCK && unit < source.length) {
      const size = sizeAt(unit);
      byte += size;
      unit += size === 4 ? 2 : 1;
    }
    [bytes[block], units[block]] = [byte, unit];
  }
  return (at) => {
    const block = at >> BLOCK;
    let [byte, unit] = [bytes[block], units[block]];
    // All of this block is ASCII.
    if (units[block + 1] - unit === bytes[block + 1] - byte) return unit + at - byte;
    while (byte < at) {
      const size = sizeAt(unit);
      byte += size;
      unit += size === 4 ? 2 : 1;
    }
    return unit;
  };
}

/** UTF-8, where a half of a surrogate pair may stand alone: https://wtf-8.codeberg.page/. @param {Uint8Array} text */
function decode(text) {
  let hasHalf = false;
  for (let i = 1; i < text.length; i++) hasHalf ||= text[i - 1] === 0xed && text[i] >= 0xa0;
  if (!hasHalf) return decoder.decode(text);
  let result = "";
  let from = 0;
  for (let i = 0; i + 2 < text.length; i++) {
    if (text[i] !== 0xed || text[i + 1] < 0xa0) continue;
    result += decoder.decode(text.subarray(from, i)) + String.fromCharCode(0xd000 | ((text[i + 1] & 0x3f) << 6) | (text[i + 2] & 0x3f));
    from = i + 3;
    i += 2;
  }
  return result + decoder.decode(text.subarray(from));
}

/** The numbers that the module knows the options by. */
function numbersOf(source, options) {
  const lang = options.lang ?? langFromPath(options.path ?? "");
  const sourceType = options.sourceType ?? sourceTypeFromPath(options.path ?? "");
  if (!Object.hasOwn(LANGS, lang)) throw new TypeError(`There is no lang "${lang}"`);
  if (!Object.hasOwn(GOALS, sourceType)) throw new TypeError(`There is no sourceType "${sourceType}"`);
  const [dialect, hasJsx] = LANGS[lang];
  return { goal: GOALS[sourceType], dialect, hasJsx, bodyStart: encoder.encode(source.slice(0, options.bodyStart ?? 0)).length };
}

/**
 * Creates the public functions of the package on an instance of the WebAssembly module.
 *
 * If a call traps or overflows the JavaScript stack, the memory of the instance is left in an unknown state, so the next
 * call creates a new instance.
 * @param {WebAssembly.Module} module
 */
export function lavaOf(module) {
  const start = () => functionsOf(new WebAssembly.Instance(module, {}).exports);
  let functions = start();
  const guarded = (name) => (...given) => {
    // The memory of a module never shrinks. That of a very large source is of use for the next large one only.
    if (functions?.size() > Math.max(KEPT, 32 * (given[0]?.length ?? 0))) functions = null;
    functions ??= start();
    try {
      return functions[name](...given);
    } catch (error) {
      if (!(error instanceof LavaError || error instanceof TypeError)) functions = null;
      throw error;
    }
  };
  return { parse: guarded("parse"), analyze: guarded("analyze"), parsePattern: guarded("parsePattern") };
}

/** The functions on one instance. @param {WebAssembly.Exports} wasm */
function functionsOf(wasm) {
  wasm.__wasm_call_ctors?.();
  // Five pairs of a place and a length, four numbers of an error, and its message.
  const out = wasm.blood_alloc(80 + 16 + ROOM, 16) >>> 0;
  const [wrong, message] = [out + 80, out + 96];
  const nameRoom = 256;
  const name = wasm.blood_alloc(nameRoom, 16) >>> 0;
  let words = new Uint32Array(0);
  let raw = new Uint8Array(0);
  /** The memory of the module is another buffer after it grew. */
  function look() {
    if (raw.buffer === wasm.memory.buffer) return;
    raw = new Uint8Array(wasm.memory.buffer);
    words = new Uint32Array(wasm.memory.buffer);
  }

  /** The error of the last call. */
  function failure(toUnit) {
    look();
    const [at, line, column, length] = words.subarray(wrong / 4);
    return new LavaError(decoder.decode(raw.slice(message, message + length)), toUnit(at), line, column);
  }

  /** The errors of a source that was read with `recover`. */
  function errorsOf(handle, toUnit) {
    const count = wasm.lava_abi_error(handle, NONE, wrong, message, ROOM) >>> 0;
    return Array.from({ length: count }, (_, i) => {
      wasm.lava_abi_error(handle, i, wrong, message, ROOM);
      return failure(toUnit);
    });
  }

  /** Copies bytes into the module while `use` runs. */
  function withBytes(bytes, use) {
    const room = Math.max(1, bytes.length);
    const place = wasm.blood_alloc(room, 16) >>> 0;
    if (place === 0) throw new RangeError("Out of memory");
    look();
    raw.set(bytes, place);
    try {
      return use(place, bytes.length);
    } finally {
      wasm.blood_free(place, room);
    }
  }

  /** Writes a text into the module while `use` runs, without a copy of it here. @param {string} text */
  function withText(text, use) {
    // Most code has few characters of more than one byte, and none has more than three for a unit.
    for (const room of [text.length + (text.length >> 4) + 16, text.length * 3]) {
      const place = wasm.blood_alloc(room, 16) >>> 0;
      if (place === 0) throw new RangeError("Out of memory");
      look();
      try {
        const { read, written } = encoder.encodeInto(text, raw.subarray(place, place + room));
        if (read === text.length) return use(place, written);
      } finally {
        wasm.blood_free(place, room);
      }
    }
  }

  /** Names with a zero after each. @param {string[]} names */
  const bytesOf = (names) => encoder.encode(names.map((one) => `${one}\0`).join(""));

  /** The value of a node that has escapes. */
  function textOf(handle, id) {
    const hasText = wasm.lava_abi_text(handle, id, out);
    look();
    if (!hasText) return null;
    const [at, , length] = words.subarray(out / 4);
    return decode(raw.subarray(at, at + length));
  }

  /** Gives `result` its comments, which are made when somebody asks for them. @param {Uint32Array} records */
  function withComments(result, records, source, toUnit) {
    const bytes = new Uint8Array(records.buffer);
    let comments = null;
    const make = () => Array.from({ length: records.length / 4 }, (_, i) => {
      const [start, end, attachedTo] = [toUnit(records[4 * i]), toUnit(records[4 * i + 1]), toUnit(records[4 * i + 2])];
      const at = COMMENT * i + 12;
      const name = ENUMS["Comment.Kind"][bytes[at]];
      const text = source.slice(start, end);
      const value = name === "block" ? text.slice(2, -2) : text.replace(/^(\/\/|#!|<!--|-->)/, "");
      const type = name === "block" ? "Block" : name === "hashbang" ? "Hashbang" : "Line";
      return { type, value, start, end, attachedTo, isTrailing: bytes[at + 2] === 1, content: ENUMS["Comment.Content"][bytes[at + 1]] };
    });
    Object.defineProperty(result, "comments", {
      enumerable: true, configurable: true, get: () => (comments ??= make()), set: (value) => { comments = value; },
    });
  }

  /** What a module requests, imports and exports: https://tc39.es/ecma262/#table-additional-fields-of-source-text-module-records. */
  function moduleOf(handle, made) {
    wasm.lava_abi_module_record(handle, out);
    look();
    const [requests, , requestCount, , imports, , importCount, , exports, , exportCount] = words.slice(out / 4, out / 4 + 12);
    const nodeOf = (id) => (id === NONE ? null : made[id]);
    const textOfNode = (id) => (id === NONE ? null : (made[id].name ?? made[id].value));
    const rows = (at, count, size, read) => Array.from({ length: count }, (_, i) => read(words.subarray((at + i * size) / 4), at + i * size));
    return {
      requests: rows(requests, requestCount, 12, ([statement, source], at) =>
        ({ source: textOfNode(source), phase: PHASES[raw[at + 8]], isType: raw[at + 9] === 1, node: nodeOf(statement) })),
      imports: rows(imports, importCount, 20, ([statement, source, imported, local], at) => ({
        source: textOfNode(source), kind: ENUMS.ImportKind[raw[at + 16]], name: textOfNode(imported), local: textOfNode(local), isType: raw[at + 17] === 1,
        node: nodeOf(statement),
      })),
      exports: rows(exports, exportCount, 20, ([statement, exported, source, sourceName], at) => ({
        kind: ENUMS.ExportKind[raw[at + 16]], name: textOfNode(exported), source: textOfNode(source),
        sourceKind: source === NONE ? null : ENUMS.ImportKind[raw[at + 17]], sourceName: textOfNode(sourceName), isType: raw[at + 18] === 1,
        node: nodeOf(statement),
      })),
    };
  }

  /** Scopes, symbols and references as objects that know each other and the nodes of the tree. */
  function semanticsOf(made, nodes) {
    /** The third part of a `Reference`. The name of a type is only read. */
    const accessOf = (id) => (raw[nodes + id * 24 + 8] === 1 ? ENUMS.Access[raw[nodes + id * 24 + 12 + 2]] : "read");
    const [scopesAt, , scopeCount, , symbolsAt, , symbolCount, , referencesAt, , referenceCount, , again, , againCount, , asked, , askedCount] = words.subarray(out / 4, out / 4 + 20);
    const nodeOf = (id) => (id === NONE ? null : made[id]);
    const scopes = Array.from({ length: scopeCount }, (_, i) => {
      const at = scopesAt + i * SCOPE;
      return {
        kind: ENUMS["Scope.Kind"][raw[at + 24]], node: nodeOf(words[at / 4]), parent: null, isStrict: raw[at + 25] === 1,
        hasDirectEval: raw[at + 26] === 1, symbols: [], references: [],
      };
    });
    scopes.forEach((scope, i) => { scope.parent = scopes[words[(scopesAt + i * SCOPE) / 4 + 1]] ?? null; });
    const symbols = Array.from({ length: symbolCount }, (_, i) => {
      const at = symbolsAt + i * SYMBOL;
      const declaration = nodeOf(words[at / 4]);
      const scope = scopes[words[at / 4 + 1]];
      const symbol = { name: declaration?.name ?? declaration?.value ?? null, kind: ENUMS["Symbol.Kind"][raw[at + 20]], meanings: MEANINGS[raw[at + 21]], scope, declaration, hoisted: null, references: [] };
      scope.symbols.push(symbol);
      return symbol;
    });
    symbols.forEach((symbol, i) => { symbol.hoisted = symbols[words[(symbolsAt + i * SYMBOL) / 4 + 2]] ?? null; });
    // The last one of the source comes first.
    const references = Array.from({ length: referenceCount }, (_, i) => {
      const place = referenceCount - 1 - i;
      const at = (referencesAt + place * REFERENCE) / 4;
      const id = words[at];
      const [node, scope, symbol] = [nodeOf(id), scopes[words[at + 1]], symbols[words[at + 2]] ?? null];
      const reference = { name: node.name, node, scope, symbol, access: accessOf(id), meanings: MEANINGS[askedCount > 0 ? raw[asked + place] : 1] };
      scope.references.push(reference);
      symbol?.references.push(reference);
      return reference;
    });
    const redeclarations = Array.from({ length: againCount }, (_, i) => ({ symbol: symbols[words[again / 4 + 2 * i]], node: nodeOf(words[again / 4 + 2 * i + 1]) }));
    return { scopes, symbols, references, redeclarations };
  }
  /** Parses, and gives what `use` makes of the tree before its memory is free. */
  function read(source, options, isAnalyzed) {
    if (typeof source !== "string") throw new TypeError("The source is not a string");
    const { goal, dialect, hasJsx, bodyStart } = numbersOf(source, options);
    let length = 0;
    const evalPlace = PLACES.reduce((bits, one, i) => bits | (options.evalPlace?.[one] ? 1 << i : 0), 0);
    const handle = withText(source, (place, size) => withBytes(bytesOf((options.privateNames ?? []).map((one) => one.replace(/^#/, ""))), (names, namesLength) =>
      wasm.lava_abi_parse(place, (length = size), goal, dialect, hasJsx ? 1 : 0, bodyStart, out, wrong, message, ROOM, evalPlace, names, namesLength, options.recover ? 1 : 0)));
    look();
    // A text of ASCII has a unit for each byte.
    const units = length === source.length ? null : unitsOf(source, length);
    const toUnit = units ?? ((at) => at);
    if (handle === 0n) throw failure(toUnit);
    try {
      const [nodes, , count, , lists, , , , comments, , commentCount] = words.subarray(out / 4, out / 4 + 12);
      // First, as it may make the memory grow.
      const isRight = !isAnalyzed || withBytes(bytesOf(options.parameters ?? []), (names, length) =>
        wasm.lava_abi_analyze(handle, out, wrong, message, ROOM, names, length));
      if (!isRight) throw failure(toUnit);
      look();
      const found = isAnalyzed ? words.slice(out / 4, out / 4 + 20) : null;
      const facts = wasm.lava_abi_facts(handle, out);
      look();
      const [importsAt, , importCount] = words.subarray(out / 4, out / 4 + 3);
      const importIds = words.slice(importsAt / 4, importsAt / 4 + importCount);
      const textIn = (id) => {
        const text = textOf(handle, id);
        // The call may have made the memory grow.
        [builder.raw, builder.words] = [raw, words];
        return text;
      };
      const builder = new Builder({ nodes, count, lists }, raw, words, source, units, textIn, dialect > 0);
      const isModule = goal === GOALS.module;
      builder.made = isAnalyzed || isModule || importCount > 0 ? new Array(count) : null;
      builder.hasParens = options.preserveParens === true;
      const program = builder.program();
      const result = {
        program, module: isModule ? moduleOf(handle, builder.made) : null,
        errors: options.recover ? errorsOf(handle, toUnit) : [], hasModuleSyntax: (facts & 1) === 1, isStrict: (facts & 2) === 2, importExpressions: Array.from(importIds, (id) => builder.made[id]),
      };
      withComments(result, words.slice(comments / 4, (comments + commentCount * COMMENT) / 4), source, toUnit);
      if (!isAnalyzed) return result;
      // `textOf` wrote there.
      words.set(found, out / 4);
      return Object.assign(result, semanticsOf(builder.made, nodes));
    } finally {
      wasm.lava_abi_free(handle);
    }
  }

  function parsePattern(source, flags = "") {
    if (typeof source !== "string") throw new TypeError("The pattern is not a string");
    const mode = flags.includes("v") ? 2 : flags.includes("u") ? 1 : 0;
    return withText(source, (place, length) => {
      const handle = wasm.lava_abi_pattern(place, length, mode, out, wrong, message, ROOM);
      look();
      const toUnit = length === source.length ? (at) => at : unitsOf(source, length);
      if (handle === 0n) throw failure(toUnit);
      const nameOf = (at) => {
        const size = Number(wasm.lava_abi_group_name(place, length, at, name, nameRoom));
        look();
        [builder.raw, builder.words] = [raw, words];
        if (size <= nameRoom) return decoder.decode(raw.slice(name, name + size));
        return withBytes(new Uint8Array(size), (long) => {
          wasm.lava_abi_group_name(place, length, at, long, size);
          look();
          return decoder.decode(raw.slice(long, long + size));
        });
      };
      const [pieces, , count, , lists] = words.subarray(out / 4, out / 4 + 5);
      const builder = new PatternBuilder({ pieces, count, lists }, raw, words, source, toUnit, nameOf, mode);
      try {
        return builder.pattern();
      } finally {
        wasm.lava_abi_pattern_free(handle);
      }
    });
  }

  return {
    size: () => wasm.memory.buffer.byteLength,
    parsePattern,
    parse: (source, options = {}) => read(source, options, false),
    analyze: (source, options = {}) => read(source, options, true),
  };
}
