# Kingside Chess

A complete, dependency-free browser chess game. You play White against the computer.

## Play

Open `index.html` in a modern browser. There is no build step, package install, server, or network requirement.

## Included

- Legal-move enforcement for every piece
- Check, checkmate, and stalemate
- King-side and queen-side castling, including attacked-square restrictions
- En passant, including pins that make it illegal
- Promotion with queen, rook, bishop, or knight choice
- Automatic fifty-move and threefold-repetition draws
- Draws for insufficient mating material
- Algebraic move history with check/mate markers and disambiguation
- Undo (takes back your move and the computer's reply)
- Easy, Medium, and Hard computer opponents
- Responsive mouse, touch, and keyboard controls

The computer uses material and positional evaluation, alpha-beta search, quiescence search, and iterative deepening at the harder levels.

## Files

- `index.html` — game structure
- `styles.css` — board and interface styling
- `chess.js` — standalone rules engine
- `ai.js` — computer opponent
- `app.js` — board interaction and game state
- `engine.test.js` — rules and AI smoke tests (run with Deno: `deno run --allow-read engine.test.js`)