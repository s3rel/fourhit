/* FourHit - oyun yapilandirmasi
 *
 * Tum tablalarda SUTUN SAYISI TEKTIR (5 / 7 / 9) -> her tablanin gercek bir
 * merkez sutunu vardir, bu yuzden "CPU basliyorsa" kurgusu her zaman tutarlidir.
 *
 * Tablalar duz dikdortgen degildir: her tur, o sutun sayisina ait SILUET
 * havuzundan dogrulanmis bir sekil secilir. Tablanin ortasinda doldurulamayan
 * delik bulunmaz; sekil yalnizca tablanin disa vuran bicimini degistirir.
 */
(function (root, factory) {
  const m = factory();
  if (typeof module === 'object' && module.exports) module.exports = m;
  else root.CONFIG = m;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  /* Birlestirme uzunluguna gore tur duzeni.
   * Olculer, 10 seklin hepsinin dogrulamayi gectigi ve beraberligin en dusuk
   * oldugu degerlerdir (rastgele oyun simulasyonlariyla secildi). */
  const MODES = {
    4: {
      connect: 4,
      label: '4\'LU',
      rounds: [
        { rows: 8, cols: 5, label: 'TUR 1' },   // dar ve derin
        { rows: 7, cols: 7, label: 'TUR 2' },   // klasik
        { rows: 7, cols: 9, label: 'TUR 3' }    // genis
      ]
    },
    6: {
      connect: 6,
      label: '6\'LI',
      // 6'li dizilim cok daha zordur: tabla turdan ture buyur.
      // En kucuk 7x7, en buyuk 11x11; hepsi tam ekrana oturur.
      rounds: [
        { rows: 7, cols: 7, label: 'TUR 1' },     // sikisik: cogu tur en uzun dizi ile biter
        { rows: 7, cols: 9, label: 'TUR 2' },     // orta
        { rows: 11, cols: 11, label: 'TUR 3' }    // genis: gercek 6'li dizilim rahat kurulur
      ]
    }
  };

  const LEVELS = {
    easy:   { id: 'easy',   label: 'KOLAY', depth: 2,  randomness: 0.25, timeMs: 150 },
    medium: { id: 'medium', label: 'ORTA',  depth: 8,  randomness: 0.05, timeMs: 400 },
    hard:   { id: 'hard',   label: 'ZOR',   depth: 60, randomness: 0,    timeMs: 950 }
  };

  /* Degistirilebilir ayarlar (menudeki AYARLAR ekrani). */
  const DEFAULTS = {
    connect: 4,          // 4 (varsayilan) veya 6
    color: 'altin',      // oyuncunun tas rengi (PIECE_COLORS id'si)
    // Kilitlenince (kimse hedef dizilimi yapamaz hale gelince) ne olsun:
    //   'replay'  -> tur yeni bir tabla ile bastan baslar, skor degismez
    //   'longest' -> en uzun diziyi kuran turu alir (beraberlik birakmaz)
    lock: 'replay',
    muted: false
  };

  const STORE = 'fourhit.settings';

  const PIECE_COLORS = [
    { id: 'altin',   name: 'ALTIN',   hue: 45,  main: '#ffc93c', light: '#fff0b0', dark: '#9a6a00' },
    { id: 'mercan',  name: 'MERCAN',  hue: 350, main: '#ff4d6d', light: '#ffc2cd', dark: '#8f0523' },
    { id: 'orkide',  name: 'ORKIDE',  hue: 300, main: '#e879f9', light: '#f8d1ff', dark: '#86198f' },
    { id: 'lavanta', name: 'LAVANTA', hue: 255, main: '#a78bfa', light: '#ddd3ff', dark: '#4c2889' },
    { id: 'okyanus', name: 'OKYANUS', hue: 190, main: '#22d3ee', light: '#b6f3ff', dark: '#0b6b7e' },
    { id: 'yosun',   name: 'YOSUN',   hue: 142, main: '#4ade80', light: '#c6f6d5', dark: '#14663a' }
  ];

  function load() {
    const s = Object.assign({}, DEFAULTS);
    try {
      const raw = localStorage.getItem(STORE);
      if (raw) Object.assign(s, JSON.parse(raw));
    } catch (e) { /* localStorage kapali olabilir */ }
    if (s.connect !== 6) s.connect = 4;
    if (s.lock !== 'longest') s.lock = 'replay';
    if (!PIECE_COLORS.some(c => c.id === s.color)) s.color = DEFAULTS.color;
    return s;
  }

  function save(s) {
    try { localStorage.setItem(STORE, JSON.stringify(s)); } catch (e) {}
    return s;
  }

  return {
    MODES,
    LEVELS,
    DEFAULTS,
    load, save,
    modeFor(connect) { return MODES[connect === 6 ? 6 : 4]; },
    ROUNDS_TO_WIN: 2,         // 3 turun 2'sini alan maci kazanir
    TURN_SECONDS: 10,         // hamle basina sure
    DROP_MS: 420,             // tas dusme animasyonu suresi
    RECONNECT_GRACE_MS: 15000,
    MAX_REDRAWS: 5,           // bu kadar kilitlenmeden sonra tur zorla ilerler
    WS_PATH: '/ws',

    /* Oyuncunun secebilecegi tas renkleri. Alti renk ton cemberine esit
     * dagitildi, boylece ikisi birbirine benzemez. Secilen renk mac boyunca
     * sabit kalir: oyuncunun kimligidir. */
    PIECE_COLORS,

    colorById(id) {
      return this.PIECE_COLORS.find(c => c.id === id) || this.PIECE_COLORS[0];
    },

    /* Rakibe, secilen renkten ton olarak EN UZAK rengi verir; iki taraf
     * hicbir zaman ayni ya da birbirine yakin renkte olmaz. */
    opponentOf(id) {
      const mine = this.colorById(id);
      let best = null, bestD = -1;
      for (const c of this.PIECE_COLORS) {
        if (c.id === mine.id) continue;
        let d = Math.abs(c.hue - mine.hue) % 360;
        if (d > 180) d = 360 - d;
        if (d > bestD) { bestD = d; best = c; }
      }
      return best || this.PIECE_COLORS[1];
    },

    /* [1. oyuncunun rengi, 2. oyuncunun rengi] */
    colorPair(myId, oppId) {
      const mine = this.colorById(myId);
      let theirs = oppId ? this.colorById(oppId) : this.opponentOf(mine.id);
      if (theirs.id === mine.id) theirs = this.opponentOf(mine.id);
      return [mine, theirs];
    },

    /* Her tur kendi mekaninda gecer: zemin, tabla malzemesi ve ortam isigi
     * degisir. Mac boyunca ucu de gorulur, boylece hicbir tur oncekine
     * benzemez. */
    ARENAS: [
      {
        id: 'derin', name: 'DERIN',
        bgDeep: '#04141a', bgMid: '#0a2831', glowA: '#0e5566', glowB: '#123445',
        face: '#157d8f', dark: '#0a3d49', light: '#2bb3c7', rim: '#06222a',
        hole: '#04161c', accent: '#35d6e8'
      },
      {
        id: 'ocak', name: 'OCAK',
        bgDeep: '#150802', bgMid: '#35150a', glowA: '#8a3209', glowB: '#4a1a09',
        face: '#a8490f', dark: '#5a2206', light: '#e07a28', rim: '#2a1004',
        hole: '#190802', accent: '#ff9545'
      },
      {
        id: 'zirve', name: 'ZIRVE',
        bgDeep: '#0b0618', bgMid: '#1e1040', glowA: '#4a1f9e', glowB: '#2a1366',
        face: '#5b34c7', dark: '#2a1670', light: '#8f6bff', rim: '#160a3f',
        hole: '#0a0520', accent: '#a98bff'
      }
    ],

    /* Menu ve ara ekranlar icin notr arena */
    LOBBY: {
      id: 'lobi', name: 'LOBI',
      bgDeep: '#07091a', bgMid: '#131b3c', glowA: '#2a3a8f', glowB: '#5a2a7a',
      face: '#2f5fd0', dark: '#16306e', light: '#5d8dff', rim: '#0d1a40',
      hole: '#090d22', accent: '#7aa2ff'
    },

    arenaFor(roundIndex) {
      const a = this.ARENAS;
      return a[((roundIndex % a.length) + a.length) % a.length];
    }
  };
});
