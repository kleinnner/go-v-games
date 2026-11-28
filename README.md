# GO-V Games

Open-source daily puzzles from the GO-V public data estate: static, deterministic,
no account, no ads, no tracking, no third-party scripts.

Live: https://games.go-v.org/

## Games

- **Sudoku** — deterministic daily board (easy/medium/hard), notes, hints,
  mistake counter and share text. The board is generated in the browser from
  the UTC date, so every visitor gets the same puzzle with no server call.
- **Word** — in build. Guesses will be validated against the estate's
  Wiktionary mirror so every accepted word has a source.

## How the board is chosen

`board = days since 2024-01-01 UTC`. A mulberry32 PRNG seeded from the board
number and difficulty fills a grid by randomised backtracking, then removes
cells only while the solution stays unique. Same date and difficulty means the
same board everywhere.

## Run locally

```bash
python3 -m http.server 8080 --directory .
# http://127.0.0.1:8080/
```

## Test

```bash
node --check assets/sudoku.js
node -e "const C=require('./assets/sudoku-core.js');
for (const lv of ['easy','medium','hard']) {
  const g=C.makePuzzle(C.mulberry32(C.seedFor(3,lv)),{easy:42,medium:34,hard:28}[lv]);
  if (C.countSolutions(g.puzzle.slice(),2)!==1) throw new Error('not unique');
}
console.log('ok')"
```

## Licence

Apache 2.0. See LICENSE.
