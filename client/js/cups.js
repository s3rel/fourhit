/* FourHit - turnuva kupalari ve derece madalyalari
 *
 * KUPA AKISI
 *
 * Ayin her gunu AYRI bir kupa kazandirir: 30 gun, 30 kupa. Siradaki ay ayni
 * gunler ayni kupayi verir. Yani 12 Mart'ta kaciran oyuncu o kupayi ancak
 * 12 Nisan'da yeniden deneyebilir. Koleksiyon bir aya SIGMAZ - oyuncunun her
 * gun geri gelme sebebi tam olarak budur.
 *
 * Ayin 31. gunu 30. kupayi yeniden sahaya surer; boylece 31 ceken aylarda bir
 * "ikinci sans" gunu olusur ve hicbir gun turnuvasiz kalmaz.
 *
 * GORSEL
 *
 * Kupalar tek tek resim dosyasi DEGILDIR. Her biri bir SILUET (game-icons.net,
 * CC BY 3.0 - bkz. client/assets/IKON-LISANS.md) ve bir METAL PALETI
 * birlesiminden calisma aninda cizilir. On iki siluet x yirmi palet, otuz
 * kupanin hicbiri digerine benzemeyecek kadar genis bir havuz verir ve oyun
 * tek bir resim dosyasi tasimaz.
 *
 * Bu dosyayi sunucu da yukler (gunun kupasini o belirler), bu yuzden yukleme
 * aninda canvas'a ya da document'e dokunulmaz.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(require('./icons.js'));
  } else {
    root.Cups = factory(root.Icons);
  }
})(typeof self !== 'undefined' ? self : this, function (Icons) {
  'use strict';

  /* --------------------------------------------------------------- paletler
   *
   * a: en parlak isik   b: ana ton   c: golge   d: kaide ve derin golge
   * gem: govdenin uzerindeki tasin rengi
   */
  const METALS = {
    altin:    { a: '#fff3c4', b: '#ffc93c', c: '#9a6a00', d: '#4a3100', gem: '#fff7d6' },
    gumus:    { a: '#ffffff', b: '#dfe7f5', c: '#7c88a4', d: '#3a4257', gem: '#eaf2ff' },
    bronz:    { a: '#ffd9a8', b: '#cd7f32', c: '#7a4316', d: '#3b2008', gem: '#ffcf96' },
    bakir:    { a: '#ffcfa0', b: '#e2703a', c: '#8c3a12', d: '#431805', gem: '#ffb07c' },
    platin:   { a: '#ffffff', b: '#cfd9e8', c: '#6f7d96', d: '#2c3346', gem: '#dff0ff' },
    celik:    { a: '#e8f1ff', b: '#9fb0cc', c: '#4e5c76', d: '#1e2434', gem: '#cfe2ff' },
    demir:    { a: '#c4ccda', b: '#737f94', c: '#3a4356', d: '#161b26', gem: '#9fb0cc' },
    obsidyen: { a: '#8a94b8', b: '#2a2f45', c: '#13162a', d: '#07080f', gem: '#a98bff' },
    safir:    { a: '#bdf0ff', b: '#22a7d8', c: '#0d4f72', d: '#05222f', gem: '#8ff0ff' },
    zumrut:   { a: '#c6f6d5', b: '#2fae6b', c: '#115c38', d: '#052717', gem: '#8affc0' },
    yakut:    { a: '#ffc2cd', b: '#e0344f', c: '#79101f', d: '#330208', gem: '#ff8fa3' },
    ametist:  { a: '#f0d6ff', b: '#a855f7', c: '#551a9e', d: '#260645', gem: '#e0b0ff' },
    elmas:    { a: '#ffffff', b: '#b9e6f5', c: '#5e8ca3', d: '#1b2b36', gem: '#ffffff' },
    buz:      { a: '#ffffff', b: '#a8d8f0', c: '#4a7f9e', d: '#152937', gem: '#d8f4ff' },
    alev:     { a: '#ffe08a', b: '#ff7a1a', c: '#9c2f00', d: '#3d1000', gem: '#fff0a0' },
    gece:     { a: '#8ea0d8', b: '#3b4a85', c: '#1a2248', d: '#080c1c', gem: '#b9c8ff' },
    orman:    { a: '#d4f0a0', b: '#6aa832', c: '#2e5212', d: '#101f04', gem: '#c8ff8f' },
    gul:      { a: '#ffe3ec', b: '#ff8fb0', c: '#a63a5c', d: '#3f0c1d', gem: '#ffd0e0' },
    kehribar: { a: '#ffeab0', b: '#e8a317', c: '#8a5604', d: '#3a2201', gem: '#ffd97a' },
    mercan:   { a: '#ffd5d0', b: '#ff6a52', c: '#9c2a18', d: '#3c0c04', gem: '#ffb0a0' }
  };

  /* --------------------------------------------------------------- kupalar
   *
   * Her kupa BENZERSIZ bir (siluet, palet) ciftidir ve ayni siluet iki gun
   * ust uste gelmez. 30. gun en gorkemlisidir: altin tac.
   */
  const CUPS = [
    { day:  1, name: 'SAFAK KUPASI',  icon: 'trophy',         metal: 'altin'    },
    { day:  2, name: 'DEMIR YUMRUK',  icon: 'obelisk',        metal: 'demir'    },
    { day:  3, name: 'MAVI AKIM',     icon: 'holy-grail',     metal: 'safir'    },
    { day:  4, name: 'KIZIL MEYDAN',  icon: 'edged-shield',   metal: 'bakir'    },
    { day:  5, name: 'GUMUS PENCE',   icon: 'winged-emblem',  metal: 'gumus'    },
    { day:  6, name: 'ZUMRUT TAC',    icon: 'crown',          metal: 'zumrut'   },
    { day:  7, name: 'YEDI YILDIZ',   icon: 'pentagram-rose', metal: 'kehribar' },
    { day:  8, name: 'GECE NOBETI',   icon: 'obelisk',        metal: 'gece'     },
    { day:  9, name: 'ALTIN HALKA',   icon: 'trophy-cup',     metal: 'kehribar' },
    { day: 10, name: 'ONUNCU KAPI',   icon: 'edged-shield',   metal: 'platin'   },
    { day: 11, name: 'FIRTINA GOZU',  icon: 'chalice-drops',  metal: 'celik'    },
    { day: 12, name: 'BRONZ ARENA',   icon: 'trophy',         metal: 'bronz'    },
    { day: 13, name: 'KESKIN KENAR',  icon: 'winged-emblem',  metal: 'celik'    },
    { day: 14, name: 'MOR SAFAK',     icon: 'tiara',          metal: 'ametist'  },
    { day: 15, name: 'ORTA YOL',      icon: 'laurel-crown',   metal: 'gumus'    },
    { day: 16, name: 'CELIK IRADE',   icon: 'obelisk',        metal: 'celik'    },
    { day: 17, name: 'YAKUT KALP',    icon: 'holy-grail',     metal: 'yakut'    },
    { day: 18, name: 'SESSIZ USTA',   icon: 'trophy-cup',     metal: 'obsidyen' },
    { day: 19, name: 'BAKIR GUNES',   icon: 'pentagram-rose', metal: 'bakir'    },
    { day: 20, name: 'YIRMINCI TUR',  icon: 'crown',          metal: 'kehribar' },
    { day: 21, name: 'BUZ SARAYI',    icon: 'chalice-drops',  metal: 'buz'      },
    { day: 22, name: 'KARA ELMAS',    icon: 'diamond-trophy', metal: 'obsidyen' },
    { day: 23, name: 'ALEV DILI',     icon: 'pentagram-rose', metal: 'alev'     },
    { day: 24, name: 'YESIL VADI',    icon: 'laurel-crown',   metal: 'orman'    },
    { day: 25, name: 'CEYREK ASIR',   icon: 'trophy',         metal: 'platin'   },
    { day: 26, name: 'GOLGE TAHTI',   icon: 'tiara',          metal: 'gece'     },
    { day: 27, name: 'SON NEFES',     icon: 'obelisk',        metal: 'yakut'    },
    { day: 28, name: 'BEYAZ ZIRVE',   icon: 'diamond-trophy', metal: 'elmas'    },
    { day: 29, name: 'EFSANE KAPISI', icon: 'winged-emblem',  metal: 'ametist'  },
    { day: 30, name: 'OTUZUNCU TAC',  icon: 'crown',          metal: 'altin'    }
  ];

  /* ------------------------------------------------------------- madalyalar
   *
   * Derece basamaklari (bkz. profile.js). Paletler asagidan yukari deger
   * kazanir: demir -> bronz -> bakir -> gumus -> platin -> altin -> zumrut
   * -> ametist.
   */
  const MEDALS = [
    { tier: 0, icon: 'medal',          metal: 'demir'   },
    { tier: 1, icon: 'ribbon-medal',   metal: 'bronz'   },
    { tier: 2, icon: 'medallist',      metal: 'bakir'   },
    { tier: 3, icon: 'checked-shield', metal: 'gumus'   },
    { tier: 4, icon: 'shield-echoes',  metal: 'platin'  },
    { tier: 5, icon: 'laurels',        metal: 'altin'   },
    { tier: 6, icon: 'star-swirl',     metal: 'zumrut'  },
    { tier: 7, icon: 'winged-shield',  metal: 'ametist' }
  ];

  CUPS.forEach(c => { c.id = 'k' + c.day; c.pal = METALS[c.metal]; });
  MEDALS.forEach(m => { m.pal = METALS[m.metal]; });

  const byId = {};
  CUPS.forEach(c => { byId[c.id] = c; });

  /* Ayin gunu -> kupa. 31. gun 30. kupayi yeniden verir. */
  function forDay(day) {
    return CUPS[Math.max(1, Math.min(30, Number(day) || 1)) - 1];
  }

  /* Istemci bunu yalnizca onizleme (takvim, geri sayim) icin kullanir;
   * kazanilan kupayi her zaman SUNUCU soyler, cunku tarih sunucununkidir. */
  function forDate(date) { return forDay((date || new Date()).getDate()); }

  /* Gunluk katilim kaydinin anahtari: "2026-03-12" */
  function dayKey(date) {
    const d = date || new Date();
    return d.getFullYear() + '-' +
           String(d.getMonth() + 1).padStart(2, '0') + '-' +
           String(d.getDate()).padStart(2, '0');
  }

  /* --------------------------------------------------------------- cizim */

  /* Siluetlerin gercek sinirlari. Yol verisi 512x512 kutusunda tanimlidir ama
   * hicbiri kutuyu tam doldurmaz; olcmeden cizersek kupalar hucrelerinde
   * farkli buyukluklerde gorunur. Her ikon icin BIR KEZ rasterize edip alfa
   * sinirini tariyoruz - 20 ikon x 128px, bir defalik is. */
  const BB = {};
  function bbox(iconId) {
    if (BB[iconId]) return BB[iconId];
    const N = 128, S = Icons.BOX / N;
    let box = { x: 0, y: 0, w: Icons.BOX, h: Icons.BOX };
    try {
      const cv = document.createElement('canvas');
      cv.width = cv.height = N;
      const c = cv.getContext('2d', { willReadFrequently: true });
      c.scale(1 / S, 1 / S);
      c.fillStyle = '#fff';
      c.fill(new Path2D(Icons.PATHS[iconId]));
      const d = c.getImageData(0, 0, N, N).data;
      let x0 = N, y0 = N, x1 = -1, y1 = -1;
      for (let y = 0; y < N; y++) {
        for (let x = 0; x < N; x++) {
          if (d[(y * N + x) * 4 + 3] > 12) {
            if (x < x0) x0 = x;
            if (x > x1) x1 = x;
            if (y < y0) y0 = y;
            if (y > y1) y1 = y;
          }
        }
      }
      if (x1 >= 0) box = { x: x0 * S, y: y0 * S, w: (x1 - x0 + 1) * S, h: (y1 - y0 + 1) * S };
    } catch (e) { /* Path2D / getImageData yoksa tam kutuya duseriz */ }
    BB[iconId] = box;
    return box;
  }

  const PATHS = {};
  function pathOf(iconId) {
    if (!PATHS[iconId]) PATHS[iconId] = new Path2D(Icons.PATHS[iconId]);
    return PATHS[iconId];
  }

  /* Bir siluet metal olarak doldurulur: dikey degrade + capraz parlama bandi
   * + ince kenar isigi. Kilitliyken renk yerine kursuni bir siluet kalir. */
  function metalShape(ctx, iconId, cx, cy, size, pal, dim, alpha) {
    const bb = bbox(iconId);
    const s = size / Math.max(bb.w, bb.h);

    ctx.save();
    if (alpha !== undefined) ctx.globalAlpha = alpha;
    ctx.translate(cx, cy);
    ctx.scale(s, s);
    ctx.translate(-(bb.x + bb.w / 2), -(bb.y + bb.h / 2));

    const p = pathOf(iconId);

    // ---- dolgu (maskenin icinde)
    ctx.save();
    ctx.clip(p);

    const g = ctx.createLinearGradient(0, bb.y, 0, bb.y + bb.h);
    if (dim) {
      // Kilitli kupa okunabilir kalmali: oyuncu NEYI kacirdigini gormezse
      // geri gelmek icin sebebi de olmaz.
      g.addColorStop(0, '#5c698f');
      g.addColorStop(0.45, '#3a4260');
      g.addColorStop(1, '#222839');
    } else {
      g.addColorStop(0, pal.a);
      g.addColorStop(0.26, pal.b);
      g.addColorStop(0.74, pal.c);
      g.addColorStop(1, pal.d);
    }
    ctx.fillStyle = g;
    ctx.fillRect(bb.x - 8, bb.y - 8, bb.w + 16, bb.h + 16);

    if (!dim) {
      const X = bb.x - 8, Y = bb.y - 8, W = bb.w + 16, Hh = bb.h + 16;

      /* ---- CEVRE YANSIMASI ----
       *
       * Cilali metali metal yapan sey kendi rengi degil, CEVREYI
       * yansitmasidir: ust yari gokyuzunu (acik), alt yari yeri (koyu)
       * gorur ve ikisi ufuk hizasinda keskin bir sekilde ayrilir.
       * Tek bir capraz parlama bunu veremiyordu - kupa boyali plastik
       * gibi duruyordu. */
      const ufuk = ctx.createLinearGradient(0, bb.y, 0, bb.y + bb.h);
      ufuk.addColorStop(0.00, 'rgba(255,255,255,.26)');   // gok
      ufuk.addColorStop(0.34, 'rgba(255,255,255,.10)');
      ufuk.addColorStop(0.46, 'rgba(255,255,255,.02)');
      ufuk.addColorStop(0.50, 'rgba(0,0,0,.20)');         // ufuk cizgisi
      ufuk.addColorStop(0.62, 'rgba(0,0,0,.10)');
      ufuk.addColorStop(0.86, 'rgba(255,255,255,.07)');   // yerden sekme
      ufuk.addColorStop(1.00, 'rgba(0,0,0,.22)');
      ctx.fillStyle = ufuk;
      ctx.fillRect(X, Y, W, Hh);

      /* ---- KAVIS (donel yuzey) ----
       *
       * Kupa bir torna isidir: yuvarlak bir govde. Goze dik bakan orta
       * serit en parlak, kenarlara dogru yuzey donup kacar ve kararir.
       * Butun gradyanlar dikey oldugu surece kupa duz bir levha gibi
       * duruyordu; "gercekci" ile "boyali siluet" arasindaki fark buydu.
       *
       * Parlak serit ortada degil, ana isigin geldigi yone kaymistir. */
      const kavis = ctx.createLinearGradient(bb.x, 0, bb.x + bb.w, 0);
      kavis.addColorStop(0.00, 'rgba(0,0,0,.34)');        // sol siluet kenari
      kavis.addColorStop(0.13, 'rgba(0,0,0,.10)');
      kavis.addColorStop(0.30, 'rgba(255,255,255,.17)');  // parlak serit
      kavis.addColorStop(0.42, 'rgba(255,255,255,.05)');
      kavis.addColorStop(0.58, 'rgba(0,0,0,.08)');
      kavis.addColorStop(0.80, 'rgba(0,0,0,.20)');
      kavis.addColorStop(1.00, 'rgba(0,0,0,.38)');        // sag siluet kenari
      ctx.fillStyle = kavis;
      ctx.fillRect(X, Y, W, Hh);

      /* ---- ANA ISIK ----
       * Sol ustten gelen tek kaynak. Dar ve parlak: genis ve sonuk bir
       * parlama metali degil, mat boyayi anlatir. */
      const key = ctx.createLinearGradient(bb.x, bb.y + bb.h, bb.x + bb.w, bb.y);
      key.addColorStop(0.00, 'rgba(255,255,255,0)');
      key.addColorStop(0.485, 'rgba(255,255,255,0)');
      key.addColorStop(0.525, 'rgba(255,255,255,.40)');
      key.addColorStop(0.556, 'rgba(255,255,255,.10)');
      key.addColorStop(0.60, 'rgba(255,255,255,0)');
      ctx.fillStyle = key;
      ctx.fillRect(X, Y, W, Hh);

      /* ---- KESKIN YANSIMA ----
       *
       * Cilali metalin ayirt edici ozelligi, cevresindeki isigi KESKIN
       * kenarli bir aks olarak gostermesidir. Yumusak gecisli parlamalar
       * plastik anlatir; burada gecis bilerek sert tutuldu. Serit kavisin
       * parlak bolgesine oturur, yoksa isik iki yerden geliyormus gibi
       * olur. */
      const aks = ctx.createLinearGradient(bb.x + bb.w * 0.22, 0, bb.x + bb.w * 0.40, 0);
      aks.addColorStop(0.00, 'rgba(255,255,255,0)');
      aks.addColorStop(0.46, 'rgba(255,255,255,0)');
      aks.addColorStop(0.50, 'rgba(255,255,255,.30)');
      aks.addColorStop(0.62, 'rgba(255,255,255,.30)');
      aks.addColorStop(0.66, 'rgba(255,255,255,0)');
      // Aks yalnizca govdenin orta yuksekliginde cizilir: ustte agiz,
      // altta kaide var, oralarda yuzey baska yone bakiyor.
      ctx.fillStyle = aks;
      ctx.fillRect(X, bb.y + bb.h * 0.18, W, bb.h * 0.58);

      /* ---- KENAR ISIGI (rim light) ----
       * Ana isigin KARSI tarafindan gelen sogukca ikinci kaynak. Nesneyi
       * arka plandan ayiran sey budur; olmadan silik duruyordu. */
      const rim = ctx.createLinearGradient(bb.x + bb.w, bb.y + bb.h * .2, bb.x + bb.w * .45, bb.y + bb.h);
      rim.addColorStop(0.00, 'rgba(190,220,255,.30)');
      rim.addColorStop(0.30, 'rgba(190,220,255,.08)');
      rim.addColorStop(0.65, 'rgba(190,220,255,0)');
      ctx.fillStyle = rim;
      ctx.fillRect(X, Y, W, Hh);

      /* ---- SICAK NOKTA ----
       * Ana isigin en parlak oldugu kucuk, yumusak leke. Gozun "parliyor"
       * dedigi yer tam olarak burasi. */
      /* Parlama METALIN RENGINI tasir: altin bembeyaz parlamaz, isigi
       * kendi tonuna boyar. Merkez beyaza yakin kalir (en parlak yer her
       * metalde beyaza doymustur), cevresi palete doner. */
      const hx = bb.x + bb.w * 0.33, hy = bb.y + bb.h * 0.22;
      const hot = ctx.createRadialGradient(hx, hy, 0, hx, hy, Math.max(bb.w, bb.h) * 0.30);
      hot.addColorStop(0, 'rgba(255,255,255,.46)');
      hot.addColorStop(0.22, hexA(pal.a, 0.34));
      hot.addColorStop(0.55, hexA(pal.a, 0.08));
      hot.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = hot;
      ctx.fillRect(X, Y, W, Hh);

      /* ---- DOKU ----
       * Dokme metalde ince dikey firca izleri olur. Cok sonuk, ama duz
       * gradyanin "dijital" duzlugunu kiran sey bu. */
      const cizgi = Math.max(2, bb.w / 46);
      ctx.save();
      ctx.globalAlpha = 0.032;
      ctx.fillStyle = '#ffffff';
      for (let i = 0; i < bb.w; i += cizgi * 2) ctx.fillRect(bb.x + i, bb.y, cizgi * 0.6, bb.h);
      ctx.restore();

      // tabana oturan koyu golge, kupanin havada durmasini engeller
      const sh = ctx.createLinearGradient(0, bb.y + bb.h * 0.70, 0, bb.y + bb.h);
      sh.addColorStop(0, 'rgba(0,0,0,0)');
      sh.addColorStop(1, 'rgba(0,0,0,.45)');
      ctx.fillStyle = sh;
      ctx.fillRect(X, Y, W, Hh);
    }
    ctx.restore();

    /* ---- KENAR ----
     *
     * Tek renk bir kontur nesneyi yassi birakir. Gercek bir kenarin
     * isiga bakan yuzu aydinlik, ters yuzu karanliktir; kupaya kalinlik
     * duygusunu veren sey bu fark. Capraz bir gradyanla tek cizgide
     * ikisi birden verilir. */
    ctx.lineJoin = 'round';
    ctx.lineWidth = Icons.BOX * 0.013;
    if (dim) {
      ctx.strokeStyle = 'rgba(160,175,215,.30)';
      ctx.globalAlpha = (alpha === undefined ? 1 : alpha);
    } else {
      const kn = ctx.createLinearGradient(bb.x, bb.y, bb.x + bb.w, bb.y + bb.h);
      kn.addColorStop(0.00, hexA(pal.a, 0.95));   // sol ust: isiga bakan yuz
      kn.addColorStop(0.42, hexA(pal.b, 0.60));
      kn.addColorStop(0.72, 'rgba(0,0,0,.42)');   // sag alt: ters yuz
      kn.addColorStop(1.00, 'rgba(0,0,0,.55)');
      ctx.strokeStyle = kn;
      ctx.globalAlpha = (alpha === undefined ? 1 : alpha) * 0.85;
    }
    ctx.stroke(p);

    ctx.restore();
  }

  /* Kupayi (x, y, w, h) kutusuna cizer.
   *
   * opts:
   *   locked : kazanilmamis -> kursuni siluet
   *   count  : 2+ ise arkada ustuste binmis kopyalar belirir
   *   glow   : arkasina isik halesi (kazanma ani ve odul karti)
   */
  function draw(ctx, cup, x, y, w, h, opts) {
    const o = opts || {};
    const pal = cup.pal || METALS.altin;
    const dim = !!o.locked;
    const cx = x + w / 2, cy = y + h / 2;
    const size = Math.min(w, h) * 0.86;

    if (o.glow && !dim) {
      const r = Math.min(w, h) * 0.62;
      const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
      g.addColorStop(0, hexA(pal.b, 0.55));
      g.addColorStop(0.55, hexA(pal.b, 0.16));
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.save();
      ctx.fillStyle = g;
      ctx.fillRect(x, y, w, h);
      ctx.restore();
    }

    // Ayni kupadan birden fazla varsa arkada ustuste binmis kopyalar durur;
    // en fazla ikisi cizilir, gerisini "xN" etiketi anlatir.
    const extra = Math.min(2, Math.max(0, (o.count || 1) - 1));
    for (let i = extra; i >= 1; i--) {
      metalShape(ctx, cup.icon, cx + i * size * 0.13, cy - i * size * 0.085,
                 size * (1 - i * 0.06), pal, dim, 0.34 - (i - 1) * 0.12);
    }

    /* Yere dusen golge: kupanin bir YERDE durdugunu soyler. Olmadan
     * nesne bosta asili duruyordu. Isik sol ustten geldigi icin golge
     * saga ve asagi kayar. */
    if (!dim) {
      const gx = cx + size * 0.04, gy = cy + size * 0.44;
      ctx.save();
      const yg = ctx.createRadialGradient(gx, gy, 0, gx, gy, size * 0.40);
      yg.addColorStop(0, 'rgba(0,0,0,.42)');
      yg.addColorStop(0.55, 'rgba(0,0,0,.16)');
      yg.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = yg;
      ctx.beginPath();
      ctx.ellipse(gx, gy, size * 0.40, size * 0.085, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    metalShape(ctx, cup.icon, cx, cy, size, pal, dim);

    if (dim) {
      // kilitli kupanin uzerinde kucuk bir asma kilit
      const s = Math.min(w, h);
      ctx.save();
      ctx.globalAlpha = 0.75;
      ctx.strokeStyle = 'rgba(200,214,246,.55)';
      ctx.lineWidth = Math.max(1.5, s * 0.022);
      ctx.beginPath();
      ctx.arc(cx, cy + s * 0.04, s * 0.072, Math.PI, 0);
      ctx.stroke();
      ctx.fillStyle = 'rgba(200,214,246,.55)';
      roundRect(ctx, cx - s * 0.105, cy + s * 0.04, s * 0.21, s * 0.155, s * 0.035);
      ctx.fill();
      ctx.restore();
    }
  }

  /* Derece madalyasi. tier 0..7, ustu EFSANE'de kalir. */
  function drawMedal(ctx, tier, x, y, w, h, opts) {
    const o = opts || {};
    const m = MEDALS[Math.max(0, Math.min(MEDALS.length - 1, tier | 0))];
    const cx = x + w / 2, cy = y + h / 2;
    if (o.glow) {
      const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, Math.min(w, h) * 0.6);
      g.addColorStop(0, hexA(m.pal.b, 0.45));
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.save(); ctx.fillStyle = g; ctx.fillRect(x, y, w, h); ctx.restore();
    }
    metalShape(ctx, m.icon, cx, cy, Math.min(w, h) * 0.88, m.pal, !!o.locked);
  }

  function roundRect(ctx, x, y, w, h, r) {
    const rr = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rr, y);
    ctx.arcTo(x + w, y, x + w, y + h, rr);
    ctx.arcTo(x + w, y + h, x, y + h, rr);
    ctx.arcTo(x, y + h, x, y, rr);
    ctx.arcTo(x, y, x + w, y, rr);
    ctx.closePath();
  }

  function hexA(hex, a) {
    const n = parseInt(hex.slice(1), 16);
    return 'rgba(' + ((n >> 16) & 255) + ',' + ((n >> 8) & 255) + ',' + (n & 255) + ',' + a + ')';
  }

  /* Kupayi bir kez cizip data URL olarak saklar. Koleksiyon izgarasi 30 kupayi
   * <img> olarak dizer; 30 canvas'i her karede yeniden cizmenin anlami yok. */
  const cache = {};
  function sprite(cup, size, opts) {
    const o = opts || {};
    const key = cup.id + ':' + size + ':' + (o.locked ? 'k' : 'a') + ':' + (o.count || 1);
    if (cache[key]) return cache[key];
    const dpr = Math.min(2, (typeof devicePixelRatio === 'number' ? devicePixelRatio : 1) || 1);
    const cv = document.createElement('canvas');
    cv.width = Math.round(size * dpr);
    cv.height = Math.round(size * dpr);
    const ctx = cv.getContext('2d');
    ctx.scale(dpr, dpr);
    draw(ctx, cup, 0, 0, size, size, o);
    return (cache[key] = cv.toDataURL());
  }

  const medalCache = {};
  function medalSprite(tier, size, opts) {
    const o = opts || {};
    const key = tier + ':' + size + ':' + (o.locked ? 'k' : 'a');
    if (medalCache[key]) return medalCache[key];
    const dpr = Math.min(2, (typeof devicePixelRatio === 'number' ? devicePixelRatio : 1) || 1);
    const cv = document.createElement('canvas');
    cv.width = Math.round(size * dpr);
    cv.height = Math.round(size * dpr);
    const ctx = cv.getContext('2d');
    ctx.scale(dpr, dpr);
    drawMedal(ctx, tier, 0, 0, size, size, o);
    return (medalCache[key] = cv.toDataURL());
  }

  return {
    CUPS, MEDALS, METALS, byId,
    forDay, forDate, dayKey,
    draw, drawMedal, sprite, medalSprite,
    TOTAL: CUPS.length,
    /* CC BY 3.0 - atif oyun icinde de gorunur (KOLEKSIYON ekrani) */
    CREDIT: 'Kupa ve madalya ikonlari: Lorc ve Delapouite (game-icons.net), CC BY 3.0'
  };
});
