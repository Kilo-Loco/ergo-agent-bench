import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const E = require("./chess.js");
const AI = require("./ai.js");

function assert(condition, message) {
  if (!condition) throw new Error(message || "Assertion failed");
}

function equal(actual, expected, message) {
  if (actual !== expected) {
    throw new Error((message || "Not equal") + ": expected " + expected + ", got " + actual);
  }
}

function stateFrom(spec) {
  const state = {
    board: Array(64).fill(null),
    turn: spec.turn || "w",
    castling: spec.castling || "",
    ep: spec.ep ? E.parseSquare(spec.ep) : null,
    halfmove: spec.halfmove || 0,
    fullmove: spec.fullmove || 1
  };
  for (const [square, piece] of Object.entries(spec.pieces || {})) {
    state.board[E.parseSquare(square)] = piece;
  }
  return state;
}

function play(state, lans, keys) {
  const history = keys || [E.positionKey(state)];
  const sans = [];
  for (const lan of lans) {
    const move = E.moveFromLAN(state, lan);
    assert(move, "Legal move expected: " + lan + "\n" + state.board.join(""));
    sans.push(E.moveToSAN(state, move));
    state = E.applyMove(state, move).state;
    history.push(E.positionKey(state));
  }
  return { state, history, sans };
}

// Starting position and basic SAN.
{
  const state = E.initialState();
  equal(E.legalMoves(state).length, 20, "White has 20 opening moves");
  equal(E.moveToSAN(state, E.moveFromLAN(state, "e2e4")), "e4", "King pawn SAN");
  equal(E.moveToSAN(state, E.moveFromLAN(state, "g1f3")), "Nf3", "Knight SAN");
}

// Fool's mate, including mate notation and terminal detection.
{
  const game = play(E.initialState(), ["f2f3", "e7e5", "g2g4", "d8h4"]);
  equal(game.sans.join(" "), "f3 e5 g4 Qh4#", "Fool's mate SAN");
  const status = E.gameStatus(game.state, game.history);
  assert(status.over, "Fool's mate is over");
  equal(status.type, "checkmate", "Fool's mate type");
  equal(status.winner, "b", "Black delivers mate");
}

// White and black castling, including rook placement.
{
  const white = play(E.initialState(), ["e2e4", "e7e5", "g1f3", "b8c6", "f1c4", "f8c5", "e1g1"]);
  equal(white.sans[white.sans.length - 1], "O-O", "White castles SAN");
  equal(white.state.board[E.parseSquare("g1")], "K", "White king on g1");
  equal(white.state.board[E.parseSquare("f1")], "R", "White rook on f1");
  assert(white.state.castling.indexOf("K") === -1 && white.state.castling.indexOf("Q") === -1,
    "White castling rights removed");

  const black = play(E.initialState(), ["e2e4", "e7e5", "g1f3", "b8c6", "f1c4", "f8c5", "d2d3", "g8f6", "e1g1", "e8g8"]);
  equal(black.sans[black.sans.length - 1], "O-O", "Black castles SAN");
  equal(black.state.board[E.parseSquare("g8")], "k", "Black king on g8");
  equal(black.state.board[E.parseSquare("f8")], "r", "Black rook on f8");
}

// Queenside castling and castling through an attacked square.
{
  const queenSide = stateFrom({
    turn: "w",
    castling: "KQkq",
    pieces: { e1: "K", a1: "R", h1: "R", e8: "k", a8: "r", h8: "r" }
  });
  const castle = E.moveFromLAN(queenSide, "e1c1");
  assert(castle && castle.castle === "Q", "Queenside castle generated");
  const after = E.applyMove(queenSide, castle).state;
  equal(after.board[E.parseSquare("c1")], "K", "Queen-side king on c1");
  equal(after.board[E.parseSquare("d1")], "R", "Queen-side rook on d1");

  const attacked = stateFrom({
    turn: "w",
    castling: "K",
    pieces: { e1: "K", h1: "R", e8: "k", f8: "r" }
  });
  assert(!E.moveFromLAN(attacked, "e1g1"), "Cannot castle through attacked f1");

  const inCheck = stateFrom({
    turn: "w",
    castling: "K",
    pieces: { e1: "K", h1: "R", e8: "k", e7: "r" }
  });
  assert(!E.moveFromLAN(inCheck, "e1g1"), "Cannot castle out of check");

  const blocked = stateFrom({
    turn: "w",
    castling: "K",
    pieces: { e1: "K", h1: "R", e8: "k", g1: "N" }
  });
  assert(!E.moveFromLAN(blocked, "e1g1"), "Cannot castle through a piece");
}

// En passant, including an illegal en-passant that would expose the king.
{
  const game = play(E.initialState(), ["e2e4", "a7a6", "e4e5", "d7d5", "e5d6"]);
  equal(game.sans[game.sans.length - 1], "exd6", "En-passant SAN");
  equal(game.state.board[E.parseSquare("d6")], "P", "Pawn arrives on d6");
  equal(game.state.board[E.parseSquare("d5")], null, "Captured pawn removed");

  const pinned = stateFrom({
    turn: "w",
    ep: "g6",
    pieces: { a5: "K", f5: "P", h5: "r", g5: "p", e8: "k" }
  });
  assert(!E.moveFromLAN(pinned, "f5g6"), "Pinned en-passant is illegal");
  assert(E.moveFromLAN(pinned, "f5f6"), "Ordinary pawn move remains legal");
}

// Promotion requires and offers all four choices.
{
  const state = stateFrom({
    turn: "w",
    pieces: { a7: "P", e1: "K", e8: "k" }
  });
  const promotions = E.legalMoves(state).filter(m => m.from === E.parseSquare("a7") && m.to === E.parseSquare("a8"));
  equal(promotions.length, 4, "Four promotion choices");
  for (const piece of ["q", "r", "b", "n"]) {
    const move = E.findLegalMove(state, E.parseSquare("a7"), E.parseSquare("a8"), piece);
    assert(move, "Promotion to " + piece + " exists");
    const after = E.applyMove(state, move).state;
    equal(after.board[E.parseSquare("a8")], piece.toUpperCase(), "Promoted piece is " + piece);
    assert(E.moveToSAN(state, move).indexOf("= " + piece.toUpperCase()) !== -1 ||
      E.moveToSAN(state, move).indexOf("=" + piece.toUpperCase()) !== -1, "Promotion SAN");
  }
}

// Fifty-move and threefold draws.
{
  const state = stateFrom({
    turn: "w",
    halfmove: 99,
    pieces: { e1: "K", a1: "R", e8: "k" }
  });
  const move = E.moveFromLAN(state, "a1a2");
  const after = E.applyMove(state, move).state;
  equal(after.halfmove, 100, "Halfmove clock reaches 100");
  const status = E.gameStatus(after, [E.positionKey(after)]);
  equal(status.type, "fifty-move", "Fifty-move draw detected");

  const repetition = play(E.initialState(), [
    "g1f3", "g8f6", "f3g1", "f6g8",
    "g1f3", "g8f6", "f3g1", "f6g8"
  ]);
  const repetitionStatus = E.gameStatus(repetition.state, repetition.history);
  equal(repetitionStatus.type, "threefold", "Threefold repetition detected");
  assert(repetitionStatus.repetitions >= 3, "Three occurrences counted");
}

// Stalemate and insufficient material.
{
  const stalemate = stateFrom({
    turn: "b",
    pieces: { a8: "k", b6: "Q", c6: "K" }
  });
  const status = E.gameStatus(stalemate, [E.positionKey(stalemate)]);
  equal(status.type, "stalemate", "Stalemate detected");
  assert(!status.check, "Stalemate is not check");

  const bare = stateFrom({ turn: "w", pieces: { e1: "K", e8: "k" } });
  equal(E.gameStatus(bare, [E.positionKey(bare)]).type, "insufficient-material", "Bare kings draw");
}

// SAN disambiguation.
{
  const state = stateFrom({
    turn: "w",
    pieces: { e1: "K", e8: "k", b1: "N", f1: "N" }
  });
  const move = E.moveFromLAN(state, "b1d2");
  equal(E.moveToSAN(state, move), "Nbd2", "Knights disambiguated by file");
}

// Every difficulty returns a legal move, including a tactical mate in one.
{
  const mateState = stateFrom({
    turn: "w",
    pieces: { f6: "Q", g6: "K", g8: "k", a8: "r" }
  });
  const legal = E.legalMoves(mateState);
  for (const level of ["easy", "medium", "hard"]) {
    const move = AI.chooseMove(mateState, level, [E.positionKey(mateState)]);
    assert(move && legal.some(m => m.from === move.from && m.to === move.to && m.promotion === move.promotion),
      level + " returns a legal move");
    equal(E.squareName(move.to), "g7", level + " finds Qg7 mate");
  }
}

console.log("All engine tests passed.");