import { lavaOf } from "./lava.js";

const response = await fetch(new URL("../lava.wasm", import.meta.url));
export const { parse, analyze, parsePattern } = lavaOf(await WebAssembly.compile(await response.arrayBuffer()));
export { LavaError, locate } from "./lava.js";
