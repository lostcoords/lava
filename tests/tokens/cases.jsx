a = <p>it's "fine" `here` // not a comment /* nor this */ #1 \ 0x</p>;
a = <></>; a = <a/>; a = <a />; a = <a></a>; a = <a>{}</a>; a = <a>{/* c */}</a>; a = <a>{b}{c}</a>;
a = <a b c="d" e='f' g={h} {...i} j="k
l" m="\" n='\' o="&quot;&amp;" p=<b/> q=/* c */"r" s =
"t"/>;
a = <a data-id="1" aria-label-x='2' b--c="3" d-="4" class="5" class-name="6" é-é="7" for="8" x-1="9"/>;
a = <my-element some-prop><b.c.d/><n:m o:p="q"/><this.x/></my-element>;
a = <ul>
  <li>one &nbsp; two</li>
  {list.map((x) => <li key={x}>{x > 1 ? <b>big</b> : 'small'}</li>)}
  é 😀 $ _ 1.5.5 0b2 '
</ul>;
a = b < c; a = b < c > d; a = <a>=</a>; a = <a>/{`t${<b>'</b>}t`}/</a>; a = <a b={/>/}>{/</.test("<")}</a>;
a = <a>aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa'</a>;
