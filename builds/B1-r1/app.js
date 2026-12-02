(function () {
  "use strict";

  const Engine = window.ChessEngine;
  const game = new Engine.ChessGame();
  const PIECES = {
    k: "♚",
    q: "♛",
    r: "♜",
    b: "♝",
    n: "♞",
    p: "♟",
  };
  const PIECE_NAMES = {
    k: "King",
    q: "Queen",
    r: "Rook",
    b: "Bishop",
    n: "Knight",
    p: "Pawn",
  };

  const boardEl = document.getElementById("board");
  const difficultyEl = document.getElementById("difficulty");
  const difficultyLabel = document.getElementById("difficulty-label");
  const thinkingEl = document.getElementById("thinking");
  const turnLabel = document.getElementById("turn-label");
  const opponentResult = document.getElementById("opponent-result");
  const statusKicker = document.getElementById("status-kicker");
  const statusTitle = document.getElementById("status-title");
  const statusDetail = document.getElementById("status-detail");
  const statusDot = document.getElementById("status-dot");
  const moveListEl = document.getElementById("move-list");
  const moveCountEl = document.getElementById("move-count");
  const undoButton = document.getElementById("undo");
  const promotionDialog = document.getElementById("promotion-dialog");
  const gameOverDialog = document.getElementById("game-over-dialog");
  const toastEl = document.getElementById("toast");

  let selected = null;
  let selectedMoves = [];
  let pendingPromotion = null;
  let aiThinking = false;
  let aiWorker = null;
  let workerFailed = false;
  let aiToken = 0;
  let aiTimer = null;
  let gameOverToken = 0;
  let toastTimer = null;

  function squareButton(square) {
    return boardEl.querySelector('[data-square="' + square + '"]');
  }

  function latestMove() {
    if (!game.history.length) return null;
    return game.history[game.history.length - 1].move;
  }

  function pieceDescription(piece) {
    if (!piece) return "empty";
    return (piece === piece.toUpperCase() ? "White " : "Black ") +
      PIECE_NAMES[piece.toLowerCase()];
  }

  function renderBoard() {
    const fragment = document.createDocumentFragment();
    const last = latestMove();
    const checkedColor = game.inCheck(game.state.turn) ? game.state.turn : null;
    const targets = new Map();
    for (const move of selectedMoves) {
      if (!targets.has(move.to)) targets.set(move.to, []);
      targets.get(move.to).push(move);
    }

    for (let index = 0; index < 64; index++) {
      const square = Engine.squareName(index);
      const rank = Math.floor(index / 8);
      const file = index % 8;
      const piece = game.state.board[index];
      const button = document.createElement("button");
      button.type = "button";
      button.className = "square " + ((rank + file) % 2 === 0 ? "light" : "dark");
      button.dataset.square = square;
      button.setAttribute("role", "gridcell");

      const descriptions = [square, pieceDescription(piece)];
      if (last && (last.from === index || last.to === index)) {
        button.classList.add("last-move");
      }
      if (selected === square) {
        button.classList.add("selected");
        descriptions.push("selected");
      }
      if (targets.has(square)) {
        button.classList.add("legal");
        if (piece || targets.get(square).some((move) => move.enPassant)) {
          button.classList.add("capture");
        }
        descriptions.push("legal destination");
      }
      if (
        checkedColor &&
        piece &&
        piece.toLowerCase() === "k" &&
        Engine.colorOf(piece) === checkedColor
      ) {
        button.classList.add("in-check");
        descriptions.push("in check");
      }
      button.setAttribute("aria-label", descriptions.join(", "));
      button.addEventListener("click", onSquareClick);

      if (piece) {
        const pieceEl = document.createElement("span");
        const color = Engine.colorOf(piece);
        pieceEl.className = "piece " + (color === "w" ? "white" : "black");
        pieceEl.textContent = PIECES[piece.toLowerCase()];
        pieceEl.setAttribute("aria-hidden", "true");
        button.appendChild(pieceEl);
      }

      if (targets.has(square)) {
        const marker = document.createElement("span");
        marker.className = "move-marker";
        marker.setAttribute("aria-hidden", "true");
        button.appendChild(marker);
      }

      if (file === 0) {
        const coordinate = document.createElement("span");
        coordinate.className = "coordinate rank-coordinate";
        coordinate.textContent = String(8 - rank);
        coordinate.setAttribute("aria-hidden", "true");
        button.appendChild(coordinate);
      }
      if (rank === 7) {
        const coordinate = document.createElement("span");
        coordinate.className = "coordinate file-coordinate";
        coordinate.textContent = "abcdefgh"[file];
        coordinate.setAttribute("aria-hidden", "true");
        button.appendChild(coordinate);
      }

      fragment.appendChild(button);
    }

    boardEl.replaceChildren(fragment);
  }

  function renderMoves() {
    const history = game.history;
    const count = history.length;
    moveCountEl.textContent = count + (count === 1 ? " move" : " moves");

    if (!count) {
      moveListEl.innerHTML =
        '<div class="empty-moves"><span aria-hidden="true">♟</span>' +
        "<p>Your game begins here.</p>" +
        "<small>Moves will appear in algebraic notation.</small></div>";
      return;
    }

    const fragment = document.createDocumentFragment();
    for (let i = 0; i < history.length; i += 2) {
      const row = document.createElement("div");
      row.className = "move-row";
      row.setAttribute("role", "row");

      const number = document.createElement("span");
      number.className = "move-number";
      number.textContent = String(i / 2 + 1);
      row.appendChild(number);

      for (let offset = 0; offset < 2; offset++) {
        const moveIndex = i + offset;
        const cell = document.createElement("span");
        cell.className = "move-san";
        if (history[moveIndex]) {
          cell.textContent = history[moveIndex].san;
          if (moveIndex === history.length - 1) cell.classList.add("latest");
        } else {
          cell.textContent = "…";
          cell.classList.add("placeholder");
        }
        row.appendChild(cell);
      }
      fragment.appendChild(row);
    }

    moveListEl.replaceChildren(fragment);
    requestAnimationFrame(() => {
      moveListEl.scrollTop = moveListEl.scrollHeight;
    });
  }

  function renderStatus() {
    const outcome = game.lastOutcome;
    const checked = game.inCheck(game.state.turn);
    statusDot.className = "status-dot";
    thinkingEl.hidden = !aiThinking;
    undoButton.disabled = game.history.length === 0;
    opponentResult.hidden = true;

    if (outcome) {
      if (outcome.type === "checkmate") {
        const youWon = outcome.winner === "w";
        statusKicker.textContent = "CHECKMATE";
        statusTitle.textContent = youWon ? "You win!" : "Computer wins";
        statusDetail.textContent = youWon
          ? "A well-played finish. The computer has no legal response."
          : "The computer delivered mate. Review the game or start a new one.";
        turnLabel.textContent = youWon ? "Victory" : "Checkmate";
        opponentResult.textContent = youWon ? "Defeated" : "Winner";
        opponentResult.hidden = false;
        statusDot.classList.add(youWon ? "" : "danger");
      } else {
        const titles = {
          stalemate: "Stalemate",
          "fifty-move": "Fifty-move draw",
          threefold: "Threefold draw",
          "insufficient-material": "Insufficient material",
        };
        statusKicker.textContent = "GAME DRAWN";
        statusTitle.textContent = titles[outcome.type] || "Game drawn";
        statusDetail.textContent = outcome.message + ".";
        turnLabel.textContent = "Draw";
        opponentResult.textContent = "Draw";
        opponentResult.hidden = false;
      }
      return;
    }

    if (aiThinking) {
      statusKicker.textContent = "BLACK TO MOVE";
      statusTitle.textContent = "Computer is thinking";
      statusDetail.textContent = "The computer is considering its reply.";
      statusDot.classList.add("thinking");
      turnLabel.textContent = "Please wait";
    } else if (game.state.turn === "w") {
      statusKicker.textContent = "WHITE TO MOVE";
      statusTitle.textContent = checked ? "Check!" : "Your move";
      statusDetail.textContent = checked
        ? "Your king is under attack. Make a move that gets out of check."
        : selected
          ? "Highlighted squares are legal destinations for this piece."
          : "Choose a piece to see its legal moves.";
      turnLabel.textContent = checked ? "Respond to check" : "Your turn";
      if (checked) statusDot.classList.add("danger");
    } else {
      statusKicker.textContent = "BLACK TO MOVE";
      statusTitle.textContent = "Computer's turn";
      statusDetail.textContent = "The computer is preparing its move.";
      turnLabel.textContent = "Computer's turn";
    }
  }

  function render() {
    renderBoard();
    renderMoves();
    renderStatus();
  }

  function clearSelection() {
    selected = null;
    selectedMoves = [];
  }

  function onSquareClick(event) {
    const square = event.currentTarget.dataset.square;
    if (game.lastOutcome || aiThinking || game.state.turn !== "w") return;

    const index = Engine.squareIndex(square);
    const piece = game.state.board[index];

    if (selected) {
      const matching = selectedMoves.filter((move) => move.to === square);
      if (matching.length) {
        if (matching.some((move) => move.promotion)) {
          openPromotion(selected, square);
        } else {
          playHumanMove(selected, square, null);
        }
        return;
      }
    }

    if (piece && Engine.colorOf(piece) === "w") {
      selected = square;
      selectedMoves = game.moves(square);
      if (!selectedMoves.length) {
        showToast("That piece has no legal moves right now.");
      }
    } else {
      clearSelection();
    }
    renderBoard();
    renderStatus();
  }

  function playHumanMove(from, to, promotion) {
    const result = game.move(from, to, promotion);
    if (!result.ok) {
      showToast(result.error || "That move is not legal.");
      return;
    }

    clearSelection();
    render();

    if (result.outcome) {
      queueGameOver(result.outcome);
    } else {
      beginComputerTurn();
    }
  }

  function beginComputerTurn() {
    if (game.state.turn !== "b" || game.lastOutcome) return;
    aiThinking = true;
    const token = ++aiToken;
    renderStatus();
    aiTimer = setTimeout(() => runComputer(token), 300);
  }

  function createWorker() {
    if (workerFailed || aiWorker) return aiWorker;
    try {
      const worker = new Worker("ai-worker.js");
      worker.onmessage = function (event) {
        const data = event.data || {};
        if (data.id !== aiToken || !aiThinking) return;
        if (data.error) {
          workerFailed = true;
          worker.terminate();
          if (aiWorker === worker) aiWorker = null;
          runComputerFallback(data.id);
          return;
        }
        receiveComputerMove(data.move);
      };
      worker.onerror = function (event) {
        if (event) event.preventDefault();
        if (aiWorker !== worker) return;
        workerFailed = true;
        worker.terminate();
        aiWorker = null;
        if (aiThinking) runComputerFallback(aiToken);
      };
      aiWorker = worker;
      return worker;
    } catch (error) {
      workerFailed = true;
      aiWorker = null;
      return null;
    }
  }

  function runComputer(token) {
    if (token !== aiToken || !aiThinking) return;
    const worker = createWorker();
    if (!worker) {
      runComputerFallback(token);
      return;
    }
    try {
      worker.postMessage({
        id: token,
        state: game.state,
        difficulty: difficultyEl.value,
      });
    } catch (error) {
      workerFailed = true;
      worker.terminate();
      aiWorker = null;
      runComputerFallback(token);
    }
  }

  function runComputerFallback(token) {
    if (token !== aiToken || !aiThinking) return;
    setTimeout(() => {
      if (token !== aiToken || !aiThinking) return;
      try {
        const result = window.ChessAI.chooseMove(game.state, difficultyEl.value);
        receiveComputerMove(result.move);
      } catch (error) {
        aiThinking = false;
        renderStatus();
        showToast("The computer could not move. Undo or start a new game.");
      }
    }, 30);
  }

  function receiveComputerMove(move) {
    if (!aiThinking || game.state.turn !== "b") return;
    aiThinking = false;
    aiTimer = null;

    if (!move) {
      render();
      return;
    }

    const result = game.move(move.from, move.to, move.promotion);
    if (!result.ok) {
      render();
      showToast("The computer returned an invalid move. Please undo.");
      return;
    }

    clearSelection();
    render();
    if (result.outcome) queueGameOver(result.outcome);
  }

  function cancelComputer() {
    aiToken++;
    if (aiTimer) clearTimeout(aiTimer);
    aiTimer = null;
    aiThinking = false;
    if (aiWorker) {
      aiWorker.terminate();
      aiWorker = null;
    }
  }

  function undoMoves() {
    if (!game.history.length) return;
    cancelComputer();
    gameOverToken++;
    if (gameOverDialog.open) gameOverDialog.close();
    if (promotionDialog.open) promotionDialog.close();
    pendingPromotion = null;

    const plies = game.state.turn === "b" ? 1 : 2;
    const count = Math.min(plies, game.history.length);
    for (let i = 0; i < count; i++) game.undo();
    clearSelection();
    render();
    showToast(count === 2 ? "Round undone — your move." : "Move undone — your move.");
  }

  function newGame() {
    cancelComputer();
    gameOverToken++;
    game.reset();
    clearSelection();
    pendingPromotion = null;
    if (promotionDialog.open) promotionDialog.close();
    if (gameOverDialog.open) gameOverDialog.close();
    render();
    showToast("New game — you play White.");
  }

  function openPromotion(from, to) {
    pendingPromotion = { from, to };
    if (typeof promotionDialog.showModal === "function") {
      promotionDialog.showModal();
    } else {
      promotionDialog.setAttribute("open", "");
    }
  }

  function closePromotion() {
    pendingPromotion = null;
    if (promotionDialog.open) promotionDialog.close();
    else promotionDialog.removeAttribute("open");
  }

  function choosePromotion(piece) {
    if (!pendingPromotion) return;
    const pending = pendingPromotion;
    closePromotion();
    playHumanMove(pending.from, pending.to, piece);
  }

  function queueGameOver(outcome) {
    const token = ++gameOverToken;
    setTimeout(() => {
      if (token !== gameOverToken || !game.lastOutcome) return;
      showGameOver(outcome);
    }, 450);
  }

  function showGameOver(outcome) {
    const icon = document.getElementById("game-over-icon");
    const kicker = document.getElementById("game-over-kicker");
    const title = document.getElementById("game-over-title");
    const message = document.getElementById("game-over-message");

    if (outcome.type === "checkmate") {
      const youWon = outcome.winner === "w";
      icon.textContent = youWon ? "♔" : "♚";
      kicker.textContent = "CHECKMATE";
      title.textContent = youWon ? "You win!" : "Computer wins";
      message.textContent = outcome.message + ". " +
        (youWon ? "Excellent play." : "Review the final position and try again.");
    } else {
      icon.textContent = "½";
      kicker.textContent = "GAME DRAWN";
      title.textContent = "A hard-fought draw";
      message.textContent = outcome.message + ".";
    }

    if (typeof gameOverDialog.showModal === "function") gameOverDialog.showModal();
    else gameOverDialog.setAttribute("open", "");
  }

  function showToast(message) {
    if (toastTimer) clearTimeout(toastTimer);
    toastEl.textContent = message;
    toastEl.hidden = false;
    toastTimer = setTimeout(() => {
      toastEl.hidden = true;
      toastTimer = null;
    }, 2600);
  }

  boardEl.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
      clearSelection();
      renderBoard();
      renderStatus();
    }
  });

  document.querySelectorAll("[data-promotion]").forEach((button) => {
    button.addEventListener("click", () => choosePromotion(button.dataset.promotion));
  });

  document.getElementById("cancel-promotion").addEventListener("click", closePromotion);
  promotionDialog.addEventListener("cancel", () => {
    pendingPromotion = null;
  });
  promotionDialog.addEventListener("keydown", (event) => {
    const key = event.key.toLowerCase();
    if (["q", "r", "b", "n"].includes(key)) {
      event.preventDefault();
      choosePromotion(key);
    }
  });

  document.getElementById("undo").addEventListener("click", undoMoves);
  document.getElementById("new-game").addEventListener("click", newGame);
  document.getElementById("new-game-top").addEventListener("click", newGame);
  document.getElementById("play-again").addEventListener("click", newGame);
  document.getElementById("review-board").addEventListener("click", () => {
    if (gameOverDialog.open) gameOverDialog.close();
  });

  difficultyEl.addEventListener("change", () => {
    difficultyLabel.textContent =
      difficultyEl.options[difficultyEl.selectedIndex].text;
    showToast("Difficulty set to " + difficultyEl.options[difficultyEl.selectedIndex].text + ".");
  });

  document.addEventListener("keydown", (event) => {
    if (promotionDialog.open || gameOverDialog.open) return;
    if (/INPUT|SELECT|TEXTAREA/.test(event.target.tagName)) return;
    if (event.key.toLowerCase() === "u") undoMoves();
    if (event.key.toLowerCase() === "n") newGame();
  });

  render();
})();
