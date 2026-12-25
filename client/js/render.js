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
      secili: false,     // hover SECIM mi (dokunusla), yoksa fare onizlemesi mi
      winLine: null,
      winT: 0,
      drops: [],          // {col,row,player,t,dur,onDone}
      anim: new Set(),    // animasyonu suren hucreler: izgaradan cizilmez
      theme: C.LOBBY,     // arena: tabla malzemesi ve delik rengi
      colors: [C.PIECE_COLORS[0], C.PIECE_COLORS[3]],   // [1. oyuncu, 2. oyuncu]
      parts: [],          // sicrayan parcaciklar (damla / kor / kar)
      rings: [],          // carpma halkalari: gozun "vurdu" dedigi dalga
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

      const th = view.theme;
      const grd = p.createLinearGradient(geom.bx, geom.by, geom.bx, geom.by + geom.bh);
      grd.addColorStop(0, th.light);
      grd.addColorStop(0.45, th.face);
      grd.addColorStop(1, th.dark);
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

      // capraz isik bandi: duz yuzeyi malzemeye cevirir
      p.save();
      p.clip();
      const sheen = p.createLinearGradient(geom.bx, geom.by, geom.bx + geom.bw, geom.by + geom.bh);
      sheen.addColorStop(0.00, 'rgba(255,255,255,0.00)');
      sheen.addColorStop(0.34, 'rgba(255,255,255,0.08)');
      sheen.addColorStop(0.46, 'rgba(255,255,255,0.02)');
      sheen.addColorStop(1.00, 'rgba(0,0,0,0.20)');
      p.fillStyle = sheen;
      p.fillRect(geom.bx - 40, geom.by - 40, geom.bw + 80, geom.bh + 80);
      p.restore();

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
      const t = view.colors[player === 1 ? 0 : 1];
      const col = [t.light, t.main, t.dark];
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

    /* Tas yere oturdugunda kivilcim, kazaninca patlama. */
    /* ---------------------------------------------------- carpma efekti
     *
     * Tas yere oturdugunda cikan sey ARENAYA GORE degisir: suda sicrayan
     * damla, lavda kor ve kivilcim, zirvede savrulan kar. Eskiden her
     * arenada ayni sey oluyordu - rastgele yonlere ucan renkli daireler -
     * ve bu yuzden "efekt" gibi duruyordu, olay gibi degil.
     *
     * Gercekci durmasinin uc sarti:
     *   1. Parcaciklar YUKARI ve YANA sicrar, asagi degil: carpma enerjisi
     *      zeminden geri doner.
     *   2. Her maddenin kendi fizigi vardir - damla agirdir ve hizla duser,
     *      kor hafiftir ve yukselirken soner, kar yavasca savrulur.
     *   3. Carpma aninda zeminde bir HALKA olusur: gozun "vurdu" dedigi sey
     *      parcaciklardan cok bu dalgadir.
     */

    /* Arena kimliginden efekt tipi. GOLD lav ailesindendir (kizgin metal). */
    function efektTipi() {
      const id = view.theme && view.theme.id;
      if (id === 'derin') return 'su';
      if (id === 'lav' || id === 'gold') return 'ates';
      if (id === 'zirve') return 'kar';
      return 'notr';
    }

    function geomR() { return (view.geom && view.geom.r) || 16; }

    function spark(x, y, player, n, power) {
      const t = view.colors[player === 1 ? 0 : 1];
      const tip = efektTipi();

      // Zeminde yayilan carpma halkasi
      view.rings.push({
        x: x, y: y, life: 0, max: tip === 'su' ? 520 : 380,
        r0: geomR() * 0.30, r1: geomR() * (tip === 'su' ? 1.5 : 1.15),
        tip: tip,
        renk: tip === 'su' ? '#9fe8ff' : tip === 'kar' ? '#e8f1ff' : t.light
      });

      for (let i = 0; i < n; i++) {
        // Sicrama YUKARI yonludur: -PI ile 0 arasi, kenarlara agirlikli
        const yan = (Math.random() < 0.5 ? -1 : 1);
        const a = -Math.PI / 2 + yan * (0.25 + Math.random() * 1.15);
        const sp = (0.45 + Math.random()) * power;
        const temel = {
          x: x + (Math.random() - 0.5) * geomR() * 0.5,
          y: y,
          vx: Math.cos(a) * sp,
          vy: Math.sin(a) * sp,
          life: 0,
          tip: tip
        };

        if (tip === 'su') {
          // damla: agir, hizli duser, ucarken uzar
          view.parts.push(Object.assign(temel, {
            max: 380 + Math.random() * 260,
            r: 1.2 + Math.random() * 2.2,
            yer: 0.0034,
            c: Math.random() < 0.4 ? '#ffffff' : '#9fe8ff'
          }));
        } else if (tip === 'ates') {
          // kor: hafif, yukselir, sonerken sararir
          view.parts.push(Object.assign(temel, {
            vy: temel.vy * 1.25,
            max: 460 + Math.random() * 380,
            r: 1.0 + Math.random() * 2.0,
            yer: -0.0004,
            c: Math.random() < 0.45 ? '#fff0b8' : '#ff8a2b'
          }));
        } else if (tip === 'kar') {
          // kar: cok hafif, savrulur, yavas duser
          view.parts.push(Object.assign(temel, {
            vx: temel.vx * 0.7, vy: temel.vy * 0.7,
            max: 700 + Math.random() * 500,
            r: 1.1 + Math.random() * 1.9,
            yer: 0.0009,
            salin: 0.004 + Math.random() * 0.006,
            faz: Math.random() * 6.28,
            c: Math.random() < 0.5 ? '#ffffff' : '#cfe4ff'
          }));
        } else {
          view.parts.push(Object.assign(temel, {
            max: 420 + Math.random() * 420,
            r: 1.6 + Math.random() * 2.6,
            yer: 0.0016,
            c: Math.random() < 0.35 ? t.light : t.main
          }));
        }
      }
    }

    function drawParts(dt) {
      // --- carpma halkalari (parcaciklarin ALTINDA cizilir) ---
      for (let i = view.rings.length - 1; i >= 0; i--) {
        const h = view.rings[i];
        h.life += dt;
        if (h.life >= h.max) { view.rings.splice(i, 1); continue; }
        const k = h.life / h.max;
        // hizli acilip yavaslar: gercek bir dalga boyle davranir
        const r = h.r0 + (h.r1 - h.r0) * (1 - Math.pow(1 - k, 2));
        ctx.save();
        ctx.globalAlpha = (1 - k) * (h.tip === 'ates' ? 0.55 : 0.45);
        if (h.tip === 'su') {
          // suda iki halka: biri genis ve sonuk, biri dar ve parlak
          ctx.strokeStyle = h.renk;
          ctx.lineWidth = Math.max(1, 2.4 * (1 - k));
          ctx.beginPath(); ctx.ellipse(h.x, h.y, r, r * 0.42, 0, 0, Math.PI * 2); ctx.stroke();
          ctx.globalAlpha *= 0.5;
          ctx.beginPath(); ctx.ellipse(h.x, h.y, r * 0.62, r * 0.26, 0, 0, Math.PI * 2); ctx.stroke();
        } else if (h.tip === 'ates') {
          // lavda halka degil, sicak bir parlama
          const g = ctx.createRadialGradient(h.x, h.y, 0, h.x, h.y, r);
          g.addColorStop(0, 'rgba(255,200,120,' + (0.5 * (1 - k)) + ')');
          g.addColorStop(0.5, 'rgba(255,130,40,' + (0.22 * (1 - k)) + ')');
          g.addColorStop(1, 'rgba(255,100,20,0)');
          ctx.fillStyle = g;
          ctx.beginPath(); ctx.ellipse(h.x, h.y, r, r * 0.55, 0, 0, Math.PI * 2); ctx.fill();
        } else {
          ctx.strokeStyle = h.renk;
          ctx.lineWidth = Math.max(1, 1.8 * (1 - k));
          ctx.beginPath(); ctx.ellipse(h.x, h.y, r, r * 0.38, 0, 0, Math.PI * 2); ctx.stroke();
        }
        ctx.restore();
      }

      // --- parcaciklar ---
      for (let i = view.parts.length - 1; i >= 0; i--) {
        const p = view.parts[i];
        p.life += dt;
        if (p.life >= p.max) { view.parts.splice(i, 1); continue; }
        const k = p.life / p.max;

        if (p.salin) {                   // kar yana savrulur
          p.faz += dt * 0.004;
          p.x += Math.cos(p.faz) * p.salin * dt;
        }
        p.x += p.vx * dt * 0.06;
        p.y += p.vy * dt * 0.06;
        p.vy += dt * (p.yer === undefined ? 0.0016 : p.yer) * 60;

        ctx.save();
        if (p.tip === 'ates') {
          // kor: sonerken kucululur, cevresine isik verir
          const sonum = 1 - k;
          ctx.globalCompositeOperation = 'lighter';
          ctx.globalAlpha = sonum * 0.95;
          const r = p.r * (0.4 + sonum * 0.6);
          const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, r * 3);
          g.addColorStop(0, p.c);
          g.addColorStop(0.35, 'rgba(255,140,40,' + (0.5 * sonum) + ')');
          g.addColorStop(1, 'rgba(255,90,10,0)');
          ctx.fillStyle = g;
          ctx.beginPath(); ctx.arc(p.x, p.y, r * 3, 0, Math.PI * 2); ctx.fill();
        } else if (p.tip === 'su') {
          // damla: hareket yonunde uzar (hiz arttikca daha uzun)
          const hiz = Math.sqrt(p.vx * p.vx + p.vy * p.vy);
          const uzun = Math.min(3, 1 + hiz * 0.5);
          ctx.globalAlpha = (1 - k) * 0.92;
          ctx.fillStyle = p.c;
          ctx.translate(p.x, p.y);
          ctx.rotate(Math.atan2(p.vy, p.vx));
          ctx.beginPath();
          ctx.ellipse(0, 0, p.r * uzun * (1 - k * 0.35), p.r * (1 - k * 0.35), 0, 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.globalAlpha = (1 - k) * 0.9;
          ctx.fillStyle = p.c;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.r * (1 - k * 0.5), 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }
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
      ctx.fillStyle = view.theme.hole;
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
          spark(target.x, target.y + geom.r * 0.5, d.player, 7, 1.5);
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

      // delik kenarlari: altta koyu golge, ustte ince isik -> delik oyulmus durur
      const lw = Math.max(1.5, geom.cell * 0.055);
      for (let r = 0; r < g.rows; r++) {
        for (let c = 0; c < g.cols; c++) {
          if (g.cells[r * g.cols + c] === -1) continue;   // duvar: plakada cizildi
          const p = cellXY(r, c);
          ctx.lineWidth = lw;
          ctx.strokeStyle = 'rgba(0,0,0,0.45)';
          ctx.beginPath();
          ctx.arc(p.x, p.y, geom.r, Math.PI * 0.15, Math.PI * 0.95);
          ctx.stroke();
          ctx.strokeStyle = 'rgba(255,255,255,0.16)';
          ctx.beginPath();
          ctx.arc(p.x, p.y, geom.r, Math.PI * 1.1, Math.PI * 1.95);
          ctx.stroke();
        }
      }

      // --- sutun vurgusu + hayalet tas ---
      if (view.enabled && view.hover >= 0 && view.hover < g.cols && !view.winLine) {
        const lr = landing(view.hover);
        const sp = view.spans && view.spans[view.hover];
        const hTop = (sp && sp.hi >= 0) ? cellXY(sp.hi, view.hover).y - geom.cell * 0.7 : geom.by;
        const hBot = (sp && sp.lo >= 0) ? cellXY(sp.lo, view.hover).y + geom.cell * 0.7 : geom.by + geom.bh;
        // Secili sutun (dokunusla secildi, onay bekliyor) fare onizlemesinden
        // DAHA BELIRGIN cizilir: oyuncu nereye birakacagini tereddutsuz gorsun.
        const sec = !!view.secili;
        const vurguRenk = view.colors[g.turn === 1 ? 0 : 1].main;
        ctx.save();
        ctx.globalAlpha = sec ? 0.18 : 0.10;
        ctx.fillStyle = '#ffffff';
        const x = geom.bx + geom.pad + view.hover * geom.cell;
        roundRect(x, hTop, geom.cell, hBot - hTop, 8);
        ctx.fill();
        if (sec) {
          ctx.globalAlpha = 0.85;
          ctx.lineWidth = 2;
          ctx.strokeStyle = vurguRenk;
          roundRect(x + 1, hTop + 1, geom.cell - 2, hBot - hTop - 2, 8);
          ctx.stroke();
        }
        ctx.restore();
        if (lr >= 0) {
          const p = cellXY(lr, view.hover);
          drawPiece(p.x, p.y, geom.r * 0.92, g.turn, sec ? 0.62 : 0.30);
          if (sec) {
            // nabiz gibi atan halka: "tas BURAYA duser, onayini bekliyorum"
            ctx.save();
            ctx.globalAlpha = 0.35 + Math.sin(ts / 180) * 0.25;
            ctx.lineWidth = 2.5;
            ctx.strokeStyle = vurguRenk;
            ctx.beginPath();
            ctx.arc(p.x, p.y, geom.r * (1.06 + 0.06 * Math.sin(ts / 180)), 0, Math.PI * 2);
            ctx.stroke();
            ctx.restore();
          }
          // ok
          ctx.save();
          ctx.globalAlpha = 0.65 + Math.sin(ts / 220) * 0.25;
          ctx.fillStyle = vurguRenk;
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

      drawParts(dt);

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
    /* secili=true: sutun DOKUNARAK secildi; onay bekledigi anlasilsin diye
     * daha belirgin cizilir (bkz. main.js sutun secici). */
    view.setHover = function (c, secili) { view.hover = c; view.secili = !!secili && c >= 0; };
    view.setWinLine = function (cells) {
      view.winLine = cells;
      view.winT = 0;
      if (cells && cells.length && view.geom && view.game) {
        const g = view.game;
        const who = g.cells[cells[0]] === 2 ? 2 : 1;
        for (const idx of cells) {
          const q = cellXY(Math.floor(idx / g.cols), idx % g.cols);
          spark(q.x, q.y, who, 14, 3.2);
        }
        view.shake = 1;
      }
    };
    view.setTheme = function (t) { view.theme = t; layout(); };
    view.setColors = function (pair) { view.colors = pair; };
    view.burst = spark;
    view.setEnabled = function (b) { view.enabled = b; if (!b) { view.hover = -1; view.secili = false; } };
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
