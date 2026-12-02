/* Chess rules engine — 0x88 board, no dependencies. */
(function (root, factory) {
  const api = factory();
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.ChessCore = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  const WHITE = "w";
  const BLACK = "b";
  const FILES = "abcdefgh";
  const KNIGHT_STEPS = [33, 31, 18, 14, -33, -31, -18, -14];
  const BISHOP_DIRS = [15, 17, -15, -17];
  const ROOK_DIRS = [16, -16, 1, -1];
  const KING_DIRS = [16, -16, 1, -1, 15, 17, -15, -17];

  const onBoard = (sq) => sq >= 0 && sq < 128 && (sq & 0x88) === 0;
  const fileOf = (sq) => sq & 7;
  const rankOf = (sq) => sq >> 4;
  const squareIndex = (file, rank) => rank * 16 + file;
  const squareName = (sq) => FILES[fileOf(sq)] + (rankOf(sq) + 1);
  const colorOf = (piece) => (piece === piece.toUpperCase() ? WHITE : BLACK);
  const typeOf = (piece) => piece.toLowerCase();
  const enemyOf = (color) => (color === WHITE ? BLACK : WHITE);

  function parseSquare(name) {
    if (!/^[a-h][1-8]$/.test(name)) return -1;
    return squareIndex(FILES.indexOf(name[0]), Number(name[1]) - 1);
  }

  function emptyBoard() {
    return new Array(128).fill(null);
  }

  function createInitialState() {
    const board = emptyBoard();
    const back = ["R", "N", "B", "Q", "K", "B", "N", "R"];
    for (let file = 0; file < 8; file++) {
      board[squareIndex(file, 0)] = back[file];
      board[squareIndex(file, 1)] = "P";
      board[squareIndex(file, 6)] = "p";
      board[squareIndex(file, 7)] = back[file].toLowerCase();
    }
    return {
      board,
      turn: WHITE,
      castling: "KQkq",
      ep: -1,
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

  function fromFen(fen) {
    const parts = fen.trim().split(/\s+/);
    if (parts.length < 4) throw new Error("Invalid FEN: " + fen);
    const board = emptyBoard();
    const rows = parts[0].split("/");
    if (rows.length !== 8) throw new Error("Invalid FEN board");
    for (let fenRank = 0; fenRank < 8; fenRank++) {
      const rank = 7 - fenRank;
      let file = 0;
      for (const ch of rows[fenRank]) {
        if (/\d/.test(ch)) file += Number(ch);
        else {
          if (file > 7 || !"PNBRQKpnbrqk".includes(ch)) {
            throw new Error("Invalid FEN piece placement");
          }
          board[squareIndex(file, rank)] = ch;
          file++;
        }
      }
      if (file !== 8) throw new Error("Invalid FEN rank width");
    }
    let castling = "";
    for (const ch of "KQkq") if (parts[2].includes(ch)) castling += ch;
    return {
      board,
      turn: parts[1] === "b" ? BLACK : WHITE,
      castling,
      ep: parts[3] === "-" ? -1 : parseSquare(parts[3]),
      halfmove: parts.length > 4 ? Number(parts[4]) || 0 : 0,
      fullmove: parts.length > 5 ? Number(parts[5]) || 1 : 1
    };
  }

  function toFen(state) {
    const rows = [];
    for (let rank = 7; rank >= 0; rank--) {
      let row = "";
      let empty = 0;
      for (let file = 0; file < 8; file++) {
        const piece = state.board[squareIndex(file, rank)];
        if (!piece) empty++;
        else {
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
      state.ep >= 0 ? squareName(state.ep) : "-",
      state.halfmove,
      state.fullmove
    ].join(" ");
  }

  function findKing(state, color) {
    const king = color === WHITE ? "K" : "k";
    for (let sq = 0; sq < 128; sq++) {
      if (onBoard(sq) && state.board[sq] === king) return sq;
    }
    return -1;
  }

  function isSquareAttacked(state, target, byColor) {
    const board = state.board;
    const pawn = byColor === WHITE ? "P" : "p";
    const pawnDirection = byColor === WHITE ? 16 : -16;

    for (const capture of [pawnDirection - 1, pawnDirection + 1]) {
      const source = target - capture;
      if (!onBoard(source) || board[source] !== pawn) continue;
      if (Math.abs(fileOf(source) - fileOf(target)) === 1) return true;
    }

    const knight = byColor === WHITE ? "N" : "n";
    for (const step of KNIGHT_STEPS) {
      const source = target - step;
      if (onBoard(source) && board[source] === knight) return true;
    }

    const king = byColor === WHITE ? "K" : "k";
    for (const step of KING_DIRS) {
      const source = target - step;
      if (onBoard(source) && board[source] === king) return true;
    }

    const bishop = byColor === WHITE ? "B" : "b";
    const queen = byColor === WHITE ? "Q" : "q";
    for (const direction of BISHOP_DIRS) {
      let source = target + direction;
      while (onBoard(source)) {
        const piece = board[source];
        if (piece) {
          if (piece === bishop || piece === queen) return true;
          break;
        }
        source += direction;
      }
    }

    const rook = byColor === WHITE ? "R" : "r";
    for (const direction of ROOK_DIRS) {
      let source = target + direction;
      while (onBoard(source)) {
        const piece = board[source];
        if (piece) {
          if (piece === rook || piece === queen) return true;
          break;
        }
        source += direction;
      }
    }
    return false;
  }

  function isInCheck(state, color) {
    const king = findKing(state, color);
    if (king < 0) return true;
    return isSquareAttacked(state, king, enemyOf(color));
  }

  function addMove(moves, state, from, to, extra) {
    const piece = state.board[from];
    const captured = extra && extra.enPassant ? state.board[to] : state.board[to];
    moves.push(Object.assign({
      from,
      to,
      piece,
      captured: captured || null,
      promotion: null,
      enPassant: false,
      castle: null,
      double: false
    }, extra || {}));
  }

  function addPawnMove(moves, state, from, to, extra) {
    const piece = state.board[from];
    const color = colorOf(piece);
    const promotionRank = color === WHITE ? 7 : 0;
    if (rankOf(to) === promotionRank) {
      for (const promotion of ["q", "r", "b", "n"]) {
        addMove(moves, state, from, to, Object.assign({}, extra, { promotion }));
      }
    } else addMove(moves, state, from, to, extra);
  }

  function generatePseudoMoves(state, color) {
    color = color || state.turn;
    const board = state.board;
    const moves = [];
    const pawnDirection = color === WHITE ? 16 : -16;
    const startRank = color === WHITE ? 1 : 6;

    for (let from = 0; from < 128; from++) {
      if (!onBoard(from)) continue;
      const piece = board[from];
      if (!piece || colorOf(piece) !== color) continue;
      const type = typeOf(piece);
      const file = fileOf(from);
      const rank = rankOf(from);

      if (type === "p") {
        const one = from + pawnDirection;
        if (onBoard(one) && !board[one]) {
          addPawnMove(moves, state, from, one);
          const two = from + pawnDirection * 2;
          if (rank === startRank && onBoard(two) && !board[two]) {
            addMove(moves, state, from, two, { double: true });
          }
        }
        for (const step of [pawnDirection - 1, pawnDirection + 1]) {
          const to = from + step;
          if (!onBoard(to) || Math.abs(fileOf(to) - file) !== 1) continue;
          const target = board[to];
          if (target && colorOf(target) !== color && typeOf(target) !== "k") {
            addPawnMove(moves, state, from, to);
          } else if (!target && to === state.ep) {
            const capturedPawnSquare = to - pawnDirection;
            const capturedPawn = board[capturedPawnSquare];
            if (capturedPawn &&
                capturedPawn === (color === WHITE ? "p" : "P") &&
                Math.abs(fileOf(capturedPawnSquare) - file) === 1) {
              addMove(moves, state, from, to, {
                enPassant: true,
                captured: capturedPawn
              });
            }
          }
        }
      } else if (type === "n") {
        for (const step of KNIGHT_STEPS) {
          const to = from + step;
          if (!onBoard(to)) continue;
          const target = board[to];
          if (!target || (colorOf(target) !== color && typeOf(target) !== "k")) {
            addMove(moves, state, from, to);
          }
        }
      } else if (type === "b" || type === "r" || type === "q") {
        const directions = type === "b" ? BISHOP_DIRS :
          type === "r" ? ROOK_DIRS : KING_DIRS;
        for (const direction of directions) {
          let to = from + direction;
          while (onBoard(to)) {
            const target = board[to];
            if (!target) addMove(moves, state, from, to);
            else {
              if (colorOf(target) !== color && typeOf(target) !== "k") {
                addMove(moves, state, from, to);
              }
              break;
            }
            to += direction;
          }
        }
      } else if (type === "k") {
        for (const step of KING_DIRS) {
          const to = from + step;
          if (!onBoard(to)) continue;
          const target = board[to];
          if (!target || (colorOf(target) !== color && typeOf(target) !== "k")) {
            addMove(moves, state, from, to);
          }
        }

        const home = color === WHITE ? squareIndex(4, 0) : squareIndex(4, 7);
        const enemy = enemyOf(color);
        if (from === home) {
          const kingSide = color === WHITE ? "K" : "k";
          const queenSide = color === WHITE ? "Q" : "q";
          const kingRook = color === WHITE ? "R" : "r";
          const kingRookHome = home + 3;
          const queenRookHome = home - 4;
          const betweenKing = [home + 1, home + 2];
          const betweenQueen = [home - 1, home - 2, home - 3];

          if (state.castling.includes(kingSide) &&
              board[kingRookHome] === kingRook &&
              betweenKing.every((sq) => !board[sq]) &&
              !isSquareAttacked(state, home, enemy) &&
              !isSquareAttacked(state, home + 1, enemy) &&
              !isSquareAttacked(state, home + 2, enemy)) {
            addMove(moves, state, from, home + 2, { castle: "K" });
          }
          if (state.castling.includes(queenSide) &&
              board[queenRookHome] === kingRook &&
              betweenQueen.every((sq) => !board[sq]) &&
              !isSquareAttacked(state, home, enemy) &&
              !isSquareAttacked(state, home - 1, enemy) &&
              !isSquareAttacked(state, home - 2, enemy)) {
            addMove(moves, state, from, home - 2, { castle: "Q" });
          }
        }
      }
    }
    return moves;
  }

  function removeCastlingRight(state, right) {
    state.castling = state.castling.replace(right, "");
  }

  function applyMove(state, move) {
    const next = cloneState(state);
    const board = next.board;
    const piece = move.piece || board[move.from];
    const color = colorOf(piece);
    const type = typeOf(piece);
    const captured = move.enPassant
      ? board[move.to + (color === WHITE ? -16 : 16)]
      : board[move.to];

    board[move.from] = null;
    if (move.enPassant) {
      board[move.to + (color === WHITE ? -16 : 16)] = null;
    }

    let placedPiece = piece;
    if (move.promotion) {
      placedPiece = color === WHITE ? move.promotion.toUpperCase() : move.promotion;
    }
    board[move.to] = placedPiece;

    if (move.castle === "K") {
      const rookFrom = move.to + 1;
      const rookTo = move.to - 1;
      board[rookTo] = board[rookFrom];
      board[rookFrom] = null;
    } else if (move.castle === "Q") {
      const rookFrom = move.to - 2;
      const rookTo = move.to + 1;
      board[rookTo] = board[rookFrom];
      board[rookFrom] = null;
    }

    if (type === "k" && color === WHITE) {
      removeCastlingRight(next, "K");
      removeCastlingRight(next, "Q");
    }
    if (type === "k" && color === BLACK) {
      removeCastlingRight(next, "k");
      removeCastlingRight(next, "q");
    }

    const whiteRookHome = squareIndex(0, 0);
    const whiteKingRookHome = squareIndex(7, 0);
    const blackRookHome = squareIndex(0, 7);
    const blackKingRookHome = squareIndex(7, 7);
    if (type === "r") {
      if (move.from === whiteRookHome) removeCastlingRight(next, "Q");
      if (move.from === whiteKingRookHome) removeCastlingRight(next, "K");
      if (move.from === blackRookHome) removeCastlingRight(next, "q");
      if (move.from === blackKingRookHome) removeCastlingRight(next, "k");
    }
    if (captured === "R") {
      if (move.to === whiteRookHome) removeCastlingRight(next, "Q");
      if (move.to === whiteKingRookHome) removeCastlingRight(next, "K");
    }
    if (captured === "r") {
      if (move.to === blackRookHome) removeCastlingRight(next, "q");
      if (move.to === blackKingRookHome) removeCastlingRight(next, "k");
    }

    next.ep = move.double ? (move.from + move.to) / 2 : -1;
    next.halfmove = type === "p" || captured ? 0 : state.halfmove + 1;
    if (state.turn === BLACK) next.fullmove = state.fullmove + 1;
    next.turn = enemyOf(state.turn);
    return next;
  }

  function generateLegalMoves(state, color) {
    color = color || state.turn;
    const pseudo = generatePseudoMoves(state, color);
    const legal = [];
    for (const move of pseudo) {
      const next = applyMove(state, move);
      if (!isInCheck(next, color)) legal.push(move);
    }
    return legal;
  }

  function hasLegalEnPassant(state) {
    if (state.ep < 0) return false;
    const candidates = generatePseudoMoves(state, state.turn).filter((m) => m.enPassant);
    for (const move of candidates) {
      if (!isInCheck(applyMove(state, move), state.turn)) return true;
    }
    return false;
  }

  function basePositionKey(state) {
    let placement = "";
    for (let rank = 0; rank < 8; rank++) {
      for (let file = 0; file < 8; file++) {
        placement += state.board[squareIndex(file, rank)] || "-";
      }
    }
    return placement + "|" + state.turn + "|" + (state.castling || "-");
  }

  function positionKey(state) {
    const ep = hasLegalEnPassant(state) ? squareName(state.ep) : "-";
    return basePositionKey(state) + "|" + ep;
  }

  function isInsufficientMaterial(state) {
    const minors = [];
    let bishopSquareColors = [];
    for (let sq = 0; sq < 128; sq++) {
      if (!onBoard(sq)) continue;
      const piece = state.board[sq];
      if (!piece || typeOf(piece) === "k") continue;
      const type = typeOf(piece);
      if (type === "p" || type === "r" || type === "q") return false;
      minors.push(type);
      if (type === "b") bishopSquareColors.push((fileOf(sq) + rankOf(sq)) % 2);
    }
    if (minors.length === 0 || minors.length === 1) return true;
    if (minors.every((type) => type === "b") &&
        bishopSquareColors.every((color) => color === bishopSquareColors[0])) {
      return true;
    }
    return false;
  }

  function moveToSan(state, move, legalMoves, nextState, status) {
    let san = "";
    if (move.castle === "K") san = "O-O";
    else if (move.castle === "Q") san = "O-O-O";
    else {
      const piece = move.piece || state.board[move.from];
      const type = typeOf(piece);
      const capture = !!move.captured || !!state.board[move.to];
      if (type === "p") {
        if (capture) san += FILES[fileOf(move.from)] + "x";
        san += squareName(move.to);
        if (move.promotion) san += "=" + move.promotion.toUpperCase();
      } else {
        san += type.toUpperCase();
        const others = legalMoves.filter((candidate) =>
          candidate.from !== move.from &&
          candidate.to === move.to &&
          candidate.piece &&
          typeOf(candidate.piece) === type &&
          colorOf(candidate.piece) === colorOf(piece)
        );
        if (others.length) {
          const sameFile = others.some((m) => fileOf(m.from) === fileOf(move.from));
          const sameRank = others.some((m) => rankOf(m.from) === rankOf(move.from));
          if (!sameFile) san += FILES[fileOf(move.from)];
          else if (!sameRank) san += String(rankOf(move.from) + 1);
          else san += squareName(move.from);
        }
        if (capture) san += "x";
        san += squareName(move.to);
      }
    }

    const next = nextState || applyMove(state, move);
    if (isInCheck(next, next.turn)) {
      const opponentMoves = generateLegalMoves(next);
      san += opponentMoves.length === 0 ? "#" : "+";
    }
    return san;
  }

  function getGameStatus(state, repetitionCount) {
    const legalMoves = generateLegalMoves(state);
    const check = isInCheck(state, state.turn);
    const base = {
      over: false,
      result: null,
      winner: null,
      reason: "",
      message: "",
      check,
      legalMoves
    };

    if (check && legalMoves.length === 0) {
      const winner = enemyOf(state.turn);
      return Object.assign(base, {
        over: true,
        result: winner,
        winner,
        reason: "checkmate",
        message: "Checkmate"
      });
    }
    if (!check && legalMoves.length === 0) {
      return Object.assign(base, {
        over: true,
        result: "draw",
        reason: "stalemate",
        message: "Stalemate"
      });
    }
    if (state.halfmove >= 100) {
      return Object.assign(base, {
        over: true,
        result: "draw",
        reason: "fifty-move",
        message: "Fifty-move rule"
      });
    }
    if ((repetitionCount || 0) >= 3) {
      return Object.assign(base, {
        over: true,
        result: "draw",
        reason: "threefold",
        message: "Threefold repetition"
      });
    }
    if (isInsufficientMaterial(state)) {
      return Object.assign(base, {
        over: true,
        result: "draw",
        reason: "insufficient-material",
        message: "Insufficient material"
      });
    }
    return base;
  }

  function perft(state, depth) {
    if (depth === 0) return 1;
    const moves = generateLegalMoves(state);
    if (depth === 1) return moves.length;
    let nodes = 0;
    for (const move of moves) nodes += perft(applyMove(state, move), depth - 1);
    return nodes;
  }

  return {
    WHITE,
    BLACK,
    FILES,
    onBoard,
    fileOf,
    rankOf,
    squareIndex,
    squareName,
    parseSquare,
    colorOf,
    typeOf,
    enemyOf,
    createInitialState,
    cloneState,
    fromFen,
    toFen,
    findKing,
    isSquareAttacked,
    isInCheck,
    generatePseudoMoves,
    generateLegalMoves,
    applyMove,
    hasLegalEnPassant,
    basePositionKey,
    positionKey,
    isInsufficientMaterial,
    moveToSan,
    getGameStatus,
    perft
  };
});
