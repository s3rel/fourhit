/* FourHit - tabla sekilleri
 *
 * Bir tabla = rows x cols izgara + maske.
 *   maske[r*cols + c] === 1  -> oynanabilir delik
 *   maske[r*cols + c] === 0  -> tabla orada YOK (silueti disinda kalan bosluk)
 * r = 0 EN ALT siradir.
 *
 * ONEMLI: tum sekiller SILUET sekilleridir. Yani her sutunda oynanabilir
 * hucreler kesintisiz tek bir blok olusturur; tablanin ortasinda "doldurulamaz
 * delik" bulunmaz. Cizici de bu bloklarin disini hic cizmez, boylece tabla
 * sadece farkli bir bicime sahip olur.
 *
 * Her sekil, hedef birlestirme uzunluguna (4 ya da 6) gore ayri ayri dogrulanir.
 */
(function (root, factory) {
  const m = factory();
  if (typeof module === 'object' && module.exports) module.exports = m;
  else root.Boards = m;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  /* ---------------- ekrana cikan adlar ----------------
   *
   * Tabla ve kazanma sekli adlari oyuncuya ROZET olarak gorunur, bu yuzden
   * oyunun diliyle yazilmalari gerekir. Ad artik sozlukten gelir.
   *
   * boards.js hem tarayicida hem Node'da (sunucu, isci, testler) yuklenir.
   * Node tarafinda i18n YOKTUR; orada cevirici bulunamaz ve YEDEK ad doner.
   * Yedekler eski sabit adlarin ta kendisidir, boylece sunucu mesajlari ve
   * testler bozulmaz. id alanlarina DOKUNULMAZ: kayitli ayarlar, ag
   * mesajlari ve testler id'lere baglidir. */
  const KOK = (typeof self !== 'undefined') ? self
            : (typeof globalThis !== 'undefined') ? globalThis : {};

  function cevir(anahtar, yedek) {
    const T = KOK.T;
    // Anahtari olmayan ad (taninmayan tabla) ve sozluksuz kosu (Node).
    if (!anahtar || typeof T !== 'function') return yedek;
    const m = T(anahtar);
    // T() eksik anahtarda anahtarin kendisini dondurur; o da ekrana cikmasin.
    return (m && m !== anahtar) ? m : yedek;
  }

  /* Nesneye, her okunusunda o anki dilde ad veren bir 'name' alani takar.
   * Dil oyun acikken degisebilir; sabit bir dize takilsaydi rozet eski
   * dilde kalirdi. */
  function adli(nesne, anahtar, yedek) {
    Object.defineProperty(nesne, 'name', {
      enumerable: true, configurable: true,
      get() { return cevir(anahtar, yedek); }
    });
    return nesne;
  }

  const DIRS = [
    { dc: 1, dr: 0, kind: 'h' },   // yatay
    { dc: 0, dr: 1, kind: 'v' },   // dikey
    { dc: 1, dr: 1, kind: 'd' },   // capraz /
    { dc: 1, dr: -1, kind: 'a' }   // capraz \
  ];

  /* ---------------- kazanma kaliplari ----------------
   *
   * 4'lu modda yalnizca DUZ dizilim kazandirir (yatay / dikey / iki capraz).
   * 6'li modda duz dizilime ek olarak BLOK, L ve T sekilleri de kazandirir;
   * aksi halde 6 tasi yan yana dizmek neredeyse imkansiz olur ve turlar surekli
   * kilitlenir. Her kalip tam olarak N hucredir.
   */

  function normalize(cells) {
    let minr = Infinity, minc = Infinity;
    for (const [r, c] of cells) { if (r < minr) minr = r; if (c < minc) minc = c; }
    return cells.map(([r, c]) => [r - minr, c - minc])
                .sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  }
  function keyOf(cells) { return normalize(cells).map(p => p.join(',')).join(' '); }
  function rotate(cells) { return cells.map(([r, c]) => [c, -r]); }   // 90 derece
  function mirror(cells) { return cells.map(([r, c]) => [r, -c]); }

  /* Bir seklin tum donmus ve aynalanmis halleri (tekrarlar ayiklanir). */
  function orientations(cells) {
    const seen = new Map();
    let cur = cells;
    for (let i = 0; i < 4; i++) {
      for (const v of [cur, mirror(cur)]) {
        const k = keyOf(v);
        if (!seen.has(k)) seen.set(k, normalize(v));
      }
      cur = rotate(cur);
    }
    return Array.from(seen.values());
  }

  function linearPatterns(n) {
    const out = [];
    for (const d of DIRS) {
      const cells = [];
      for (let k = 0; k < n; k++) cells.push([d.dr * k, d.dc * k]);
      out.push({ kind: d.kind, cells: normalize(cells) });
    }
    return out;
  }

  /* 6'li moda ozel sekiller. Hepsi 6 hucredir.
   *   BLOK : 2x3 dikdortgen (donunce 3x2)
   *   L    : 4'lu kol + ucunda 2'li ayak
   *   T    : 3'lu cubuk + ortasindan 3'lu sap
   * Not: klasik "arti" sekli 5 hucredir, 6'ya oturmadigi icin kullanilmaz. */
  const SHAPE6 = [
    { kind: 'block', base: [[0, 0], [0, 1], [0, 2], [1, 0], [1, 1], [1, 2]] },
    { kind: 'L',     base: [[0, 0], [1, 0], [2, 0], [3, 0], [0, 1], [0, 2]] },
    { kind: 'T',     base: [[0, 0], [0, 1], [0, 2], [1, 1], [2, 1], [3, 1]] }
  ];

  const patternCache = new Map();

  function patternsFor(n) {
    const N = n || 4;
    if (patternCache.has(N)) return patternCache.get(N);
    const out = linearPatterns(N);
    if (N === 6) {
      for (const s of SHAPE6) {
        for (const cells of orientations(s.base)) out.push({ kind: s.kind, cells });
      }
    }
    patternCache.set(N, out);
    return out;
  }

  /* Oyuncuya gosterilecek ornek kaliplar (demo animasyonu icin).
   * Her kalip icin tek bir temsilci yon dondurulur. */
  function showcase(n) {
    const N = n || 4;
    const lin = linearPatterns(N);
    const items = [
      adli({ kind: 'h', cells: lin[0].cells }, 'kazan.yatay', 'YATAY'),
      adli({ kind: 'v', cells: lin[1].cells }, 'kazan.dikey', 'DIKEY'),
      adli({ kind: 'd', cells: lin[2].cells }, 'kazan.caprazSag', 'CAPRAZ /'),
      adli({ kind: 'a', cells: lin[3].cells }, 'kazan.caprazSol', 'CAPRAZ \\')
    ];
    if (N === 6) {
      items.push(adli({ kind: 'block', cells: normalize(SHAPE6[0].base) }, 'kazan.blok23', 'BLOK 2x3'));
      items.push(adli({ kind: 'block', cells: orientations(SHAPE6[0].base)[1] }, 'kazan.blok32', 'BLOK 3x2'));
      items.push(adli({ kind: 'L', cells: normalize(SHAPE6[1].base) }, 'kazan.lSekli', 'L SEKLI'));
      items.push(adli({ kind: 'L', cells: orientations(SHAPE6[1].base)[3] }, 'kazan.lDonmus', 'L (DONMUS)'));
      items.push(adli({ kind: 'T', cells: normalize(SHAPE6[2].base) }, 'kazan.tSekli', 'T SEKLI'));
      items.push(adli({ kind: 'T', cells: orientations(SHAPE6[2].base)[2] }, 'kazan.tDonmus', 'T (DONMUS)'));
    }
    return items;
  }

  function blank(rows, cols, fill) {
    const m = new Uint8Array(rows * cols);
    if (fill) m.fill(1);
    return m;
  }

  /* Sutun yuksekliklerinden maske uretir: h[c] kadar alt hucre oynanabilir. */
  function fromHeights(rows, cols, heights) {
    const mask = blank(rows, cols, false);
    for (let c = 0; c < cols; c++) {
      const h = Math.max(0, Math.min(rows, heights[c] | 0));
      for (let r = 0; r < h; r++) mask[r * cols + c] = 1;
    }
    return mask;
  }

  /* Sutunun altindan k hucre keser (taban yukselir), siluet bozulmaz. */
  function raiseFloor(mask, rows, cols, c, k) {
    for (let r = 0; r < k && r < rows; r++) mask[r * cols + c] = 0;
    return mask;
  }

  /* Her sutunda oynanabilir hucrelerin kesintisiz tek blok olup olmadigini
   * dogrular. Siluet kuralinin bekcisi budur. */
  function isSilhouette(rows, cols, mask) {
    for (let c = 0; c < cols; c++) {
      let seen = false, ended = false;
      for (let r = 0; r < rows; r++) {
        const on = !!mask[r * cols + c];
        if (on) { if (ended) return false; seen = true; }
        else if (seen) ended = true;
      }
    }
    return true;
  }

  /* Tabladaki tum kazanma pencerelerini dondurur (tabla disina tasanlar ve
   * icinde duvar bulunanlar elenir, ayni hucre kumesi iki kez sayilmaz). */
  function windows(rows, cols, mask, n) {
    const N = n || 4;
    const pats = patternsFor(N);
    const out = [];
    const seen = new Set();
    for (const p of pats) {
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const cells = [];
          let ok = true;
          for (let k = 0; k < p.cells.length; k++) {
            const rr = r + p.cells[k][0], cc = c + p.cells[k][1];
            if (rr < 0 || rr >= rows || cc < 0 || cc >= cols || !mask[rr * cols + cc]) { ok = false; break; }
            cells.push(rr * cols + cc);
          }
          if (!ok) continue;
          const key = cells.slice().sort((a, b) => a - b).join(',');
          if (seen.has(key)) continue;
          seen.add(key);
          out.push({ cells, kind: p.kind });
        }
      }
    }
    return out;
  }

  /* Sekli dogrular. Kazanilamayacak / kilitlenmeye acik sekiller elenir. */
  function validate(rows, cols, mask, n) {
    const N = n || 4;
    let playable = 0;
    for (let i = 0; i < mask.length; i++) if (mask[i]) playable++;

    if (!isSilhouette(rows, cols, mask)) return { ok: false, reason: 'siluet degil' };

    for (let c = 0; c < cols; c++) {
      let any = false;
      for (let r = 0; r < rows; r++) if (mask[r * cols + c]) { any = true; break; }
      if (!any) return { ok: false, reason: 'bos sutun: ' + c };
    }

    if (playable < N * 6) return { ok: false, reason: 'cok az hucre: ' + playable };

    const wins = windows(rows, cols, mask, N);
    if (wins.length < 20) return { ok: false, reason: 'yetersiz pencere: ' + wins.length };

    // dort kazanma bicimi de mumkun olmali: yatay, dikey ve iki capraz
    const kinds = new Set(wins.map(w => w.kind));
    for (const k of ['h', 'v', 'd', 'a']) {
      if (!kinds.has(k)) return { ok: false, reason: 'eksik yon: ' + k };
    }

    // Pencere yogunlugu = kazanma firsati bollugu. Dusuk yogunluk, sik beraberlik
    // demektir; esikler rastgele oyun simulasyonlariyla belirlendi.
    // Pencere yogunlugu = kazanma firsati bollugu; dusuk yogunluk sik kilitlenme
    // demektir. 6'li dizilimde ayni tabladan cok daha az pencere cikar, bu yuzden
    // esik moda gore ayarlanir (ikisi de rastgele oyun simulasyonuyla secildi).
    const density = wins.length / playable;
    const minDensity = N >= 6 ? 1.5 : 1.05;
    if (density < minDensity) return { ok: false, reason: 'dusuk yogunluk: ' + density.toFixed(2) };

    return { ok: true, playable, windows: wins.length, density };
  }

  /* ---------------- sekil havuzu (hepsi siluet) ---------------- */

  const SHAPES = [
    {
      id: 'klasik', adAnahtar: 'arena.klasik', adYedek: 'KLASIK',
      build: (rows, cols, N) => fromHeights(rows, cols, Array.from({ length: cols }, () => rows))
    },
    {
      id: 'piramit', adAnahtar: 'arena.piramit', adYedek: 'PIRAMIT',
      build: (rows, cols, N) => {
        const mid = (cols - 1) / 2;
        return fromHeights(rows, cols, Array.from({ length: cols },
          (_, c) => Math.max(N, rows - Math.abs(c - mid))));
      }
    },
    {
      id: 'vadi', adAnahtar: 'arena.vadi', adYedek: 'VADI',
      build: (rows, cols, N) => {
        const mid = (cols - 1) / 2;
        return fromHeights(rows, cols, Array.from({ length: cols },
          (_, c) => Math.max(N, rows - (mid - Math.abs(c - mid)))));
      }
    },
    {
      id: 'merdiven', adAnahtar: 'arena.merdiven', adYedek: 'MERDIVEN',
      build: (rows, cols, N) => fromHeights(rows, cols, Array.from({ length: cols },
        (_, c) => Math.max(N, Math.round(N + (rows - N) * (c / (cols - 1))))))
    },
    {
      id: 'kule', adAnahtar: 'arena.kule', adYedek: 'KULELER',
      build: (rows, cols, N) => fromHeights(rows, cols, Array.from({ length: cols },
        (_, c) => Math.max(N, c % 2 === 0 ? rows : rows - 2)))
    },
    {
      id: 'kalkan', adAnahtar: 'arena.kalkan', adYedek: 'KALKAN',
      build: (rows, cols, N) => {
        const mid = (cols - 1) / 2;
        return fromHeights(rows, cols, Array.from({ length: cols },
          (_, c) => Math.max(N, rows - Math.max(0, Math.abs(c - mid) - 1))));
      }
    },
    {
      id: 'elmas', adAnahtar: 'arena.elmas', adYedek: 'ELMAS',
      build: (rows, cols, N) => {
        // ust kose kirpilir, taban kenarlarda yukselir -> baklava silueti
        const mid = (cols - 1) / 2;
        const mask = blank(rows, cols, true);
        for (let c = 0; c < cols; c++) {
          const d = Math.abs(c - mid);
          const bite = Math.max(0, Math.round(d - (cols >= 9 ? 2 : 1)));
          for (let k = 0; k < bite; k++) mask[(rows - 1 - k) * cols + c] = 0;
          raiseFloor(mask, rows, cols, c, Math.min(bite, Math.max(0, rows - N - bite)));
        }
        return mask;
      }
    },
    {
      id: 'kadeh', adAnahtar: 'arena.kadeh', adYedek: 'KADEH',
      build: (rows, cols, N) => {
        // taban merkeze dogru alcalir, ust duz kalir
        const mid = (cols - 1) / 2;
        const mask = blank(rows, cols, true);
        for (let c = 0; c < cols; c++) {
          const d = Math.abs(c - mid);
          const lift = Math.min(Math.round(d), Math.max(0, rows - N));
          raiseFloor(mask, rows, cols, c, lift);
        }
        return mask;
      }
    },
    {
      id: 'yelken', adAnahtar: 'arena.yelken', adYedek: 'YELKEN',
      build: (rows, cols, N) => {
        // sol yari yukselen rampa, sag yari duz
        const half = Math.floor(cols / 2);
        return fromHeights(rows, cols, Array.from({ length: cols }, (_, c) =>
          c <= half ? Math.max(N, Math.round(N + (rows - N) * (c / half))) : rows));
      }
    },
    {
      id: 'dalga', adAnahtar: 'arena.dalga', adYedek: 'DALGA',
      build: (rows, cols, N) => {
        const amp = Math.max(1, Math.min(2, rows - N));
        return fromHeights(rows, cols, Array.from({ length: cols }, (_, c) =>
          Math.max(N, rows - Math.round(amp * (1 - Math.cos(c * Math.PI / 1.5)) / 2))));
      }
    }
  ];

  /* Havuzdaki her seklin 'name' alani sozluge baglanir. Disaridan
   * Boards.SHAPES okuyan kod (vitrin, testler) da cevrilmis ad gorur. */
  for (const s of SHAPES) adli(s, s.adAnahtar, s.adYedek);

  /* Verilen olcu ve birlestirme uzunlugu icin dogrulanmis sekilleri dondurur. */
  function shapesFor(rows, cols, n) {
    const N = n || 4;
    const out = [];
    for (const s of SHAPES) {
      let mask;
      try { mask = s.build(rows, cols, N); } catch (e) { continue; }
      const v = validate(rows, cols, mask, N);
      if (v.ok) out.push(adli({ id: s.id, rows, cols, need: N, mask, stats: v },
                              s.adAnahtar, s.adYedek));
    }
    return out;
  }

  /* Rastgele (ama dogrulanmis) bir sekil secer. avoidId varsa onu atlamaya calisir. */
  function pick(rows, cols, rnd, avoidId, n) {
    const N = n || 4;
    const rng = rnd || Math.random;
    let pool = shapesFor(rows, cols, N);
    if (!pool.length) {
      const mask = blank(rows, cols, true);
      return adli({ id: 'klasik', rows, cols, need: N, mask, stats: validate(rows, cols, mask, N) },
                  'arena.klasik', 'KLASIK');
    }
    const filtered = pool.filter(s => s.id !== avoidId);
    if (filtered.length) pool = filtered;
    return pool[Math.floor(rng() * pool.length) % pool.length];
  }

  /* Acik bir havuz ogesinden ({ shape, cols, rows }) dogrulanmis tabla
   * uretir (bkz. CONFIG.SAFE_POOL). Siluet o olcude ve o dizilim uzunlugunda
   * dogrulanamazsa duz dikdortgen tablaya dusulur: havuzun amaci kilitlenmeyi
   * onlemektir, duz tabla da o olcunun en bol pencereli halidir. */
  function fromEntry(e, n) {
    const N = n || 4;
    const found = shapesFor(e.rows, e.cols, N).find(s => s.id === e.shape);
    if (found) return found;
    const mask = blank(e.rows, e.cols, true);
    return adli({ id: 'klasik', rows: e.rows, cols: e.cols, need: N, mask,
                  stats: validate(e.rows, e.cols, mask, N) },
                'arena.klasik', 'KLASIK');
  }

  /* Ag uzerinde tasimak icin kompakt kodlama. */
  function encode(spec) {
    let bits = '';
    for (let i = 0; i < spec.mask.length; i++) bits += spec.mask[i] ? '1' : '0';
    return spec.rows + 'x' + spec.cols + ':' + spec.id + ':' + (spec.need || 4) + ':' + bits;
  }

  function decode(str) {
    const parts = str.split(':');
    const [dim, id, needStr, bits] = parts;
    const [rows, cols] = dim.split('x').map(Number);
    const need = Number(needStr) || 4;
    const mask = new Uint8Array(rows * cols);
    for (let i = 0; i < mask.length; i++) mask[i] = bits[i] === '1' ? 1 : 0;
    const shape = SHAPES.find(s => s.id === id);
    /* Taninmayan id (surum farki: sunucu bizde olmayan bir tabla gonderdi)
     * olursa cevrilecek bir karsilik YOKTUR; ad olarak id'nin buyuk harfi
     * kullanilir. 'bilinmiyor' bunu cagirana soyler, boylece cagiran daha
     * iyi bir ad biliyorsa (orn. mesajin icindeki boardName) onu secebilir. */
    return adli({ id, rows, cols, need, mask, bilinmiyor: !shape,
                  stats: validate(rows, cols, mask, need) },
                shape ? shape.adAnahtar : '', shape ? shape.adYedek : id.toUpperCase());
  }

  /* Cizici icin: her sutunun oynanabilir alt ve ust satiri (siluet sinirlari). */
  function columnSpans(spec) {
    const { rows, cols, mask } = spec;
    const spans = [];
    for (let c = 0; c < cols; c++) {
      let lo = -1, hi = -1;
      for (let r = 0; r < rows; r++) {
        if (mask[r * cols + c]) { if (lo < 0) lo = r; hi = r; }
      }
      spans.push({ lo, hi });
    }
    return spans;
  }

  return {
    SHAPES, shapesFor, pick, fromEntry, validate, windows, encode, decode,
    fromHeights, raiseFloor, isSilhouette, columnSpans, DIRS,
    patternsFor, showcase, orientations, normalize
  };
});
