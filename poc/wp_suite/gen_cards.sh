#!/bin/bash
# Render the share cards (1600x900 PNG) for one season: ./gen_cards.sh 2025   (needs: python3 -m http.server 8765 running in this folder)
SEASON=${1:-2025}; HERE="$(cd "$(dirname "$0")" && pwd)"; OUT="$HERE/out/$SEASON/cards"; mkdir -p "$OUT"
CH="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
shot() { "$CH" --headless=new --disable-gpu --hide-scrollbars --window-size=1600,900 --virtual-time-budget=12000 --screenshot="$OUT/$1.png" "http://localhost:8765/cards.html?season=$SEASON&$2" >/dev/null 2>&1; }
shot league "card=league"
shot story "card=story"
for ab in $(python3 -c "import json;print(' '.join(sorted(json.load(open('$HERE/out/$SEASON/calibration.json'))['teams'])))"); do shot "$ab" "card=team&team=$ab"; done
# the 2025-vs-2026 card is not tied to one season: out/cards/change.png
mkdir -p "$HERE/out/cards"; "$CH" --headless=new --disable-gpu --hide-scrollbars --window-size=1600,900 --virtual-time-budget=12000 --screenshot="$HERE/out/cards/change.png" "http://localhost:8765/cards.html?card=change" >/dev/null 2>&1
ls "$OUT" | wc -l
