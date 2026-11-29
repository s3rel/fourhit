/* FourHit - oyun motoru (istemci + sunucu ortak)
 *
 * Yercekimi maskeye duyarlidir: tas, sutunda asagiya duser ve zemine, bir duvara
 * ya da baska bir tasa carpinca durur. Duvarin ustune yigilabilir.
 *
 * Kazanma ve "olu konum" tespiti, tabla uretilirken cikarilan 4'lu pencereler
 * uzerinden artimli sayaclarla yapilir -> hem dogru hem hizli.
 */
(function (root, factory) {
  const m = factory(
    typeof module === 'object' && module.exports ? require('./boards.js') : root.Boards
  );
  if (typeof module === 'object' && module.exports) module.exports = m;
  else root.Engine = m;
})(typeof self !== 'undefined' ? self : this, function (Boards) {
  'use strict';

  const EMPTY = 0, WALL = -1;

  function create(spec, need) {
    const { rows, cols, mask } = spec;
    const N = need || spec.need || 4;      // kac tas yan yana gelmeli
    const size = rows * cols;
    const cells = new Int8Array(size);
    for (let i = 0; i < size; i++) cells[i] = mask[i] ? EMPTY : WALL;

    const wins = Boards.windows(rows, cols, mask, N);
    const cellWindows = new Array(size);
    for (let i = 0; i < size; i++) cellWindows[i] = [];
    wins.forEach((w, wi) => { for (const ci of w.cells) cellWindows[ci].push(wi); });

    return {
      spec,
      rows, cols, size,
      need: N,
      name: spec.name,
      cells,
      wins,
      winKinds: wins.map(w => w.kind),
      cellWindows: cellWindows.map(a => Int32Array.from(a)),
      cnt1: new Int8Array(wins.length),
      cnt2: new Int8Array(wins.length),
      // her oyuncu icin "hala kazanilabilir" pencere sayisi
      alive1: wins.length,
      alive2: wins.length,
      moves: [],      // {col, row, idx, player}
      turn: 1,
      winner: 0,      // 0 = yok, 1/2 = oyuncu, 3 = olu konum (beraberlik)
      winLine: null,
      placed: 0,
      capacity: countPlayable(cells)
    };
  }

  function countPlayable(cells) {
    let n = 0;
    for (let i = 0; i < cells.length; i++) if (cells[i] !== WALL) n++;
    return n;
  }

  /* Tasin bu sutunda duracagi satir; oynanamazsa -1.
   *
   * Bir sutun daima [dolu/duvar...][ilk BOS][gerisi] bicimindedir: tas en alttaki
   * bos hucreye duser, altindaki her sey ya tas ya duvardir. Bu yuzden "alttan ilk
   * bos hucre" aramak yeterlidir ve destek kontrolune gerek kalmaz. */
  function landingRow(g, c) {
    if (c < 0 || c >= g.cols) return -1;
    const cols = g.cols, cells = g.cells;
    for (let r = 0; r < g.rows; r++) if (cells[r * cols + c] === EMPTY) return r;
    return -1;
  }

  function canPlay(g, c) { return g.winner === 0 && landingRow(g, c) >= 0; }

  function legal(g) {
    const out = [];
    if (g.winner !== 0) return out;
    for (let c = 0; c < g.cols; c++) if (landingRow(g, c) >= 0) out.push(c);
    return out;
  }

  /* Hamleyi uygular. Basarisizsa null, basarili ise {row, col, win, line} doner. */
  function play(g, c) {
    const r = landingRow(g, c);
    if (g.winner !== 0 || r < 0) return null;
    const p = g.turn;
    const idx = r * g.cols + c;
    g.cells[idx] = p;
    g.placed++;
    g.moves.push({ col: c, row: r, idx, player: p });

    const mine = p === 1 ? g.cnt1 : g.cnt2;
    const theirs = p === 1 ? g.cnt2 : g.cnt1;
    const ws = g.cellWindows[idx];
    let winCells = null;

    for (let k = 0; k < ws.length; k++) {
      const wi = ws[k];
      // ilk tasim bu pencereye giriyorsa pencere rakip icin olur
      if (mine[wi] === 0) {
        // rakibin canli pencere sayisi azalir (ilk tasim giriyor)
        if (p === 1) g.alive2--; else g.alive1--;
      }
      mine[wi]++;
      if (mine[wi] === g.need) {
        if (!winCells) winCells = new Set();
        for (const ci of g.wins[wi].cells) winCells.add(ci);
      }
    }

    if (winCells) {
      g.winner = p;
      g.winLine = Array.from(winCells).sort((a, b) => a - b);
    } else if (g.alive1 === 0 && g.alive2 === 0) {
      g.winner = 3; // olu konum: kimse artik 4'lu yapamaz
      g.winLine = null;
    } else {
      g.turn = p === 1 ? 2 : 1;
    }
    return { row: r, col: c, player: p, win: g.winner === p, dead: g.winner === 3, line: g.winLine };
  }

  function undo(g) {
    const mv = g.moves.pop();
    if (!mv) return null;
    const p = mv.player;
    const mine = p === 1 ? g.cnt1 : g.cnt2;
    const theirs = p === 1 ? g.cnt2 : g.cnt1;
    const ws = g.cellWindows[mv.idx];
    for (let k = 0; k < ws.length; k++) {
      const wi = ws[k];
      mine[wi]--;
      if (mine[wi] === 0) { if (p === 1) g.alive2++; else g.alive1++; }
    }
    g.cells[mv.idx] = EMPTY;
    g.placed--;
    g.winner = 0;
    g.winLine = null;
    g.turn = p;
    return mv;
  }

  function isFull(g) { return g.placed >= g.capacity; }

  /* Hicbir oyuncu artik 4'lu yapamiyor mu? */
  function isDead(g) { return g.alive1 === 0 && g.alive2 === 0; }

  function status(g) {
    if (g.winner === 1 || g.winner === 2) return 'win';
    if (g.winner === 3 || isDead(g)) return 'dead';
    if (legal(g).length === 0) return 'dead';
    return 'playing';
  }

  function at(g, r, c) { return g.cells[r * g.cols + c]; }

  function snapshot(g) {
    let s = '';
    for (let i = 0; i < g.size; i++) {
      const v = g.cells[i];
      s += v === WALL ? '#' : (v === EMPTY ? '.' : String(v));
    }
    return s;
  }

  /* Bir oyuncunun tabladaki en uzun kesintisiz dizisi ve bu uzunluktan kac tane
   * oldugu. Kilitlenen turu beraberlige birakmadan karara baglamak icin. */
  function bestRun(g, p) {
    const dirs = [[1, 0], [0, 1], [1, 1], [1, -1]];
    let max = 0, count = 0;
    for (const [dc, dr] of dirs) {
      for (let r = 0; r < g.rows; r++) {
        for (let c = 0; c < g.cols; c++) {
          if (g.cells[r * g.cols + c] !== p) continue;
          // yalnizca dizinin basindan say
          const pr = r - dr, pc = c - dc;
          if (pr >= 0 && pr < g.rows && pc >= 0 && pc < g.cols &&
              g.cells[pr * g.cols + pc] === p) continue;
          let n = 0, rr = r, cc = c;
          while (rr >= 0 && rr < g.rows && cc >= 0 && cc < g.cols &&
                 g.cells[rr * g.cols + cc] === p) { n++; rr += dr; cc += dc; }
          if (n > max) { max = n; count = 1; }
          else if (n === max) count++;
        }
      }
    }
    return { max, count };
  }

  /* Kilitlenmis turu karara baglar.
   * winner: 1/2 kazanan, 0 = gercekten esit (tur bastan oynanir). */
  function decideLocked(g) {
    const a = bestRun(g, 1), b = bestRun(g, 2);
    let winner = 0;
    if (a.max !== b.max) winner = a.max > b.max ? 1 : 2;
    else if (a.count !== b.count) winner = a.count > b.count ? 1 : 2;
    return { winner, p1: a, p2: b };
  }

  /* Hamle listesinden tahtayi yeniden kurar (yeniden baglanma senkronu). */
  function fromMoves(spec, cols, starter, need) {
    const g = create(spec, need);
    g.turn = starter || 1;
    for (const c of cols) play(g, c);
    return g;
  }

  return {
    EMPTY, WALL,
    create, play, undo, legal, canPlay, landingRow,
    isFull, isDead, status, at, snapshot, fromMoves, countPlayable,
    bestRun, decideLocked
  };
});
