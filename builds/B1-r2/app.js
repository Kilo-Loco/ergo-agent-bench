(function () {
  "use strict";

  const Core = window.ChessCore;
  const Engine = window.ChessEngine;
  const PIECES = {
    K: "♔", Q: "♕", R: "♖", B: "♗", N: "♘", P: "♙",
    k: "♚", q: "♛", r: "♜", b: "♝", n: "♞", p: "♟"
  };
  const NAMES = {
    k: "king", q: "queen", r: "rook", b: "bishop", n: "knight", p: "pawn"
  };
  const PROMOTION_NAMES = {
    q: "Queen", r: "Rook", b: "Bishop", n: "Knight"
  };

  const boardEl = document.getElementById("board");
  const moveListEl = document.getElementById("moveList");
  const statusTitleEl = document.getElementById("statusTitle");
  const statusDetailEl = document.getElementById("statusDetail");
  const statusDotEl = document.getElementById("statusDot");
  const turnLabelEl = document.getElementById("turnLabel");
  const moveCountEl = document.getElementById("moveCount");
  const difficultyEl = document.getElementById("difficulty");
  const difficultyLabelEl = document.getElementById("difficultyLabel");
  const undoButton = document.getElementById("undoButton");
  const newGameButtons = document.querySelectorAll("[data-new-game]");
  const promotionLayer = document.getElementById("promotionLayer");
  const promotionChoices = document.getElementById("promotionChoices");
  const announcementEl = document.getElementById("announcement");

  let state = Core.createInitialState();
  let initialState = Core.cloneState(state);
  let history = [];
  let repetitionCounts = new Map();
  let currentLegalMoves = [];
  let gameStatus = null;
  let selectedSquare = -1;
  let selectedMoves = [];
  let lastMove = null;
  let aiThinking = false;
  let aiTimer = null;
  let gameToken = 0;
  let pendingPromotion = null;
  let boardSquares = [];

  function otherColor(color) {
    return color === Core.WHITE ? Core.BLACK : Core.WHITE;
  }

  function pieceName(piece) {
    if (!piece) return "empty";
    return (Core.colorOf(piece) === Core.WHITE ? "white " : "black ") +
      NAMES[Core.typeOf(piece)];
  }

  function squareLabel(sq) {
    const piece = state.board[sq];
    return Core.squareName(sq) + ", " + pieceName(piece);
  }

  function buildBoard() {
    const fragment = document.createDocumentFragment();
    boardSquares = [];
    for (let rank = 7; rank >= 0; rank--) {
      for (let file = 0; file < 8; file++) {
        const sq = Core.squareIndex(file, rank);
        const button = document.createElement("button");
        button.type = "button";
        button.className = "square " + (((file + rank) % 2 === 0) ? "dark" : "light");
        button.dataset.square = String(sq);
        button.setAttribute("role", "gridcell");
        button.addEventListener("click", () => handleSquareClick(sq));
        fragment.appendChild(button);
        boardSquares[sq] = button;
      }
    }
    boardEl.appendChild(fragment);
  }

  function renderBoard() {
    const checkedColor = gameStatus && gameStatus.check ? state.turn : null;
    const checkedKingSquare = checkedColor ? Core.findKing(state, checkedColor) : -1;
    const targets = new Map();
    for (const move of selectedMoves) {
      if (!targets.has(move.to)) targets.set(move.to, []);
      targets.get(move.to).push(move);
    }

    for (let rank = 7; rank >= 0; rank--) {
      for (let file = 0; file < 8; file++) {
        const sq = Core.squareIndex(file, rank);
        const button = boardSquares[sq];
        const piece = state.board[sq];
        const classes = ["square", (file + rank) % 2 === 0 ? "dark" : "light"];
        if (lastMove && (lastMove.from === sq || lastMove.to === sq)) classes.push("last-move");
        if (selectedSquare === sq) classes.push("selected");
        if (checkedKingSquare === sq) classes.push("in-check");

        const targetMoves = targets.get(sq);
        if (targetMoves) {
          classes.push(targetMoves.some((move) => move.captured || move.enPassant) ? "legal-capture" : "legal-target");
        }

        button.className = classes.join(" ");
        button.setAttribute("aria-label", squareLabel(sq) +
          (targetMoves ? ", legal destination" : ""));
        button.setAttribute("aria-selected", selectedSquare === sq ? "true" : "false");
        button.replaceChildren();

        if (piece) {
          const pieceEl = document.createElement("span");
          pieceEl.className = "piece " + (Core.colorOf(piece) === Core.WHITE ? "white-piece" : "black-piece");
          pieceEl.textContent = PIECES[piece];
          pieceEl.setAttribute("aria-hidden", "true");
          button.appendChild(pieceEl);
        }

        if (file === 0) {
          const rankCoord = document.createElement("span");
          rankCoord.className = "coordinate rank-coordinate";
          rankCoord.textContent = String(rank + 1);
          button.appendChild(rankCoord);
        }
        if (rank === 0) {
          const fileCoord = document.createElement("span");
          fileCoord.className = "coordinate file-coordinate";
          fileCoord.textContent = Core.FILES[file];
          button.appendChild(fileCoord);
        }
      }
    }
  }

  function getStatusCopy() {
    if (!gameStatus.over) {
      if (aiThinking) {
        return {
          title: "Computer is thinking",
          detail: gameStatus.check ? "The computer is in check." : "Searching for the best reply…",
          tone: "thinking"
        };
      }
      if (state.turn === Core.WHITE) {
        return {
          title: gameStatus.check ? "Your king is in check" : "Your turn",
          detail: gameStatus.check ? "Make a legal move to escape check." : "Select a white piece to see its legal moves.",
          tone: gameStatus.check ? "danger" : "active"
        };
      }
      return {
        title: "Computer to move",
        detail: gameStatus.check ? "The computer is in check." : "Waiting for the computer.",
        tone: "thinking"
      };
    }

    if (gameStatus.reason === "checkmate") {
      const youWon = gameStatus.winner === Core.WHITE;
      return {
        title: youWon ? "Checkmate — you win!" : "Checkmate — computer wins",
        detail: youWon ? "A clean finish. Start a new game to play again." : "Review the final position or start a new game.",
        tone: youWon ? "win" : "danger"
      };
    }

    const details = {
      stalemate: "Neither side has a legal move, and the king is not in check.",
      "fifty-move": "Fifty moves passed without a pawn move or capture.",
      threefold: "The same position occurred three times with the same legal options.",
      "insufficient-material": "No checkmate is possible with the remaining material."
    };
    return {
      title: "Draw — " + gameStatus.message,
      detail: details[gameStatus.reason] || "The game is drawn.",
      tone: "draw"
    };
  }

  function renderStatus() {
    const copy = getStatusCopy();
    statusTitleEl.textContent = copy.title;
    statusDetailEl.textContent = copy.detail;
    statusDotEl.className = "status-dot " + copy.tone;
    difficultyLabelEl.textContent = difficultyEl.options[difficultyEl.selectedIndex].text;

    if (gameStatus.over) turnLabelEl.textContent = "Game over";
    else if (aiThinking) turnLabelEl.textContent = "Black to move";
    else turnLabelEl.textContent = state.turn === Core.WHITE ? "White to move" : "Black to move";

    const fullMoves = Math.ceil(history.length / 2);
    moveCountEl.textContent = history.length + (history.length === 1 ? " ply" : " plies") +
      " · " + fullMoves + (fullMoves === 1 ? " move" : " moves");
    undoButton.disabled = history.length === 0;

    announcementEl.textContent = copy.title + ". " + copy.detail;
  }

  function renderMoveList() {
    moveListEl.replaceChildren();
    if (history.length === 0) {
      const empty = document.createElement("div");
      empty.className = "empty-moves";
      empty.innerHTML = "<span aria-hidden=\"true\">♞</span><p>Your moves will appear here.<br>You play White.</p>";
      moveListEl.appendChild(empty);
      return;
    }

    const table = document.createElement("div");
    table.className = "move-table";
    table.setAttribute("role", "table");
    table.setAttribute("aria-label", "Move list in algebraic notation");

    for (let i = 0; i < history.length; i += 2) {
      const row = document.createElement("div");
      row.className = "move-row";
      row.setAttribute("role", "row");

      const number = document.createElement("span");
      number.className = "move-number";
      number.textContent = String(i / 2 + 1) + ".";
      row.appendChild(number);

      for (let offset = 0; offset < 2; offset++) {
        const entry = history[i + offset];
        const cell = document.createElement("span");
        cell.className = "move-san" + (entry ? "" : "empty") +
          (i + offset === history.length - 1 ? " latest" : "");
        cell.textContent = entry ? entry.san : "";
        row.appendChild(cell);
      }
      table.appendChild(row);
    }

    if (gameStatus.over) {
      const result = document.createElement("div");
      result.className = "game-result";
      result.textContent = gameStatus.result === "draw" ? "½–½" :
        gameStatus.winner === Core.WHITE ? "1–0" : "0–1";
      table.appendChild(result);
    }

    moveListEl.appendChild(table);
    moveListEl.scrollTop = moveListEl.scrollHeight;
  }

  function renderPromotion() {
    if (!pendingPromotion) {
      promotionLayer.hidden = true;
      return;
    }
    promotionChoices.replaceChildren();
    for (const type of ["q", "r", "b", "n"]) {
      const move = pendingPromotion.moves.find((candidate) => candidate.promotion === type);
      if (!move) continue;
      const button = document.createElement("button");
      button.type = "button";
      button.className = "promotion-choice";
      button.dataset.promotion = type;
      button.setAttribute("aria-label", "Promote to " + PROMOTION_NAMES[type]);
      const icon = document.createElement("span");
      icon.className = "promotion-piece white-piece";
      icon.textContent = PIECES[type.toUpperCase()];
      const label = document.createElement("span");
      label.textContent = PROMOTION_NAMES[type];
      button.append(icon, label);
      button.addEventListener("click", () => choosePromotion(type));
      promotionChoices.appendChild(button);
    }
    promotionLayer.hidden = false;
    const first = promotionChoices.querySelector("button");
    if (first) first.focus();
  }

  function render() {
    renderBoard();
    renderStatus();
    renderMoveList();
    renderPromotion();
  }

  function clearSelection() {
    selectedSquare = -1;
    selectedMoves = [];
  }

  function selectSquare(sq) {
    selectedSquare = sq;
    selectedMoves = currentLegalMoves.filter((move) => move.from === sq);
  }

  function handleSquareClick(sq) {
    if (aiThinking || gameStatus.over || state.turn !== Core.WHITE || pendingPromotion) return;
    const piece = state.board[sq];

    if (piece && Core.colorOf(piece) === Core.WHITE) {
      if (selectedSquare === sq) clearSelection();
      else selectSquare(sq);
      renderBoard();
      return;
    }

    if (selectedSquare >= 0) {
      const candidates = selectedMoves.filter((move) => move.to === sq);
      if (candidates.length) {
        if (candidates.some((move) => move.promotion)) {
          pendingPromotion = { from: selectedSquare, to: sq, moves: candidates };
          renderPromotion();
        } else {
          commitMove(candidates[0]);
        }
        return;
      }
    }
    clearSelection();
    renderBoard();
  }

  function choosePromotion(type) {
    if (!pendingPromotion) return;
    const move = pendingPromotion.moves.find((candidate) => candidate.promotion === type);
    pendingPromotion = null;
    if (move) commitMove(move);
    else render();
  }

  function cancelPromotion() {
    if (!pendingPromotion) return;
    pendingPromotion = null;
    clearSelection();
    render();
  }

  function updateRepetitionForCurrentPosition() {
    const key = Core.positionKey(state);
    repetitionCounts.set(key, (repetitionCounts.get(key) || 0) + 1);
    return repetitionCounts.get(key);
  }

  function commitMove(move) {
    const legalMoves = currentLegalMoves.length ? currentLegalMoves : Core.generateLegalMoves(state);
    const before = state;
    const next = Core.applyMove(before, move);
    state = next;
    const repetitionCount = updateRepetitionForCurrentPosition();
    gameStatus = Core.getGameStatus(state, repetitionCount);
    const san = Core.moveToSan(before, move, legalMoves, state, gameStatus);

    history.push({
      stateBefore: before,
      stateAfter: next,
      move,
      san
    });
    lastMove = move;
    clearSelection();
    pendingPromotion = null;
    currentLegalMoves = gameStatus.legalMoves;
    render();

    if (!gameStatus.over && state.turn === Core.BLACK) scheduleAi();
  }

  function cancelAi() {
    gameToken++;
    if (aiTimer !== null) {
      clearTimeout(aiTimer);
      aiTimer = null;
    }
    aiThinking = false;
  }

  function scheduleAi() {
    cancelAi();
    aiThinking = true;
    renderStatus();
    const token = gameToken;
    const level = difficultyEl.value;

    aiTimer = setTimeout(() => {
      aiTimer = null;
      let move = null;
      try {
        move = Engine.chooseMove(state, level, repetitionCounts);
      } catch (error) {
        console.error("Computer search failed:", error);
      }
      if (token !== gameToken) return;
      aiThinking = false;
      if (move) commitMove(move);
      else {
        gameStatus = Core.getGameStatus(state, repetitionCounts.get(Core.positionKey(state)) || 0);
        currentLegalMoves = gameStatus.legalMoves;
        render();
      }
    }, 180);
  }

  function rebuildFromHistory(length) {
    history = history.slice(0, length);
    state = length ? history[length - 1].stateAfter : initialState;
    repetitionCounts = new Map();
    let cursor = initialState;
    repetitionCounts.set(Core.positionKey(cursor), 1);
    for (const entry of history) {
      cursor = entry.stateAfter;
      const key = Core.positionKey(cursor);
      repetitionCounts.set(key, (repetitionCounts.get(key) || 0) + 1);
    }
    const count = repetitionCounts.get(Core.positionKey(state)) || 1;
    gameStatus = Core.getGameStatus(state, count);
    currentLegalMoves = gameStatus.legalMoves;
    lastMove = length ? history[length - 1].move : null;
    clearSelection();
    pendingPromotion = null;
  }

  function undo() {
    if (!history.length) return;
    const wasThinking = aiThinking;
    cancelAi();

    let pliesToUndo;
    if (wasThinking) pliesToUndo = 1;
    else if (state.turn === Core.WHITE) pliesToUndo = Math.min(2, history.length);
    else pliesToUndo = 1;

    rebuildFromHistory(history.length - pliesToUndo);
    render();
  }

  function newGame() {
    cancelAi();
    state = Core.createInitialState();
    initialState = Core.cloneState(state);
    history = [];
    repetitionCounts = new Map();
    lastMove = null;
    clearSelection();
    pendingPromotion = null;
    repetitionCounts.set(Core.positionKey(state), 1);
    gameStatus = Core.getGameStatus(state, 1);
    currentLegalMoves = gameStatus.legalMoves;
    render();
  }

  undoButton.addEventListener("click", undo);
  newGameButtons.forEach((button) => button.addEventListener("click", newGame));
  difficultyEl.addEventListener("change", () => {
    difficultyLabelEl.textContent = difficultyEl.options[difficultyEl.selectedIndex].text;
    renderStatus();
  });
  document.getElementById("cancelPromotion").addEventListener("click", cancelPromotion);
  promotionLayer.addEventListener("click", (event) => {
    if (event.target === promotionLayer) cancelPromotion();
  });
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && pendingPromotion) cancelPromotion();
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "z") {
      event.preventDefault();
      undo();
    }
  });

  buildBoard();
  newGame();
})();
