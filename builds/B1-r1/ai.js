(function (root, factory) {
  if (typeof module === "object" && module.exports) {
    module.exports = factory(require("./chess-engine.js"));
  } else {
    root.ChessAI = factory(root.ChessEngine);
  }
})(typeof self !== "undefined" ? self : this, function (Engine) {
  "use strict";

  const VALUE = { p: 100, n: 320, b: 330, r: 500, q: 900, k: 0 };
  const MATE = 100000;
  const INF = 1000000;

  const TABLES = {
    p: [
      0, 0, 0, 0, 0, 0, 0, 0,
      50, 50, 50, 50, 50, 50, 50, 50,
      10, 10, 20, 30, 30, 20, 10, 10,
      5, 5, 10, 25, 25, 10, 5, 5,
      0, 0, 0, 22, 22, 0, 0, 0,
      5, -5, -10, 0, 0, -10, -5, 5,
      5, 10, 10, -20, -20, 10, 10, 5,
      0, 0, 0, 0, 0, 0, 0, 0,
    ],
    n: [
      -50, -40, -30, -30, -30, -30, -40, -50,
      -40, -20, 0, 5, 5, 0, -20, -40,
      -30, 5, 10, 15, 15, 10, 5, -30,
      -30, 0, 15, 20, 20, 15, 0, -30,
      -30, 5, 15, 20, 20, 15, 5, -30,
      -30, 0, 10, 15, 15, 10, 0, -30,
      -40, -20, 0, 0, 0, 0, -20, -40,
      -50, -40, -30, -30, -30, -30, -40, -50,
    ],
    b: [
      -20, -10, -10, -10, -10, -10, -10, -20,
      -10, 5, 0, 0, 0, 0, 5, -10,
      -10, 10, 10, 10, 10, 10, 10, -10,
      -10, 0, 10, 15, 15, 10, 0, -10,
      -10, 5, 5, 15, 15, 5, 5, -10,
      -10, 0, 5, 10, 10, 5, 0, -10,
      -10, 0, 0, 0, 0, 0, 0, -10,
      -20, -10, -10, -10, -10, -10, -10, -20,
    ],
    r: [
      0, 0, 0, 5, 5, 0, 0, 0,
      -5, 0, 0, 0, 0, 0, 0, -5,
      -5, 0, 0, 0, 0, 0, 0, -5,
      -5, 0, 0, 0, 0, 0, 0, -5,
      -5, 0, 0, 0, 0, 0, 0, -5,
      -5, 0, 0, 0, 0, 0, 0, -5,
      5, 10, 10, 10, 10, 10, 10, 5,
      0, 0, 0, 0, 0, 0, 0, 0,
    ],
    q: [
      -20, -10, -10, -5, -5, -10, -10, -20,
      -10, 0, 5, 0, 0, 0, 0, -10,
      -10, 5, 5, 5, 5, 5, 0, -10,
      0, 0, 5, 5, 5, 5, 0, -5,
      -5, 0, 5, 5, 5, 5, 0, -5,
      -10, 0, 5, 5, 5, 5, 0, -10,
      -10, 0, 0, 0, 0, 0, 0, -10,
      -20, -10, -10, -5, -5, -10, -10, -20,
    ],
    kMiddle: [
      -30, -40, -40, -50, -50, -40, -40, -30,
      -30, -40, -40, -50, -50, -40, -40, -30,
      -30, -40, -40, -50, -50, -40, -40, -30,
      -30, -40, -40, -50, -50, -40, -40, -30,
      -20, -30, -30, -40, -40, -30, -30, -20,
      -10, -20, -20, -20, -20, -20, -20, -10,
      20, 20, 0, 0, 0, 0, 20, 20,
      20, 30, 10, 0, 0, 10, 30, 20,
    ],
    kEnd: [
      -50, -30, -30, -30, -30, -30, -30, -50,
      -30, -10, 0, 0, 0, 0, -10, -30,
      -30, 0, 20, 30, 30, 20, 0, -30,
      -30, 0, 30, 45, 45, 30, 0, -30,
      -30, 0, 30, 45, 45, 30, 0, -30,
      -30, 0, 20, 30, 30, 20, 0, -30,
      -30, -10, 0, 0, 0, 0, -10, -30,
      -50, -30, -30, -30, -30, -30, -30, -50,
    ],
  };

  function mirror(index) {
    const rank = Math.floor(index / 8);
    const file = index % 8;
    return (7 - rank) * 8 + file;
  }

  function evaluateWhite(state) {
    const board = state.board;
    let score = 0;
    let nonPawnMaterial = 0;
    let whiteBishops = 0;
    let blackBishops = 0;
    const whitePawns = [];
    const blackPawns = [];

    for (let i = 0; i < 64; i++) {
      const piece = board[i];
      if (!piece) continue;
      const lower = piece.toLowerCase();
      const white = piece === piece.toUpperCase();
      if (lower !== "p" && lower !== "k") nonPawnMaterial += VALUE[lower];
      if (lower === "b") {
        if (white) whiteBishops++;
        else blackBishops++;
      }
      if (lower === "p") {
        if (white) whitePawns.push(i);
        else blackPawns.push(i);
      }
    }

    const endgame = nonPawnMaterial <= 2600;
    for (let i = 0; i < 64; i++) {
      const piece = board[i];
      if (!piece) continue;
      const lower = piece.toLowerCase();
      const white = piece === piece.toUpperCase();
      let positional = 0;
      if (lower === "k") {
        positional = endgame ? TABLES.kEnd[i] : TABLES.kMiddle[i];
      } else {
        positional = TABLES[lower][white ? i : mirror(i)];
      }
      score += white ? VALUE[lower] + positional : -(VALUE[lower] + positional);
    }

    if (whiteBishops >= 2) score += 28;
    if (blackBishops >= 2) score -= 28;

    const whiteFiles = Array(8).fill(0);
    const blackFiles = Array(8).fill(0);
    for (const i of whitePawns) whiteFiles[i % 8]++;
    for (const i of blackPawns) blackFiles[i % 8]++;

    const pawnStructure = (pawns, ownFiles, enemyFiles, white) => {
      let adjustment = 0;
      for (const i of pawns) {
        const rank = Math.floor(i / 8);
        const file = i % 8;
        if (ownFiles[file] > 1) adjustment -= 14;
        if (
          (file === 0 || ownFiles[file - 1] === 0) &&
          (file === 7 || ownFiles[file + 1] === 0)
        ) {
          adjustment -= 11;
        }

        let blocked = false;
        for (let enemy = 0; enemy < 64; enemy++) {
          if (!enemyFiles[enemy % 8]) continue;
          const enemyRank = Math.floor(enemy / 8);
          if (Math.abs((enemy % 8) - file) > 1) continue;
          if ((white && enemyRank < rank) || (!white && enemyRank > rank)) {
            blocked = true;
            break;
          }
        }
        if (!blocked) {
          const progress = white ? 6 - rank : rank - 1;
          const bonuses = [0, 5, 12, 25, 45, 75];
          adjustment += bonuses[Math.max(0, Math.min(5, progress))];
        }
      }
      return adjustment;
    };

    score += pawnStructure(whitePawns, whiteFiles, blackFiles, true);
    score -= pawnStructure(blackPawns, blackFiles, whiteFiles, false);
    score += state.turn === "w" ? 7 : -7;
    return score;
  }

  function evaluatePerspective(state) {
    const white = evaluateWhite(state);
    return state.turn === "w" ? white : -white;
  }

  function moveOrderScore(move) {
    let score = 0;
    if (move.captured) {
      score += 10 * (VALUE[move.captured.toLowerCase()] || 0) -
        (VALUE[move.piece.toLowerCase()] || 0);
    }
    if (move.enPassant) score += 90;
    if (move.promotion) score += 700 + (VALUE[move.promotion] || 0);
    if (move.castle) score += 40;
    return score;
  }

  function orderedMoves(state, capturesOnly) {
    let moves = Engine.generateLegalMoves(state);
    if (capturesOnly) {
      moves = moves.filter(
        (move) => move.captured || move.enPassant || move.promotion
      );
    }
    return moves.sort((a, b) => moveOrderScore(b) - moveOrderScore(a));
  }

  function createSearch(state, difficulty) {
    const settings =
      difficulty === "hard"
        ? { maxDepth: 4, time: 1500, noise: 0 }
        : difficulty === "medium"
          ? { maxDepth: 2, time: 900, noise: 14 }
          : { maxDepth: 1, time: 400, noise: 150 };

    let deadline = Date.now() + settings.time;
    let nodes = 0;
    let timedOut = false;

    function checkTime() {
      if ((nodes & 255) === 0 && Date.now() > deadline) timedOut = true;
      return timedOut;
    }

    function quiescence(current, alpha, beta, qDepth) {
      nodes++;
      if (checkTime()) return 0;
      if (current.halfmove >= 100 || Engine.isInsufficientMaterial(current)) return 0;

      const checked = Engine.isInCheck(current, current.turn);
      let stand = -INF;
      if (!checked) {
        stand = evaluatePerspective(current);
        if (stand >= beta) return stand;
        if (stand > alpha) alpha = stand;
        if (qDepth >= 6) return alpha;
      }

      const moves = orderedMoves(current, !checked);
      if (!moves.length) {
        if (checked) return -MATE + qDepth;
        return alpha;
      }

      for (const move of moves) {
        const next = Engine.applyMoveToState(Engine.cloneState(current), move);
        const score = -quiescence(next, -beta, -alpha, qDepth + 1);
        if (timedOut) return 0;
        if (score >= beta) return score;
        if (score > alpha) alpha = score;
      }
      return alpha;
    }

    function negamax(current, depth, alpha, beta, ply, checkExtensions) {
      nodes++;
      if (checkTime()) return 0;
      if (current.halfmove >= 100 || Engine.isInsufficientMaterial(current)) return 0;

      const checked = Engine.isInCheck(current, current.turn);
      if (depth <= 0 && !checked) return quiescence(current, alpha, beta, 0);
      if (depth <= 0 && checked && checkExtensions >= 3) {
        return evaluatePerspective(current);
      }

      const moves = orderedMoves(current, false);
      if (!moves.length) return checked ? -MATE + ply : 0;

      let best = -INF;
      for (const move of moves) {
        const next = Engine.applyMoveToState(Engine.cloneState(current), move);
        const nextDepth = depth > 0 ? depth - 1 : 0;
        const nextExtensions = depth > 0 ? checkExtensions : checkExtensions + 1;
        const score = -negamax(
          next,
          nextDepth,
          -beta,
          -alpha,
          ply + 1,
          nextExtensions
        );
        if (timedOut) return 0;
        if (score > best) best = score;
        if (score > alpha) alpha = score;
        if (alpha >= beta) break;
      }
      return best;
    }

    function rootSearch(depth, noise) {
      const current = state;
      const moves = orderedMoves(current, false);
      let bestMove = moves[0] || null;
      let bestScore = -INF;
      let alpha = -INF;

      for (const move of moves) {
        const next = Engine.applyMoveToState(Engine.cloneState(current), move);
        let score = -negamax(next, depth - 1, -INF, INF, 1, 0);
        if (timedOut) break;
        if (noise) score += (Math.random() * 2 - 1) * noise;
        score += Math.random() * 0.02;
        if (score > bestScore) {
          bestScore = score;
          bestMove = move;
        }
        if (score > alpha) alpha = score;
      }
      return { move: bestMove, score: bestScore, nodes };
    }

    let result;
    if (difficulty === "hard") {
      result = { move: Engine.generateLegalMoves(state)[0] || null, score: 0, nodes: 0 };
      for (let depth = 1; depth <= settings.maxDepth; depth++) {
        timedOut = false;
        const current = rootSearch(depth, 0);
        if (current.move) result = current;
        if (timedOut) break;
        if (Math.abs(result.score) > MATE - 1000) break;
      }
    } else {
      if (difficulty === "easy" && Math.random() < 0.28) {
        const legal = Engine.generateLegalMoves(state);
        result = {
          move: legal[Math.floor(Math.random() * legal.length)] || null,
          score: 0,
          nodes: 1,
        };
      } else {
        result = rootSearch(settings.maxDepth, settings.noise);
      }
    }

    return {
      move: result.move
        ? {
            from: Engine.squareName(result.move.from),
            to: Engine.squareName(result.move.to),
            promotion: result.move.promotion || null,
          }
        : null,
      score: result.score,
      nodes: result.nodes,
      depth:
        difficulty === "hard"
          ? settings.maxDepth
          : settings.maxDepth,
    };
  }

  function chooseMove(state, difficulty) {
    return createSearch(state, difficulty || "medium");
  }

  return {
    chooseMove,
    evaluate: evaluatePerspective,
    evaluateWhite,
  };
});
