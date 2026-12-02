(function (root, factory) {
  if (typeof module === "object" && module.exports) {
    module.exports = factory();
  } else {
    root.ChessEngine = factory();
  }
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  const WHITE = "w";
  const BLACK = "b";
  const FILES = "abcdefgh";
  const PIECE_VALUES = { p: 100, n: 320, b: 330, r: 500, q: 900, k: 0 };

  function initialState() {
    return {
      board: [
        "r", "n", "b", "q", "k", "b", "n", "r",
        "p", "p", "p", "p", "p", "p", "p", "p",
        null, null, null, null, null, null, null, null,
        null, null, null, null, null, null, null, null,
        null, null, null, null, null, null, null, null,
        null, null, null, null, null, null, null, null,
        "P", "P", "P", "P", "P", "P", "P", "P",
        "R", "N", "B", "Q", "K", "B", "N", "R"
      ],
      turn: WHITE,
      castling: "KQkq",
      ep: null,
      halfmove: 0,
      fullmove: 1
    };
  }

  function cloneState(state) {
    return {
      board: state.board.slice(),
      turn: state.turn,
      castling: state.castling,
      ep: state.ep,
      halfmove: state.halfmove,
      fullmove: state.fullmove
    };
  }

  function colorOf(piece) {
    if (!piece) return null;
    return piece === piece.toUpperCase() ? WHITE : BLACK;
  }

  function opposite(color) {
    return color === WHITE ? BLACK : WHITE;
  }

  function rowOf(square) {
    return Math.floor(square / 8);
  }

  function colOf(square) {
    return square % 8;
  }

  function onBoard(row, col) {
    return row >= 0 && row < 8 && col >= 0 && col < 8;
  }

  function squareName(square) {
    if (square === null || square === undefined || square < 0 || square > 63) return "-";
    return FILES[colOf(square)] + (8 - rowOf(square));
  }

  function parseSquare(name) {
    if (!name || name.length < 2) return null;
    const col = FILES.indexOf(name[0].toLowerCase());
    const rank = Number(name[1]);
    if (col < 0 || rank < 1 || rank > 8) return null;
    return (8 - rank) * 8 + col;
  }

  function removeCastlingRight(rights, flag) {
    return rights.indexOf(flag) === -1 ? rights : rights.replace(flag, "");
  }

  function isSquareAttacked(state, square, byColor) {
    const board = state.board;
    const row = rowOf(square);
    const col = colOf(square);

    // Look backwards from the target square to find attacking pawns.
    const pawnRow = row + (byColor === WHITE ? 1 : -1);
    if (pawnRow >= 0 && pawnRow < 8) {
      const pawn = byColor === WHITE ? "P" : "p";
      for (const dc of [-1, 1]) {
        const pawnCol = col + dc;
        if (onBoard(pawnRow, pawnCol) && board[pawnRow * 8 + pawnCol] === pawn) {
          return true;
        }
      }
    }

    const knight = byColor === WHITE ? "N" : "n";
    const knightSteps = [
      [-2, -1], [-2, 1], [-1, -2], [-1, 2],
      [1, -2], [1, 2], [2, -1], [2, 1]
    ];
    for (const step of knightSteps) {
      const r = row + step[0];
      const c = col + step[1];
      if (onBoard(r, c) && board[r * 8 + c] === knight) return true;
    }

    const king = byColor === WHITE ? "K" : "k";
    for (let dr = -1; dr <= 1; dr++) {
      for (let dc = -1; dc <= 1; dc++) {
        if (!dr && !dc) continue;
        const r = row + dr;
        const c = col + dc;
        if (onBoard(r, c) && board[r * 8 + c] === king) return true;
      }
    }

    const bishop = byColor === WHITE ? "B" : "b";
    const rook = byColor === WHITE ? "R" : "r";
    const queen = byColor === WHITE ? "Q" : "q";

    const diagonalDirs = [[-1, -1], [-1, 1], [1, -1], [1, 1]];
    for (const dir of diagonalDirs) {
      let r = row + dir[0];
      let c = col + dir[1];
      while (onBoard(r, c)) {
        const piece = board[r * 8 + c];
        if (piece) {
          if (piece === bishop || piece === queen) return true;
          break;
        }
        r += dir[0];
        c += dir[1];
      }
    }

    const straightDirs = [[-1, 0], [1, 0], [0, -1], [0, 1]];
    for (const dir of straightDirs) {
      let r = row + dir[0];
      let c = col + dir[1];
      while (onBoard(r, c)) {
        const piece = board[r * 8 + c];
        if (piece) {
          if (piece === rook || piece === queen) return true;
          break;
        }
        r += dir[0];
        c += dir[1];
      }
    }

    return false;
  }

  function inCheck(state, color) {
    const king = color === WHITE ? "K" : "k";
    const square = state.board.indexOf(king);
    if (square === -1) return true;
    return isSquareAttacked(state, square, opposite(color));
  }

  function addPawnMove(moves, from, to, promotionRank, extra) {
    if (rowOf(to) === promotionRank) {
      for (const promotion of ["q", "r", "b", "n"]) {
        moves.push(Object.assign({ from, to, promotion }, extra));
      }
    } else {
      moves.push(Object.assign({ from, to, promotion: null }, extra));
    }
  }

  function pseudoMoves(state, from, includeCastling) {
    const board = state.board;
    const piece = board[from];
    if (!piece) return [];
    const color = colorOf(piece);
    if (color !== state.turn) return [];

    const moves = [];
    const row = rowOf(from);
    const col = colOf(from);
    const lower = piece.toLowerCase();

    if (lower === "p") {
      const direction = color === WHITE ? -1 : 1;
      const startRow = color === WHITE ? 6 : 1;
      const promotionRank = color === WHITE ? 0 : 7;
      const oneRow = row + direction;

      if (onBoard(oneRow, col) && !board[oneRow * 8 + col]) {
        const oneTo = oneRow * 8 + col;
        addPawnMove(moves, from, oneTo, promotionRank);
        const twoRow = row + direction * 2;
        if (row === startRow && !board[twoRow * 8 + col]) {
          moves.push({ from, to: twoRow * 8 + col, promotion: null, doublePawn: true });
        }
      }

      for (const dc of [-1, 1]) {
        const r = row + direction;
        const c = col + dc;
        if (!onBoard(r, c)) continue;
        const to = r * 8 + c;
        const target = board[to];
        if (target && colorOf(target) !== color && target.toLowerCase() !== "k") {
          addPawnMove(moves, from, to, promotionRank);
        } else if (!target && state.ep === to && c !== col) {
          const capturedSquare = to + (color === WHITE ? 8 : -8);
          const capturedPawn = board[capturedSquare];
          if (capturedPawn === (color === WHITE ? "p" : "P")) {
            addPawnMove(moves, from, to, promotionRank, { enPassant: true });
          }
        }
      }
      return moves;
    }

    if (lower === "n") {
      const steps = [
        [-2, -1], [-2, 1], [-1, -2], [-1, 2],
        [1, -2], [1, 2], [2, -1], [2, 1]
      ];
      for (const step of steps) {
        const r = row + step[0];
        const c = col + step[1];
        if (!onBoard(r, c)) continue;
        const to = r * 8 + c;
        const target = board[to];
        if (!target || (colorOf(target) !== color && target.toLowerCase() !== "k")) {
          moves.push({ from, to, promotion: null });
        }
      }
      return moves;
    }

    if (lower === "b" || lower === "r" || lower === "q") {
      const directions = [];
      if (lower === "b" || lower === "q") {
        directions.push([-1, -1], [-1, 1], [1, -1], [1, 1]);
      }
      if (lower === "r" || lower === "q") {
        directions.push([-1, 0], [1, 0], [0, -1], [0, 1]);
      }
      for (const dir of directions) {
        let r = row + dir[0];
        let c = col + dir[1];
        while (onBoard(r, c)) {
          const to = r * 8 + c;
          const target = board[to];
          if (!target) {
            moves.push({ from, to, promotion: null });
          } else {
            if (colorOf(target) !== color && target.toLowerCase() !== "k") {
              moves.push({ from, to, promotion: null });
            }
            break;
          }
          r += dir[0];
          c += dir[1];
        }
      }
      return moves;
    }

    if (lower === "k") {
      for (let dr = -1; dr <= 1; dr++) {
        for (let dc = -1; dc <= 1; dc++) {
          if (!dr && !dc) continue;
          const r = row + dr;
          const c = col + dc;
          if (!onBoard(r, c)) continue;
          const to = r * 8 + c;
          const target = board[to];
          if (!target || (colorOf(target) !== color && target.toLowerCase() !== "k")) {
            moves.push({ from, to, promotion: null });
          }
        }
      }

      if (includeCastling !== false) {
        const enemy = opposite(color);
        const home = color === WHITE ? 60 : 4;
        const kingPiece = color === WHITE ? "K" : "k";
        const rookPiece = color === WHITE ? "R" : "r";
        if (from === home && piece === kingPiece && !isSquareAttacked(state, home, enemy)) {
          const kingSideFlag = color === WHITE ? "K" : "k";
          const queenSideFlag = color === WHITE ? "Q" : "q";
          if (
            state.castling.indexOf(kingSideFlag) !== -1 &&
            board[home + 3] === rookPiece &&
            !board[home + 1] && !board[home + 2]
          ) {
            moves.push({ from, to: home + 2, promotion: null, castle: "K" });
          }
          if (
            state.castling.indexOf(queenSideFlag) !== -1 &&
            board[home - 4] === rookPiece &&
            !board[home - 1] && !board[home - 2] && !board[home - 3]
          ) {
            moves.push({ from, to: home - 2, promotion: null, castle: "Q" });
          }
        }
      }
    }

    return moves;
  }

  function applyMove(state, move) {
    const next = cloneState(state);
    const board = next.board;
    const piece = board[move.from];
    const color = colorOf(piece);
    const target = board[move.to];
    let captured = target;
    let capturedSquare = move.to;
    const isPawn = piece.toLowerCase() === "p";
    const isCapture = Boolean(target) || Boolean(move.enPassant);

    board[move.from] = null;

    if (move.enPassant || (isPawn && move.to === state.ep && !target && colOf(move.from) !== colOf(move.to))) {
      capturedSquare = move.to + (color === WHITE ? 8 : -8);
      captured = board[capturedSquare];
      board[capturedSquare] = null;
    }

    board[move.to] = move.promotion
      ? (color === WHITE ? move.promotion.toUpperCase() : move.promotion.toLowerCase())
      : piece;

    if (piece === "K") {
      next.castling = removeCastlingRight(removeCastlingRight(next.castling, "K"), "Q");
    } else if (piece === "k") {
      next.castling = removeCastlingRight(removeCastlingRight(next.castling, "k"), "q");
    }

    const rookRights = [
      [63, "K"], [56, "Q"], [7, "k"], [0, "q"]
    ];
    for (const entry of rookRights) {
      if (move.from === entry[0] || move.to === entry[0]) {
        next.castling = removeCastlingRight(next.castling, entry[1]);
      }
    }

    if (move.castle === "K" || (piece.toLowerCase() === "k" && move.to - move.from === 2)) {
      const home = color === WHITE ? 60 : 4;
      board[home + 1] = board[home + 3];
      board[home + 3] = null;
    } else if (move.castle === "Q" || (piece.toLowerCase() === "k" && move.from - move.to === 2)) {
      const home = color === WHITE ? 60 : 4;
      board[home - 1] = board[home - 4];
      board[home - 4] = null;
    }

    next.ep = null;
    if (isPawn && Math.abs(move.to - move.from) === 16) {
      next.ep = (move.to + move.from) / 2;
    }

    next.halfmove = (isPawn || isCapture) ? 0 : state.halfmove + 1;
    if (state.turn === BLACK) next.fullmove += 1;
    next.turn = opposite(state.turn);

    return {
      state: next,
      info: {
        from: move.from,
        to: move.to,
        piece,
        color,
        captured,
        capturedSquare,
        promotion: move.promotion || null,
        enPassant: Boolean(move.enPassant),
        castle: move.castle || null,
        isCapture: Boolean(isCapture),
        isCheck: inCheck(next, next.turn)
      }
    };
  }

  function kingStepState(state, from, to) {
    const copy = cloneState(state);
    copy.board[to] = copy.board[from];
    copy.board[from] = null;
    return copy;
  }

  function legalMoves(state, onlyFrom) {
    const color = state.turn;
    const enemy = opposite(color);
    const result = [];
    const moves = pseudoMoves(state, onlyFrom === undefined ? -1 : onlyFrom, true);

    if (onlyFrom === undefined) {
      // pseudoMoves is intentionally square-oriented; build the complete list here.
      moves.length = 0;
      for (let from = 0; from < 64; from++) {
        if (state.board[from] && colorOf(state.board[from]) === color) {
          const pieceMoves = pseudoMoves(state, from, true);
          for (const move of pieceMoves) moves.push(move);
        }
      }
    }

    for (const move of moves) {
      if (move.castle) {
        const home = color === WHITE ? 60 : 4;
        if (move.from !== home || inCheck(state, color)) continue;
        const intermediate = move.castle === "K" ? home + 1 : home - 1;
        if (isSquareAttacked(kingStepState(state, move.from, intermediate), intermediate, enemy)) {
          continue;
        }
      }
      const applied = applyMove(state, move);
      if (!inCheck(applied.state, color)) {
        const info = applied.info;
        move.piece = info.piece;
        move.captured = info.captured;
        move.isCapture = info.isCapture;
        move.enPassant = info.enPassant;
        result.push(move);
      }
    }
    return result;
  }

  function findLegalMove(state, from, to, promotion) {
    const candidates = legalMoves(state).filter(function (move) {
      return move.from === from && move.to === to;
    });
    if (!candidates.length) return null;
    if (promotion) {
      const wanted = promotion.toLowerCase();
      return candidates.find(function (move) { return move.promotion === wanted; }) || null;
    }
    return candidates[0];
  }

  function isInsufficientMaterial(state) {
    const pieces = [];
    for (let square = 0; square < 64; square++) {
      const piece = state.board[square];
      if (piece && piece.toLowerCase() !== "k") pieces.push({ piece, square });
    }
    if (!pieces.length) return true;
    if (pieces.some(function (entry) {
      const p = entry.piece.toLowerCase();
      return p === "p" || p === "r" || p === "q";
    })) return false;

    if (pieces.length === 1) return true;
    if (pieces.every(function (entry) { return entry.piece.toLowerCase() === "b"; })) {
      const colors = pieces.map(function (entry) {
        return (rowOf(entry.square) + colOf(entry.square)) % 2;
      });
      if (colors.every(function (color) { return color === colors[0]; })) return true;
    }
    return false;
  }

  function hasLegalEnPassant(state) {
    if (state.ep === null || state.ep === undefined) return false;
    const color = state.turn;
    const pawn = color === WHITE ? "P" : "p";
    const direction = color === WHITE ? -1 : 1;
    const epRow = rowOf(state.ep);
    const epCol = colOf(state.ep);
    const fromRow = epRow - direction;
    for (const dc of [-1, 1]) {
      const fromCol = epCol + dc;
      if (!onBoard(fromRow, fromCol)) continue;
      const from = fromRow * 8 + fromCol;
      if (state.board[from] !== pawn) continue;
      const candidate = pseudoMoves(state, from, false).find(function (move) {
        return move.to === state.ep && move.enPassant;
      });
      if (!candidate) continue;
      const applied = applyMove(state, candidate);
      if (!inCheck(applied.state, color)) return true;
    }
    return false;
  }

  // A FIDE repetition position includes legal en-passant and castling possibilities.
  function positionKey(state) {
    let ep = "-";
    if (hasLegalEnPassant(state)) ep = squareName(state.ep);
    return state.board.map(function (p) { return p || "1"; }).join("") +
      " " + state.turn +
      " " + (state.castling || "-") +
      " " + ep;
  }

  function repetitionCount(historyKeys, key) {
    if (!historyKeys || !historyKeys.length) return 1;
    let count = 0;
    for (const item of historyKeys) if (item === key) count++;
    return Math.max(1, count);
  }

  function gameStatus(state, historyKeys) {
    const legal = legalMoves(state);
    const check = inCheck(state, state.turn);
    const key = positionKey(state);
    const repetitions = repetitionCount(historyKeys, key);

    if (!legal.length && check) {
      return {
        over: true,
        type: "checkmate",
        winner: opposite(state.turn),
        check,
        repetitions,
        key,
        message: state.turn === WHITE ? "Black wins by checkmate" : "White wins by checkmate"
      };
    }
    if (!legal.length) {
      return {
        over: true,
        type: "stalemate",
        winner: null,
        check,
        repetitions,
        key,
        message: "Draw by stalemate"
      };
    }
    if (state.halfmove >= 100) {
      return {
        over: true,
        type: "fifty-move",
        winner: null,
        check,
        repetitions,
        key,
        message: "Draw by fifty-move rule"
      };
    }
    if (repetitions >= 3) {
      return {
        over: true,
        type: "threefold",
        winner: null,
        check,
        repetitions,
        key,
        message: "Draw by threefold repetition"
      };
    }
    if (isInsufficientMaterial(state)) {
      return {
        over: true,
        type: "insufficient-material",
        winner: null,
        check,
        repetitions,
        key,
        message: "Draw by insufficient material"
      };
    }
    return {
      over: false,
      type: check ? "check" : "playing",
      winner: null,
      check,
      repetitions,
      key,
      message: check ? "Check" : "Playing"
    };
  }

  function moveToSAN(state, move, knownLegalMoves) {
    const legal = knownLegalMoves || legalMoves(state);
    const actual = legal.find(function (candidate) {
      return candidate.from === move.from && candidate.to === move.to &&
        (candidate.promotion || null) === (move.promotion || null);
    });
    if (!actual) throw new Error("Cannot write SAN for an illegal move");

    const applied = applyMove(state, actual);
    const info = applied.info;
    const next = applied.state;
    let san;

    if (info.castle === "K") san = "O-O";
    else if (info.castle === "Q") san = "O-O-O";
    else {
      const pieceLetter = info.piece.toLowerCase();
      const destination = squareName(move.to);
      if (pieceLetter === "p") {
        san = info.isCapture ? FILES[colOf(move.from)] + "x" + destination : destination;
        if (info.promotion) san += "=" + info.promotion.toUpperCase();
      } else {
        const others = legal.filter(function (candidate) {
          return candidate.to === move.to &&
            candidate.from !== move.from &&
            candidate.piece &&
            candidate.piece.toLowerCase() === pieceLetter;
        });
        let disambiguation = "";
        if (others.length) {
          const sameFile = others.some(function (candidate) { return colOf(candidate.from) === colOf(move.from); });
          const sameRank = others.some(function (candidate) { return rowOf(candidate.from) === rowOf(move.from); });
          if (!sameFile) disambiguation = FILES[colOf(move.from)];
          else if (!sameRank) disambiguation = String(8 - rowOf(move.from));
          else disambiguation = squareName(move.from);
        }
        san = pieceLetter.toUpperCase() + disambiguation +
          (info.isCapture ? "x" : "") + destination;
      }
    }

    if (info.isCheck) {
      const replies = legalMoves(next);
      san += replies.length ? "+" : "#";
    }
    return san;
  }

  function moveFromLAN(state, lan) {
    const match = /^([a-h][1-8])([a-h][1-8])([qrbnQRBN])?$/.exec(lan.trim());
    if (!match) return null;
    return findLegalMove(state, parseSquare(match[1]), parseSquare(match[2]), match[3]);
  }

  return {
    WHITE,
    BLACK,
    FILES,
    PIECE_VALUES,
    initialState,
    cloneState,
    colorOf,
    opposite,
    rowOf,
    colOf,
    squareName,
    parseSquare,
    isSquareAttacked,
    inCheck,
    pseudoMoves,
    legalMoves,
    applyMove,
    findLegalMove,
    moveFromLAN,
    isInsufficientMaterial,
    positionKey,
    repetitionCount,
    gameStatus,
    moveToSAN
  };
});