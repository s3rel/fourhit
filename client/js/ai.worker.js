/* FourHit - CPU arka plan isciisi
 * Arama ana is parcacigini bloklamaz, oyun 60 FPS akmaya devam eder.
 */
importScripts('boards.js', 'engine.js', 'ai.js');

let cache = null;   // {key, game}

self.onmessage = function (e) {
  const msg = e.data;
  if (msg.type !== 'think') return;

  const { id, board, moves, starter, opts } = msg;
  const spec = self.Boards.decode(board);
  const key = board + '|' + starter;

  // ayni tabla icin oyunu yeniden kullan -> transpozisyon tablosu korunur
  if (!cache || cache.key !== key || cache.game.moves.length > moves.length) {
    cache = { key, game: self.Engine.create(spec) };
    cache.game.turn = starter || 1;
  }
  const g = cache.game;
  // eksik hamleleri uygula
  for (let i = g.moves.length; i < moves.length; i++) self.Engine.play(g, moves[i]);

  const t0 = Date.now();
  const res = self.AI.bestMove(g, opts);
  self.postMessage({ type: 'move', id, col: res.col, score: res.score, depth: res.depth, nodes: res.nodes, ms: Date.now() - t0, reason: res.reason });
};
