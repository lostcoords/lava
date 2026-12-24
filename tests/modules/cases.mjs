import "a"; import b from "b"; import * as c from "c"; import { d, e as f, default as g, "h i" as j } from "d"; import k, { l } from "e"; import m, * as n from "f";
import o from "g"; import defer * as p from "h"; import q from "a" with { type: "json" }; import { } from "i"; import "\x61"; import { r\u0061 } from "j";
export * from "k"; export * as s from "l"; export * as "t u" from "m"; export { v, w as x, default, default as y, "z a" as "b c" } from "n"; export { } from "o"; export { } ;
export { b, c, d as d2, f as "e f", g as default, k, n, o as o2, p, local, local as other }; var local;
export var a1, [a2, { a3, x: a4 = 1, ...a5 }, , ...a6] = [], a7 = 2; export let a8; export const a9 = 1, { a10 } = {};
export function f1() { let hidden; } export async function f2() { } export function* f3() { } export class C1 { static hidden = 1; }
import("p"); const deep = () => import(`q`, {}); import.defer("s"); import.meta.url; function late() { return import.meta; }
