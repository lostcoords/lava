#!/bin/sh
# Draws card.png and the icons of website/public. Run it after build.mjs. CHROME is a Chrome or a headless shell.
set -eu
cd "$(git rev-parse --show-toplevel)"
cp website/card.html target/site/card.html
python3 -m http.server 4599 --bind 127.0.0.1 --directory target/site 2>/dev/null &
server=$!
trap 'kill $server; rm -f target/site/card.html target/site/icon.html' EXIT
echo '<!doctype html><style>body{margin:0}img{display:block;width:100vw}</style><img src="/favicon.svg">' > target/site/icon.html
sleep 1
draw() {
  "$CHROME" --headless --hide-scrollbars --default-background-color=00000000 --window-size="$2" --virtual-time-budget=3000 \
    --screenshot="$PWD/website/public/$3" "http://127.0.0.1:4599/$1" 2>/dev/null
}
draw card.html 1200,630 card.png
draw icon.html 96,96 icon.png
draw icon.html 180,180 touch.png
