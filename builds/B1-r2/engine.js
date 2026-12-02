/* Computer opponent: alpha-beta search with iterative deepening. */
(function (root, factory) {
  const api = factory(root.ChessCore || (typeof require !== "undefined" ? require("./chess-core.js") : null));
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.ChessEngine = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function (Core) {
  "use strict";

  if (!Core) throw new Error("ChessCore must be loaded before ChessEngine");

  const VALUE = { p: 100, n: 320, b: 335, r: 500, q: 900, k: 0 };
  const MATE = 100000;
  const INF = 1000000;
  const TIMEOUT = "search-timeout";

  // Tables are written from rank 8 to rank 1, from White's perspective.
  const TABLES = {
    p: [
      0, 0, 0, 0, 0, 0, 0, 0,
      45, 50, 50, 55, 55, 50, 50, 45,
      12, 16, 20, 28, 28, 20, 16, 12,
      5, 8, 14, 22, 22, 14, 8, 5,
      2, 5, 10, 18, 18, 10, 5, 2,
      3, 2, 6, 12, 12, 6, 2, 3,
      4, 6, 8, -8, -8, 8, 6, 4,
      0, 0, 0, 0, 0, 0, 0, 0
    ],
    n: [
      -45, -35, -25, -25, -25, -25, -35, -45,
      -35, -15, 0, 5, 5, 0, -15, -35,
      -25, 5, 15, 20, 20, 15, 5, -25,
      -25, 5, 20, 28, 28, 20, 5, -25,
      -25, 5, 20, 28, 28, 20, 5, -25,
      -25, 5, 15, 20, 20, 15, 5, -25,
      -35, -15, 0, 5, 5, 0, -15, -35,
      -45, -35, -25, -25, -25, -25, -35, -45
    ],
    b: [
      -20, -10, -10, -10, -10, -10, -10, -20,
      -10, 8, 0, 5, 5, 0, 8, -10,
      -10, 5, 10, 12, 12, 10, 5, -10,
      -10, 5, 12, 18, 18, 12, 5, -10,
      -10, 5, 12, 18, 18, 12, 5, -10,
      -10, 5, 10, 12, 12, 10, 5, -10,
      -10, 8, 0, 5, 5, 0, 8, -10,
      -20, -10, -10, -10, -10, -10, -10, -20
    ],
    r: [
      0, 0, 5, 10, 10, 5, 0, 0,
      -5, 0, 0, 5, 5, 0, 0, -5,
      -5, 0, 0, 5, 5, 0, 0, -5,
      -5, 0, 0, 5, 5, 0, 0, -5,
      -5, 0, 0, 5, 5, 0, 0, -5,
      -5, 0, 0, 5, 5, 0, 0, -5,
      8, 12, 12, 12, 12, 12, 12, 8,
      0, 0, 5, 10, 10, 5, 0, 0
    ],
    q: [
      -20, -10, -10, -5, -5, -10, -10, -20,
      -10, 0, 5, 0, 0, 0, 0, -10,
      -10, 5, 5, 5, 5, 5, 0, -10,
      -5, 0, 5, 5, 5, 5, 0, -5,
      -5, 0, 5, 5, 5, 5, 0, -5,
      -10, 0, 5, 5, 5, 5, 0, -10,
      -10, 0, 0, 0, 0, 0, 0, -10,
      -20, -10, -10, -5, -5, -10, -10, -20
    ],
    kMiddle: [
      -35, -45, -45, -50, -50, -45, -45, -35,
      -30, -35, -40, -45, -45, -40, -35, -30,
      -25, -30, -35, -40, -40, -35, -30, -25,
      -20, -20, -25, -30, -30, -25, -20, -20,
      -10, -10, -15, -20, -20, -15, -10, -10,
      5, 0, -5, -10, -10, -5, 0, 5,
      18, 22, 12, 0, 0, 12, 22, 18,
      24, 30, 18, 0, 12, 18, 30, 24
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

  function tableIndex(sq, color) {
    const file = Core.fileOf(sq);
    const rank = Core.rankOf(sq);
    return color === Core.WHITE ? (7 - rank) * 8 + file : rank * 8 + file;
  }

  function evaluateWhite(state) {
    let score = 0;
    let whiteBishops = 0;
    let blackBishops = 0;
    let nonPawnMaterial = 0;
    const board = state.board;

    for (let sq = 0; sq < 128; sq++) {
      if (!Core.onBoard(sq)) continue;
      const piece = board[sq];
      if (!piece) continue;
      const color = Core.colorOf(piece);
      const type = Core.typeOf(piece);
      if (type !== "p" && type !== "k") nonPawnMaterial += VALUE[type];
      if (type === "b") {
        if (color === Core.WHITE) whiteBishops++;
        else blackBishops++;
      }
      let positional = 0;
      if (type === "k") {
        const table = nonPawnMaterial <= 1300 ? TABLES.kEnd : TABLES.kMiddle;
        positional = table[tableIndex(sq, color)];
      } else positional = TABLES[type][tableIndex(sq, color)];
      const value = VALUE[type] + positional;
      score += color === Core.WHITE ? value : -value;
    }

    if (whiteBishops >= 2) score += 28;
    if (blackBishops >= 2) score -= 28;

    // Small bonuses for central pawn presence and developed minor pieces.
    const centerSquares = [51, 52, 67, 68];
    for (const sq of centerSquares) {
      const piece = board[sq];
      if (!piece) continue;
      const bonus = Core.typeOf(piece) === "p" ? 10 : 4;
      score += Core.colorOf(piece) === Core.WHITE ? bonus : -bonus;
    }

    // A tiny tempo term helps avoid aimless shuffling in equal positions.
    score += state.turn === Core.WHITE ? 4 : -4;
    return score;
  }

  function evaluateForSide(state) {
    const white = evaluateWhite(state);
    return state.turn === Core.WHITE ? white : -white;
  }

  function moveOrderScore(move, ply, killers, historyTable) {
    let score = 0;
    if (move.captured) {
      const victim = VALUE[Core.typeOf(move.captured)] || 0;
      const attacker = VALUE[Core.typeOf(move.piece)] || 0;
      score += 10000 + victim * 16 - attacker;
    }
    if (move.promotion) score += 8000 + VALUE[move.promotion];
    if (move.castle) score += 120;
    if (killers[ply] && killers[ply][0] === move) score += 80;
    if (killers[ply] && killers[ply][1] === move) score += 70;
    const key = move.from * 128 + move.to;
    score += historyTable[key] || 0;
    return score;
  }

  function orderMoves(moves, ply, killers, historyTable) {
    return moves.map((move) => ({
      move,
      score: moveOrderScore(move, ply, killers, historyTable)
    })).sort((a, b) => b.score - a.score).map((entry) => entry.move);
  }

  function sameMove(a, b) {
    return a && b && a.from === b.from && a.to === b.to &&
      (a.promotion || null) === (b.promotion || null);
  }

  function makeContext(level, historyCounts) {
    const settings = {
      easy: { maxDepth: 1, time: 250, quiescence: false, jitter: 65 },
      medium: { maxDepth: 3, time: 600, quiescence: true, jitter: 10 },
      hard: { maxDepth: 5, time: 1400, quiescence: true, jitter: 0 }
    };
    const selected = settings[level] || settings.medium;
    return {
      level,
      maxDepth: selected.maxDepth,
      deadline: (typeof performance !== "undefined" ? performance.now() : Date.now()) + selected.time,
      quiescence: selected.quiescence,
      jitter: selected.jitter,
      nodes: 0,
      killers: Array.from({ length: 64 }, () => []),
      historyTable: Object.create(null),
      repetitionHistory: historyCounts || new Map(),
      pathCounts: new Map()
    };
  }

  function checkClock(ctx) {
    ctx.nodes++;
    if ((ctx.nodes & 511) === 0) {
      const now = typeof performance !== "undefined" ? performance.now() : Date.now();
      if (now >= ctx.deadline) throw new Error(TIMEOUT);
    }
  }

  function repetitionWouldDraw(next, ctx) {
    if (next.halfmove < 4) return false;
    const key = Core.positionKey(next);
    const count = (ctx.repetitionHistory.get(key) || 0) + (ctx.pathCounts.get(key) || 0) + 1;
    return count >= 3;
  }

  function pushPath(next, ctx) {
    if (next.halfmove < 4) return null;
    const key = Core.positionKey(next);
    ctx.pathCounts.set(key, (ctx.pathCounts.get(key) || 0) + 1);
    return key;
  }

  function popPath(key, ctx) {
    if (!key) return;
    const count = ctx.pathCounts.get(key) || 0;
    if (count <= 1) ctx.pathCounts.delete(key);
    else ctx.pathCounts.set(key, count - 1);
  }

  function quiescence(state, alpha, beta, ctx, ply) {
    checkClock(ctx);
    if (state.halfmove >= 100 || Core.isInsufficientMaterial(state)) return 0;

    const check = Core.isInCheck(state, state.turn);
    const legal = Core.generateLegalMoves(state);
    if (legal.length === 0) return check ? -MATE + ply : 0;

    if (!check) {
      const standPat = evaluateForSide(state);
      if (standPat >= beta) return standPat;
      if (standPat > alpha) alpha = standPat;
    }
    if (ply >= 63) return evaluateForSide(state);

    let moves = check ? legal : legal.filter((move) => move.captured || move.promotion);
    moves = orderMoves(moves, ply, ctx.killers, ctx.historyTable);
    for (const move of moves) {
      const next = Core.applyMove(state, move);
      const score = -quiescence(next, -beta, -alpha, ctx, ply + 1);
      if (score >= beta) return score;
      if (score > alpha) alpha = score;
    }
    return alpha;
  }

  function negamax(state, depth, alpha, beta, ctx, ply) {
    checkClock(ctx);
    if (state.halfmove >= 100 || Core.isInsufficientMaterial(state)) return 0;

    const check = Core.isInCheck(state, state.turn);
    const legal = Core.generateLegalMoves(state);
    if (legal.length === 0) return check ? -MATE + ply : 0;
    if (depth <= 0) {
      return ctx.quiescence ? quiescence(state, alpha, beta, ctx, ply) : evaluateForSide(state);
    }
    if (ply >= 63) return evaluateForSide(state);

    let best = -INF;
    const moves = orderMoves(legal, ply, ctx.killers, ctx.historyTable);
    for (const move of moves) {
      const next = Core.applyMove(state, move);
      let score;
      if (repetitionWouldDraw(next, ctx)) score = 0;
      else {
        const pathKey = pushPath(next, ctx);
        score = -negamax(next, depth - 1, -beta, -alpha, ctx, ply + 1);
        popPath(pathKey, ctx);
      }

      if (score > best) best = score;
      if (score > alpha) alpha = score;
      if (alpha >= beta) {
        if (!move.captured && !move.promotion) {
          const slots = ctx.killers[ply];
          if (!slots.some((killer) => sameMove(killer, move))) {
            slots[1] = slots[0];
            slots[0] = move;
          }
          const key = move.from * 128 + move.to;
          ctx.historyTable[key] = (ctx.historyTable[key] || 0) + depth * depth;
        }
        break;
      }
    }
    return best;
  }

  function rootSearch(state, depth, ctx, preferredMove) {
    const legal = Core.generateLegalMoves(state);
    const moves = orderMoves(legal, 0, ctx.killers, ctx.historyTable);
    if (preferredMove) {
      moves.sort((a, b) => (sameMove(b, preferredMove) ? 1 : 0) - (sameMove(a, preferredMove) ? 1 : 0));
    }

    let bestMove = moves[0];
    let bestScore = -INF;
    let alpha = -INF;
    const beta = INF;

    for (const move of moves) {
      const next = Core.applyMove(state, move);
      let score;
      if (repetitionWouldDraw(next, ctx)) score = 0;
      else {
        const pathKey = pushPath(next, ctx);
        score = -negamax(next, depth - 1, -beta, -alpha, ctx, 1);
        popPath(pathKey, ctx);
      }
      if (ctx.jitter && depth === 1) {
        score += (Math.random() * 2 - 1) * ctx.jitter;
      }
      if (score > bestScore) {
        bestScore = score;
        bestMove = move;
      }
      if (score > alpha) alpha = score;
    }
    return { move: bestMove, score: bestScore };
  }

  function chooseMove(state, level, repetitionHistory) {
    const legal = Core.generateLegalMoves(state);
    if (legal.length === 0) return null;
    if (legal.length === 1) return legal[0];

    level = level || "medium";
    if (level === "easy" && Math.random() < 0.22) {
      return legal[Math.floor(Math.random() * legal.length)];
    }

    const ctx = makeContext(level, repetitionHistory);
    let best = legal[0];
    const maxDepth = ctx.maxDepth;

    if (level === "easy") {
      try {
        return rootSearch(state, 1, ctx, null).move;
      } catch (error) {
        if (error.message !== TIMEOUT) throw error;
        return best;
      }
    }

    for (let depth = 1; depth <= maxDepth; depth++) {
      try {
        const result = rootSearch(state, depth, ctx, best);
        best = result.move;
        // A forced mate cannot be improved upon; deeper searches only add cost.
        if (result.score >= MATE - 100) break;
      } catch (error) {
        if (error.message !== TIMEOUT) throw error;
        break;
      }
    }
    return best;
  }

  return {
    VALUE,
    evaluateWhite,
    evaluateForSide,
    chooseMove,
    // Exposed for diagnostics and repeatable tests.
    _search: rootSearch,
    _makeContext: makeContext
  };
});
