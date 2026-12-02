/* FourHit - arena zemini
 *
 * Tam ekran, oyunun arkasinda duran canli bir zemin. Katmanlar:
 *   1. dikey gecis (arenanin derin ve orta tonu)
 *   2. suruklenen uc buyuk isik lekesi
 *   3. yanlamasina gecen isik huzmeleri
 *   4. yukari suzulen tas siluetleri  (menude iri ve renkli, oyunda sonuk)
 *   5. arenanin vurgu renginde yavas bir nefes
 * Ustune vinyet.
 *
 * HAREKET NEREDE OLUR: tabla ekranin ORTASINDA durur, bu yuzden hareketli
 * ogeler kenarlara itilir ve merkezde sonumlenir (bkz. kenarAgirligi).
 * Oyuncunun gozu tablada olmali; zemin yalnizca "olu degil" demeli.
 *
 * Ilk surumde hareket vardi ama GORUNMUYORDU: isik lekelerinin donusu ~105
 * saniye suruyor, oyun icindeki taslar 0.032 opaklikla ciziliyor, ustune de
 * %68'lik vinyet biniyordu. Hizlar ve opakliklar gorunur esige cekildi.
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
      beams: [],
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
      const want = bg.mode === 'menu' ? 11 : 9;
      bg.motes.length = 0;
      for (let i = 0; i < want; i++) bg.motes.push(newMote(true));
      bg.beams.length = 0;
      for (let i = 0; i < 3; i++) bg.beams.push(newBeam(i / 3));
    }

    function newMote(anywhere) {
      const big = bg.mode === 'menu';
      const r = (big ? 40 : 26) + Math.random() * (big ? 90 : 48);
      return {
        x: Math.random() * bg.W,
        y: anywhere ? Math.random() * bg.H : bg.H + r * 2,
        r,
        // Yukselis hizi gorunur esige cekildi: eskiden oyun icinde 6 px/sn idi,
        // yani bir tas ekrani ancak iki dakikada geciyordu.
        vy: (big ? 22 : 16) + Math.random() * (big ? 26 : 18),
        drift: (Math.random() - 0.5) * 14,
        spin: (Math.random() - 0.5) * 0.5,
        // Her tas kendi temposunda saga sola salinir: duz yukselen bir sira
        // nokta mekanik duruyordu.
        sway: 10 + Math.random() * 18,
        swaySpeed: 0.25 + Math.random() * 0.35,
        phase: Math.random() * Math.PI * 2,
        a: 0,
        who: Math.random() < 0.5 ? 1 : 2
      };
    }

    /* Ekrani capraz gecen genis, cok sonuk isik huzmesi. Hareketi gozle
     * secilebilen tek katman budur; opakligi dusuk tutuldugu icin okumayi
     * bozmaz ama zeminin durdugunu da hissettirmez. */
    function newBeam(offset) {
      return {
        p: offset,                                   // 0..1 arasi ilerleme
        hiz: 0.028 + Math.random() * 0.022,          // ekran/saniye
        egim: -0.55 - Math.random() * 0.25,
        kalinlik: 0.16 + Math.random() * 0.14,
        guc: 0.5 + Math.random() * 0.5
      };
    }

    /* Merkezde 0, kenarlarda 1. Hareketli ogeler tablanin uzerinde
     * sonumlensin diye kullanilir. */
    function kenarAgirligi(x, y) {
      const dx = (x - bg.W / 2) / (bg.W / 2);
      const dy = (y - bg.H / 2) / (bg.H / 2);
      const d = Math.min(1, Math.sqrt(dx * dx + dy * dy) / 1.15);
      return bg.mode === 'menu' ? 1 : (0.25 + 0.75 * d * d);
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
      //
      // Donus hizlari ~4 kat artirildi: eski degerlerde (0.045-0.07) bir leke
      // ekrani iki dakikada bir turluyordu, yani hareket vardi ama goz onu
      // hareket olarak algilamiyordu. Simdiki periyot 20-30 saniye.
      const tt = bg.t / 1000;
      const uzun = Math.max(W, H);
      const blobs = [
        { x: W * (0.26 + Math.sin(tt * 0.22) * 0.16), y: H * (0.18 + Math.cos(tt * 0.19) * 0.12),
          r: uzun * 0.62, c: gA, a: 0.58 },
        { x: W * (0.80 + Math.cos(tt * 0.17) * 0.17), y: H * (0.82 + Math.sin(tt * 0.25) * 0.13),
          r: uzun * 0.54, c: gB, a: 0.48 },
        // Ucuncu leke ters yonde doner: iki leke ayni yonde suruklenince
        // zemin tek parca kayiyormus gibi duruyordu.
        { x: W * (0.52 - Math.sin(tt * 0.13) * 0.26), y: H * (0.48 + Math.cos(tt * 0.11) * 0.22),
          r: uzun * 0.40, c: gA, a: 0.26 }
      ];
      for (const b of blobs) {
        const rg = ctx.createRadialGradient(b.x, b.y, 0, b.x, b.y, b.r);
        rg.addColorStop(0, rgbCss(b.c, b.a));
        rg.addColorStop(1, rgbCss(b.c, 0));
        ctx.fillStyle = rg;
        ctx.fillRect(0, 0, W, H);
      }

      // 2b) capraz isik huzmeleri
      const acc = cur('accent');
      for (const bm of bg.beams) {
        if (!reduce) {
          bm.p += bm.hiz * dt / 1000;
          if (bm.p > 1.4) { Object.assign(bm, newBeam(-0.4)); }
        }
        const x = bm.p * W * 1.6 - W * 0.3;
        const kal = uzun * bm.kalinlik;
        const lg = ctx.createLinearGradient(x, 0, x + kal, H * -bm.egim);
        lg.addColorStop(0, rgbCss(acc, 0));
        lg.addColorStop(0.5, rgbCss(acc, 0.07 * bm.guc * (bg.mode === 'menu' ? 1 : 0.6)));
        lg.addColorStop(1, rgbCss(acc, 0));
        ctx.fillStyle = lg;
        ctx.fillRect(0, 0, W, H);
      }

      // 3) suzulen taslar
      const menu = bg.mode === 'menu';
      for (let i = bg.motes.length - 1; i >= 0; i--) {
        const m = bg.motes[i];
        if (!reduce) {
          m.y -= m.vy * dt / 1000;
          m.phase += m.swaySpeed * dt / 1000;
          m.x += (m.drift + Math.cos(m.phase) * m.sway) * dt / 1000;
          m.a = Math.min(1, m.a + dt / 1400);
          if (m.y < -m.r * 2) { bg.motes[i] = newMote(false); continue; }
        } else {
          m.a = 1;
        }
        const col = bg.colors[m.who === 1 ? 0 : 1].main;
        // Doku olsun diye var, dikkat cekmek icin degil. Yine de eski
        // degerler (oyunda 0.032) gorunur esigin altindaydi; opaklik
        // yukseltildi ama tablanin uzerinde kenarAgirligi ile sonumleniyor.
        const base = menu ? 0.085 : 0.062;
        const alpha = base * m.a * kenarAgirligi(m.x, m.y);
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

      // 4) nefes: arenanin vurgu rengi yavasca parlayip soner
      //
      // Tek basina fark edilmez ama zemine "yasiyor" hissi veren sey budur;
      // goz dogrudan hareketi degil, isigin degistigini yakalar.
      const nefes = 0.5 + 0.5 * Math.sin(tt * 0.55);
      const ng = ctx.createRadialGradient(W / 2, H * 0.52, 0, W / 2, H * 0.52, uzun * 0.75);
      ng.addColorStop(0, rgbCss(acc, 0.035 + 0.030 * nefes));
      ng.addColorStop(1, rgbCss(acc, 0));
      ctx.fillStyle = ng;
      ctx.fillRect(0, 0, W, H);

      // 5) vinyet
      //
      // Eskiden 0.68'di ve kenarlardaki tum hareketi yutuyordu. Merkez
      // (tablanin durdugu yer) yine sakin, kenarlar artik nefes aliyor.
      const v = ctx.createRadialGradient(W / 2, H * 0.45, Math.min(W, H) * 0.32,
                                         W / 2, H * 0.5, Math.max(W, H) * 0.80);
      v.addColorStop(0, 'rgba(0,0,0,0)');
      v.addColorStop(1, 'rgba(0,0,0,0.55)');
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
