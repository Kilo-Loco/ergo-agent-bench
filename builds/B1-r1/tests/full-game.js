/* End-to-end self-play verification. Optional arguments: whiteLevel blackLevel.
   JSC: jsc chess-engine.js ai.js tests/full-game.js -- medium hard
   The harness plays White through the public game API, exactly as the UI does. */
(function () {
  "use strict";
  const args = typeof arguments !== "undefined" ? Array.prototype.slice.call(arguments) : [];
  const whiteLevel = args[0] || "medium";
  const blackLevel = args[1] || "hard";
  const game = new ChessEngine.ChessGame();
  const started = Date.now();
  let plies = 0;

  print("Verification game: White (" + whiteLevel + ") vs Black (" + blackLevel + ")");
  while (!game.lastOutcome && plies < 400) {
    const level = game.state.turn === "w" ? whiteLevel : blackLevel;
    const result = ChessAI.chooseMove(game.state, level);
    if (!result.move) throw new Error("AI returned no move in a live position");
    const played = game.move(result.move.from, result.move.to, result.move.promotion);
    if (!played.ok) throw new Error("AI returned illegal move: " + JSON.stringify(result.move));
    plies++;
    print(
      String(game.state.fullmove).padStart(3, " ") +
      (game.state.turn === "b" ? ". " : "... ") +
      played.san.padEnd(8, " ") +
      " [" + level + ", " + result.nodes + " nodes]"
    );
  }

  if (!game.lastOutcome) throw new Error("Game did not finish within 400 plies");
  const rows = [];
  for (let i = 0; i < game.history.length; i += 2) {
    rows.push(
      String(i / 2 + 1) + ". " + game.history[i].san +
      (game.history[i + 1] ? " " + game.history[i + 1].san : "")
    );
  }
  print("\nPGN movetext:\n" + rows.join("  "));
  print("\nFinal FEN: " + game.fen);
  print("Result: " + game.lastOutcome.message);
  print("Plies: " + plies + "; elapsed: " + ((Date.now() - started) / 1000).toFixed(1) + "s");
  print("FULL GAME PASS");
})();
