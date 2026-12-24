# The site

lava.lostcoords.com: static files in `public/`, without a framework.

```sh
npm/build.sh               # writes npm/lava.wasm: Blood, and wasm-ld or Zig
node website/build.mjs     # writes target/site
node website/check.mjs     # its numbers against README.md and benchmarks/README.md, its links, no drafts
python3 -m http.server --directory target/site
```

| File | Is |
| --- | --- |
| `public/lava.js` | The lava: react.js as our parser reads it, 12 tokens a second |
| `public/race.js` | The times against oxc, copied from `benchmarks/README.md` |
| `public/tokens.js` | Gives each token the nodes around it, from the trees of `npm/` |
| `public/playground/` | The playground |
| `card.html`, `images.sh` | Draw the preview card and the icons |

`.github/workflows/site.yml` builds and checks the site on each push and pull request. In the public repository, `main` goes to GitHub
Pages from there, so no branch holds what is built.
