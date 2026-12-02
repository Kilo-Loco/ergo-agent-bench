/* Run with JavaScriptCore:
   jsc chess-engine.js ai.js tests/engine.test.js
   (or load the two source files before this file in another JS shell). */
(function () {
  "use strict";
  const E = ChessEngine;
  let passed = 0;
  let failed = 0;

  function assert(condition, message) {
    if (!condition) throw new Error(message || "Assertion failed");
  }
  function equal(actual, expected, message) {
    if (actual !== expected) {
      throw new Error((message || "Not equal") + ": expected " + expected + ", got " + actual);
    }
  }
  function includes(list, value, message) {
    if (!list.includes(value)) {
      throw new Error((message || "Missing value") + ": " + value + " in " + list.join(", "));
    }
  }
  function test(name, fn) {
    try {
      fn();
      passed++;
      print("PASS " + name);
    } catch (error) {
      failed++;
      print("FAIL " + name + "\n  " + error.message);
    }
  }
  function move(game, from, to, promotion) {
    const result = game.move(from, to, promotion);
    assert(result.ok, from + to + " should be legal: " + (result.error || ""));
    return result;
  }

  test("initial position has 20 legal moves and a stable FEN", () => {
    const game = new E.ChessGame();
    equal(game.moves().length, 20, "opening move count");
    equal(game.fen, E.START_FEN, "opening FEN");
    equal(game.inCheck(), false, "White does not start in check");
  });

  test("basic move, SAN, turn, clocks, and undo", () => {
    const game = new E.ChessGame();
    const opening = game.fen;
    const result = move(game, "e2", "e4");
    equal(result.san, "e4", "pawn SAN");
    equal(game.state.turn, "b", "Black to move");
    equal(game.state.halfmove, 0, "pawn move resets clock");
    equal(game.state.fullmove, 1, "fullmove before Black reply");
    equal(game.moves().length, 20, "Black response count");
    const undone = game.undo();
    equal(undone.san, "e4", "undo returns move");
    equal(game.fen, opening, "undo restores complete state");
    equal(game.history.length, 0, "history is empty");
  });

  test("Fool's Mate is checkmate and uses # in SAN", () => {
    const game = new E.ChessGame();
    move(game, "f2", "f3");
    move(game, "e7", "e5");
    move(game, "g2", "g4");
    const mate = move(game, "d8", "h4");
    equal(mate.san, "Qh4#", "mate SAN");
    equal(game.lastOutcome.type, "checkmate", "checkmate outcome");
    equal(game.lastOutcome.winner, "b", "Black wins");
    equal(game.moves().length, 0, "no legal replies");
  });

  test("classic stalemate is detected", () => {
    const game = new E.ChessGame("7k/5Q2/6K1/8/8/8/8/8 b - - 0 1");
    equal(game.inCheck(), false, "not in check");
    equal(game.moves().length, 0, "no legal moves");
    equal(game.lastOutcome.type, "stalemate", "stalemate outcome");
    equal(game.lastOutcome.draw, true, "stalemate is a draw");
  });

  test("White can castle both ways and rooks move correctly", () => {
    const short = new E.ChessGame("r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1");
    const shortMoves = short.moves("e1");
    includes(shortMoves.map((m) => m.to), "g1", "short castle available");
    includes(shortMoves.map((m) => m.to), "c1", "long castle available");
    const result = move(short, "e1", "g1");
    equal(result.san, "O-O", "short castle SAN");
    equal(short.state.board[E.squareIndex("g1")], "K", "king on g1");
    equal(short.state.board[E.squareIndex("f1")], "R", "rook on f1");

    const long = new E.ChessGame("r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1");
    const longResult = move(long, "e1", "c1");
    equal(longResult.san, "O-O-O", "long castle SAN");
    equal(long.state.board[E.squareIndex("c1")], "K", "king on c1");
    equal(long.state.board[E.squareIndex("d1")], "R", "rook on d1");
  });

  test("Black can castle and SAN is generated", () => {
    const game = new E.ChessGame("r3k2r/8/8/8/8/8/8/R3K2R b KQkq - 0 1");
    const result = move(game, "e8", "g8");
    equal(result.san, "O-O", "Black short castle SAN");
    equal(game.state.board[E.squareIndex("g8")], "k", "Black king on g8");
    equal(game.state.board[E.squareIndex("f8")], "r", "Black rook on f8");
  });

  test("castling through or out of check is illegal", () => {
    const through = new E.ChessGame("4k3/8/8/8/8/5r2/8/R3K2R w KQ - 0 1");
    const destinations = through.moves("e1").map((m) => m.to);
    assert(!destinations.includes("g1"), "king may not cross attacked f1");
    includes(destinations, "c1", "queenside remains legal");

    const outOfCheck = new E.ChessGame("4k3/8/8/8/8/4r3/8/R3K2R w KQ - 0 1");
    const outDestinations = outOfCheck.moves("e1").map((m) => m.to);
    assert(!outDestinations.includes("g1"), "no short castle out of check");
    assert(!outDestinations.includes("c1"), "no long castle out of check");
  });

  test("king move removes castling rights", () => {
    const game = new E.ChessGame("r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1");
    move(game, "e1", "e2");
    assert(!game.state.castling.includes("K") && !game.state.castling.includes("Q"), "White rights removed");
  });

  test("legal en passant removes the captured pawn", () => {
    const game = new E.ChessGame("4k3/8/8/3pP3/8/8/8/4K3 w - d6 0 1");
    const ep = game.moves("e5").find((m) => m.to === "d6");
    assert(ep && ep.enPassant, "en passant is offered");
    const result = move(game, "e5", "d6");
    equal(result.san, "exd6", "en passant SAN");
    equal(game.state.board[E.squareIndex("d5")], null, "captured pawn removed");
    equal(game.state.board[E.squareIndex("d6")], "P", "White pawn on d6");
    equal(game.state.halfmove, 0, "pawn move resets clock");
  });

  test("en passant that exposes a rook line is illegal", () => {
    const game = new E.ChessGame("4k3/8/8/r4pPK/8/8/8/8 w - f6 0 1");
    const destinations = game.moves("g5").map((m) => m.to);
    assert(!destinations.includes("f6"), "pinned en passant must be filtered out");
  });

  test("promotion offers all four pieces and honors choice", () => {
    const game = new E.ChessGame("4k3/P7/8/8/8/8/8/4K3 w - - 0 1");
    const promotions = game.moves("a7").filter((m) => m.to === "a8");
    equal(promotions.length, 4, "four promotion choices");
    equal(promotions.map((m) => m.promotion).sort().join(""), "bnqr", "QRBN choices");
    const knight = move(game, "a7", "a8", "n");
    equal(knight.san, "a8=N", "underpromotion SAN");
    equal(game.state.board[E.squareIndex("a8")], "N", "chosen knight appears");

    const queen = new E.ChessGame("4k3/P7/8/8/8/8/8/4K3 w - - 0 1");
    const result = move(queen, "a7", "a8", "q");
    equal(result.san, "a8=Q+", "queen promotion with check");
    equal(queen.state.board[E.squareIndex("a8")], "Q", "queen appears");
  });

  test("capture promotion and SAN capture marker", () => {
    const game = new E.ChessGame("1r2k3/P7/8/8/8/8/8/4K3 w - - 0 1");
    const result = move(game, "a7", "b8", "r");
    equal(result.san, "axb8=R+", "capture promotion SAN");
    equal(game.state.board[E.squareIndex("b8")], "R", "promoted rook on b8");
  });

  test("fifty-move rule triggers on the hundredth halfmove", () => {
    const game = new E.ChessGame("4k3/8/8/8/8/8/4R3/4K3 w - - 99 50");
    const result = move(game, "e2", "a2");
    equal(game.state.halfmove, 100, "clock reaches 100");
    equal(result.outcome.type, "fifty-move", "fifty-move draw");
  });

  test("pawn move resets the fifty-move clock", () => {
    const game = new E.ChessGame("4k3/8/8/8/8/8/4P3/4K3 w - - 72 50");
    move(game, "e2", "e3");
    equal(game.state.halfmove, 0, "pawn move reset");
    equal(game.lastOutcome, null, "game continues");
  });

  test("threefold repetition is detected and undo restores repetition history", () => {
    const game = new E.ChessGame();
    const sequence = [
      ["g1", "f3"], ["g8", "f6"],
      ["f3", "g1"], ["f6", "g8"],
      ["g1", "f3"], ["g8", "f6"],
    ];
    for (const item of sequence) move(game, item[0], item[1]);
    equal(game.lastOutcome, null, "only two occurrences so far");
    move(game, "f3", "g1");
    move(game, "f6", "g8");
    equal(game.repetitionCount, 3, "three occurrences");
    equal(game.lastOutcome.type, "threefold", "threefold draw");
    game.undo();
    equal(game.lastOutcome, null, "undo clears the draw");
    equal(game.repetitionCount, 2, "repetition map restored");
  });

  test("insufficient material positions are drawn", () => {
    const bare = new E.ChessGame("4k3/8/8/8/8/8/8/4K3 w - - 0 1");
    equal(bare.lastOutcome.type, "insufficient-material", "bare kings");
    const bishop = new E.ChessGame("4k3/8/8/8/8/8/8/2B1K3 w - - 0 1");
    equal(bishop.lastOutcome.type, "insufficient-material", "king and bishop");
    const knight = new E.ChessGame("4k3/8/8/8/8/8/8/2N1K3 w - - 0 1");
    equal(knight.lastOutcome.type, "insufficient-material", "king and knight");
    const sameBishops = new E.ChessGame("4kb2/8/8/8/8/8/8/2B1K3 w - - 0 1");
    equal(sameBishops.lastOutcome.type, "insufficient-material", "same-colored bishops");
  });

  test("opposite-colored bishops are not an automatic draw", () => {
    const game = new E.ChessGame("2b1k3/8/8/8/8/8/8/2B1K3 w - - 0 1");
    equal(game.lastOutcome, null, "mate remains possible");
  });

  test("SAN file, rank, and full-square disambiguation", () => {
    const files = new E.ChessGame("4k3/8/8/8/8/8/8/1N2KN2 w - - 0 1");
    equal(move(files, "b1", "d2").san, "Nbd2", "file disambiguation");
    const ranks = new E.ChessGame("4k3/8/8/1N6/8/1N6/8/4K3 w - - 0 1");
    equal(move(ranks, "b3", "d4").san, "N3d4", "rank disambiguation");
    const both = new E.ChessGame("4k3/8/8/8/8/Q7/8/Q1Q1K3 w - - 0 1");
    equal(move(both, "a1", "c3").san, "Qa1c3", "full-square disambiguation");
  });

  test("position keys include legal en-passant state", () => {
    const ep = new E.ChessGame("4k3/8/8/3pP3/8/8/8/4K3 w - d6 0 1");
    const noEp = new E.ChessGame("4k3/8/8/3pP3/8/8/8/4K3 w - - 0 1");
    assert(E.positionKey(ep.state) !== E.positionKey(noEp.state), "legal ep changes position identity");
    const fakeEp = new E.ChessGame("4k3/8/8/4P3/8/8/8/4K3 w - d6 0 1");
    const noEp2 = new E.ChessGame("4k3/8/8/4P3/8/8/8/4K3 w - - 0 1");
    equal(E.positionKey(fakeEp.state), E.positionKey(noEp2.state), "unusable ep target does not change identity");
  });

  test("all AI levels return legal moves from the opening", () => {
    for (const level of ["easy", "medium", "hard"]) {
      const game = new E.ChessGame();
      const result = ChessAI.chooseMove(game.state, level);
      assert(result.move, level + " returns a move");
      const played = game.move(result.move.from, result.move.to, result.move.promotion);
      assert(played.ok, level + " move is legal");
    }
  });

  test("FEN round-trip preserves state", () => {
    const fen = "r3k2r/pp3ppp/2n1bn2/3qp3/3P4/2N1BN2/PP2BPPP/R2Q1RK1 b kq - 4 12";
    const game = new E.ChessGame(fen);
    equal(game.fen, fen, "round-trip FEN");
  });

  print("\n" + passed + " passed, " + failed + " failed");
  if (failed) throw new Error(failed + " test(s) failed");
})();
