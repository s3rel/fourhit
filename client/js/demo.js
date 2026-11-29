/* FourHit - kazanma kaliplari demo animasyonu
 *
 * Oyuncuya "ne yaparsam kazanirim" sorusunu yazi yerine hareketle anlatir:
 * taslar sirayla yerine duser, kalip tamamlaninca parlar, sonra bir sonraki
 * kalibin animasyonu baslar.
 *
 * 4'lu modda 4 duz yon; 6'li modda ayrica BLOK, L ve T sekilleri gosterilir.
 */
(function (root) {
  'use strict';
  const C = root.CONFIG;

  const STEP_MS = 150;      // taslar arasi gecikme
  const HOLD_MS = 950;      // kalip tamamlandiktan sonra bekleme
  const FADE_MS = 260;      // silinme

  function create(canvas, opts) {
    const o = opts || {};
    const ctx = canvas.getContext('2d');
    const d = {
      canvas, ctx,
      items: [],
      i: 0,
      t: 0,
      phase: 'build',       // build | hold | fade
      running: false,
      lastTs: 0,
      need: 4,
      color: C.PIECE_COLORS[0],
      onLabel: o.onLabel || function () {}
    };

    function metrics() {
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.max(1, Math.round(rect.width * dpr));
      canvas.height = Math.max(1, Math.round(rect.height * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      return { W: rect.width, H: rect.height };
    }

    /* Kalibi ortalayacak mini izgara olcusu */
    function gridFor(cells) {
      let maxr = 0, maxc = 0;
      for (const [r, c] of cells) { if (r > maxr) maxr = r; if (c > maxc) maxc = c; }
      return { rows: maxr + 1, cols: maxc + 1 };
    }

    function draw(m) {
      const item = d.items[d.i];
      if (!item) return;
      const g = gridFor(item.cells);
      // izgaranin etrafinda bir hucrelik nefes payi
      const gr = g.rows + 1, gc = g.cols + 1;
      const cell = Math.min(m.W / gc, m.H / gr);
      const bw = cell * g.cols, bh = cell * g.rows;
      const bx = (m.W - bw) / 2, by = (m.H - bh) / 2;
      const rad = cell * 0.38;

      ctx.clearRect(0, 0, m.W, m.H);

      // kalibin kapladigi hucreler icin zemin
      const at = (r, c) => ({
        x: bx + c * cell + cell / 2,
        y: by + (g.rows - 1 - r) * cell + cell / 2
      });

      // arka plan: tum izgara soluk delikler
      for (let r = 0; r < g.rows; r++) {
        for (let c = 0; c < g.cols; c++) {
          const p = at(r, c);
          ctx.beginPath();
          ctx.arc(p.x, p.y, rad, 0, Math.PI * 2);
          ctx.fillStyle = 'rgba(255,255,255,0.055)';
          ctx.fill();
        }
      }

      const n = item.cells.length;
      const shown = d.phase === 'build'
        ? Math.min(n, Math.floor(d.t / STEP_MS))
        : n;
      const alpha = d.phase === 'fade' ? Math.max(0, 1 - d.t / FADE_MS) : 1;
      const glow = d.phase === 'hold' ? (0.55 + Math.sin(d.t / 130) * 0.45) : 0;

      // kalibin hucrelerini sirayla goster
      for (let k = 0; k < shown; k++) {
        const [r, c] = item.cells[k];
        const p = at(r, c);
        // son dusen tas icin kucuk bir yerlesme hareketi
        let yOff = 0, sc = 1;
        if (d.phase === 'build' && k === shown - 1) {
          const local = (d.t - k * STEP_MS) / STEP_MS;   // 0..1
          const e = Math.min(1, Math.max(0, local));
          yOff = -(1 - e) * cell * 0.75;
          sc = 0.82 + 0.18 * e;
        }
        drawPiece(p.x, p.y + yOff, rad * sc, alpha);
      }

      // tamamlaninca parlama
      if (glow > 0) {
        ctx.save();
        ctx.strokeStyle = 'rgba(255,255,255,' + (0.35 + glow * 0.5) + ')';
        ctx.lineWidth = Math.max(2, cell * 0.09);
        for (const [r, c] of item.cells) {
          const p = at(r, c);
          ctx.beginPath();
          ctx.arc(p.x, p.y, rad * (1.04 + glow * 0.09), 0, Math.PI * 2);
          ctx.stroke();
        }
        ctx.restore();
      }
    }

    function drawPiece(x, y, rad, alpha) {
      ctx.save();
      ctx.globalAlpha = alpha;
      const t = d.color;
      const grd = ctx.createRadialGradient(x - rad * 0.35, y - rad * 0.4, rad * 0.1, x, y, rad);
      grd.addColorStop(0, t.light);
      grd.addColorStop(0.55, t.main);
      grd.addColorStop(1, t.dark);
      ctx.beginPath();
      ctx.arc(x, y, rad, 0, Math.PI * 2);
      ctx.fillStyle = grd;
      ctx.fill();
      ctx.lineWidth = Math.max(1.2, rad * 0.12);
      ctx.strokeStyle = t.dark;
      ctx.stroke();
      ctx.restore();
    }

    function tick(ts) {
      if (!d.running) return;
      const dt = d.lastTs ? Math.min(64, ts - d.lastTs) : 16;
      d.lastTs = ts;
      d.t += dt;

      const item = d.items[d.i];
      if (item) {
        const buildMs = item.cells.length * STEP_MS;
        if (d.phase === 'build' && d.t >= buildMs) { d.phase = 'hold'; d.t = 0; }
        else if (d.phase === 'hold' && d.t >= HOLD_MS) { d.phase = 'fade'; d.t = 0; }
        else if (d.phase === 'fade' && d.t >= FADE_MS) {
          d.i = (d.i + 1) % d.items.length;
          d.phase = 'build'; d.t = 0;
          d.onLabel(d.items[d.i].name, d.i + 1, d.items.length);
        }
      }
      draw(metrics());
      requestAnimationFrame(tick);
    }

    d.setColor = function (c) { d.color = c; };
    d.setNeed = function (need) {
      d.need = need;
      d.items = root.Boards.showcase(need);
      d.i = 0; d.t = 0; d.phase = 'build';
      if (d.items.length) d.onLabel(d.items[0].name, 1, d.items.length);
    };
    d.next = function () {
      if (!d.items.length) return;
      d.i = (d.i + 1) % d.items.length;
      d.phase = 'build'; d.t = 0;
      d.onLabel(d.items[d.i].name, d.i + 1, d.items.length);
    };
    d.start = function () {
      if (d.running) return;
      if (!d.items.length) d.setNeed(d.need);
      d.running = true; d.lastTs = 0;
      requestAnimationFrame(tick);
    };
    d.stop = function () { d.running = false; };

    return d;
  }

  root.Demo = { create };
})(typeof self !== 'undefined' ? self : this);
