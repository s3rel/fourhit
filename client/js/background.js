/* FourHit - arena zemini
 *
 * Tam ekran, oyunun arkasinda duran canli bir zemin. Uc katman:
 *   1. dikey gecis (arenanin derin ve orta tonu)
 *   2. agir agir suruklenen iki buyuk isik lekesi
 *   3. yukari suzulen tas siluetleri  (menude iri ve renkli, oyunda sonuk)
 * Ustune hafif bir vinyet.
 *
 * Arena degisince renkler ANIDEN degismez, uzerine yumusakca gecilir.
 * prefers-reduced-motion aciksa hareket durur, yalnizca sabit zemin kalir.
 */
(function (root) {
  'use strict';
  const C = root.CONFIG;

  function hexToRgb(h) {
    const v = h.replace('#', '');
    return [parseInt(v.slice(0, 2), 16), parseInt(v.slice(2, 4), 16), parseInt(v.slice(4, 6), 16)];
  }
  function mixRgb(a, b, t) {
    return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
  }
  function rgbCss(c, alpha) {
    return 'rgba(' + (c[0] | 0) + ',' + (c[1] | 0) + ',' + (c[2] | 0) + ',' + (alpha === undefined ? 1 : alpha) + ')';
  }

  const KEYS = ['bgDeep', 'bgMid', 'glowA', 'glowB', 'accent'];

  function toRgb(theme) {
    const o = {};
    for (const k of KEYS) o[k] = hexToRgb(theme[k]);
    return o;
  }

  function create(canvas) {
    const ctx = canvas.getContext('2d');
    const reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const bg = {
      canvas, ctx,
      from: toRgb(C.LOBBY),
      to: toRgb(C.LOBBY),
      mix: 1,                 // 0 -> from, 1 -> to
      mode: 'menu',
      colors: [C.PIECE_COLORS[0], C.PIECE_COLORS[3]],
      motes: [],
      t: 0,
      running: false,
      lastTs: 0,
      W: 0, H: 0, dpr: 1
    };

    function resize() {
      const w = window.innerWidth, h = window.innerHeight;
      bg.dpr = Math.min(window.devicePixelRatio || 1, 2);
      bg.W = w; bg.H = h;
      canvas.width = Math.round(w * bg.dpr);
      canvas.height = Math.round(h * bg.dpr);
      ctx.setTransform(bg.dpr, 0, 0, bg.dpr, 0, 0);
      seed();
    }

    function seed() {
      const want = bg.mode === 'menu' ? 9 : 7;
      bg.motes.length = 0;
      for (let i = 0; i < want; i++) bg.motes.push(newMote(true));
    }

    function newMote(anywhere) {
      const big = bg.mode === 'menu';
      const r = (big ? 40 : 26) + Math.random() * (big ? 90 : 48);
      return {
        x: Math.random() * bg.W,
        y: anywhere ? Math.random() * bg.H : bg.H + r * 2,
        r,
        vy: (big ? 10 : 6) + Math.random() * (big ? 16 : 10),
        drift: (Math.random() - 0.5) * 10,
        spin: (Math.random() - 0.5) * 0.5,
        a: 0,
        who: Math.random() < 0.5 ? 1 : 2
      };
    }

    function cur(key) { return mixRgb(bg.from[key], bg.to[key], bg.mix); }

    function paint(dt) {
      const W = bg.W, H = bg.H;
      if (bg.mix < 1) bg.mix = Math.min(1, bg.mix + dt / 900);

      const deep = cur('bgDeep'), mid = cur('bgMid');
      const gA = cur('glowA'), gB = cur('glowB');

      // 1) dikey gecis
      const g = ctx.createLinearGradient(0, 0, 0, H);
      g.addColorStop(0, rgbCss(deep));
      g.addColorStop(1, rgbCss(mid));
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);

      // 2) suruklenen isik lekeleri
      const tt = bg.t / 1000;
      const blobs = [
        { x: W * (0.28 + Math.sin(tt * 0.06) * 0.10), y: H * (0.16 + Math.cos(tt * 0.05) * 0.07),
          r: Math.max(W, H) * 0.62, c: gA, a: 0.55 },
        { x: W * (0.78 + Math.cos(tt * 0.045) * 0.11), y: H * (0.84 + Math.sin(tt * 0.07) * 0.08),
          r: Math.max(W, H) * 0.54, c: gB, a: 0.45 }
      ];
      for (const b of blobs) {
        const rg = ctx.createRadialGradient(b.x, b.y, 0, b.x, b.y, b.r);
        rg.addColorStop(0, rgbCss(b.c, b.a));
        rg.addColorStop(1, rgbCss(b.c, 0));
        ctx.fillStyle = rg;
        ctx.fillRect(0, 0, W, H);
      }

      // 3) suzulen taslar
      const menu = bg.mode === 'menu';
      for (let i = bg.motes.length - 1; i >= 0; i--) {
        const m = bg.motes[i];
        if (!reduce) {
          m.y -= m.vy * dt / 1000;
          m.x += m.drift * dt / 1000;
          m.a = Math.min(1, m.a + dt / 1400);
          if (m.y < -m.r * 2) { bg.motes[i] = newMote(false); continue; }
        } else {
          m.a = 1;
        }
        const col = bg.colors[m.who === 1 ? 0 : 1].main;
        // Doku olsun diye var, dikkat cekmek icin degil: cok dusuk opaklik,
        // sert kenar yerine yumusak bir gecis.
        const base = menu ? 0.055 : 0.032;
        const alpha = base * m.a;
        ctx.save();
        const rg = ctx.createRadialGradient(m.x, m.y, m.r * 0.15, m.x, m.y, m.r);
        rg.addColorStop(0, col);
        rg.addColorStop(0.72, col);
        rg.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.globalAlpha = alpha;
        ctx.fillStyle = rg;
        ctx.beginPath();
        ctx.ellipse(m.x, m.y, m.r, m.r * (menu ? 0.94 : 1), m.spin, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // 4) vinyet
      const v = ctx.createRadialGradient(W / 2, H * 0.45, Math.min(W, H) * 0.30,
                                         W / 2, H * 0.5, Math.max(W, H) * 0.78);
      v.addColorStop(0, 'rgba(0,0,0,0)');
      v.addColorStop(1, 'rgba(0,0,0,0.68)');
      ctx.fillStyle = v;
      ctx.fillRect(0, 0, W, H);
    }

    function loop(ts) {
      if (!bg.running) return;
      const dt = bg.lastTs ? Math.min(80, ts - bg.lastTs) : 16;
      bg.lastTs = ts;
      if (!reduce) bg.t += dt;
      paint(dt);
      requestAnimationFrame(loop);
    }

    bg.setTheme = function (theme) {
      const next = toRgb(theme);
      // su anki goruntuyu baslangic alip yeni temaya yumusak gec
      const now = {};
      for (const k of KEYS) now[k] = cur(k);
      bg.from = now;
      bg.to = next;
      bg.mix = 0;
    };
    bg.setColors = function (pair) { bg.colors = pair; };
    bg.setMode = function (mode) {
      if (bg.mode === mode) return;
      bg.mode = mode;
      seed();
    };
    bg.start = function () {
      if (bg.running) return;
      bg.running = true; bg.lastTs = 0;
      requestAnimationFrame(loop);
    };
    bg.stop = function () { bg.running = false; };

    window.addEventListener('resize', resize);
    resize();
    return bg;
  }

  root.Background = { create };
})(typeof self !== 'undefined' ? self : this);
