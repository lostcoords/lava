type A = any | unknown | number | bigint | boolean | string | symbol | object | void | never | undefined | null | this;
type B = "a" | 1 | -1 | 1n | -1n | true | false | `a` | `a${B}b${C | D}`; type C = B | A & B & (B); type D = | A; type E = & A & B;
type F = A.B.C; type G = A<B, C<D<E>>>; type H = A.B<C>[]; type I = A[][]; type J = A["b"][number]; type K = (A | B)[];
type L = []; type M = [A, B?, ...C[]]; type N = [a: A, b?: B, ...c: C[]]; type O = [A[]?, ];
type P = () => A; type Q = (a: A, b?: B, ...c: C) => D; type R = new () => A; type S = abstract new (a: A) => B; type T = <U, V extends W = X>(a: U) => V;
type U = ({ a, b: [c] }: A, [d]: B) => C; type V = (a) => A; type W = (a, b) => A; type X = (this: A, b: B) => void; type Y = (A) | (B)["c"]; type Z = (a: A) => (b: B) => C;
type AA<T> = T extends U ? V : W; type AB = A extends (infer B)[] ? B : C extends D ? E : F; type AC = A extends infer B extends C ? D : E; type AD = A extends (infer B extends C ? D : E) ? F : G;
type AE = keyof A; type AF = unique symbol; type AG = readonly A[]; type AH = keyof typeof a; type AI = typeof a.b.c; type AJ = typeof a<B>; type AK = typeof this.b; type AL = keyof A["b"];
type AM = import("a"); type AN = import("a").B.C<D>; type AO = typeof import("a"); type AP = typeof import("a").b; type AQ = import("a", { with: { "b": "c" } }).D;
type AR = { [K in A]: B }; type AS = { readonly [K in A]?: B }; type AT = { -readonly [K in A as B]-?: C; }; type AU = { +readonly [K in keyof A]+?: B }; type AV = { [K in A] };
type AW = { a: A; b?: B, readonly c: C
  d; readonly e?; "f": F; 1: G; [h]: H; [i.j]?: I; k(): K; l?<T>(a: T): T; m(this: A); readonly: A; readonly readonly: B; get: C; set: D; get(): E; set(a): F; new: A; };
type AX = { (): A; <T>(a: T): B; new (a: A): B; new <T>(): C; [a: string]: A; readonly [b: number]: B; get a(): A; set a(b: B); get "c"(): C; get [d](): D; if: A; new?: B; readonly?: C };
type AY = (a: any) => a is A; type AZ = (a) => asserts a; type BA = (a) => asserts a is A; type BB = () => this is A; type BC = (a) => asserts this; type BD = asserts; type BE = is; type BF = (is) => is is is;
type BH = A | (() => B); type BI = A
type BJ<in A, out B, in out C, const D, out> = A; type type = type; type of = of; type BK = string.a; type BL = { a: A }["a"]; type BM = A extends B ? (a: A) => B : C;
type BN = A extends () => infer R extends B ? C : D ? E : F; type BO = A
[b]
type BP = <T>() => T extends A ? 1 : 2; type BQ = intrinsic; type BR = new <T>(...a: T[]) => A; type BS = [A | B, readonly C[]]; type BT = (new () => A)[]; type BU = A<<T>() => T>; type BV = [a?: A];
interface A { } interface B<T> extends A, C.D<E> { a: A } interface C extends B { b(): void } declare interface D { }
let a: A, b!: B, d: C | D = e; const { a: f }: A = b, [g]: B = c; var h: () => A = i; for (const a of b as C) d; for (let a: A = b; ;) c; for (var a: A in b) c;
function j(a: A, b?: B, c: C = d, ...e: E[]): F { } function k<T>(this: A, { a }: B, [b]?: C): asserts a is A { } function l(): void; function l(a?) { } async function m(): Promise<A> { } function* n(): A { yield a }
declare function o(a: A): B; declare var p: A, q; declare let r: B; declare const s: C; declare class t { a: A; b(): B; c } declare enum u { } declare namespace v { } declare module w { } declare abstract class x { }
try { } catch (a: unknown) { } try { } catch ({ a }: any) { }
a as A; a as A as B; a satisfies A; a! + b!.c![d]!(e)!; (a as A).b; a as const; a + b as C; a < b as C; a as A || b; a as A ? b : c; (a as A) = b; (a!) = b; a! = b; a!++; (<A>a).b; <A>a; <A><B>a; <const>a; -<A>a; typeof a as A;
a
!b
a<B>(c); a.b<C, D>(e); new A<B>(c); new A<B>; new a.b<C>(); a<B>`c`; a<B>; a?.b<C>(d); a?.<B>(c); a?.b!.c; a?.b!; (a?.b!).c; a?.b![c]!(d); a<B>() < c; f(a<b, c>(d)); f(a < b, c > d); a<b>>c; a < b || c > d; a<B>, c;
a<B>
b; a<(b: B) => C>(d); a<<T>(b: T) => C>(d); a<B[]>(c); a<{ b: B }>(c); a < b.c; a < b[c]; a<b.c<D>>(e); if (a < b && c > (d)) e; a < 1; a << 1; a < (b + c); a<B>?.(c); new a!; new a!.b(c); new a<B>[c];
(a: A) => b; (a?: A) => b; (a?) => b; (a, b?: B) => c; (a: A = b) => c; (...a: A) => b; ({ a }: A) => b; ([a]: A, b: B) => c; (a): A => b; (): A => b; (a, b): a is A => c; ({ a, b = 1 }: A = {}): B => c; <T>(a: T) => b; <T,>(a) => b; <T extends A>(a: T): T => { }; <const T>(a: T) => b;
async (a: A) => b; async (): Promise<A> => b; async <T>(a: T): Promise<T> => b; async (a?, b: B = c) => d; async <T>(a); async<T>(a: T) => b; (a: A, ) => b;
a ? (b) : c; a ? (b) : c => d; a ? (b): c => d : e; a ? (b, c) : d; a ? (b: B) => c : d; a ? (b: B): C => c : d; a ? b => (c) : d => e; a ? (b) => (c) : d => e; a ? (b) => { } : (c) : D => e; a ? { b: (c): D => e } : f; a ? [(b): B => c] : d; a ? (b) : (c) : D => e;
a ? (b ? (c) : d => e) : f; a ? (b = (c)) : d; a ? ((b): B => c) : d; a ? async (b) : c; a ? async (b): B => c : d; a ? () => { } : b; a ? (): B => c : d; a ? b! : c; a ? (b) ? c : d : e; a ? "b" : "c"; a ? ({ b }) : c => d; a ? (b.c) : d => e; a ? <T>(b: T) => c : d;
switch (a) { case (b): c; case b: (c); case (b): c => d: e; case (b.c): d => e; case b as C: d }
let y = { a: (b): B => c, d(e: E): F { }, async *g<T>() { }, get h(): H { return a }, set i(j: J) { } }, z = function <T>(a: T): T { return a }, aa = function b(this: A) { };
class ab<T> extends B<C> implements D, E.F<G> { a: A; b?: B = c; c!: C; readonly d = 1; public e; private static readonly f: F = g; protected override h; declare i: I; static j?: J; ["k"]: K; [l]?: L = m; #n: N; #o?: O; "p": P; 1: Q; accessor r: R; declare readonly s; static override t; }
abstract class ac { abstract a: A; abstract b(): B; abstract get c(): C; abstract set d(e); private constructor(private a: A, public readonly b = c, protected c?, readonly d?: D, override e?: E, @f g?: G, @h() private i?) { super.j } }
class ad implements A { constructor(); constructor(a?: A) { } b(): void; b(c?: C) { } private async d<T>(): Promise<T> { } static e?(): void { } [f]?() { } get g(): G { return a } set g(h: G) { } *i(): J { } static [k: string]: A; readonly [k: number]: B; static readonly [k: symbol]: C; public static async *l(): M { } }
class ae<T> { } class af extends (a as A) { } class ag extends B { } class ah implements B { } (class <T> { }); (class ai<T> extends B { }); (class implements A { }); class implements_ { } class aj { declare; readonly; abstract; public; private = 1; override(): void { } static declare: A; readonly readonly: B; declare = 1; public public; get readonly() { return 1 } static; static static: A }
class ak { public
  b; readonly
  c: C; @d public e: E; @f() g?: G; public "constructor"() { } declare
  h; in: A; out; declare public i; async j?() { } }
enum al { } enum am { a, b = 1, "c", d = a | b, ["e"], } const enum an { a } declare const enum ao { a }
namespace ap { } namespace aq.ar.as { export const a = 1; b } module at { export namespace b { } import c = d.e; } declare module "au"; declare module "av" { export default a; export * from "b" } declare global { var aw: A } namespace ax { export type A = B; export interface C { } export enum D { } export declare const e: E; export abstract class F { } }
type = 1; type
ay = 2; interface
az
declare
var ba; abstract
class bb { } namespace
bc
{ } declare; declare(a); type(a); module.a; module["b"]; namespace = 1; abstract = 2; global.c; global
{ } readonly; type.a; interface_; enum bd { "e" = 1 } declare
: for (;;) break declare; as; satisfies; as as as; as satisfies A; is; asserts; infer; keyof; unique;
let bf = a as any as { b: B }, bg = <T,>() => a, bh = a satisfies { b: C } ? d : e, bi = { a: b as C, d: e!, f }, bj = [a as B, ...c as D], bk = `${a as B}`, bl = a! in b, bm = a!instanceof b; if (a!) b; return_: a!
f(a as B, c!, ...d as E, <F>g); [a as B, c!] = d; ({ a: b as C, d: e! } = f); [(a as B)] = c; ({ a = b as C }) => d; for (a as B of c) d; for ((a as B) of c) d; (a as B)++; delete (a as B).c; delete a!.b;
a?.b!!; a?.b!!.c; a?.b!?.c; a?.b!?.[c]!(d); a?.b!!?.(c); type CA = { [K in A]: B; }; let bn: function, bo = b?.c![d]!;
a?.b!<T>(c); a?.b!<T>; a?.b!!<T>(c).d; a?.b! < c; a?.b!<T>`c`;
type CB = [false: A, function: A, import: A, new: A, null: A, this: A, true: A, typeof: A, void: A, let: A, type?: A, ...var: A[]];
