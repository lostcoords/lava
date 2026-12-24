// For Node, Deno and Bun. Without `await`, so that `require` can load it.
import { readFileSync } from "node:fs";
import { lavaOf } from "./lava.js";

const wasm = new WebAssembly.Module(readFileSync(new URL("../lava.wasm", import.meta.url)));
export const { parse, analyze, parsePattern } = lavaOf(wasm);
export { LavaError, locate } from "./lava.js";
