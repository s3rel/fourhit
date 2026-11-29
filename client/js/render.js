/* FourHit - canvas cizici
 *
 * Tabla bir "on plaka" olarak cizilir: plakada yalnizca oynanabilir hucrelerin
 * yeri deliktir, duvarlar dolu plaka olarak kalir. Taslar plakanin ARKASINA
 * cizilir, boylece delikten gorunur ve dusme animasyonu dogal durur.
 */
(function (root) {
  'use strict';
  const C = root.CONFIG;

  function lerp(a, b, t) { return a + (b - a) * t; }
  function easeOutCubic(t) { return 1 - Math.pow(1 - t, 3); }

  function create(canvas) {
    const ctx = canvas.getContext('2d');
    const view = {
      canvas, ctx,
      game: null,
      hover: -1,
      winLine: null,
      winT: 0,
      drops: [],          // {col,row,player,t,dur,onDone}
      anim: new Set(),    // animasyonu suren hucreler: izgaradan cizilmez
      shake: 0,
      geom: null,
      dpr: 1,
      running: false,
      lastTs: 0,
      enabled: true
    };

    function layout() {
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      view.dpr = dpr;
      canvas.width = Math.max(1, Math.round(rect.width * dpr));
      canvas.height = Math.max(1, Math.round(rect.height * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      const g = view.game;
      if (!g) { view.geom = null; return; }
      const W = rect.width, H = rect.height;
      // Once kaba bir hucre boyu, sonra ona gore cerceve payi: buyuk tablalarda
      // (11x11) sabit pay ekrani yiyecegi icin pay hucreyle birlikte kuculur.
      const rough = Math.min(W / g.cols, H / (g.rows + 0.9));
      const pad = Math.max(5, Math.min(14, rough * 0.22));
      const cell = Math.max(14, Math.min(
        (W - pad * 2) / g.cols,
        (H - pad * 2) / (g.rows + 0.9)     // ust tarafta tas girisi icin bosluk
      ));
      const bw = cell * g.cols + pad * 2;
      const bh = cell * g.rows + pad * 2;
      const bx = (W - bw) / 2;
      const by = (H - bh) / 2 + cell * 0.35;
      view.geom = { W, H, pad, cell, bw, bh, bx, by, r: cell * 0.40 };
      buildPlate();
    }

    /* On plakayi ayri bir tuvalde uretir.
     *
     * Plaka tablanin SILUETINI izler: her sutun icin yalnizca oynanabilir
     * hucrelerin kapladigi arali kadar malzeme cizilir. Oynanamayan yerlerde
     * tabla hic yoktur; ortada "kapali delik" gorunmez.
     *
     * Delikler burada "destination-out" ile acilir, boylece ana tuvaldeki
     * taslar silinmez; plaka onlarin uzerine bindirilir. */
    function buildPlate() {
      const g = view.game, geom = view.geom;
      if (!g || !geom) { view.plate = null; return; }
      const pc = view.plate || (view.plate = document.createElement('canvas'));
      pc.width = canvas.width; pc.height = canvas.height;
      const p = pc.getContext('2d');
      p.setTransform(view.dpr, 0, 0, view.dpr, 0, 0);
      p.clearRect(0, 0, geom.W, geom.H);

      // her sutunun oynanabilir alt/ust siniri
      const spans = [];
      for (let c = 0; c < g.cols; c++) {
        let lo = -1, hi = -1;
        for (let r = 0; r < g.rows; r++) {
          if (g.cells[r * g.cols + c] !== -1) { if (lo < 0) lo = r; hi = r; }
        }
        spans.push({ lo, hi });
      }
      view.spans = spans;
      const mp = Math.min(geom.pad, geom.cell * 0.16);

      const grd = p.createLinearGradient(geom.bx, geom.by, geom.bx, geom.by + geom.bh);
      grd.addColorStop(0, C.COLORS.boardL);
      grd.addColorStop(0.5, C.COLORS.board);
      grd.addColorStop(1, C.COLORS.boardD);
      p.fillStyle = grd;
      p.shadowColor = 'rgba(0,0,0,0.45)';
      p.shadowBlur = 22;
      p.shadowOffsetY = 9;

      const rr = Math.min(16, geom.cell * 0.28);
      const ov = geom.cell * 0.06;     // komsu sutunlar birlesecek kadar tassin
      p.beginPath();
      for (let c = 0; c < g.cols; c++) {
        const s = spans[c];
        if (s.lo < 0) continue;
        const top = cellXY(s.hi, c).y - geom.cell / 2 - mp;
        const bot = cellXY(s.lo, c).y + geom.cell / 2 + mp;
        const x = geom.bx + geom.pad + c * geom.cell - ov;
        const w = geom.cell + ov * 2;
        const h = bot - top;
        p.moveTo(x + rr, top);
        p.arcTo(x + w, top, x + w, top + h, rr);
        p.arcTo(x + w, top + h, x, top + h, rr);
        p.arcTo(x, top + h, x, top, rr);
        p.arcTo(x, top, x + w, top, rr);
      }
      p.closePath();
      p.fill();
      p.shadowColor = 'transparent';

      // delikleri ac
      p.globalCompositeOperation = 'destination-out';
      for (let r = 0; r < g.rows; r++) {
        for (let c = 0; c < g.cols; c++) {
          if (g.cells[r * g.cols + c] === -1) continue;
          const q = cellXY(r, c);
          p.beginPath();
          p.arc(q.x, q.y, geom.r, 0, Math.PI * 2);
          p.fill();
        }
      }
      p.globalCompositeOperation = 'source-over';
    }

    /* hucre merkezi (r = 0 en alt) */
    function cellXY(r, c) {
      const g = view.geom;
      return {
        x: g.bx + g.pad + c * g.cell + g.cell / 2,
        y: g.by + g.pad + (view.game.rows - 1 - r) * g.cell + g.cell / 2
      };
    }

    function drawPiece(x, y, rad, player, alpha) {
      const col = player === 1
        ? [C.COLORS.p1l, C.COLORS.p1, C.COLORS.p1d]
        : [C.COLORS.p2l, C.COLORS.p2, C.COLORS.p2d];
      ctx.save();
      if (alpha !== undefined) ctx.globalAlpha = alpha;
      const grd = ctx.createRadialGradient(x - rad * 0.35, y - rad * 0.4, rad * 0.1, x, y, rad);
      grd.addColorStop(0, col[0]);
      grd.addColorStop(0.55, col[1]);
      grd.addColorStop(1, col[2]);
      ctx.beginPath();
      ctx.arc(x, y, rad, 0, Math.PI * 2);
      ctx.fillStyle = grd;
      ctx.fill();
      ctx.lineWidth = Math.max(1.5, rad * 0.12);
      ctx.strokeStyle = col[2];
      ctx.stroke();
      // ic halka
      ctx.beginPath();
      ctx.arc(x, y, rad * 0.62, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(0,0,0,0.13)';
      ctx.lineWidth = Math.max(1, rad * 0.08);
      ctx.stroke();
      ctx.restore();
    }

    function roundRect(x, y, w, h, r) {
      ctx.beginPath();
      ctx.moveTo(x + r, y);
      ctx.arcTo(x + w, y, x + w, y + h, r);
      ctx.arcTo(x + w, y + h, x, y + h, r);
      ctx.arcTo(x, y + h, x, y, r);
      ctx.arcTo(x, y, x + w, y, r);
      ctx.closePath();
    }

    function render(ts) {
      if (!view.running) return;
      const dt = view.lastTs ? Math.min(64, ts - view.lastTs) : 16;
      view.lastTs = ts;
      const g = view.game;
      const geom = view.geom;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      if (!g || !geom) { requestAnimationFrame(render); return; }

      let sx = 0, sy = 0;
      if (view.shake > 0) {
        view.shake = Math.max(0, view.shake - dt / 260);
        sx = (Math.random() - 0.5) * 8 * view.shake;
        sy = (Math.random() - 0.5) * 8 * view.shake;
      }
      ctx.save();
      ctx.translate(sx, sy);

      // --- delik zeminleri (plakanin arkasi) ---
      ctx.fillStyle = C.COLORS.hole;
      for (let r = 0; r < g.rows; r++) {
        for (let c = 0; c < g.cols; c++) {
          if (g.cells[r * g.cols + c] === -1) continue;
          const p = cellXY(r, c);
          ctx.beginPath();
          ctx.arc(p.x, p.y, geom.r, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // --- yerlesmis taslar (plakanin arkasi) ---
      for (let r = 0; r < g.rows; r++) {
        for (let c = 0; c < g.cols; c++) {
          const i = r * g.cols + c;
          const v = g.cells[i];
          if (v !== 1 && v !== 2) continue;
          if (view.anim.has(i)) continue;           // yolda, asagida cizilecek
          const p = cellXY(r, c);
          drawPiece(p.x, p.y, geom.r, v);
        }
      }

      // --- dusmekte olan taslar ---
      for (let i = view.drops.length - 1; i >= 0; i--) {
        const d = view.drops[i];
        d.t += dt;
        const k = Math.min(1, d.t / d.dur);
        const target = cellXY(d.row, d.col);
        const sp = view.spans && view.spans[d.col];
        const colTop = (sp && sp.hi >= 0) ? cellXY(sp.hi, d.col).y - geom.cell : geom.by;
        const startY = colTop - geom.cell * 0.6;
        let y = lerp(startY, target.y, easeOutCubic(Math.min(1, k * 1.08)));
        if (k >= 1) {
          view.drops.splice(i, 1);
          view.anim.delete(d.row * g.cols + d.col);
          view.shake = Math.min(1, view.shake + 0.45);
          if (d.onDone) d.onDone();
          continue;
        }
        drawPiece(target.x, y, geom.r, d.player);
      }

      // --- on plaka (onceden uretilmis, delikleri saydam) ---
      if (view.plate) {
        ctx.save();
        ctx.setTransform(1, 0, 0, 1, sx * view.dpr, sy * view.dpr);
        ctx.drawImage(view.plate, 0, 0);
        ctx.restore();
      }

      // delik kenarlari
      ctx.lineWidth = Math.max(1.5, geom.cell * 0.05);
      ctx.strokeStyle = 'rgba(0,0,0,0.30)';
      for (let r = 0; r < g.rows; r++) {
        for (let c = 0; c < g.cols; c++) {
          if (g.cells[r * g.cols + c] === -1) continue;   // duvar: plakada cizildi
          const p = cellXY(r, c);
          ctx.beginPath();
          ctx.arc(p.x, p.y, geom.r, 0, Math.PI * 2);
          ctx.stroke();
        }
      }

      // --- sutun vurgusu + hayalet tas ---
      if (view.enabled && view.hover >= 0 && view.hover < g.cols && !view.winLine) {
        const lr = landing(view.hover);
        const sp = view.spans && view.spans[view.hover];
        const hTop = (sp && sp.hi >= 0) ? cellXY(sp.hi, view.hover).y - geom.cell * 0.7 : geom.by;
        const hBot = (sp && sp.lo >= 0) ? cellXY(sp.lo, view.hover).y + geom.cell * 0.7 : geom.by + geom.bh;
        ctx.save();
        ctx.globalAlpha = 0.10;
        ctx.fillStyle = '#ffffff';
        const x = geom.bx + geom.pad + view.hover * geom.cell;
        roundRect(x, hTop, geom.cell, hBot - hTop, 8);
        ctx.fill();
        ctx.restore();
        if (lr >= 0) {
          const p = cellXY(lr, view.hover);
          drawPiece(p.x, p.y, geom.r * 0.92, g.turn, 0.30);
          // ok
          ctx.save();
          ctx.globalAlpha = 0.65 + Math.sin(ts / 220) * 0.25;
          ctx.fillStyle = g.turn === 1 ? C.COLORS.p1 : C.COLORS.p2;
          const ax = geom.bx + geom.pad + view.hover * geom.cell + geom.cell / 2;
          const ay = hTop - geom.cell * 0.10;
          ctx.beginPath();
          ctx.moveTo(ax, ay + geom.cell * 0.22);
          ctx.lineTo(ax - geom.cell * 0.20, ay - geom.cell * 0.08);
          ctx.lineTo(ax + geom.cell * 0.20, ay - geom.cell * 0.08);
          ctx.closePath();
          ctx.fill();
          ctx.restore();
        }
      }

      // --- kazanan dizilim ---
      if (view.winLine && view.winLine.length) {
        view.winT += dt;
        const pulse = 0.55 + Math.sin(view.winT / 160) * 0.45;
        ctx.save();
        for (const idx of view.winLine) {
          const r = Math.floor(idx / g.cols), c = idx % g.cols;
          const p = cellXY(r, c);
          ctx.beginPath();
          ctx.arc(p.x, p.y, geom.r * (1.02 + pulse * 0.10), 0, Math.PI * 2);
          ctx.strokeStyle = 'rgba(255,255,255,' + (0.45 + pulse * 0.5) + ')';
          ctx.lineWidth = Math.max(3, geom.cell * 0.10);
          ctx.stroke();
        }
        const first = view.winLine[0], last = view.winLine[view.winLine.length - 1];
        const a = cellXY(Math.floor(first / g.cols), first % g.cols);
        const b = cellXY(Math.floor(last / g.cols), last % g.cols);
        ctx.beginPath();
        ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y);
        ctx.strokeStyle = 'rgba(255,255,255,' + (0.3 + pulse * 0.45) + ')';
        ctx.lineWidth = Math.max(4, geom.cell * 0.13);
        ctx.lineCap = 'round';
        ctx.stroke();
        ctx.restore();
      }

      ctx.restore();
      requestAnimationFrame(render);
    }

    function landing(c) {
      const g = view.game;
      if (!g) return -1;
      for (let r = 0; r < g.rows; r++) {
        const v = g.cells[r * g.cols + c];
        if (v === 0) {
          // animasyonda bu hucreye zaten bir tas yolda mi?
          const taken = view.drops.some(d => d.col === c && d.row === r);
          if (!taken) return r;
        }
      }
      return -1;
    }

    view.setGame = function (g) { view.game = g; view.winLine = null; view.drops.length = 0; view.anim.clear(); layout(); };
    view.resize = layout;
    view.setHover = function (c) { view.hover = c; };
    view.setWinLine = function (cells) { view.winLine = cells; view.winT = 0; };
    view.setEnabled = function (b) { view.enabled = b; if (!b) view.hover = -1; };
    view.isAnimating = function () { return view.drops.length > 0; };
    view.drop = function (col, row, player, onDone) {
      // dusus yuksekligine gore sure: ust siralara daha kisa surede duser
      const rows = view.game ? view.game.rows : 6;
      const dur = C.DROP_MS * (0.55 + 0.45 * ((rows - row) / rows));
      view.anim.add(row * (view.game ? view.game.cols : 7) + col);
      view.drops.push({ col, row, player, t: 0, dur, onDone });
    };
    view.columnAt = function (clientX, clientY) {
      const g = view.game, geom = view.geom;
      if (!g || !geom) return -1;
      const rect = canvas.getBoundingClientRect();
      const x = clientX - rect.left, y = clientY - rect.top;
      if (y < geom.by - geom.cell || y > geom.by + geom.bh + geom.cell) return -1;
      const c = Math.floor((x - geom.bx - geom.pad) / geom.cell);
      return (c >= 0 && c < g.cols) ? c : -1;
    };
    view.start = function () { if (!view.running) { view.running = true; view.lastTs = 0; requestAnimationFrame(render); } };
    view.stop = function () { view.running = false; };

    window.addEventListener('resize', layout);
    return view;
  }

  root.Render = { create };
})(typeof self !== 'undefined' ? self : this);
