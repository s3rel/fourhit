/* FourHit - CPU beyni
 *
 * Negamax + alfa-beta budama, iteratif derinlesme, Zobrist transpozisyon tablosu,
 * killer/history hamle siralamasi. Her tabla sekli (duvarlar dahil) desteklenir.
 *
 * Seviyeler:
 *   KOLAY  derinlik 2,  %25 rastgele
 *   ORTA   derinlik 8,  %5  rastgele
 *   ZOR    sure butceli iteratif derinlesme, hatasiz
 *   ULTRA  ZOR ile AYNI arama, yalnizca dusunme butcesi cok daha buyuk
 *          (bkz. config.js LEVELS.ultra) - tek kisilik modda, oyuncu
 *          kazanma ihtimalini daha da asagi cekmek icin
 *
 * Her seviyede sunlar GARANTIDIR (siralama asamasinda dogrudan bulunur):
 *   - kazanma hamlesi varsa oynanir  (ZOR, ULTRA ve ORTA'da)
 *   - rakibin kazanma hamlesi varsa kapatilir (ZOR, ULTRA ve ORTA'da)
 */
(function (root, factory) {
  const m = factory(
    typeof module === 'object' && module.exports ? require('./engine.js') : root.Engine
  );
  if (typeof module === 'object' && module.exports) module.exports = m;
  else root.AI = m;
})(typeof self !== 'undefined' ? self : this, function (Engine) {
  'use strict';

  const WIN = 1000000;
  const MATE_ZONE = WIN - 1000;
  const TT_BITS = 18;
  const TT_SIZE = 1 << TT_BITS;
  const TT_MASK = TT_SIZE - 1;
  const EXACT = 0, LOWER = 1, UPPER = 2;

  /* Pencere doluluguna gore sezgisel agirlik. Son iki basamak agir basar:
   * "bir eksik" neredeyse kazanmak, "iki eksik" ciddi tehdit demektir. */
  function weightTable(need) {
    const w = new Int32Array(need + 1);
    for (let k = 1; k < need; k++) {
      if (k === need - 1) w[k] = 90;
      else if (k === need - 2) w[k] = 14;
      else w[k] = k;
    }
    w[need] = 400;   // yalnizca gecici: kazanma ayrica ele alinir
    return w;
  }

  /* Bir pencerenin 1. oyuncu acisindan katkisi. Icinde iki renk varsa olu. */
  function contrib(wt, a, b) {
    if (a !== 0) return b === 0 ? wt[a] : 0;
    return b !== 0 ? -wt[b] : 0;
  }

  function sumContrib(ctx, ws) {
    const c1 = ctx.g.cnt1, c2 = ctx.g.cnt2, wt = ctx.wt;
    let s = 0;
    for (let k = 0; k < ws.length; k++) { const wi = ws[k]; s += contrib(wt, c1[wi], c2[wi]); }
    return s;
  }

  function rnd32() { return (Math.random() * 0x100000000) >>> 0; }

  /* ---------------- arama durumu ---------------- */

  function makeCtx(g) {
    const size = g.size, cols = g.cols, rows = g.rows;
    const z1 = [new Int32Array(size), new Int32Array(size)];
    const z2 = [new Int32Array(size), new Int32Array(size)];
    for (let p = 0; p < 2; p++) {
      for (let i = 0; i < size; i++) { z1[p][i] = rnd32() | 0; z2[p][i] = rnd32() | 0; }
    }
    const tops = new Int8Array(cols);
    for (let c = 0; c < cols; c++) tops[c] = Engine.landingRow(g, c);

    // merkeze yakinlik puani (tek sutunlu tablalarda gercek bir merkez vardir)
    const mid = (cols - 1) / 2;
    const centerScore = new Int32Array(cols);
    for (let c = 0; c < cols; c++) centerScore[c] = Math.round((mid - Math.abs(c - mid)) * 6);

    const need = g.need || 4;
    return {
      g, cols, rows, size,
      need, wt: weightTable(need), score: 0,
      z1, z2, h1: 0, h2: 0,
      tops,
      ttKey: new Float64Array(TT_SIZE),
      ttVal: new Int32Array(TT_SIZE),
      ttMeta: new Int32Array(TT_SIZE),   // depth<<8 | flag<<4 | (move+1)
      ttUsed: new Uint8Array(TT_SIZE),
      killers: new Int32Array(128 * 2).fill(-1),
      history: new Int32Array(cols * 2),
      centerScore,
      nodes: 0, deadline: 0, aborted: false
    };
  }

  /* Her oyun icin arama baglami bir kez kurulur, sonraki hamlelerde yeniden
   * kullanilir. Boylece hamle basina megabaytlarca tablo ayrilmaz ve
   * transpozisyon tablosu ayni oyun icinde gecerliligini korur. */
  function ctxFor(g) {
    if (!g.__aiCtx) g.__aiCtx = makeCtx(g);
    const ctx = g.__aiCtx;
    for (let c = 0; c < ctx.cols; c++) ctx.tops[c] = Engine.landingRow(g, c);
    ctx.h1 = 0; ctx.h2 = 0;
    for (let i = 0; i < ctx.size; i++) {
      const v = g.cells[i];
      if (v === 1 || v === 2) { ctx.h1 ^= ctx.z1[v - 1][i]; ctx.h2 ^= ctx.z2[v - 1][i]; }
    }
    ctx.killers.fill(-1);
    ctx.history.fill(0);
    ctx.nodes = 0;
    ctx.aborted = false;
    ctx.deadline = 0;
    ctx.score = fullEvaluate(ctx);
    return ctx;
  }

  function key(ctx) {
    // 32 bit + 20 bit -> 52 bit guvenli tamsayi anahtari
    return (ctx.h1 >>> 0) * 1048576 + ((ctx.h2 >>> 12) & 0xFFFFF);
  }

  function doMove(ctx, c) {
    const g = ctx.g;
    const r = ctx.tops[c];
    const idx = r * ctx.cols + c;
    const p = g.turn;
    // Degerlendirme ARTIMLI tutulur: yaprakta tum pencereleri taramak,
    // 6'li modda tabla basina ~1250 pencereyle arama hizini oldururdu.
    const ws = g.cellWindows[idx];
    const before = sumContrib(ctx, ws);
    Engine.play(g, c);
    ctx.score += sumContrib(ctx, ws) - before +
                 (p === 1 ? ctx.centerScore[c] : -ctx.centerScore[c]);
    ctx.h1 ^= ctx.z1[p - 1][idx];
    ctx.h2 ^= ctx.z2[p - 1][idx];
    // bir sonraki dusus satiri: bu satirin ustundeki ilk bos hucre
    let nr = -1;
    for (let rr = r + 1; rr < ctx.rows; rr++) {
      if (g.cells[rr * ctx.cols + c] === Engine.EMPTY) { nr = rr; break; }
    }
    ctx.tops[c] = nr;
    return idx;
  }

  function undoMove(ctx, c) {
    const g = ctx.g;
    const last = g.moves[g.moves.length - 1];
    const ws = g.cellWindows[last.idx];
    const before = sumContrib(ctx, ws);
    const mv = Engine.undo(g);
    ctx.score += sumContrib(ctx, ws) - before -
                 (mv.player === 1 ? ctx.centerScore[c] : -ctx.centerScore[c]);
    ctx.h1 ^= ctx.z1[mv.player - 1][mv.idx];
    ctx.h2 ^= ctx.z2[mv.player - 1][mv.idx];
    ctx.tops[c] = mv.row;
  }

  /* Bu sutuna oynarsa p kazanir mi? (artimli pencere sayaclari ile) */
  function isWinningMove(ctx, c, p) {
    const r = ctx.tops[c];
    if (r < 0) return false;
    const g = ctx.g;
    const idx = r * ctx.cols + c;
    const ws = g.cellWindows[idx];
    const mine = p === 1 ? g.cnt1 : g.cnt2;
    const theirs = p === 1 ? g.cnt2 : g.cnt1;
    const last = ctx.need - 1;
    for (let k = 0; k < ws.length; k++) {
      const wi = ws[k];
      if (mine[wi] === last && theirs[wi] === 0) return true;
    }
    return false;
  }

  /* Konumu bastan degerlendirir (yalnizca arama baslarken bir kez calisir). */
  function fullEvaluate(ctx) {
    const g = ctx.g, c1 = g.cnt1, c2 = g.cnt2, n = c1.length, wt = ctx.wt;
    let s = 0;
    for (let i = 0; i < n; i++) s += contrib(wt, c1[i], c2[i]);
    const cols = ctx.cols, rows = ctx.rows, cells = g.cells, cs = ctx.centerScore;
    for (let c = 0; c < cols; c++) {
      const w = cs[c];
      if (!w) continue;
      for (let r = 0; r < rows; r++) {
        const v = cells[r * cols + c];
        if (v === 1) s += w; else if (v === 2) s -= w;
      }
    }
    return s;
  }

  /* Yaprakta kullanilan deger: artimli tutuldugu icin O(1). */
  function evaluate(ctx) { return ctx.score; }

  /* ---------------- negamax ---------------- */

  function negamax(ctx, depth, alpha, beta, ply) {
    if ((++ctx.nodes & 1023) === 0 && ctx.deadline && Date.now() > ctx.deadline) {
      ctx.aborted = true;
      return 0;
    }
    const g = ctx.g;
    const me = g.turn;
    const cols = ctx.cols;
    const alphaOrig = alpha;

    // ---- hamle toplama + anlik kazanma / zorunlu kapatma ----
    const moves = [];
    for (let c = 0; c < cols; c++) if (ctx.tops[c] >= 0) moves.push(c);
    if (moves.length === 0) return 0;                       // hamle yok -> beraberlik
    if (Engine.isDead(g)) return 0;                         // kimse 4'lu yapamaz

    for (let i = 0; i < moves.length; i++) {
      if (isWinningMove(ctx, moves[i], me)) return WIN - ply;
    }
    if (depth <= 0) {
      const e = evaluate(ctx);
      return me === 1 ? e : -e;
    }

    // ---- transpozisyon tablosu ----
    const k = key(ctx);
    const slot = (ctx.h1 >>> 0) & TT_MASK;
    let ttMove = -1;
    if (ctx.ttUsed[slot] && ctx.ttKey[slot] === k) {
      const meta = ctx.ttMeta[slot];
      const d = meta >> 8, flag = (meta >> 4) & 0xF, mv = (meta & 0xF) - 1;
      ttMove = mv;
      if (d >= depth) {
        // mat skorlari dugume gore saklanir, buradan koke gore cevrilir
        let v = ctx.ttVal[slot];
        if (v > MATE_ZONE) v -= ply; else if (v < -MATE_ZONE) v += ply;
        if (flag === EXACT) return v;
        if (flag === LOWER && v > alpha) alpha = v;
        else if (flag === UPPER && v < beta) beta = v;
        if (alpha >= beta) return v;
      }
    }

    // ---- hamle siralamasi ----
    const opp = me === 1 ? 2 : 1;
    const kBase = ply < 128 ? ply * 2 : 0;
    const k0 = ctx.killers[kBase], k1 = ctx.killers[kBase + 1];
    const hist = ctx.history;
    const scored = moves.map(c => {
      let s = ctx.centerScore[c];
      if (c === ttMove) s += 1000000;
      else if (c === k0) s += 50000;
      else if (c === k1) s += 25000;
      s += hist[(me - 1) * cols + c];
      // bu hamleden sonra rakip hemen kazaniyorsa en sona at
      const r = ctx.tops[c];
      if (r + 1 < ctx.rows) {
        const idx = (r + 1) * cols + c;
        const ws = g.cellWindows[idx];
        const oc = opp === 1 ? g.cnt1 : g.cnt2;
        const mc = opp === 1 ? g.cnt2 : g.cnt1;
        const last = ctx.need - 1;
        for (let j = 0; j < ws.length; j++) {
          if (oc[ws[j]] === last && mc[ws[j]] === 0) { s -= 500000; break; }
        }
      }
      return { c, s };
    });
    scored.sort((a, b) => b.s - a.s);

    let best = -Infinity, bestMove = scored[0].c;
    for (let i = 0; i < scored.length; i++) {
      const c = scored[i].c;
      doMove(ctx, c);
      let v;
      if (g.winner === me) v = WIN - ply;                   // olmamali (yukarida yakalandi)
      else if (g.winner === 3) v = 0;                       // olu konum
      else v = -negamax(ctx, depth - 1, -beta, -alpha, ply + 1);
      undoMove(ctx, c);
      if (ctx.aborted) return 0;

      if (v > best) { best = v; bestMove = c; }
      if (v > alpha) alpha = v;
      if (alpha >= beta) {
        if (ply < 128 && ctx.killers[kBase] !== c) {
          ctx.killers[kBase + 1] = ctx.killers[kBase];
          ctx.killers[kBase] = c;
        }
        hist[(me - 1) * cols + c] += depth * depth;
        break;
      }
    }

    const flag = best <= alphaOrig ? UPPER : (best >= beta ? LOWER : EXACT);
    let store = best;
    if (store > MATE_ZONE) store += ply; else if (store < -MATE_ZONE) store -= ply;
    ctx.ttKey[slot] = k;
    ctx.ttVal[slot] = store;
    ctx.ttMeta[slot] = (depth << 8) | (flag << 4) | ((bestMove + 1) & 0xF);
    ctx.ttUsed[slot] = 1;
    return best;
  }

  /* ---------------- disa acik API ---------------- */

  /* game: Engine.create(...) ile uretilmis, sirasi CPU'da olan oyun.
   * opts: {depth, timeMs, randomness}
   * Doner: {col, score, depth, nodes, ms} */
  function bestMove(game, opts) {
    const o = opts || {};
    const randomness = o.randomness || 0;
    const timeMs = o.timeMs || 500;
    const maxDepth = o.depth || 10;

    const ctx = ctxFor(game);
    const me = game.turn;
    const opp = me === 1 ? 2 : 1;
    const t0 = Date.now();

    const moves = [];
    for (let c = 0; c < ctx.cols; c++) if (ctx.tops[c] >= 0) moves.push(c);
    if (!moves.length) return { col: -1, score: 0, depth: 0, nodes: 0, ms: 0 };
    if (moves.length === 1) return { col: moves[0], score: 0, depth: 0, nodes: 0, ms: 0, forced: true };

    // 1) kendi kazanma hamlesi - her seviyede oynanir
    for (const c of moves) if (isWinningMove(ctx, c, me)) {
      return { col: c, score: WIN, depth: 1, nodes: 0, ms: Date.now() - t0, reason: 'kazanma' };
    }
    // 2) seviye hatasi: dusuk seviyelerde CPU bazen savunmayi kacirir.
    //    Bu, KOLAY/ORTA'nin yenilebilir olmasini saglayan tek mekanizmadir.
    if (randomness > 0 && Math.random() < randomness) {
      const weights = moves.map(c => 1 + ctx.centerScore[c]);
      let total = 0; for (const w of weights) total += w;
      let pickVal = Math.random() * total, pick = moves[0];
      for (let i = 0; i < moves.length; i++) { pickVal -= weights[i]; if (pickVal <= 0) { pick = moves[i]; break; } }
      return { col: pick, score: 0, depth: 0, nodes: 0, ms: Date.now() - t0, reason: 'seviye hatasi' };
    }
    // 3) rakibin kazanma hamlesini kapat
    const blocks = moves.filter(c => isWinningMove(ctx, c, opp));
    if (blocks.length === 1) {
      return { col: blocks[0], score: 0, depth: 1, nodes: 0, ms: Date.now() - t0, reason: 'engelleme' };
    }
    if (blocks.length > 1) {
      // birden fazla anlik tehdit: konum kayip, yine de birini kapat
      return { col: blocks[0], score: -WIN, depth: 1, nodes: 0, ms: Date.now() - t0, reason: 'cift tehdit' };
    }

    // 4) iteratif derinlesme
    ctx.deadline = Date.now() + timeMs;
    let best = moves[(moves.length / 2) | 0], bestScore = 0, reached = 0;
    const g = ctx.g;

    for (let depth = 1; depth <= maxDepth; depth++) {
      let alpha = -Infinity, localBest = -Infinity, localMove = -1;
      const ties = [];
      const ordered = moves.slice().sort((a, b) =>
        (b === best ? 1e9 : ctx.centerScore[b]) - (a === best ? 1e9 : ctx.centerScore[a]));

      for (const c of ordered) {
        doMove(ctx, c);

        /* KOKTE DEGER YA KESINDIR YA DA HIC SAYILMAZ.
         *
         * Alfa-beta penceresi daraltilmis bir arama, hamlenin GERCEK degerini
         * degil bir SINIRINI dondurur. Eskiden bu sinir kesin skor sanilip
         * "esit skorlu hamleler" listesine giriyordu; liste icinden rastgele
         * secim yapildigi icin arama, buldugu en iyi hamleyi atip daha kotu
         * bir kardesini oynayabiliyordu. Derinlik arttikca bu daha sik oldu
         * ve "derin arama daha zayif oynuyor" belirtisini uretti - oyle ki
         * zorunlu kazanmalar bile kaciriliyordu.
         *
         * Cozum, kokte temel varyasyon aramasi (PVS):
         *   - ilk hamle TAM pencereyle aranir, degeri kesindir
         *   - sonrakiler once DAR pencereyle sinanir (ucuz)
         *   - yalnizca sinavi gecenler (alfadan iyi cikanlar) tam pencereyle
         *     yeniden aranir ve kesin deger kazanir
         * Sinavi gecemeyen hamle zaten en iyi olamaz; degeri sinir oldugu
         * icin karsilastirmaya hic sokulmaz.
         */
        let v, kesin;
        if (g.winner === me) { v = WIN - 1; kesin = true; }
        else if (g.winner === 3) { v = 0; kesin = true; }
        else {
          if (localMove >= 0) {
            // sinama: "bu hamle alfadan iyi mi?" - tek genislikli pencere, ucuz
            v = -negamax(ctx, depth - 1, -alpha - 1, -alpha, 1);
            kesin = false;
          }
          if (localMove < 0 || (!ctx.aborted && v > alpha)) {
            // Kesin deger. Kokun betasi sonsuz oldugu icin cocugun ust siniri
            // -alfa'dir; sonsuz pencereyle aramak gereksiz is olurdu.
            v = -negamax(ctx, depth - 1, -Infinity, -alpha, 1);
            kesin = true;
          }
        }

        undoMove(ctx, c);
        if (ctx.aborted) break;

        if (kesin) {
          if (v > localBest) { localBest = v; localMove = c; ties.length = 0; ties.push(c); }
          else if (v === localBest) ties.push(c);
        }
        if (v > alpha) alpha = v;
      }

      if (ctx.aborted) break;
      if (localMove >= 0) {
        // esit skorlu hamleler arasinda merkeze yakin olani tercih et, kalanda cesitlilik
        ties.sort((a, b) => ctx.centerScore[b] - ctx.centerScore[a]);
        const top = ties.filter(c => ctx.centerScore[c] === ctx.centerScore[ties[0]]);
        best = top[(Math.random() * top.length) | 0];
        bestScore = localBest;
        reached = depth;
      }
      if (bestScore >= WIN - 100 || bestScore <= -WIN + 100) break;  // kesin sonuc bulundu
      if (Date.now() > ctx.deadline) break;
    }

    return { col: best, score: bestScore, depth: reached, nodes: ctx.nodes, ms: Date.now() - t0 };
  }

  function forLevel(level, cfgLevels) {
    const L = (cfgLevels && cfgLevels[level]) || null;
    if (L) return { depth: L.depth, timeMs: L.timeMs, randomness: L.randomness };
    return { depth: 10, timeMs: 500, randomness: 0 };
  }

  return { bestMove, forLevel, WIN, evaluate, makeCtx };
});
