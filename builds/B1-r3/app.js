(function () {
  "use strict";

  const Engine = window.ChessEngine;
  const AI = window.ChessAI;

  const PIECES = {
    K: "♔", Q: "♕", R: "♖", B: "♗", N: "♘", P: "♙",
    k: "♚", q: "♛", r: "♜", b: "♝", n: "♞", p: "♟"
  };
  const PIECE_NAMES = {
    k: "king", q: "queen", r: "rook", b: "bishop", n: "knight", p: "pawn"
  };
  const LEVEL_COPY = {
    easy: { name: "Easy opponent", subtitle: "Quick and casual", hint: "Quick & casual" },
    medium: { name: "Club opponent", subtitle: "Looks ahead", hint: "Looks ahead" },
    hard: { name: "Expert opponent", subtitle: "Deep search", hint: "Deep search" }
  };

  const boardEl = document.getElementById("board");
  const boardFrameEl = document.getElementById("boardFrame");
  const statusCardEl = document.getElementById("statusCard");
  const statusIconEl = document.getElementById("statusIcon");
  const statusEyebrowEl = document.getElementById("statusEyebrow");
  const statusTitleEl = document.getElementById("statusTitle");
  const statusDetailEl = document.getElementById("statusDetail");
  const resultActionsEl = document.getElementById("resultActions");
  const moveListEl = document.getElementById("moveList");
  const moveListWrapEl = document.getElementById("moveListWrap");
  const emptyMovesEl = document.getElementById("emptyMoves");
  const moveCountEl = document.getElementById("moveCount");
  const undoButtonEl = document.getElementById("undoButton");
  const newGameButtonEl = document.getElementById("newGameButton");
  const playAgainButtonEl = document.getElementById("playAgainButton");
  const reviewBoardButtonEl = document.getElementById("reviewBoardButton");
  const computerLevelEl = document.getElementById("computerLevel");
  const blackTurnIndicatorEl = document.getElementById("blackTurnIndicator");
  const whiteTurnIndicatorEl = document.getElementById("whiteTurnIndicator");
  const difficultyHintEl = document.getElementById("difficultyHint");
  const fiftyMoveCountEl = document.getElementById("fiftyMoveCount");
  const fiftyMoveProgressEl = document.getElementById("fiftyMoveProgress");
  const repetitionCountEl = document.getElementById("repetitionCount");
  const promotionOverlayEl = document.getElementById("promotionOverlay");
  const promotionChoicesEl = document.getElementById("promotionChoices");
  const cancelPromotionEl = document.getElementById("cancelPromotion");

  let state = Engine.initialState();
  let timeline = [];
  let selectedSquare = null;
  let difficulty = "medium";
  let aiThinking = false;
  let aiTimer = null;
  let aiToken = 0;
  let pendingPromotion = null;
  let keyboardSquare = 60;

  function addCurrentPosition(move, info, san) {
    timeline.push({
      state: state,
      key: Engine.positionKey(state),
      move: move || null,
      info: info || null,
      san: san || null
    });
  }

  function resetGame() {
    cancelComputer();
    closePromotion();
    state = Engine.initialState();
    timeline = [];
    addCurrentPosition();
    selectedSquare = null;
    pendingPromotion = null;
    render();
  }

  function cancelComputer() {
    aiToken++;
    if (aiTimer !== null) {
      clearTimeout(aiTimer);
      aiTimer = null;
    }
    aiThinking = false;
  }

  function historyKeys() {
    return timeline.map(function (entry) { return entry.key; });
  }

  function getStatus() {
    return Engine.gameStatus(state, historyKeys());
  }

  function squareLabel(square) {
    const piece = state.board[square];
    const name = Engine.squareName(square);
    if (!piece) return name + ", empty";
    const color = Engine.colorOf(piece) === "w" ? "White" : "Black";
    return name + ", " + color + " " + PIECE_NAMES[piece.toLowerCase()];
  }

  function renderBoard(status) {
    const fragment = document.createDocumentFragment();
    const lastEntry = timeline[timeline.length - 1];
    const lastMove = lastEntry && lastEntry.move;
    const selectedMoves = selectedSquare === null ? [] : Engine.legalMoves(state, selectedSquare);
    const checkedKing = status.check ? state.board.indexOf(state.turn === "w" ? "K" : "k") : -1;
    const locked = aiThinking || status.over || state.turn !== "w";

    boardEl.classList.toggle("locked", locked);
    boardEl.setAttribute("aria-busy", aiThinking ? "true" : "false");

    for (let square = 0; square < 64; square++) {
      const row = Engine.rowOf(square);
      const col = Engine.colOf(square);
      const piece = state.board[square];
      const button = document.createElement("button");
      const light = (row + col) % 2 === 0;
      const targetMoves = selectedMoves.filter(function (move) { return move.to === square; });
      const targetMove = targetMoves[0];

      button.type = "button";
      button.className = "square " + (light ? "light" : "dark");
      button.dataset.square = String(square);
      button.setAttribute("role", "gridcell");
      button.setAttribute("aria-label", squareLabel(square));
      button.tabIndex = square === keyboardSquare ? 0 : -1;

      if (lastMove && (lastMove.from === square || lastMove.to === square)) {
        button.classList.add("last-move");
      }
      if (selectedSquare === square) button.classList.add("selected");
      if (checkedKing === square) button.classList.add("in-check");

      if (col === 0) {
        const rank = document.createElement("span");
        rank.className = "coordinate rank-coordinate";
        rank.textContent = String(8 - row);
        button.appendChild(rank);
      }
      if (row === 7) {
        const file = document.createElement("span");
        file.className = "coordinate file-coordinate";
        file.textContent = Engine.FILES[col];
        button.appendChild(file);
      }

      if (piece) {
        const pieceEl = document.createElement("span");
        pieceEl.className = "piece " + (Engine.colorOf(piece) === "w" ? "white" : "black");
        pieceEl.textContent = PIECES[piece];
        pieceEl.setAttribute("aria-hidden", "true");
        button.appendChild(pieceEl);
      }

      if (targetMove) {
        const marker = document.createElement("span");
        const capture = targetMove.isCapture || targetMove.enPassant || piece;
        marker.className = capture ? "capture-marker" : "move-marker";
        marker.setAttribute("aria-hidden", "true");
        button.appendChild(marker);
        button.setAttribute("aria-label", squareLabel(square) + ", legal destination");
      }

      fragment.appendChild(button);
    }

    boardEl.replaceChildren(fragment);
    boardFrameEl.classList.toggle("thinking", aiThinking);
  }

  function renderStatus(status) {
    statusCardEl.classList.remove("check", "thinking", "game-over");
    resultActionsEl.hidden = true;

    if (status.over) {
      statusCardEl.classList.add("game-over");
      resultActionsEl.hidden = false;
      if (status.type === "checkmate") {
        const won = status.winner === "w";
        statusIconEl.textContent = won ? "♔" : "♞";
        statusEyebrowEl.textContent = "Checkmate";
        statusTitleEl.textContent = won ? "You win" : "Computer wins";
        statusDetailEl.textContent = won
          ? "Checkmate. A well-played finish — the point is yours."
          : "Checkmate. Review the final position or start a fresh game.";
      } else {
        const drawCopy = {
          stalemate: ["Stalemate", "Draw by stalemate", "The side to move has no legal move and is not in check."],
          "fifty-move": ["Fifty-move rule", "Draw agreed", "Fifty moves passed without a pawn move or capture."],
          threefold: ["Threefold repetition", "Draw agreed", "The same position occurred three times with the same legal possibilities."],
          "insufficient-material": ["Insufficient material", "Draw agreed", "Neither side has enough material to force checkmate."]
        };
        const copy = drawCopy[status.type] || ["Game over", "Draw", status.message];
        statusIconEl.textContent = "½";
        statusEyebrowEl.textContent = copy[0];
        statusTitleEl.textContent = copy[1];
        statusDetailEl.textContent = copy[2];
      }
    } else if (aiThinking) {
      statusCardEl.classList.add("thinking");
      statusIconEl.textContent = "♞";
      statusEyebrowEl.textContent = "Black to move";
      statusTitleEl.textContent = "Thinking…";
      statusDetailEl.textContent = LEVEL_COPY[difficulty].name + " is considering a reply.";
    } else if (status.check) {
      statusCardEl.classList.add("check");
      statusIconEl.textContent = "♔";
      statusEyebrowEl.textContent = "Check · White to move";
      statusTitleEl.textContent = "Answer check";
      statusDetailEl.textContent = "Your king is under attack. Make a legal move to remove the threat.";
    } else {
      statusIconEl.textContent = "♟";
      statusEyebrowEl.textContent = "White to move";
      statusTitleEl.textContent = "Your move";
      statusDetailEl.textContent = status.repetitions === 2
        ? "This position has occurred twice. A third occurrence is a draw."
        : "Choose a piece, then choose a highlighted square.";
    }

    if (status.over) {
      blackTurnIndicatorEl.textContent = "Finished";
      blackTurnIndicatorEl.className = "turn-indicator";
      whiteTurnIndicatorEl.textContent = status.winner === "w" ? "Winner" : status.winner === "b" ? "Defeated" : "Draw";
      whiteTurnIndicatorEl.className = "turn-indicator" + (status.winner === "w" ? " active" : "");
    } else if (aiThinking) {
      blackTurnIndicatorEl.textContent = "Thinking";
      blackTurnIndicatorEl.className = "turn-indicator thinking";
      whiteTurnIndicatorEl.textContent = "Your side";
      whiteTurnIndicatorEl.className = "turn-indicator";
    } else {
      blackTurnIndicatorEl.textContent = "Waiting";
      blackTurnIndicatorEl.className = "turn-indicator";
      whiteTurnIndicatorEl.textContent = "Your turn";
      whiteTurnIndicatorEl.className = "turn-indicator active";
    }
  }

  function renderMoveList() {
    const fragment = document.createDocumentFragment();
    const moves = timeline.slice(1);
    emptyMovesEl.hidden = moves.length > 0;
    moveListEl.hidden = moves.length === 0;
    moveCountEl.textContent = Math.ceil(moves.length / 2) + (Math.ceil(moves.length / 2) === 1 ? " move" : " moves");

    for (let index = 1; index < timeline.length; index += 2) {
      const white = timeline[index];
      const black = timeline[index + 1];
      const row = document.createElement("li");
      row.className = "move-row";

      const number = document.createElement("span");
      number.className = "move-number";
      number.textContent = String(Math.ceil(index / 2)) + ".";
      row.appendChild(number);

      const whiteMove = document.createElement("span");
      whiteMove.className = "move-san" + (index === timeline.length - 1 ? " latest" : "");
      whiteMove.textContent = white.san;
      whiteMove.title = "White: " + white.san;
      row.appendChild(whiteMove);

      const blackMove = document.createElement("span");
      blackMove.className = "move-san" + (index + 1 === timeline.length - 1 ? " latest" : "");
      blackMove.textContent = black ? black.san : "";
      if (black) blackMove.title = "Black: " + black.san;
      row.appendChild(blackMove);
      fragment.appendChild(row);
    }
    moveListEl.replaceChildren(fragment);
    moveListWrapEl.scrollTop = moveListWrapEl.scrollHeight;
  }

  function renderDifficulty() {
    document.querySelectorAll("[data-difficulty]").forEach(function (button) {
      const selected = button.dataset.difficulty === difficulty;
      button.classList.toggle("selected", selected);
      button.setAttribute("aria-pressed", selected ? "true" : "false");
    });
    const copy = LEVEL_COPY[difficulty];
    computerLevelEl.textContent = copy.name + " · " + copy.subtitle;
    difficultyHintEl.textContent = copy.hint;
  }

  function renderMeta(status) {
    const fiftyMoves = Math.min(50, Math.floor(state.halfmove / 2));
    fiftyMoveCountEl.textContent = fiftyMoves + " / 50";
    fiftyMoveProgressEl.style.width = Math.min(100, state.halfmove) + "%";
    repetitionCountEl.textContent = status.repetitions === 1 ? "Once" : status.repetitions === 2 ? "Twice" : status.repetitions + " times";
  }

  function render(providedStatus) {
    const status = providedStatus || getStatus();
    renderBoard(status);
    renderStatus(status);
    renderMoveList();
    renderDifficulty();
    renderMeta(status);
    undoButtonEl.disabled = timeline.length <= 1;
  }

  function selectSquare(square) {
    selectedSquare = square;
    if (square !== null) {
      keyboardSquare = square;
      render();
      const target = boardEl.querySelector('[data-square="' + square + '"]');
      if (target) target.focus({ preventScroll: true });
    } else {
      render();
    }
  }

  function commitMove(move) {
    if (!move) return;
    const legal = Engine.legalMoves(state);
    const san = Engine.moveToSAN(state, move, legal);
    const applied = Engine.applyMove(state, move);
    state = applied.state;
    selectedSquare = null;
    addCurrentPosition(move, applied.info, san);
    const status = getStatus();
    render(status);
    if (!status.over) scheduleComputer();
  }

  function handleBoardClick(event) {
    const squareEl = event.target.closest("[data-square]");
    if (!squareEl || aiThinking || pendingPromotion || state.turn !== "w") return;
    const status = getStatus();
    if (status.over) return;

    const square = Number(squareEl.dataset.square);
    keyboardSquare = square;
    const piece = state.board[square];

    if (selectedSquare !== null) {
      const candidates = Engine.legalMoves(state, selectedSquare).filter(function (move) {
        return move.to === square;
      });

      if (candidates.length) {
        if (candidates.some(function (move) { return move.promotion; })) {
          openPromotion(candidates);
        } else {
          commitMove(candidates[0]);
        }
        return;
      }
    }

    if (piece && Engine.colorOf(piece) === "w") {
      selectSquare(selectedSquare === square ? null : square);
    } else if (selectedSquare !== null) {
      selectedSquare = null;
      render();
    }
  }

  function scheduleComputer() {
    aiThinking = true;
    const token = ++aiToken;
    const level = difficulty;
    render();

    aiTimer = setTimeout(function () {
      aiTimer = null;
      if (token !== aiToken) return;

      let move = null;
      try {
        move = AI.chooseMove(state, level, historyKeys());
      } catch (error) {
        console.error("Computer search failed; using a legal fallback.", error);
      }
      if (token !== aiToken) return;
      if (!move) {
        const legal = Engine.legalMoves(state);
        if (legal.length) move = legal[Math.floor(Math.random() * legal.length)];
      }

      aiThinking = false;
      if (move) {
        const legal = Engine.legalMoves(state);
        const san = Engine.moveToSAN(state, move, legal);
        const applied = Engine.applyMove(state, move);
        state = applied.state;
        addCurrentPosition(move, applied.info, san);
      }
      render();
    }, 100);
  }

  function undo() {
    if (timeline.length <= 1) return;
    cancelComputer();
    closePromotion();
    selectedSquare = null;

    const last = timeline[timeline.length - 1];
    const removeCount = last.info && last.info.color === "b" && timeline.length >= 3 ? 2 : 1;
    timeline.splice(timeline.length - removeCount, removeCount);
    state = timeline[timeline.length - 1].state;
    render();
  }

  function openPromotion(candidates) {
    pendingPromotion = candidates;
    promotionOverlayEl.hidden = false;
    const first = promotionChoicesEl.querySelector("button");
    if (first) first.focus();
  }

  function closePromotion() {
    pendingPromotion = null;
    promotionOverlayEl.hidden = true;
  }

  function choosePromotion(piece) {
    if (!pendingPromotion) return;
    const move = pendingPromotion.find(function (candidate) {
      return candidate.promotion === piece;
    });
    closePromotion();
    commitMove(move);
  }

  boardEl.addEventListener("click", handleBoardClick);

  boardEl.addEventListener("keydown", function (event) {
    const directions = {
      ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1]
    };
    const direction = directions[event.key];
    const current = event.target.closest("[data-square]");
    if (!direction || !current) return;
    event.preventDefault();
    const square = Number(current.dataset.square);
    const row = Math.max(0, Math.min(7, Engine.rowOf(square) + direction[0]));
    const col = Math.max(0, Math.min(7, Engine.colOf(square) + direction[1]));
    const destination = row * 8 + col;
    const target = boardEl.querySelector('[data-square="' + destination + '"]');
    if (!target) return;
    current.tabIndex = -1;
    target.tabIndex = 0;
    keyboardSquare = destination;
    target.focus({ preventScroll: true });
  });

  undoButtonEl.addEventListener("click", undo);
  newGameButtonEl.addEventListener("click", resetGame);
  playAgainButtonEl.addEventListener("click", resetGame);
  reviewBoardButtonEl.addEventListener("click", function () {
    resultActionsEl.hidden = true;
    const firstPiece = boardEl.querySelector(".piece.white");
    if (firstPiece) firstPiece.closest(".square").focus({ preventScroll: true });
  });

  document.querySelectorAll("[data-difficulty]").forEach(function (button) {
    button.addEventListener("click", function () {
      difficulty = button.dataset.difficulty;
      renderDifficulty();
      if (aiThinking) renderStatus(getStatus());
    });
  });

  promotionChoicesEl.addEventListener("click", function (event) {
    const button = event.target.closest("[data-promotion]");
    if (button) choosePromotion(button.dataset.promotion);
  });

  cancelPromotionEl.addEventListener("click", function () {
    closePromotion();
    render();
  });

  document.addEventListener("keydown", function (event) {
    if (!promotionOverlayEl.hidden) {
      if (event.key === "Escape") {
        event.preventDefault();
        closePromotion();
        render();
      }
      if (event.key === "Tab") {
        const focusable = Array.from(promotionOverlayEl.querySelectorAll("button"));
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        }
      }
      return;
    }

    if (event.ctrlKey || event.metaKey || event.altKey) return;
    if (event.key === "u" || event.key === "U") {
      event.preventDefault();
      undo();
    } else if (event.key === "n" || event.key === "N") {
      event.preventDefault();
      resetGame();
    }
  });

  resetGame();
})();