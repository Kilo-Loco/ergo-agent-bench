(function (root, factory) {
  if (typeof module === "object" && module.exports) {
    module.exports = factory();
  } else {
    root.ChessEngine = factory();
  }
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  const START_FEN =
    "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";
  const FILES = "abcdefgh";
  const PROMOTIONS = ["q", "r", "b", "n"];

  function squareName(index) {
    return FILES[index % 8] + String(8 - Math.floor(index / 8));
  }

  function squareIndex(name) {
    if (typeof name === "number") return name;
    if (typeof name !== "string" || !/^[a-h][1-8]$/.test(name)) return -1;
    return (8 - Number(name[1])) * 8 + FILES.indexOf(name[0]);
  }

  function colorOf(piece) {
    if (!piece) return null;
    return piece === piece.toUpperCase() ? "w" : "b";
  }

  function opposite(color) {
    return color === "w" ? "b" : "w";
  }

  function cloneState(state) {
    return {
      board: state.board.slice(),
      turn: state.turn,
      castling: state.castling,
      ep: state.ep,
      halfmove: state.halfmove,
      fullmove: state.fullmove,
    };
  }

  function parseFen(fen) {
    const fields = String(fen || START_FEN).trim().split(/\s+/);
    if (fields.length < 4) throw new Error("Invalid FEN: " + fen);
    const board = [];
    const rows = fields[0].split("/");
    if (rows.length !== 8) throw new Error("Invalid FEN board: " + fen);

    for (const row of rows) {
      let width = 0;
      for (const char of row) {
        if (/^[1-8]$/.test(char)) {
          width += Number(char);
          for (let i = 0; i < Number(char); i++) board.push(null);
        } else if (/^[prnbqkPRNBQK]$/.test(char)) {
          board.push(char);
          width++;
        } else {
          throw new Error("Invalid FEN piece: " + char);
        }
      }
      if (width !== 8) throw new Error("Invalid FEN row: " + row);
    }

    let ep = null;
    if (fields[3] !== "-") {
      ep = squareIndex(fields[3]);
      if (ep < 0) throw new Error("Invalid en-passant square: " + fields[3]);
    }

    return {
      board,
      turn: fields[1] === "b" ? "b" : "w",
      castling: fields[2] === "-" ? "" : fields[2],
      ep,
      halfmove: Math.max(0, parseInt(fields[4] || "0", 10) || 0),
      fullmove: Math.max(1, parseInt(fields[5] || "1", 10) || 1),
    };
  }

  function toFen(state) {
    const rows = [];
    for (let rank = 0; rank < 8; rank++) {
      let row = "";
      let empty = 0;
      for (let file = 0; file < 8; file++) {
        const piece = state.board[rank * 8 + file];
        if (!piece) {
          empty++;
        } else {
          if (empty) row += empty;
          empty = 0;
          row += piece;
        }
      }
      if (empty) row += empty;
      rows.push(row);
    }
    return [
      rows.join("/"),
      state.turn,
      state.castling || "-",
      state.ep === null ? "-" : squareName(state.ep),
      state.halfmove,
      state.fullmove,
    ].join(" ");
  }

  function findKing(board, color) {
    const king = color === "w" ? "K" : "k";
    return board.indexOf(king);
  }

  function isSquareAttacked(state, square, byColor) {
    if (square < 0) return false;
    const board = state.board;
    const rank = Math.floor(square / 8);
    const file = square % 8;

    const pawnRank = rank + (byColor === "w" ? 1 : -1);
    if (pawnRank >= 0 && pawnRank < 8) {
      for (const df of [-1, 1]) {
        const pawnFile = file + df;
        if (pawnFile >= 0 && pawnFile < 8) {
          const piece = board[pawnRank * 8 + pawnFile];
          if (piece === (byColor === "w" ? "P" : "p")) return true;
        }
      }
    }

    const knight = byColor === "w" ? "N" : "n";
    const knightSteps = [
      [-2, -1],
      [-2, 1],
      [-1, -2],
      [-1, 2],
      [1, -2],
      [1, 2],
      [2, -1],
      [2, 1],
    ];
    for (const [dr, df] of knightSteps) {
      const r = rank + dr;
      const f = file + df;
      if (r >= 0 && r < 8 && f >= 0 && f < 8 && board[r * 8 + f] === knight) {
        return true;
      }
    }

    const king = byColor === "w" ? "K" : "k";
    for (let dr = -1; dr <= 1; dr++) {
      for (let df = -1; df <= 1; df++) {
        if (!dr && !df) continue;
        const r = rank + dr;
        const f = file + df;
        if (r >= 0 && r < 8 && f >= 0 && f < 8 && board[r * 8 + f] === king) {
          return true;
        }
      }
    }

    const rays = [
      { dirs: [[-1, 0], [1, 0], [0, -1], [0, 1]], pieces: byColor === "w" ? "RQ" : "rq" },
      { dirs: [[-1, -1], [-1, 1], [1, -1], [1, 1]], pieces: byColor === "w" ? "BQ" : "bq" },
    ];
    for (const ray of rays) {
      for (const [dr, df] of ray.dirs) {
        let r = rank + dr;
        let f = file + df;
        while (r >= 0 && r < 8 && f >= 0 && f < 8) {
          const piece = board[r * 8 + f];
          if (piece) {
            if (ray.pieces.includes(piece)) return true;
            break;
          }
          r += dr;
          f += df;
        }
      }
    }
    return false;
  }

  function isInCheck(state, color) {
    const kingAt = findKing(state.board, color || state.turn);
    return kingAt >= 0 && isSquareAttacked(state, kingAt, opposite(color || state.turn));
  }

  function makeMoveRecord(state, from, to, extra) {
    const piece = state.board[from];
    return Object.assign(
      {
        from,
        to,
        piece,
        captured: state.board[to] || null,
        promotion: null,
        enPassant: false,
        castle: null,
        double: false,
      },
      extra || {}
    );
  }

  function addPawnMove(moves, state, from, to, extra) {
    const rank = Math.floor(to / 8);
    if (rank === 0 || rank === 7) {
      for (const promotion of PROMOTIONS) {
        moves.push(makeMoveRecord(state, from, to, Object.assign({}, extra, { promotion })));
      }
    } else {
      moves.push(makeMoveRecord(state, from, to, extra));
    }
  }

  function castleTransitSafe(state, from, transit, king) {
    const copy = cloneState(state);
    copy.board[from] = null;
    copy.board[transit] = king;
    return !isSquareAttacked(copy, transit, opposite(state.turn));
  }

  function pseudoLegalMoves(state, onlyFrom) {
    const board = state.board;
    const turn = state.turn;
    const moves = [];
    const start = onlyFrom === undefined || onlyFrom === null ? 0 : onlyFrom;
    const end = onlyFrom === undefined || onlyFrom === null ? 63 : onlyFrom;

    for (let from = start; from <= end; from++) {
      const piece = board[from];
      if (!piece || colorOf(piece) !== turn) continue;
      const rank = Math.floor(from / 8);
      const file = from % 8;
      const lower = piece.toLowerCase();

      if (lower === "p") {
        const direction = turn === "w" ? -1 : 1;
        const startRank = turn === "w" ? 6 : 1;
        const oneRank = rank + direction;
        if (oneRank >= 0 && oneRank < 8) {
          const one = oneRank * 8 + file;
          if (!board[one]) {
            addPawnMove(moves, state, from, one);
            const twoRank = rank + direction * 2;
            const two = twoRank * 8 + file;
            if (rank === startRank && !board[two]) {
              moves.push(makeMoveRecord(state, from, two, { double: true }));
            }
          }
          for (const df of [-1, 1]) {
            const targetFile = file + df;
            if (targetFile < 0 || targetFile > 7) continue;
            const to = oneRank * 8 + targetFile;
            const target = board[to];
            if (target && colorOf(target) !== turn && target.toLowerCase() !== "k") {
              addPawnMove(moves, state, from, to);
            } else if (!target && to === state.ep) {
              const capturedAt = to + (turn === "w" ? 8 : -8);
              const capturedPawn = board[capturedAt];
              if (
                capturedPawn ===
                (turn === "w" ? "p" : "P")
              ) {
                moves.push(
                  makeMoveRecord(state, from, to, {
                    captured: capturedPawn,
                    enPassant: true,
                  })
                );
              }
            }
          }
        }
      } else if (lower === "n") {
        const steps = [
          [-2, -1],
          [-2, 1],
          [-1, -2],
          [-1, 2],
          [1, -2],
          [1, 2],
          [2, -1],
          [2, 1],
        ];
        for (const [dr, df] of steps) {
          const r = rank + dr;
          const f = file + df;
          if (r < 0 || r > 7 || f < 0 || f > 7) continue;
          const to = r * 8 + f;
          const target = board[to];
          if (!target || (colorOf(target) !== turn && target.toLowerCase() !== "k")) {
            moves.push(makeMoveRecord(state, from, to));
          }
        }
      } else if (lower === "b" || lower === "r" || lower === "q") {
        const directions = [];
        if (lower === "b" || lower === "q") {
          directions.push([-1, -1], [-1, 1], [1, -1], [1, 1]);
        }
        if (lower === "r" || lower === "q") {
          directions.push([-1, 0], [1, 0], [0, -1], [0, 1]);
        }
        for (const [dr, df] of directions) {
          let r = rank + dr;
          let f = file + df;
          while (r >= 0 && r < 8 && f >= 0 && f < 8) {
            const to = r * 8 + f;
            const target = board[to];
            if (!target) {
              moves.push(makeMoveRecord(state, from, to));
            } else {
              if (colorOf(target) !== turn && target.toLowerCase() !== "k") {
                moves.push(makeMoveRecord(state, from, to));
              }
              break;
            }
            r += dr;
            f += df;
          }
        }
      } else if (lower === "k") {
        for (let dr = -1; dr <= 1; dr++) {
          for (let df = -1; df <= 1; df++) {
            if (!dr && !df) continue;
            const r = rank + dr;
            const f = file + df;
            if (r < 0 || r > 7 || f < 0 || f > 7) continue;
            const to = r * 8 + f;
            const target = board[to];
            if (!target || (colorOf(target) !== turn && target.toLowerCase() !== "k")) {
              moves.push(makeMoveRecord(state, from, to));
            }
          }
        }

        const enemy = opposite(turn);
        if (
          turn === "w" &&
          from === 60 &&
          piece === "K" &&
          !isSquareAttacked(state, 60, enemy)
        ) {
          if (
            state.castling.includes("K") &&
            board[63] === "R" &&
            !board[61] &&
            !board[62] &&
            castleTransitSafe(state, 60, 61, "K")
          ) {
            moves.push(makeMoveRecord(state, 60, 62, { castle: "K" }));
          }
          if (
            state.castling.includes("Q") &&
            board[56] === "R" &&
            !board[59] &&
            !board[58] &&
            !board[57] &&
            castleTransitSafe(state, 60, 59, "K")
          ) {
            moves.push(makeMoveRecord(state, 60, 58, { castle: "Q" }));
          }
        } else if (
          turn === "b" &&
          from === 4 &&
          piece === "k" &&
          !isSquareAttacked(state, 4, enemy)
        ) {
          if (
            state.castling.includes("k") &&
            board[7] === "r" &&
            !board[5] &&
            !board[6] &&
            castleTransitSafe(state, 4, 5, "k")
          ) {
            moves.push(makeMoveRecord(state, 4, 6, { castle: "k" }));
          }
          if (
            state.castling.includes("q") &&
            board[0] === "r" &&
            !board[3] &&
            !board[2] &&
            !board[1] &&
            castleTransitSafe(state, 4, 3, "k")
          ) {
            moves.push(makeMoveRecord(state, 4, 2, { castle: "q" }));
          }
        }
      }
    }
    return moves;
  }

  function applyMoveToState(state, move) {
    const board = state.board;
    const piece = board[move.from];
    const turn = state.turn;
    const target = board[move.to];
    const isCapture = Boolean(target) || move.enPassant;

    board[move.from] = null;

    if (move.enPassant) {
      const capturedAt = move.to + (turn === "w" ? 8 : -8);
      board[capturedAt] = null;
    }

    if (move.castle === "K") {
      board[61] = board[63];
      board[63] = null;
    } else if (move.castle === "Q") {
      board[59] = board[56];
      board[56] = null;
    } else if (move.castle === "k") {
      board[5] = board[7];
      board[7] = null;
    } else if (move.castle === "q") {
      board[3] = board[0];
      board[0] = null;
    }

    let placed = piece;
    if (move.promotion) {
      placed = turn === "w" ? move.promotion.toUpperCase() : move.promotion;
    }
    board[move.to] = placed;

    if (piece === "K") {
      state.castling = state.castling.replace(/[KQ]/g, "");
    } else if (piece === "k") {
      state.castling = state.castling.replace(/[kq]/g, "");
    }
    if (move.from === 63 || move.to === 63) state.castling = state.castling.replace("K", "");
    if (move.from === 56 || move.to === 56) state.castling = state.castling.replace("Q", "");
    if (move.from === 7 || move.to === 7) state.castling = state.castling.replace("k", "");
    if (move.from === 0 || move.to === 0) state.castling = state.castling.replace("q", "");

    state.ep = null;
    if (move.double) state.ep = (move.from + move.to) / 2;

    if (piece.toLowerCase() === "p" || isCapture) state.halfmove = 0;
    else state.halfmove++;

    if (turn === "b") state.fullmove++;
    state.turn = opposite(turn);
    return state;
  }

  function generateLegalMoves(state, onlyFrom) {
    const legal = [];
    const turn = state.turn;
    const candidates = pseudoLegalMoves(state, onlyFrom);
    for (const move of candidates) {
      const next = applyMoveToState(cloneState(state), move);
      const kingAt = findKing(next.board, turn);
      if (kingAt >= 0 && !isSquareAttacked(next, kingAt, opposite(turn))) {
        legal.push(move);
      }
    }
    return legal;
  }

  function hasLegalEnPassant(state) {
    if (state.ep === null) return false;
    return generateLegalMoves(state).some((move) => move.enPassant);
  }

  function positionKey(state) {
    let placement = "";
    for (let i = 0; i < 64; i++) placement += state.board[i] || "~";
    const ep = hasLegalEnPassant(state) ? squareName(state.ep) : "-";
    return [placement, state.turn, state.castling || "-", ep].join("|");
  }

  function isInsufficientMaterial(state) {
    const board = state.board;
    const pieces = [];
    const bishops = [];
    for (let i = 0; i < 64; i++) {
      const piece = board[i];
      if (!piece || piece.toLowerCase() === "k") continue;
      pieces.push(piece);
      if (piece.toLowerCase() === "b") {
        bishops.push({
          color: colorOf(piece),
          squareColor: (Math.floor(i / 8) + (i % 8)) % 2,
        });
      }
    }

    if (pieces.length === 0) return true;
    if (pieces.length === 1 && /^[bnBN]$/.test(pieces[0])) return true;
    if (
      pieces.length > 0 &&
      pieces.every((piece) => piece.toLowerCase() === "b") &&
      bishops.every((bishop) => bishop.squareColor === bishops[0].squareColor)
    ) {
      return true;
    }
    return false;
  }

  function moveToSan(state, move, legalMoves) {
    const piece = state.board[move.from];
    const lower = piece.toLowerCase();
    const capture = Boolean(move.captured) || move.enPassant;
    let san = "";

    if (move.castle) {
      san = move.to > move.from ? "O-O" : "O-O-O";
    } else {
      if (lower === "p") {
        if (capture) san += FILES[move.from % 8] + "x";
        san += squareName(move.to);
        if (move.promotion) san += "=" + move.promotion.toUpperCase();
      } else {
        san += lower.toUpperCase();
        const alternatives = (legalMoves || generateLegalMoves(state)).filter(
          (other) =>
            other.from !== move.from &&
            other.to === move.to &&
            other.piece.toLowerCase() === lower
        );
        if (alternatives.length) {
          const sameFile = alternatives.some(
            (other) => other.from % 8 === move.from % 8
          );
          const sameRank = alternatives.some(
            (other) => Math.floor(other.from / 8) === Math.floor(move.from / 8)
          );
          if (!sameFile) san += FILES[move.from % 8];
          else if (!sameRank) san += String(8 - Math.floor(move.from / 8));
          else san += squareName(move.from);
        }
        if (capture) san += "x";
        san += squareName(move.to);
      }
    }

    const next = applyMoveToState(cloneState(state), move);
    if (isInCheck(next, next.turn)) {
      san += generateLegalMoves(next).length === 0 ? "#" : "+";
    }
    return san;
  }

  class ChessGame {
    constructor(fen) {
      this.initialFen = fen || START_FEN;
      this.state = parseFen(this.initialFen);
      this.history = [];
      this.positionCounts = new Map();
      this.lastOutcome = null;
      this._countPosition();
      this.lastOutcome = this.getOutcome();
    }

    _countPosition() {
      const key = positionKey(this.state);
      const count = (this.positionCounts.get(key) || 0) + 1;
      this.positionCounts.set(key, count);
      return count;
    }

    get turn() {
      return this.state.turn;
    }

    get board() {
      return this.state.board.slice();
    }

    get fen() {
      return toFen(this.state);
    }

    moves(from) {
      const fromIndex = from === undefined ? null : squareIndex(from);
      if (from !== undefined && (fromIndex < 0 || fromIndex > 63)) return [];
      return generateLegalMoves(this.state, fromIndex).map((move) => ({
        from: squareName(move.from),
        to: squareName(move.to),
        piece: move.piece,
        captured: move.captured,
        promotion: move.promotion,
        enPassant: move.enPassant,
        castle: move.castle,
        double: move.double,
      }));
    }

    move(from, to, promotion) {
      const fromIndex = squareIndex(from);
      const toIndex = squareIndex(to);
      if (fromIndex < 0 || toIndex < 0) throw new Error("Invalid move square");

      let candidates = generateLegalMoves(this.state, fromIndex).filter(
        (move) => move.to === toIndex
      );
      if (!candidates.length) {
        return { ok: false, error: "Illegal move", from, to };
      }

      const promotionMoves = candidates.filter((move) => move.promotion);
      let chosen;
      if (promotionMoves.length) {
        const wanted = String(promotion || "q").toLowerCase();
        chosen = promotionMoves.find((move) => move.promotion === wanted);
        if (!chosen) return { ok: false, error: "Choose a promotion piece", from, to };
      } else {
        chosen = candidates[0];
      }

      const before = cloneState(this.state);
      const countsBefore = new Map(this.positionCounts);
      const legalMoves = generateLegalMoves(this.state);
      const san = moveToSan(this.state, chosen, legalMoves);

      applyMoveToState(this.state, chosen);
      this.history.push({
        before,
        move: Object.assign({}, chosen),
        san,
        countsBefore,
      });
      this._countPosition();
      this.lastOutcome = this.getOutcome();

      return {
        ok: true,
        from: squareName(chosen.from),
        to: squareName(chosen.to),
        piece: chosen.piece,
        captured: chosen.captured,
        promotion: chosen.promotion,
        enPassant: chosen.enPassant,
        castle: chosen.castle,
        san,
        outcome: this.lastOutcome,
      };
    }

    undo() {
      const entry = this.history.pop();
      if (!entry) return null;
      this.state = cloneState(entry.before);
      this.positionCounts = new Map(entry.countsBefore);
      this.lastOutcome = this.getOutcome();
      return {
        from: squareName(entry.move.from),
        to: squareName(entry.move.to),
        san: entry.san,
      };
    }

    reset() {
      this.state = parseFen(this.initialFen);
      this.history = [];
      this.positionCounts = new Map();
      this._countPosition();
      this.lastOutcome = this.getOutcome();
    }

    getOutcome() {
      const legal = generateLegalMoves(this.state);
      const checked = isInCheck(this.state, this.state.turn);
      if (legal.length === 0) {
        if (checked) {
          const winner = opposite(this.state.turn);
          return {
            type: "checkmate",
            winner,
            draw: false,
            message:
              winner === "w"
                ? "Checkmate — White wins"
                : "Checkmate — Black wins",
          };
        }
        return {
          type: "stalemate",
          winner: null,
          draw: true,
          message: "Draw — Stalemate",
        };
      }

      if (this.state.halfmove >= 100) {
        return {
          type: "fifty-move",
          winner: null,
          draw: true,
          message: "Draw — Fifty-move rule",
        };
      }

      const repetitions = this.positionCounts.get(positionKey(this.state)) || 0;
      if (repetitions >= 3) {
        return {
          type: "threefold",
          winner: null,
          draw: true,
          message: "Draw — Threefold repetition",
        };
      }

      if (isInsufficientMaterial(this.state)) {
        return {
          type: "insufficient-material",
          winner: null,
          draw: true,
          message: "Draw — Insufficient material",
        };
      }

      return null;
    }

    inCheck(color) {
      return isInCheck(this.state, color || this.state.turn);
    }

    get repetitionCount() {
      return this.positionCounts.get(positionKey(this.state)) || 0;
    }
  }

  return {
    START_FEN,
    PROMOTIONS,
    ChessGame,
    squareName,
    squareIndex,
    colorOf,
    opposite,
    cloneState,
    parseFen,
    toFen,
    isSquareAttacked,
    isInCheck,
    isInsufficientMaterial,
    generateLegalMoves,
    applyMoveToState,
    positionKey,
    moveToSan,
  };
});
