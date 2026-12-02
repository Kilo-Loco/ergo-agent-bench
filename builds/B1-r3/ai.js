(function (root, factory) {
  if (typeof module === "object" && module.exports) {
    module.exports = factory(require("./chess.js"));
  } else {
    root.ChessAI = factory(root.ChessEngine);
  }
})(typeof self !== "undefined" ? self : this, function (Engine) {
  "use strict";

  const MATE = 100000;
  const TIMEOUT = { timeout: true };
  const values = { p: 100, n: 320, b: 335, r: 500, q: 925, k: 0 };

  // Piece-square tables are written from White's point of view, rank 8 to rank 1.
  const tables = {
    p: [
      0, 0, 0, 0, 0, 0, 0, 0,
      50, 50, 50, 50, 50, 50, 50, 50,
      10, 10, 20, 30, 30, 20, 10, 10,
      5, 5, 10, 25, 25, 10, 5, 5,
      0, 0, 0, 22, 22, 0, 0, 0,
      5, -5, -10, 0, 0, -10, -5, 5,
      5, 10, 10, -22, -22, 10, 10, 5,
      0, 0, 0, 0, 0, 0, 0, 0
    ],
    n: [
      -45, -35, -25, -25, -25, -25, -35, -45,
      -35, -15, 0, 5, 5, 0, -15, -35,
      -25, 5, 12, 15, 15, 12, 5, -25,
      -25, 5, 15, 22, 22, 15, 5, -25,
      -25, 5, 12, 18, 18, 12, 5, -25,
      -25, 0, 8, 12, 12, 8, 0, -25,
      -35, -15, 0, 0, 0, 0, -15, -35,
      -45, -35, -25, -25, -25, -25, -35, -45
    ],
    b: [
      -18, -12, -12, -12, -12, -12, -12, -18,
      -12, 4, 2, 2, 2, 2, 4, -12,
      -12, 2, 8, 10, 10, 8, 2, -12,
      -12, 4, 10, 14, 14, 10, 4, -12,
      -12, 4, 10, 14, 14, 10, 4, -12,
      -12, 2, 8, 10, 10, 8, 2, -12,
      -12, 4, 2, 2, 2, 2, 4, -12,
      -18, -12, -12, -12, -12, -12, -12, -18
    ],
    r: [
      0, 0, 4, 8, 8, 4, 0, 0,
      -4, 0, 0, 0, 0, 0, 0, -4,
      -4, 0, 2, 4, 4, 2, 0, -4,
      -4, 0, 2, 4, 4, 2, 0, -4,
      -4, 0, 2, 4, 4, 2, 0, -4,
      -4, 0, 2, 4, 4, 2, 0, -4,
      4, 8, 8, 10, 10, 8, 8, 4,
      0, 0, 4, 6, 6, 4, 0, 0
    ],
    q: [
      -18, -12, -12, -6, -6, -12, -12, -18,
      -12, 0, 2, 2, 2, 2, 0, -12,
      -12, 2, 6, 8, 8, 6, 2, -12,
      -6, 2, 8, 10, 10, 8, 2, -6,
      -6, 2, 8, 10, 10, 8, 2, -6,
      -12, 2, 6, 8, 8, 6, 2, -12,
      -12, 0, 2, 2, 2, 2, 0, -12,
      -18, -12, -12, -6, -6, -12, -12, -18
    ],
    kMiddle: [
      -35, -45, -50, -55, -55, -50, -45, -35,
      -35, -40, -45, -50, -50, -45, -40, -35,
      -35, -40, -45, -50, -50, -45, -40, -35,
      -35, -40, -45, -50, -50, -45, -40, -35,
      -25, -30, -35, -40, -40, -35, -30, -25,
      -15, -20, -25, -25, -25, -25, -20, -15,
      15, 15, -5, -5, -5, -5, 15, 15,
      22, 28, 12, 0, 0, 12, 28, 22
    ],
    kEnd: [
      -45, -30, -20, -15, -15, -20, -30, -45,
      -30, -15, 0, 5, 5, 0, -15, -30,
      -20, 0, 15, 20, 20, 15, 0, -20,
      -15, 5, 20, 30, 30, 20, 5, -15,
      -15, 5, 20, 30, 30, 20, 5, -15,
      -20, 0, 15, 20, 20, 15, 0, -20,
      -30, -15, 0, 5, 5, 0, -15, -30,
      -45, -30, -20, -15, -15, -20, -30, -45
    ]
  };

  function mirror(square) {
    const row = Math.floor(square / 8);
    const col = square % 8;
    return (7 - row) * 8 + col;
  }

  function evaluateWhite(state) {
    let score = 0;
    let whiteBishops = 0;
    let blackBishops = 0;
    let majorMaterial = 0;
    const pawnsByFile = { w: Array(8).fill(0), b: Array(8).fill(0) };
    const pawnSquares = { w: [], b: [] };

    for (let square = 0; square < 64; square++) {
      const piece = state.board[square];
      if (!piece) continue;
      const color = Engine.colorOf(piece);
      const lower = piece.toLowerCase();
      const tableSquare = color === "w" ? square : mirror(square);
      let pieceScore = values[lower];

      if (lower === "k") {
        // Endgame king table is blended in after material has come off the board.
        pieceScore += tables.kMiddle[tableSquare];
      } else {
        pieceScore += tables[lower][tableSquare];
      }

      if (lower === "b") {
        if (color === "w") whiteBishops++;
        else blackBishops++;
      }
      if (lower === "p") {
        pawnsByFile[color][Engine.colOf(square)]++;
        pawnSquares[color].push(square);
      } else if (lower !== "k") {
        majorMaterial += values[lower];
      }
      score += color === "w" ? pieceScore : -pieceScore;
    }

    if (whiteBishops >= 2) score += 28;
    if (blackBishops >= 2) score -= 28;

    // Small structural terms keep the engine from shuffling aimlessly.
    for (const color of ["w", "b"]) {
      const sign = color === "w" ? 1 : -1;
      for (let file = 0; file < 8; file++) {
        if (pawnsByFile[color][file] > 1) score -= sign * 12 * (pawnsByFile[color][file] - 1);
      }
      for (const square of pawnSquares[color]) {
        const file = Engine.colOf(square);
        const row = Engine.rowOf(square);
        let opposed = false;
        for (const other of pawnSquares[color === "w" ? "b" : "w"]) {
          if (Math.abs(Engine.colOf(other) - file) <= 0) {
            if ((color === "w" && Engine.rowOf(other) < row) ||
                (color === "b" && Engine.rowOf(other) > row)) opposed = true;
          }
        }
        if (!opposed) {
          const advance = color === "w" ? 6 - row : row - 1;
          score += sign * (8 + advance * 3);
        }
      }
    }

    // In a sparse endgame, bring the king toward the center.
    if (majorMaterial <= 1400) {
      for (let square = 0; square < 64; square++) {
        const piece = state.board[square];
        if (!piece || piece.toLowerCase() !== "k") continue;
        const color = Engine.colorOf(piece);
        const tableSquare = color === "w" ? square : mirror(square);
        const adjustment = tables.kEnd[tableSquare] - tables.kMiddle[tableSquare];
        score += color === "w" ? adjustment : -adjustment;
      }
    }

    return score;
  }

  function evaluateForSide(state) {
    const white = evaluateWhite(state);
    return state.turn === "w" ? white : -white;
  }

  function moveOrderScore(state, move) {
    let score = 0;
    if (move.isCapture || move.captured) {
      const victim = move.captured ? move.captured.toLowerCase() : "p";
      const attacker = state.board[move.from] ? state.board[move.from].toLowerCase() : "p";
      score += 10000 + (values[victim] || 0) * 10 - (values[attacker] || 0);
    }
    if (move.promotion) score += 8000 + values[move.promotion];
    if (move.castle) score += 120;
    const toRow = Engine.rowOf(move.to);
    const toCol = Engine.colOf(move.to);
    if (toRow >= 2 && toRow <= 5 && toCol >= 2 && toCol <= 5) score += 20;
    return score;
  }

  function orderedMoves(state, moves) {
    return moves.slice().sort(function (a, b) {
      return moveOrderScore(state, b) - moveOrderScore(state, a);
    });
  }

  function checkTime(context) {
    if (context.deadline && Date.now() > context.deadline) throw TIMEOUT;
  }

  function quiescence(state, alpha, beta, ply, context) {
    context.nodes++;
    if ((context.nodes & 127) === 0) checkTime(context);

    if (state.halfmove >= 100 || Engine.isInsufficientMaterial(state)) return 0;

    const check = Engine.inCheck(state, state.turn);
    let standPat = -Infinity;
    if (!check) {
      standPat = evaluateForSide(state);
      if (standPat >= beta) return standPat;
      if (standPat > alpha) alpha = standPat;
    }

    let moves = Engine.legalMoves(state);
    if (!moves.length) return check ? -MATE + ply : 0;

    if (!check) {
      moves = moves.filter(function (move) { return move.isCapture || move.promotion; });
    }
    moves = orderedMoves(state, moves);

    for (const move of moves) {
      const child = Engine.applyMove(state, move).state;
      const score = -quiescence(child, -beta, -alpha, ply + 1, context);
      if (score >= beta) return score;
      if (score > alpha) alpha = score;
    }
    return alpha;
  }

  function negamax(state, depth, alpha, beta, ply, context) {
    context.nodes++;
    if ((context.nodes & 127) === 0) checkTime(context);

    if (state.halfmove >= 100 || Engine.isInsufficientMaterial(state)) return 0;
    if (depth <= 0) return quiescence(state, alpha, beta, ply, context);

    let moves = Engine.legalMoves(state);
    const check = Engine.inCheck(state, state.turn);
    if (!moves.length) return check ? -MATE + ply : 0;

    moves = orderedMoves(state, moves);
    let best = -Infinity;

    for (const move of moves) {
      const child = Engine.applyMove(state, move).state;
      const score = -negamax(child, depth - 1, -beta, -alpha, ply + 1, context);
      if (score > best) best = score;
      if (score > alpha) alpha = score;
      if (alpha >= beta) break;
    }
    return best;
  }

  function completedSearch(state, depth, context, historyKeys, noise, preferredMove) {
    let moves = orderedMoves(state, Engine.legalMoves(state));
    if (preferredMove) {
      moves.sort(function (a, b) {
        const aPreferred = a.from === preferredMove.from && a.to === preferredMove.to && a.promotion === preferredMove.promotion;
        const bPreferred = b.from === preferredMove.from && b.to === preferredMove.to && b.promotion === preferredMove.promotion;
        return Number(bPreferred) - Number(aPreferred);
      });
    }

    let bestScore = -Infinity;
    let bestMoves = [];

    for (const move of moves) {
      checkTime(context);
      const child = Engine.applyMove(state, move).state;
      const givesCheck = Engine.inCheck(child, child.turn);
      const replies = givesCheck ? Engine.legalMoves(child) : null;
      let score;

      if (givesCheck && replies.length === 0) {
        score = MATE - 1;
      } else if (child.halfmove >= 100 || Engine.isInsufficientMaterial(child) ||
                 Engine.repetitionCount(historyKeys, Engine.positionKey(child)) >= 2) {
        score = 0;
      } else {
        // Root moves use a full window: fail-hard horizon scores must not be
        // mistaken for exact values when the root already has a strong move.
        score = -negamax(child, depth - 1, -Infinity, Infinity, 1, context);
      }

      if (noise) score += Math.random() * noise;
      if (score > bestScore) {
        bestScore = score;
        bestMoves = [move];
      } else if (score === bestScore) {
        bestMoves.push(move);
      }
    }

    // Medium occasionally chooses between essentially equal moves.
    const chosen = bestMoves.length ? bestMoves[Math.floor(Math.random() * bestMoves.length)] : null;
    return { move: chosen, score: bestScore, nodes: context.nodes };
  }

  function chooseMove(state, level, historyKeys) {
    const legal = Engine.legalMoves(state);
    if (!legal.length) return null;
    const keys = historyKeys || [Engine.positionKey(state)];
    const difficulty = level || "medium";

    if (difficulty === "easy") {
      const context = { nodes: 0, deadline: Date.now() + 400 };
      try {
        return completedSearch(state, 1, context, keys, 520, null).move;
      } catch (error) {
        if (!error.timeout) throw error;
        return legal[Math.floor(Math.random() * legal.length)];
      }
    }

    if (difficulty === "medium") {
      const context = { nodes: 0, deadline: Date.now() + 850 };
      try {
        return completedSearch(state, 2, context, keys, 28, null).move;
      } catch (error) {
        if (!error.timeout) throw error;
        return legal[Math.floor(Math.random() * legal.length)];
      }
    }

    const started = Date.now();
    const context = { nodes: 0, deadline: started + 1450 };
    let best = null;
    let previous = null;
    try {
      for (let depth = 1; depth <= 5; depth++) {
        const result = completedSearch(state, depth, context, keys, 0, previous);
        if (result.move) {
          best = result.move;
          previous = result.move;
        }
        if (result.score >= MATE - 10) break;
        if (Date.now() - started > 1000) break;
      }
    } catch (error) {
      if (!error.timeout) throw error;
    }
    return best || legal[Math.floor(Math.random() * legal.length)];
  }

  return {
    chooseMove,
    evaluateWhite,
    evaluateForSide
  };
});