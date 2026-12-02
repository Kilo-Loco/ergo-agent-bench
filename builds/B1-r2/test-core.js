/* Rules and engine regression tests. Run with: deno run test-core.js */
const Core = require("./chess-core.js");
const Engine = require("./engine.js");

let passed = 0;
let failed = 0;

function assert(condition, message) {
  if (!condition) throw new Error(message || "Assertion failed");
}

function equal(actual, expected, message) {
  if (actual !== expected) {
    throw new Error((message || "Values differ") + `: expected ${expected}, got ${actual}`);
  }
}

function test(name, fn) {
  try {
    fn();
    passed++;
    console.log("PASS", name);
  } catch (error) {
    failed++;
    console.error("FAIL", name);
    console.error("    " + error.stack.split("\n")[0]);
  }
}

function moveNamed(state, from, to, promotion) {
  return Core.generateLegalMoves(state).find((move) =>
    Core.squareName(move.from) === from &&
    Core.squareName(move.to) === to &&
    (!promotion || move.promotion === promotion)
  );
}

function play(state, from, to, promotion) {
  const move = moveNamed(state, from, to, promotion);
  assert(move, `Missing legal move ${from}${to}${promotion || ""}`);
  return Core.applyMove(state, move);
}

const standardPerft = [
  ["start", "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1", [20, 400, 8902, 197281]],
  ["Kiwipete — castling and tactics", "r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1", [48, 2039, 97862]],
  ["En passant and rook endgame", "8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 w - - 0 1", [14, 191, 2812, 43238]],
  ["Promotions and exposed kings", "r3k2r/Pppp1ppp/1b3nbN/nP6/BBP1P3/q4N2/Pp1P2PP/R2Q1RK1 w kq - 0 1", [6, 264, 9467]],
  ["Promotion checks", "rnbq1k1r/pp1Pbppp/2p5/8/2B5/8/PPP1NnPP/RNBQK2R w KQ - 1 8", [44, 1486, 62379]]
];

for (const [name, fen, counts] of standardPerft) {
  test(`Perft: ${name}`, () => {
    const state = Core.fromFen(fen);
    counts.forEach((expected, index) => {
      equal(Core.perft(state, index + 1), expected, `Depth ${index + 1}`);
    });
  });
}

test("Fool's mate is checkmate and SAN ends in #", () => {
  let state = Core.createInitialState();
  const sans = [];
  for (const [from, to] of [["f2", "f3"], ["e7", "e5"], ["g2", "g4"], ["d8", "h4"]]) {
    const legal = Core.generateLegalMoves(state);
    const move = legal.find((m) => Core.squareName(m.from) === from && Core.squareName(m.to) === to);
    const next = Core.applyMove(state, move);
    const status = Core.getGameStatus(next, 1);
    sans.push(Core.moveToSan(state, move, legal, next, status));
    state = next;
  }
  const status = Core.getGameStatus(state, 1);
  assert(status.over && status.reason === "checkmate", "Expected checkmate");
  equal(status.winner, "b", "Black should win");
  equal(sans[sans.length - 1], "Qh4#");
});

test("Stalemate is a draw", () => {
  const state = Core.fromFen("7k/5K2/6Q1/8/8/8/8/8 b - - 0 1");
  const status = Core.getGameStatus(state, 1);
  assert(status.over && status.reason === "stalemate", "Expected stalemate");
  equal(status.result, "draw");
});

test("Both castling sides move the rook and preserve king safety", () => {
  let state = Core.fromFen("r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1");
  assert(moveNamed(state, "e1", "g1"), "White king-side castle missing");
  assert(moveNamed(state, "e1", "c1"), "White queen-side castle missing");
  let next = play(state, "e1", "g1");
  equal(next.board[Core.parseSquare("g1")], "K");
  equal(next.board[Core.parseSquare("f1")], "R");
  equal(next.board[Core.parseSquare("e1")], null);
  equal(next.castling, "kq");
  next = play(state, "e1", "c1");
  equal(next.board[Core.parseSquare("c1")], "K");
  equal(next.board[Core.parseSquare("d1")], "R");
  state = Core.fromFen("r3k2r/8/8/8/8/8/8/R3K2R b KQkq - 0 1");
  assert(moveNamed(state, "e8", "g8"), "Black king-side castle missing");
  assert(moveNamed(state, "e8", "c8"), "Black queen-side castle missing");
  next = play(state, "e8", "c8");
  equal(next.board[Core.parseSquare("c8")], "k");
  equal(next.board[Core.parseSquare("d8")], "r");
});

test("Castling through an attacked square is illegal", () => {
  const state = Core.fromFen("k4r2/8/8/8/8/8/8/R3K2R w KQ - 0 1");
  assert(!moveNamed(state, "e1", "g1"), "King may not cross f1 while attacked");
  assert(moveNamed(state, "e1", "c1"), "Queen-side castle should remain legal");
});

test("En passant captures the pawn behind the destination", () => {
  const state = Core.fromFen("4k3/8/8/3pP3/8/8/8/4K3 w - d6 0 2");
  const ep = moveNamed(state, "e5", "d6");
  assert(ep && ep.enPassant, "En passant move missing");
  const next = Core.applyMove(state, ep);
  equal(next.board[Core.parseSquare("d6")], "P");
  equal(next.board[Core.parseSquare("d5")], null);
  equal(next.board[Core.parseSquare("e5")], null);
  equal(next.ep, -1);
});

test("En passant cannot expose one's own king", () => {
  const state = Core.fromFen("k3r3/8/8/3pP3/8/8/8/4K3 w - d6 0 1");
  assert(!moveNamed(state, "e5", "d6"), "Pinned en passant capture must be illegal");
});

test("En passant rights disappear after one reply", () => {
  let state = Core.createInitialState();
  state = play(state, "e2", "e4");
  equal(state.ep, Core.parseSquare("e3"));
  state = play(state, "a7", "a6");
  equal(state.ep, -1);
});

test("All four promotion choices are legal and SAN names the piece", () => {
  const state = Core.fromFen("4k3/P7/8/8/8/8/8/4K3 w - - 0 1");
  for (const promotion of ["q", "r", "b", "n"]) {
    const move = moveNamed(state, "a7", "a8", promotion);
    assert(move, `Missing ${promotion} promotion`);
    const next = Core.applyMove(state, move);
    equal(next.board[Core.parseSquare("a8")], promotion.toUpperCase());
    const san = Core.moveToSan(state, move, Core.generateLegalMoves(state), next,
      Core.getGameStatus(next, 1));
    assert(san.includes("= " + promotion.toUpperCase()) || san.includes("=" + promotion.toUpperCase()),
      "SAN lacks promotion suffix");
  }
});

test("Fifty-move rule triggers at 100 halfmoves", () => {
  const before = Core.fromFen("7k/8/8/8/8/8/5K2/6R1 w - - 99 80");
  const after = play(before, "f2", "f3");
  equal(after.halfmove, 100);
  const status = Core.getGameStatus(after, 1);
  assert(status.over && status.reason === "fifty-move", "Expected fifty-move draw");
});

test("Pawn moves and captures reset the fifty-move clock", () => {
  let state = Core.fromFen("7k/8/8/8/8/8/5K2/6R1 w - - 40 80");
  let next = play(state, "f2", "f3");
  equal(next.halfmove, 41);
  state = Core.fromFen("4k3/8/8/3pP3/8/8/8/4K3 w - d6 17 20");
  next = play(state, "e5", "d6");
  equal(next.halfmove, 0);
});

test("Threefold repetition uses complete repeated positions", () => {
  let state = Core.createInitialState();
  const counts = new Map();
  const bump = () => {
    const key = Core.positionKey(state);
    counts.set(key, (counts.get(key) || 0) + 1);
    return counts.get(key);
  };
  let count = bump();
  for (let cycle = 0; cycle < 2; cycle++) {
    state = play(state, "g1", "f3"); bump();
    state = play(state, "g8", "f6"); bump();
    state = play(state, "f3", "g1"); bump();
    state = play(state, "f6", "g8"); count = bump();
  }
  equal(count, 3, "The initial position should have occurred three times");
  const status = Core.getGameStatus(state, count);
  assert(status.over && status.reason === "threefold", "Expected threefold draw");
});

test("King and minor piece versus king is insufficient material", () => {
  for (const fen of [
    "7k/8/8/8/8/8/8/K6B w - - 0 1",
    "7k/8/8/8/8/8/8/K6N w - - 0 1",
    "7k/8/8/8/8/8/8/K7 w - - 0 1"
  ]) {
    const status = Core.getGameStatus(Core.fromFen(fen), 1);
    assert(status.over && status.reason === "insufficient-material", fen);
  }
});

test("A pinned piece cannot move along the pin ray", () => {
  const state = Core.fromFen("k3r3/8/8/8/8/8/4R3/4K3 w - - 0 1");
  const rookMoves = Core.generateLegalMoves(state).filter((move) =>
    Core.squareName(move.from) === "e2");
  assert(rookMoves.length > 0, "Pinned rook should still move along the file");
  assert(rookMoves.every((move) => Core.fileOf(move.to) === 4),
    "Pinned rook moved off the e-file");
});

test("Repetition keys only distinguish a genuinely legal en passant capture", () => {
  const pinnedWithEp = Core.fromFen("k3r3/8/8/3pP3/8/8/8/4K3 w - d6 0 1");
  const pinnedNoEp = Core.fromFen("k3r3/8/8/3pP3/8/8/8/4K3 w - - 0 1");
  equal(Core.positionKey(pinnedWithEp), Core.positionKey(pinnedNoEp),
    "An illegal en passant option must not change repetition identity");

  const legalWithEp = Core.fromFen("4k3/8/8/3pP3/8/8/8/4K3 w - d6 0 2");
  const legalNoEp = Core.fromFen("4k3/8/8/3pP3/8/8/8/4K3 w - - 0 2");
  assert(Core.positionKey(legalWithEp) !== Core.positionKey(legalNoEp),
    "A legal en passant option must change repetition identity");
});

test("SAN disambiguates knights by file and rooks on one file by rank", () => {
  let state = Core.fromFen("k7/8/8/8/8/8/8/1N2KN2 w - - 0 1");
  let move = moveNamed(state, "b1", "d2");
  let san = Core.moveToSan(state, move, Core.generateLegalMoves(state),
    Core.applyMove(state, move), null);
  equal(san, "Nbd2");
  move = moveNamed(state, "f1", "d2");
  san = Core.moveToSan(state, move, Core.generateLegalMoves(state),
    Core.applyMove(state, move), null);
  equal(san, "Nfd2");

  state = Core.fromFen("7k/8/8/8/8/R7/8/R3K3 w - - 0 1");
  move = moveNamed(state, "a1", "a2");
  san = Core.moveToSan(state, move, Core.generateLegalMoves(state),
    Core.applyMove(state, move), null);
  equal(san, "R1a2");
});

test("AI returns legal moves at all three difficulty levels", () => {
  const state = Core.createInitialState();
  for (const level of ["easy", "medium", "hard"]) {
    const move = Engine.chooseMove(state, level, new Map([[Core.positionKey(state), 1]]));
    assert(move && Core.generateLegalMoves(state).some((candidate) =>
      candidate.from === move.from && candidate.to === move.to &&
      candidate.promotion === move.promotion), level + " returned an illegal move");
  }
});

console.log("\n" + passed + " passed, " + failed + " failed");
if (failed) throw new Error(failed + " test(s) failed");
