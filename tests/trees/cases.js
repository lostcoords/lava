a; this; null; true; false; 1; 1n; "s"; /a[/]b/gi; /=x/;
a.b.c; a[b][c, d]; a.if; f(); f(a, ...b, c,); a.b(c)[d](e);
new A; new A(b); new a.b[c](d)(e); new new A(b)(c); new (f())(a);
a?.b; a?.b.c(d)?.[e].f; a?.(b); (a?.b).c; a.b?.c;
[]; [,]; [a,,b,]; [...a, ,];
a + b * c - d; a ** b ** c; (-a) ** b; -a * b; (a + b) * c;
a || b && c || d; (a ?? b) || c; a ?? b ?? c; a | b ^ c & d; a == b != c === d;
a < b > c; a in b instanceof c; a << b >>> c >> d >= e;
typeof void delete a.b; !~+-a; - -a; ++a.b; --a[b]; a++ + ++b; a++ ** b;
a = b = c; a.b += c; (a) = b; a[b] ??= c; a **= b; a >>>= b; a >= b; a >>= b;
(a)++; --(a); a -= b; a ||= b; ((a)) &&= b; (a) ??= b; for (a of b) c; for ((a) in b) c; [a.b = c, d = a] = [a]; ({ [a]: b = c } = d);
a ? b : c ? d : e; a ? b = c : d = e; a = b ? c : d;
a, b, c; (a, b); f((a, b), c);
a / b / c; a /= b; (a) / b; [a] / b; async; let_; of; get.set; type(as);
a
++b
c
a
/b/g
;
a ? b : c = d;
{ a; { } ; { b } }
if (a) b; else if (c) { d } else e
while (a) b; do a; while (b) c; do { a } while (b);
for (;;) a; for (a; b; c) d; for (var a = 1, b; ; ) ; for (let a = (b in c); a; a++) { }
for (a in b) c; for (var a in b, c) d; for (const a of b) c; for (let [a, b] of c) d; for (a.b of c) d;
for (const { a, b: c } in d) e; for (a ? b in c : d; ;) e; for (a[b in c] in d) e;
var a, b = 1, c = d; let e; const f = 1; let
g = 2
let [h, , i = 1, ...j] = k, { l, m: n, [o + p]: q = 2, "r": s, 1: t, u = 3, ...v } = w;
var { a: { b: [c] }, if: d } = e, [[a] = [b], { c } = d, ...[e, f]] = g, [] = h, {} = i, [, ] = j, { a, } = k;
let = 1; let(a); var let, async, of;
a: b: for (;;) { break a; continue b; break
a; continue }
throw a; throw a, b
switch (a) { } switch (a) { case b: case c: d; break; default: e; { } case f: }
try { a } catch { b } try { a } catch (e) { } finally { c } try { } finally { } try { } catch ({ a, b: [c] }) { }
with (a) b; with (a) { b }
debugger; debugger
function f() { } function g(a, b = 1, [c], { d } = e, ...h) { "use loose"; 'x'; a; "y" } async function i() { await j; for (;;) await k in l }
function* m() { yield; yield a, b; yield* c; x = yield d; [yield, yield]; (yield); yield
e; a ? yield : yield }
async function* n() { yield await o; return } var p = function () { }, q = function r(a, ) { return a }, s = async function* () { };
a => b; (a) => b; () => { }; (a, b) => ({ c }); (a, b = 1, ...c) => { return d }; ([a, b], { c, d: e = 1, ...f }) => g;
a => b, c; x = a => b => c; f(a => b, async c => d, async (e, f = 1) => g, async () => { await h }, async (i));
async a => { }; async (a, [b]) => c; async (a).b; async; async.a; async
f; async => 1; (async) => 2; ({ a = 1 }) => a; ({ a: [b = 1] = c }) => a; (((a))); 
({ }); ({ a, b: c, "d": e, 1: f, [g]: h, ...i, get, set, async, get: 1, set: 2, async: 3, if: 4, });
({ a() { }, get b() { return 1 }, set c(d) { }, async e() { await f }, *g() { yield h }, async *i() { }, get() { }, set() { }, async() { }, [j]() { }, get [k]() { }, "l"() { }, 2() { }, get if() { } });
[a, b.c, [d], { e }] = f; [a = 1, , ...b] = c; ({ a, b: c.d, e = 1, f: [g] = h, ...i } = j); [...[a, b]] = c; [(a), (b.c)] = d; [a = b = c] = d;
[{ a = 1 }] = b; ({ a: { b = 1 } = c } = d); [[a = 1] = b] = c; for ([a, b] of c) d; for ({ a, b = 1 } in c) d; [a.b = 1] = c; ({ [a]: b } = c);
a = { b } = c; ({ a } = b, c); [a[b = c]] = d; ({ a: b => c }); x = { a: function () { } };
`a`; `a${b}c`; `${a}${b, c}`; `\${a}`; `a${`b${c}`}`; `${{ a: { } }}`; a`b`; a.b`c${d}e`.f; new a`b`; new a`b`(c); a()`\u`; `
${a}
`; a
`b`
class A { } class B extends A { } class C extends (a, b) { } class D extends a.b(c)[d] { } (class { }); (class E { }); (class extends a { }); x = class F extends class { } { };
class G { a; b = 1; "c"; 2 = 3; [d] = e; #f; #g = this.#f; static h; static i = 1; static; static static; get; set; async; accessor; get = 1; accessor j = 2; static accessor k
l
m = n;
* o() { } get
p() { } static async
q() { } }
class H extends G { constructor(a) { super(a); super.b; super[c]; new.target } b() { } static c() { } get d() { } set e(f) { } static get g() { } async h() { await i } *j() { yield } async *k() { } static async *l() { } #m() { } get #n() { } [o]() { } "p"() { } 3() { } get() { } set() { } static() { } async() { } static static() { } static get() { } ; ; static { a; { b } } static constructor() { } get if() { } accessor() { } }
class I { #a; b(c) { return #a in c && c.#a } static async = 1; static async; static get; "constructor"() { } }
import(a); import(a, b).c; function J() { return new new.target }
let = 1, b; function L() { "use strict", x; "y" } ({ a: { b = 1 } = c }) => d; ([{ a = 1 } = b, [c] = d]) => e; async
function M() { }
// é /* a */
a = /* 😀
  // */ b / c /* d *//* e */ + /[/*]\/\// // f
a = `// b ${/* c */ d /* } */} /* e */ ${f // }
}` + '// g' /**/
for (async /* a */ of /* b */ => { }; ;) break // c
a = () => { }
(b); a = b ? c : () => { }
[d]; a ||= async () => { }
/b/g; a = b => { }
`c`; a || b++
(c); -a++
[b]; a, b => { }
(c); new async function () { }; new async function () { }.a(b); class N extends async function () { } { } class O extends async { } new async
a /* 1 */ + b; a /* 2 */
/* 3 */ b /* 4 */ /* 5 */; // 6
// 7

/* 8 */ /* 9 */ c /* 10
*/ /* 11 */ // 12
d /* 13
*/ e(/* 14 */ f, // 15
  /* 16 */ g /* 17 */) /* 18 */ /* 19 */
