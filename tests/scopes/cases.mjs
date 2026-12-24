import a, { b, c as d } from "e"; import * as f from "f"; import { default as g, "h" as h } from "g";
a; b; c; d; f; g; h; e;
export { a, b as c, i as "j", default as k } from "l"; export { a as l, b, i as default, i as "m m" };
export let i = i, [m, n = m] = a, { o, p: q = o } = n; export function r() { r; s } export class s { t = s } r; s; i; q; p; o;
export const u = (b) => b, v = function v() { v; u }; v; await a; for await (const a of b) { a }
export * from "a"; export * as w from "b"; w
