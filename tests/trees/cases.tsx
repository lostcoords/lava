a = <T,>(b: T) => c; a = <T extends U>(b: T) => c; a = <T, U>(b) => c; a = <const T,>(b) => c; a = <T = U>(b) => c; a = <T extends={b}/>; a = <T extends/>; a = <T extends>b</T>; a = async <T,>(b: T) => c;
a = <A<B>/>; a = <A<B, C[]> d="e" {...f}>g</A>; a = <a.b<C>></a.b>; a = <A<B> c={d as E}>{f!}{g satisfies H}</A>; a = <a>{(b: C): D => <e/>}</a>; let b: C = <d/>; f<T>(<a/>); a = <a/> as T; a = <a b={c<D>(e)}/>;
class A<T> extends B<C> { a = <T,>(b: T) => <b/>; b(): C { return <a>{this.c!}</a> } } a = b ? <c/> : (d): E => <f/>; a = b ? (c) : <d/>; type G = H<I>; a = <T extends unknown>(b?: T) => <T/>; enum J { }
interface K { a: L; bc: M; readonly d: N; ef?: O; g : P; h ? : Q; i? : R; readonly j?: S; readonly k: T; l:m; n?:o, p:q }
type U = V extends (a: W[]) => b ? { c: d extends e ? f : g } : h; function d(e: f, g: h = i, j?: k, l?:m, n? : o): (p:q)=>r { }
