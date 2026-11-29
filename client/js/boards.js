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
      { kind: 'h', name: 'YATAY', cells: lin[0].cells },
      { kind: 'v', name: 'DIKEY', cells: lin[1].cells },
      { kind: 'd', name: 'CAPRAZ /', cells: lin[2].cells },
      { kind: 'a', name: 'CAPRAZ \\', cells: lin[3].cells }
    ];
    if (N === 6) {
      items.push({ kind: 'block', name: 'BLOK 2x3', cells: normalize(SHAPE6[0].base) });
      items.push({ kind: 'block', name: 'BLOK 3x2', cells: orientations(SHAPE6[0].base)[1] });
      items.push({ kind: 'L', name: 'L SEKLI', cells: normalize(SHAPE6[1].base) });
      items.push({ kind: 'L', name: 'L (DONMUS)', cells: orientations(SHAPE6[1].base)[3] });
      items.push({ kind: 'T', name: 'T SEKLI', cells: normalize(SHAPE6[2].base) });
      items.push({ kind: 'T', name: 'T (DONMUS)', cells: orientations(SHAPE6[2].base)[2] });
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
      id: 'klasik', name: 'KLASIK',
      build: (rows, cols, N) => fromHeights(rows, cols, Array.from({ length: cols }, () => rows))
    },
    {
      id: 'piramit', name: 'PIRAMIT',
      build: (rows, cols, N) => {
        const mid = (cols - 1) / 2;
        return fromHeights(rows, cols, Array.from({ length: cols },
          (_, c) => Math.max(N, rows - Math.abs(c - mid))));
      }
    },
    {
      id: 'vadi', name: 'VADI',
      build: (rows, cols, N) => {
        const mid = (cols - 1) / 2;
        return fromHeights(rows, cols, Array.from({ length: cols },
          (_, c) => Math.max(N, rows - (mid - Math.abs(c - mid)))));
      }
    },
    {
      id: 'merdiven', name: 'MERDIVEN',
      build: (rows, cols, N) => fromHeights(rows, cols, Array.from({ length: cols },
        (_, c) => Math.max(N, Math.round(N + (rows - N) * (c / (cols - 1))))))
    },
    {
      id: 'kule', name: 'KULELER',
      build: (rows, cols, N) => fromHeights(rows, cols, Array.from({ length: cols },
        (_, c) => Math.max(N, c % 2 === 0 ? rows : rows - 2)))
    },
    {
      id: 'kalkan', name: 'KALKAN',
      build: (rows, cols, N) => {
        const mid = (cols - 1) / 2;
        return fromHeights(rows, cols, Array.from({ length: cols },
          (_, c) => Math.max(N, rows - Math.max(0, Math.abs(c - mid) - 1))));
      }
    },
    {
      id: 'elmas', name: 'ELMAS',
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
      id: 'kadeh', name: 'KADEH',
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
      id: 'yelken', name: 'YELKEN',
      build: (rows, cols, N) => {
        // sol yari yukselen rampa, sag yari duz
        const half = Math.floor(cols / 2);
        return fromHeights(rows, cols, Array.from({ length: cols }, (_, c) =>
          c <= half ? Math.max(N, Math.round(N + (rows - N) * (c / half))) : rows));
      }
    },
    {
      id: 'dalga', name: 'DALGA',
      build: (rows, cols, N) => {
        const amp = Math.max(1, Math.min(2, rows - N));
        return fromHeights(rows, cols, Array.from({ length: cols }, (_, c) =>
          Math.max(N, rows - Math.round(amp * (1 - Math.cos(c * Math.PI / 1.5)) / 2))));
      }
    }
  ];

  /* Verilen olcu ve birlestirme uzunlugu icin dogrulanmis sekilleri dondurur. */
  function shapesFor(rows, cols, n) {
    const N = n || 4;
    const out = [];
    for (const s of SHAPES) {
      let mask;
      try { mask = s.build(rows, cols, N); } catch (e) { continue; }
      const v = validate(rows, cols, mask, N);
      if (v.ok) out.push({ id: s.id, name: s.name, rows, cols, need: N, mask, stats: v });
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
      return { id: 'klasik', name: 'KLASIK', rows, cols, need: N, mask, stats: validate(rows, cols, mask, N) };
    }
    const filtered = pool.filter(s => s.id !== avoidId);
    if (filtered.length) pool = filtered;
    return pool[Math.floor(rng() * pool.length) % pool.length];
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
    return {
      id, name: shape ? shape.name : id.toUpperCase(),
      rows, cols, need, mask, stats: validate(rows, cols, mask, need)
    };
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
    SHAPES, shapesFor, pick, validate, windows, encode, decode,
    fromHeights, raiseFloor, isSilhouette, columnSpans, DIRS,
    patternsFor, showcase, orientations, normalize
  };
});
