/* FourHit - sunucu tarafi arama isciisi
 *
 * Arama senkron ve agirdir (~1-3 M dugum). Ana is parcaciginda calistirilirsa
 * o sure boyunca TUM odalarin hamleleri, zamanlayicilari ve WebSocket trafigi
 * beklemek zorunda kalir. Bu yuzden arama ayri bir is parcaciginda yapilir ve
 * istekler sirayla islenir.
 */
'use strict';

const { parentPort } = require('worker_threads');
const Boards = require('../client/js/boards.js');
const Engine = require('../client/js/engine.js');
const AI = require('../client/js/ai.js');

let cache = null;   // {key, game} - ayni tablada transpozisyon tablosunu korur

parentPort.on('message', (msg) => {
  const { id, board, moves, starter, need, opts } = msg;
  let col = -1, depth = 0;
  try {
    const spec = Boards.decode(board);
    const key = board + '|' + starter;
    if (!cache || cache.key !== key || cache.game.moves.length > moves.length) {
      cache = { key, game: Engine.create(spec, need) };
      cache.game.turn = starter || 1;
    }
    const g = cache.game;
    for (let i = g.moves.length; i < moves.length; i++) Engine.play(g, moves[i]);
    const res = AI.bestMove(g, opts);
    col = res.col;
    depth = res.depth;
  } catch (e) {
    col = -1;
  }
  parentPort.postMessage({ id, col, depth });
});
