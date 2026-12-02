/* FourHit - arena zemini
 *
 * Tam ekran, oyunun arkasinda duran canli bir zemin. Arena yalnizca RENK
 * degistirmez, MANZARA degistirir: her arenanin adi neyse zemin onu anlatir.
 *
 *   DERIN  su altindan bakis: dalgalanan yuzey, salinan isik sutunlari,
 *          yukselen baloncuklar, askida suruklenen toz
 *   LAV    lav golu: yatay akan kor damarlari, nabiz gibi atan ufuk,
 *          yukari ucusan ve yukseldikce sonen korlar, suruklenen duman
 *   ZIRVE  gece zirvesi: parallax gecen bulutlar, dusen kar, nefes alan
 *          yildizlar, yavasca kayan isik perdesi
 *   GOLD   karar turu: LAV sahnesi altin paletle (korlar altin kivilcim)
 *   LOBI   menu: soyut isik lekeleri - menude manzara degil sakinlik gerek
 *
 * TEMPO: "DENGELI" (bkz. TEMPO sabiti). Uc tempo denendi ve bu secildi;
 * hareket ilk bakista fark edilir ama tabladaki taslarla yarismaz.
 *
 * HAREKET NEREDE OLUR: tabla ekranin ORTASINDA durur, bu yuzden hareketli
 * ogeler kenarlara agirliklidir ve merkeze dogru sonumlenir (kenarAgirligi).
 * Ustelik her sahnenin uzerine merkezi sakinlestiren bir kat daha binen var.
 *
 * Arena degisince sahne ANIDEN degismez: eski kare dondurulup uzerine yeni
 * sahne acilir ve donmus kare sonumlenir (bkz. gecis).
 *
 * prefers-reduced-motion aciksa hareket durur, sahne sabit kalir.
 */
(function (root) {
  'use strict';
  const C = root.CONFIG;

  /* Secilen tempo. Buyutmek zemini canlandirir, kucultmek sakinlestirir;
   * dort carpanin dordu de ayni anda olceklenir. */
  const TEMPO = { hiz: 1, genlik: 1, guc: 1, yogunluk: 1 };

  const GECIS_MS = 850;     // arena degisiminde eski karenin sonumleme suresi

  function hexToRgb(h) {
    const v = h.replace('#', '');
    return [parseInt(v.slice(0, 2), 16), parseInt(v.slice(2, 4), 16), parseInt(v.slice(4, 6), 16)];
  }
  function rgba(c, a) {
    return 'rgba(' + (c[0] | 0) + ',' + (c[1] | 0) + ',' + (c[2] | 0) + ',' + a + ')';
  }
  function karis(a, b, t) {
    return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
  }
  function rnd(a, b) { return a + Math.random() * (b - a); }

  /* Tema kimliginden sahne tipi. GOLD, LAV sahnesini altin paletle kullanir:
   * karar turunun "kizisan" hissi zaten oraya oturuyor. */
  function sahneTipi(id) {
    if (id === 'derin') return 'derin';
    if (id === 'lav' || id === 'gold') return 'lav';
    if (id === 'zirve') return 'zirve';
    return 'lobi';
  }

  function toRgb(theme) {
    return {
      bgDeep: hexToRgb(theme.bgDeep),
      bgMid: hexToRgb(theme.bgMid),
      glowA: hexToRgb(theme.glowA),
      glowB: hexToRgb(theme.glowB),
      accent: hexToRgb(theme.accent),
      tip: sahneTipi(theme.id)
    };
  }

  function create(canvas) {
    const ctx = canvas.getContext('2d');
    const reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const bg = {
      canvas, ctx,
      tema: toRgb(C.LOBBY),
      mode: 'menu',
      colors: [C.PIECE_COLORS[0], C.PIECE_COLORS[3]],
      durum: null,
      t: 0,
      running: false,
      lastTs: 0,
      W: 0, H: 0, dpr: 1,
      eski: null,          // gecis icin dondurulmus kare
      eskiKalan: 0
    };

    /* ------------------------------------------------------------ kurulum */

    function resize() {
      const w = window.innerWidth, h = window.innerHeight;
      bg.dpr = Math.min(window.devicePixelRatio || 1, 2);
      bg.W = w; bg.H = h;
      canvas.width = Math.round(w * bg.dpr);
      canvas.height = Math.round(h * bg.dpr);
      ctx.setTransform(bg.dpr, 0, 0, bg.dpr, 0, 0);
      bg.eski = null;
      seed();
    }

    function havuz(n, kur) { return Array.from({ length: Math.max(1, Math.round(n)) }, kur); }

    /* Her sahne kendi parcaciklarini ister. Sahne degisince yeniden kurulur. */
    function seed() {
      const y = TEMPO.yogunluk * (bg.mode === 'menu' ? 1 : 0.9);
      const tip = bg.tema.tip;

      if (tip === 'derin') {
        bg.durum = {
          kabarcik: havuz(26 * y, () => ({
            x: Math.random(), y: Math.random(), r: rnd(.004, .013),
            v: rnd(.035, .085), ph: Math.random() * 6.28, sway: rnd(.5, 1.3)
          })),
          toz: havuz(34 * y, () => ({
            x: Math.random(), y: Math.random(), r: rnd(.0015, .004),
            v: rnd(.006, .018), ph: Math.random() * 6.28
          }))
        };
      } else if (tip === 'lav') {
        bg.durum = {
          kor: havuz(28 * y, () => ({
            x: Math.random(), y: rnd(.74, 1), r: rnd(.003, .010),
            v: rnd(.05, .13), ph: Math.random() * 6.28, sway: rnd(.4, 1.1)
          })),
          duman: havuz(3, (_, i) => ({ y: .05 + i * .07, v: .010 + i * .006, ph: i * 2 }))
        };
      } else if (tip === 'zirve') {
        bg.durum = {
          kar: havuz(30 * y, () => ({
            x: Math.random(), y: Math.random(), r: rnd(.0025, .0075),
            v: rnd(.025, .060), ph: Math.random() * 6.28, sway: rnd(.3, .9)
          })),
          bulut: havuz(3, (_, i) => ({ p: Math.random(), v: .018 + i * .012, y: .62 + i * .055, o: .18 - i * .04 })),
          yildiz: havuz(34, () => ({ x: Math.random(), y: Math.random() * .55, ph: Math.random() * 6.28, h: rnd(.6, 1.4) }))
        };
      } else {
        // LOBI: menude manzara degil sakin bir doku olmali
        bg.durum = {
          leke: havuz((bg.mode === 'menu' ? 9 : 7) * y, () => ({
            x: Math.random(), y: Math.random(), r: rnd(.06, .17),
            v: rnd(.010, .028), drift: rnd(-.006, .006), who: Math.random() < .5 ? 0 : 1, a: 0
          }))
        };
      }
    }

    /* Ufuk ekranin neresine dusecek?
     *
     * Telefonda DIKEY ekranin ortasini tabla kaplar: HUD'un alti ile alt
     * barin ustu arasinda, kabaca yuksekligin %27-%82'si. Geriye yalnizca
     * ustte ve altta birer bant kalir. Ufuk bu bantlardan birine oturmali,
     * yoksa sahnenin en guzel yeri tablanin arkasinda kalir.
     *
     *   DERIN  yuzey YUKARIDADIR (su altindan bakiyoruz) -> ust bant
     *   LAV    lav golu asagidadir                        -> alt bant
     *   ZIRVE  dag hatti asagidadir                       -> alt bant
     *
     * Menude tabla olmadigi icin ufuk daha rahat, manzara gibi yerlesir. */
    function ufukOrani(tip) {
      if (bg.mode === 'menu') return tip === 'derin' ? 0.21 : 0.73;
      return tip === 'derin' ? 0.17 : 0.87;
    }

    /* Merkezde kucuk, kenarlarda 1. Oyun sirasinda tablanin uzerindeki
     * hareket bastirilir; menude tabla olmadigi icin sonumleme hafiftir. */
    function kenarAgirligi(x, y) {
      if (bg.mode === 'menu') return 1;
      const dx = (x - bg.W / 2) / (bg.W / 2);
      const dy = (y - bg.H / 2) / (bg.H / 2);
      const d = Math.min(1, Math.sqrt(dx * dx + dy * dy) / 1.1);
      return 0.22 + 0.78 * d * d;
    }

    /* ------------------------------------------------------------- sahne */

    function paint(dt) {
      const W = bg.W, H = bg.H, x = ctx;
      const T = bg.tema, tip = T.tip;
      const t = bg.t / 1000;
      const d = bg.durum || {};
      const acc = T.accent, deep = T.bgDeep, mid = T.bgMid;
      const hiz = TEMPO.hiz, genlik = TEMPO.genlik, guc = TEMPO.guc;

      if (tip === 'lobi') { lobiCiz(x, W, H, t, dt, d); return; }

      const ufuk = H * ufukOrani(tip);

      // 1) ufkun ustu
      const ust = tip === 'derin' ? karis(acc, deep, .52)
                : tip === 'lav' ? karis(deep, [0, 0, 0], .28)
                : karis(deep, [28, 18, 66], .42);
      const g1 = x.createLinearGradient(0, 0, 0, ufuk);
      g1.addColorStop(0, rgba(ust, 1));
      g1.addColorStop(1, rgba(karis(ust, mid, .62), 1));
      x.fillStyle = g1; x.fillRect(0, 0, W, ufuk);

      // 2) ufkun alti
      const g2 = x.createLinearGradient(0, ufuk, 0, H);
      g2.addColorStop(0, rgba(karis(mid, deep, .18), 1));
      g2.addColorStop(1, rgba(deep, 1));
      x.fillStyle = g2; x.fillRect(0, ufuk, W, H - ufuk);

      // 3) ufuk nabzi
      const nabiz = 0.5 + 0.5 * Math.sin(t * 0.5 * hiz);
      const ug = x.createLinearGradient(0, ufuk - H * .20, 0, ufuk + H * .20);
      ug.addColorStop(0, rgba(acc, 0));
      ug.addColorStop(.5, rgba(acc, .13 + .10 * nabiz * guc));
      ug.addColorStop(1, rgba(acc, 0));
      x.fillStyle = ug; x.fillRect(0, ufuk - H * .20, W, H * .40);

      if (tip === 'derin') derinCiz(x, W, H, t, dt, d, ufuk);
      else if (tip === 'lav') lavCiz(x, W, H, t, dt, d, ufuk, nabiz);
      else zirveCiz(x, W, H, t, dt, d, ufuk, nabiz);

      // son kat: merkezi sakinlestir
      const v = x.createRadialGradient(W / 2, H * 0.5, 0, W / 2, H * 0.5, Math.max(W, H) * 0.52);
      v.addColorStop(0, 'rgba(3,6,16,' + (bg.mode === 'menu' ? 0.18 : 0.34) + ')');
      v.addColorStop(1, 'rgba(3,6,16,0)');
      x.fillStyle = v; x.fillRect(0, 0, W, H);
    }

    /* ----------------------------------------------------------- DERIN */
    function derinCiz(x, W, H, t, dt, d, ufuk) {
      const acc = bg.tema.accent, hiz = TEMPO.hiz, genlik = TEMPO.genlik, guc = TEMPO.guc;

      // su yuzeyi: iki frekans ust uste, duz bir cizgi birakmaz
      x.strokeStyle = rgba(acc, .30 * guc);
      x.lineWidth = 1.6;
      for (let k = 0; k < 2; k++) {
        x.beginPath();
        for (let i = 0; i <= 70; i++) {
          const px = (i / 70) * W;
          const py = ufuk + k * H * .022
            + Math.sin(i * .42 + t * 1.5 * hiz + k) * H * .018 * genlik
            + Math.sin(i * .17 - t * .9 * hiz) * H * .010 * genlik;
          i ? x.lineTo(px, py) : x.moveTo(px, py);
        }
        x.globalAlpha = k ? .45 : 1;
        x.stroke();
      }
      x.globalAlpha = 1;

      // isik sutunlari: yana salinir, parlaklik degisir
      for (let i = 0; i < 4; i++) {
        const faz = t * .45 * hiz + i * 1.7;
        const px = W * (0.14 + i * 0.25) + Math.sin(faz) * W * .07 * genlik;
        const parlak = (.09 + .07 * (0.5 + 0.5 * Math.sin(faz * .8))) * guc;
        const lg = x.createLinearGradient(px, ufuk, px + W * .06, H);
        lg.addColorStop(0, rgba(acc, parlak));
        lg.addColorStop(1, rgba(acc, 0));
        x.fillStyle = lg;
        x.beginPath();
        x.moveTo(px - W * .035, ufuk); x.lineTo(px + W * .035, ufuk);
        x.lineTo(px + W * .13, H); x.lineTo(px - W * .13, H); x.closePath(); x.fill();
      }

      // askidaki toz
      for (const p of d.toz) {
        if (!reduce) {
          p.ph += dt * .5 / 1000;
          p.y -= p.v * (dt / 1000) * hiz;
          p.x += Math.cos(p.ph) * .0004;
          if (p.y < -.02) { p.y = 1.02; p.x = Math.random(); }
        }
        const px = p.x * W, py = p.y * H;
        x.fillStyle = rgba(karis(acc, [255, 255, 255], .4), .22 * kenarAgirligi(px, py) * guc);
        x.beginPath(); x.arc(px, py, p.r * Math.max(W, H), 0, 6.28); x.fill();
      }

      // baloncuklar: yuzeye yaklasinca hizlanir
      for (const b of d.kabarcik) {
        if (!reduce) {
          b.ph += dt * b.sway / 1000;
          b.y -= b.v * (dt / 1000) * hiz * (1 + (1 - b.y) * .4);
          b.x += Math.cos(b.ph) * .0012 * genlik;
          if (b.y < ufuk / H - .02) { b.y = 1.04; b.x = Math.random(); }
        }
        const px = b.x * W, py = b.y * H, pr = b.r * Math.max(W, H);
        x.strokeStyle = rgba(karis(acc, [255, 255, 255], .35), .34 * kenarAgirligi(px, py) * guc);
        x.lineWidth = Math.max(.7, pr * .25);
        x.beginPath(); x.arc(px, py, pr, 0, 6.28); x.stroke();
      }
    }

    /* ------------------------------------------------------------- LAV */
    function lavCiz(x, W, H, t, dt, d, ufuk, nabiz) {
      const acc = bg.tema.accent, hiz = TEMPO.hiz, genlik = TEMPO.genlik, guc = TEMPO.guc;

      // kor damarlari: yatay akar
      for (let i = 0; i < 6; i++) {
        const yy = ufuk + (i + 1) * (H - ufuk) / 7;
        const kay = (t * (.04 + i * .012) * hiz * W) % (W * 2);
        const parlak = (.12 + .09 * (0.5 + 0.5 * Math.sin(t * .7 * hiz + i))) * guc;
        x.strokeStyle = rgba(karis([255, 170, 70], acc, .35), parlak);
        x.lineWidth = 1.5 + i * .8;
        x.beginPath();
        for (let j = 0; j <= 40; j++) {
          const px = (j / 40) * W * 2 - kay;
          const py = yy + Math.sin(j * .45 + i * 2 + t * .8 * hiz) * H * .014 * genlik;
          j ? x.lineTo(px, py) : x.moveTo(px, py);
        }
        x.stroke();
      }

      // ufuktan yukari vuran kor
      const rg = x.createRadialGradient(W * .5, ufuk, 0, W * .5, ufuk, Math.max(W, H) * .55);
      rg.addColorStop(0, rgba(karis([255, 150, 60], acc, .4), (.20 + .08 * nabiz) * guc));
      rg.addColorStop(1, rgba(acc, 0));
      x.fillStyle = rg; x.fillRect(0, 0, W, H);

      // duman bantlari: ufkun hemen ustunde durur, yukari suzulur
      // (sabit bir yukseklige baglansaydi oyun modunda tablanin arkasinda
      //  kalirdi; ufka gore konumlanince her iki modda da gorunur)
      for (const s of d.duman) {
        if (!reduce) { s.y -= .004 * (dt / 1000) * hiz; if (s.y < .02) s.y = .22; }
        const py = ufuk - s.y * H;
        const kay = Math.sin(t * .3 * hiz + s.ph) * W * .10 * genlik;
        const duman = karis([60, 28, 14], acc, .25);
        const lg = x.createLinearGradient(0, py - H * .07, 0, py + H * .07);
        lg.addColorStop(0, rgba(duman, 0));
        lg.addColorStop(.5, rgba(duman, .16 * guc));
        lg.addColorStop(1, rgba(duman, 0));
        x.fillStyle = lg;
        x.fillRect(kay - W * .2, py - H * .07, W * 1.4, H * .14);
      }

      // ucusan korlar: yukseldikce soner
      for (const p of d.kor) {
        if (!reduce) {
          p.ph += dt * p.sway / 1000;
          p.y -= p.v * (dt / 1000) * hiz;
          p.x += Math.cos(p.ph) * .0016 * genlik;
          if (p.y < .05) { p.y = rnd(.95, 1.05); p.x = Math.random(); }
        }
        const px = p.x * W, py = p.y * H, pr = p.r * Math.max(W, H);
        const sonum = Math.max(0, Math.min(1, (p.y - .05) / .5));
        const a = .62 * sonum * kenarAgirligi(px, py) * guc;
        const lg = x.createRadialGradient(px, py, 0, px, py, pr * 2.8);
        lg.addColorStop(0, rgba(karis([255, 216, 150], acc, .4), a));
        lg.addColorStop(.45, rgba(acc, a * .40));
        lg.addColorStop(1, rgba(acc, 0));
        x.fillStyle = lg;
        x.beginPath(); x.arc(px, py, pr * 2.8, 0, 6.28); x.fill();
      }
    }

    /* ----------------------------------------------------------- ZIRVE */
    function zirveCiz(x, W, H, t, dt, d, ufuk, nabiz) {
      const acc = bg.tema.accent, deep = bg.tema.bgDeep;
      const hiz = TEMPO.hiz, genlik = TEMPO.genlik, guc = TEMPO.guc;

      /* Gokyuzu ogeleri (yildiz, isik perdesi, ay) oyun modunda UST BANDA
       * sikisir: ufuk asagida oldugu icin ufka gore konumlandirilsalardi
       * tam tablanin arkasina duserlerdi. */
      const menu = bg.mode === 'menu';
      const gokUst = menu ? H * .02 : H * .015;
      const gokAlt = menu ? ufuk : H * .24;
      const gokBoy = gokAlt - gokUst;

      // yildizlar
      for (const s of d.yildiz) {
        const tw = .35 + .65 * Math.abs(Math.sin(t * .9 * hiz * s.h + s.ph));
        x.fillStyle = rgba([222, 228, 255], .45 * tw * guc);
        x.fillRect(s.x * W, gokUst + (s.y / .55) * gokBoy * .85, 1.7, 1.7);
      }

      // isik perdesi (kutup isigi)
      const perde = x.createLinearGradient(0, gokUst, 0, gokAlt);
      perde.addColorStop(0, rgba(acc, 0));
      perde.addColorStop(.5, rgba(karis(acc, [120, 255, 210], .35), (.07 + .05 * nabiz) * guc));
      perde.addColorStop(1, rgba(acc, 0));
      x.save();
      x.beginPath();
      const pUst = gokUst + gokBoy * .22, pAlt = gokUst + gokBoy * .78;
      const pDalga = gokBoy * .18 * genlik;
      for (let i = 0; i <= 40; i++) {
        const px = (i / 40) * W;
        x.lineTo(px, pUst + Math.sin(i * .35 + t * .55 * hiz) * pDalga);
      }
      for (let i = 40; i >= 0; i--) {
        const px = (i / 40) * W;
        x.lineTo(px, pAlt + Math.sin(i * .3 - t * .4 * hiz) * pDalga);
      }
      x.closePath(); x.clip();
      x.fillStyle = perde; x.fillRect(0, 0, W, gokAlt + pDalga);
      x.restore();

      // ay
      const ay = W * 0.78, ayY = gokUst + gokBoy * 0.42;
      const ayR = Math.min(H * .17, gokBoy * .75);
      const mg = x.createRadialGradient(ay, ayY, 0, ay, ayY, ayR);
      mg.addColorStop(0, rgba([236, 240, 255], .50 + .10 * nabiz));
      mg.addColorStop(.26, rgba([200, 210, 255], .14));
      mg.addColorStop(1, rgba(acc, 0));
      x.fillStyle = mg; x.beginPath(); x.arc(ay, ayY, ayR, 0, 6.28); x.fill();

      // bulutlar (parallax)
      for (const b of d.bulut) {
        if (!reduce) { b.p += b.v * (dt / 1000) * hiz; if (b.p > 2) b.p -= 2; }
        const kay = b.p * W;
        x.fillStyle = rgba(karis([186, 196, 240], acc, .3), b.o * guc);
        x.beginPath(); x.moveTo(-W, H);
        for (let i = 0; i <= 34; i++) {
          const px = (i / 34) * W * 2 - kay;
          const py = b.y * H - Math.sin(i * .75 + b.y * 9) * H * .030 * genlik;
          x.lineTo(px, py);
        }
        x.lineTo(W * 2, H); x.closePath(); x.fill();
      }

      // dag hatti
      x.fillStyle = rgba(karis(deep, [0, 0, 0], .42), .97);
      x.beginPath(); x.moveTo(0, H);
      for (let i = 0; i <= 26; i++) {
        const px = (i / 26) * W;
        const py = ufuk - Math.abs(Math.sin(i * .85)) * H * .14 - Math.sin(i * 2.2) * H * .03;
        x.lineTo(px, py);
      }
      x.lineTo(W, H); x.closePath(); x.fill();

      // kar
      for (const p of d.kar) {
        if (!reduce) {
          p.ph += dt * p.sway / 1000;
          p.y += p.v * (dt / 1000) * hiz;
          p.x += Math.cos(p.ph) * .0018 * genlik;
          if (p.y > 1.03) { p.y = -.03; p.x = Math.random(); }
        }
        const px = p.x * W, py = p.y * H, pr = p.r * Math.max(W, H);
        const a = .5 * kenarAgirligi(px, py) * guc;
        const sg = x.createRadialGradient(px, py, 0, px, py, pr * 2);
        sg.addColorStop(0, rgba([230, 238, 255], a));
        sg.addColorStop(1, rgba([230, 238, 255], 0));
        x.fillStyle = sg;
        x.beginPath(); x.arc(px, py, pr * 2, 0, 6.28); x.fill();
      }
    }

    /* ------------------------------------------------------------ LOBI
     * Menude manzara yok: oyuncu burada okuyor ve secim yapiyor, zemin
     * yalnizca "olu degil" demeli. */
    function lobiCiz(x, W, H, t, dt, d) {
      const T = bg.tema;
      const g = x.createLinearGradient(0, 0, 0, H);
      g.addColorStop(0, rgba(T.bgDeep, 1));
      g.addColorStop(1, rgba(T.bgMid, 1));
      x.fillStyle = g; x.fillRect(0, 0, W, H);

      const uzun = Math.max(W, H);
      const blobs = [
        { x: W * (0.26 + Math.sin(t * 0.22) * 0.16), y: H * (0.18 + Math.cos(t * 0.19) * 0.12),
          r: uzun * 0.62, c: T.glowA, a: 0.58 },
        { x: W * (0.80 + Math.cos(t * 0.17) * 0.17), y: H * (0.82 + Math.sin(t * 0.25) * 0.13),
          r: uzun * 0.54, c: T.glowB, a: 0.48 },
        { x: W * (0.52 - Math.sin(t * 0.13) * 0.26), y: H * (0.48 + Math.cos(t * 0.11) * 0.22),
          r: uzun * 0.40, c: T.glowA, a: 0.26 }
      ];
      for (const b of blobs) {
        const rg = x.createRadialGradient(b.x, b.y, 0, b.x, b.y, b.r);
        rg.addColorStop(0, rgba(b.c, b.a));
        rg.addColorStop(1, rgba(b.c, 0));
        x.fillStyle = rg; x.fillRect(0, 0, W, H);
      }

      for (const m of d.leke) {
        if (!reduce) {
          m.y -= m.v * (dt / 1000);
          m.x += m.drift * (dt / 1000);
          m.a = Math.min(1, m.a + dt / 1400);
          if (m.y < -.25) { m.y = 1.25; m.x = Math.random(); m.a = 0; }
        } else { m.a = 1; }
        const col = hexToRgb(bg.colors[m.who === 0 ? 0 : 1].main);
        const px = m.x * W, py = m.y * H, pr = m.r * uzun;
        const rg = x.createRadialGradient(px, py, pr * .15, px, py, pr);
        rg.addColorStop(0, rgba(col, .075 * m.a));
        rg.addColorStop(.72, rgba(col, .075 * m.a));
        rg.addColorStop(1, rgba(col, 0));
        x.fillStyle = rg;
        x.beginPath(); x.ellipse(px, py, pr, pr * .94, 0, 0, 6.28); x.fill();
      }

      const v = x.createRadialGradient(W / 2, H * 0.45, Math.min(W, H) * 0.32,
                                       W / 2, H * 0.5, Math.max(W, H) * 0.80);
      v.addColorStop(0, 'rgba(0,0,0,0)');
      v.addColorStop(1, 'rgba(0,0,0,0.55)');
      x.fillStyle = v; x.fillRect(0, 0, W, H);
    }

    /* ------------------------------------------------------------ dongu */

    function loop(ts) {
      if (!bg.running) return;
      const dt = bg.lastTs ? Math.min(80, ts - bg.lastTs) : 16;
      bg.lastTs = ts;
      if (!reduce) bg.t += dt;

      paint(dt);

      // arena gecisi: dondurulmus eski kare uzerine sonumlenir
      if (bg.eski && bg.eskiKalan > 0) {
        bg.eskiKalan -= dt;
        const a = Math.max(0, bg.eskiKalan / GECIS_MS);
        ctx.save();
        ctx.globalAlpha = a;
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.drawImage(bg.eski, 0, 0);
        ctx.restore();
        ctx.setTransform(bg.dpr, 0, 0, bg.dpr, 0, 0);
        if (bg.eskiKalan <= 0) bg.eski = null;
      }

      requestAnimationFrame(loop);
    }

    /* Gecis icin su anki kareyi sakla. Canli iki sahne cizmek yerine
     * donmus bir kare sonumlemek yeterli: gecis kisa ve goz zaten yeni
     * sahneye kayiyor. */
    function kareyiDondur() {
      if (!bg.W || !bg.H) return;
      try {
        const c = bg.eski || document.createElement('canvas');
        c.width = canvas.width; c.height = canvas.height;
        const p = c.getContext('2d');
        p.setTransform(1, 0, 0, 1, 0, 0);
        p.clearRect(0, 0, c.width, c.height);
        p.drawImage(canvas, 0, 0);
        bg.eski = c;
        bg.eskiKalan = GECIS_MS;
      } catch (e) { bg.eski = null; }
    }

    /* ---------------------------------------------------------- disa acik */

    bg.setTheme = function (theme) {
      const yeni = toRgb(theme);
      const tipDegisti = yeni.tip !== bg.tema.tip;
      if (bg.running && bg.W) kareyiDondur();
      bg.tema = yeni;
      if (tipDegisti) seed();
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
