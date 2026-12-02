/* FourHit - CPU beyninin dogrulugu
 *
 *   node --test test/ai.test.js
 *
 * BURADA SINANAN SEY: arama, KENDI degerlendirmesine gore en iyi hamleyi
 * bulabiliyor mu? Hiz icin eklenen her sey (alfa-beta penceresi,
 * transpozisyon tablosu, hamle siralamasi) sonucu DEGISTIRMEMELIDIR.
 *
 * Olcut, hicbir hizlandirmasi olmayan sade bir negamax: ayni derinlikte
 * ayni degeri vermek zorunda. Bu test, "derinlik arttikca CPU zayifliyor"
 * hatasini yakalamak icin yazildi - sebebi, kokte dar pencereyle aranan
 * hamlelerin SINIR degerlerinin kesin skor sanilmasiydi.
 */
'use strict';

const test = require('node:test');
const assert = require('node:assert');

const Engine = require('../client/js/engine.js');
const Boards = require('../client/js/boards.js');
const AI = require('../client/js/ai.js');

const WIN = 1000000;

/* Tekrarlanabilir rastgelelik: test her calistirildiginda ayni konumlar. */
function rngFor(seed) {
  let s = seed >>> 0;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}

function yeniOyun(seed) {
  return Engine.create(Boards.pick(9, 7, rngFor(seed), null, 4), 4);
}

/* ----------------------------------------------------- olcut (referans)
 *
 * ai.js ile AYNI degerlendirme, ama hicbir hizlandirma yok: tablo yok,
 * siralama yok, artimli skor yok. Yavastir, dogrulugu apacik.
 */
function agirlik(need) {
  const w = new Array(need + 1).fill(0);
  for (let k = 1; k < need; k++) w[k] = (k === need - 1) ? 90 : (k === need - 2 ? 14 : k);
  w[need] = 400;
  return w;
}

function merkez(cols) {
  const mid = (cols - 1) / 2;
  const a = new Array(cols);
  for (let c = 0; c < cols; c++) a[c] = Math.round((mid - Math.abs(c - mid)) * 6);
  return a;
}

function degerlendir(g, wt, cs) {
  let s = 0;
  const c1 = g.cnt1, c2 = g.cnt2;
  for (let i = 0; i < c1.length; i++) {
    const a = c1[i], b = c2[i];
    if (a !== 0) { if (b === 0) s += wt[a]; }
    else if (b !== 0) s -= wt[b];
  }
  for (let c = 0; c < g.cols; c++) {
    const w = cs[c];
    if (!w) continue;
    for (let r = 0; r < g.rows; r++) {
      const v = g.cells[r * g.cols + c];
      if (v === 1) s += w; else if (v === 2) s -= w;
    }
  }
  return s;
}

function kazanirMi(g, c, p) {
  const r = Engine.landingRow(g, c);
  if (r < 0) return false;
  const ws = g.cellWindows[r * g.cols + c];
  const benim = p === 1 ? g.cnt1 : g.cnt2;
  const onun = p === 1 ? g.cnt2 : g.cnt1;
  const son = (g.need || 4) - 1;
  for (let k = 0; k < ws.length; k++) {
    if (benim[ws[k]] === son && onun[ws[k]] === 0) return true;
  }
  return false;
}

function sadeNegamax(g, depth, alpha, beta, ply, wt, cs) {
  const me = g.turn;
  const moves = [];
  for (let c = 0; c < g.cols; c++) if (Engine.landingRow(g, c) >= 0) moves.push(c);
  if (!moves.length) return 0;
  if (Engine.isDead(g)) return 0;
  for (const c of moves) if (kazanirMi(g, c, me)) return WIN - ply;
  if (depth <= 0) { const e = degerlendir(g, wt, cs); return me === 1 ? e : -e; }

  let best = -Infinity;
  for (const c of moves) {
    Engine.play(g, c);
    let v;
    if (g.winner === me) v = WIN - ply;
    else if (g.winner === 3) v = 0;
    else v = -sadeNegamax(g, depth - 1, -beta, -alpha, ply + 1, wt, cs);
    Engine.undo(g);
    if (v > best) best = v;
    if (v > alpha) alpha = v;
    if (alpha >= beta) break;
  }
  return best;
}

/* Her hamlenin TAM degeri (pencere daraltmasi yok). */
function gercekDegerler(g, depth) {
  const wt = agirlik(g.need || 4), cs = merkez(g.cols);
  const liste = [];
  for (let c = 0; c < g.cols; c++) {
    if (Engine.landingRow(g, c) < 0) continue;
    const me = g.turn;
    Engine.play(g, c);
    let v;
    if (g.winner === me) v = WIN - 1;
    else if (g.winner === 3) v = 0;
    else v = -sadeNegamax(g, depth - 1, -Infinity, Infinity, 1, wt, cs);
    Engine.undo(g);
    liste.push({ c, v });
  }
  liste.sort((a, b) => b.v - a.v);
  return liste;
}

/* Rastgele ama tekrarlanabilir bir ara konum uretir. */
function konum(seed, hamleSayisi) {
  const g = yeniOyun(seed);
  const rng = rngFor(seed * 31 + 7);
  for (let i = 0; i < hamleSayisi && !g.winner; i++) {
    const bos = [];
    for (let c = 0; c < g.cols; c++) if (Engine.landingRow(g, c) >= 0) bos.push(c);
    if (!bos.length) break;
    Engine.play(g, bos[(rng() * bos.length) | 0]);
  }
  return g.winner ? null : g;
}

/* ------------------------------------------------------------- testler */

test('arama, kendi degerlendirmesine gore en iyi hamleyi bulur', () => {
  const DERINLIK = 11;
  const hatalar = [];
  let denendi = 0;

  for (let t = 0; t < 14; t++) {
    const g = konum(7000 + t, 3 + (t % 12));
    if (!g) continue;
    denendi++;

    const gercek = gercekDegerler(g, DERINLIK);
    const enIyi = gercek[0].v;

    delete g.__aiCtx;                 // onceki konumun tablosu karismasin
    const r = AI.bestMove(g, { depth: DERINLIK, timeMs: 1000000, randomness: 0 });
    const secilen = gercek.find(x => x.c === r.col);
    assert.ok(secilen, 'secilen sutun oynanabilir olmali');

    if (secilen.v !== enIyi) {
      hatalar.push('konum ' + t + ': ai sutun ' + r.col + ' secti (deger ' + secilen.v +
                   '), en iyisi sutun ' + gercek[0].c + ' (deger ' + enIyi + ')');
    }
  }

  assert.ok(denendi >= 10, 'yeterli konum uretilmeli, uretilen: ' + denendi);
  assert.deepEqual(hatalar, [],
    'Arama kendi degerlendirmesinin en iyisini kacirdi. Bu, "derinlik arttikca ' +
    'CPU zayifliyor" belirtisinin sebebidir:\n' + hatalar.join('\n'));
});

test('bildirilen skor, secilen hamlenin gercek degeridir', () => {
  const DERINLIK = 9;
  for (let t = 0; t < 8; t++) {
    const g = konum(4100 + t, 4 + (t % 8));
    if (!g) continue;

    const gercek = gercekDegerler(g, DERINLIK);
    delete g.__aiCtx;
    const r = AI.bestMove(g, { depth: DERINLIK, timeMs: 1000000, randomness: 0 });
    if (r.reason) continue;           // zorunlu hamle / engelleme: arama yapilmadi

    const secilen = gercek.find(x => x.c === r.col);
    assert.equal(r.score, secilen.v,
      'konum ' + t + ': bildirilen skor ' + r.score + ', gercek deger ' + secilen.v +
      ' (sinir degeri kesin skor sanilmis olabilir)');
  }
});

test('derin arama sig aramanin buldugu kazanmayi kacirmaz', () => {
  // Kazanma hamlesi olan konumlarda derinlik ne olursa olsun kazanma oynanir.
  for (const derinlik of [2, 8, 20, 60]) {
    const g = yeniOyun(99);
    // 1. oyuncuya yan yana uc tas koy (dorduncusu kazandirir)
    Engine.play(g, 2); Engine.play(g, 0);
    Engine.play(g, 3); Engine.play(g, 0);
    Engine.play(g, 4); Engine.play(g, 0);
    assert.equal(g.turn, 1, 'sira 1. oyuncuda olmali');

    delete g.__aiCtx;
    const r = AI.bestMove(g, { depth: derinlik, timeMs: 5000, randomness: 0 });
    // dogrudan dogrula: secilen hamle gercekten kazandiriyor mu
    Engine.play(g, r.col);
    assert.equal(g.winner, 1,
      'derinlik ' + derinlik + ': kazanma hamlesi kacirildi (oynanan sutun ' + r.col + ')');
  }
});
