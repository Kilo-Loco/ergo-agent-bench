/* Computer opponent worker. The game remains fully client-side. */
importScripts("chess-engine.js", "ai.js");

self.onmessage = function (event) {
  const data = event.data || {};
  try {
    const result = self.ChessAI.chooseMove(data.state, data.difficulty || "medium");
    self.postMessage({
      id: data.id,
      move: result.move,
      score: result.score,
      nodes: result.nodes,
      depth: result.depth,
    });
  } catch (error) {
    self.postMessage({
      id: data.id,
      error: error && error.message ? error.message : String(error),
    });
  }
};
