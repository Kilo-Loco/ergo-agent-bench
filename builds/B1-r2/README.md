# Gambit

A complete, dependency-free browser chess game. You play White against the computer.

## Play

Open `index.html` in a modern browser. There is no server, build step, package install, or network requirement.

- **Easy / Medium / Hard** select the computer's search depth and thinking time.
- Click a white piece to see only its legal destinations, then click a destination.
- **Undo** takes back your latest full turn (or your pending move if the computer is thinking). `Ctrl+Z` / `⌘Z` works too.
- Pawn promotion opens a queen, rook, bishop, or knight chooser.
- **New game** resets the board at any time.

The rules engine handles legal-move filtering, check, checkmate, stalemate, castling (including attacked transit squares), en passant (including pins), promotion, insufficient material, the fifty-move rule, and threefold repetition. The score sheet uses standard algebraic notation (SAN).

## Tests

The optional regression suite uses [Deno](https://deno.com/) and does not affect the game:

```sh
deno run --allow-read --unstable-detect-cjs test-core.js
```

It checks standard perft move-generation suites plus the special moves, draw rules, SAN disambiguation, and all three AI levels.
