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

  /* Birlestirme uzunluguna gore TABLA DONGUSU.
   *
   * Mac "ilk 3 galibiyet" ile biter; sabit sayida tur yoktur. Her oyunda
   * sirada bir sonraki olcu gelir, liste bitince basa doner. Boylece 3-5
   * oyunluk bir macta her olcu en az bir kez gorulur.
   *
   * Olculer, 10 seklin hepsinin dogrulamayi gectigi ve beraberligin en dusuk
   * oldugu degerlerdir (rastgele oyun simulasyonlariyla secildi). */
  const MODES = {
    4: {
      connect: 4,
      label: '4\'LU',
      rounds: [
        { rows: 8, cols: 5 },   // dar ve derin
        { rows: 7, cols: 7 },   // klasik
        { rows: 7, cols: 9 }    // genis
      ]
    },
    6: {
      connect: 6,
      label: '6\'LI',
      // 6'li dizilim cok daha zordur: tabla turdan ture buyur.
      // En kucuk 7x7, en buyuk 11x11; hepsi tam ekrana oturur.
      rounds: [
        { rows: 7, cols: 7 },     // sikisik: cogu oyun en uzun dizi ile biter
        { rows: 7, cols: 9 },     // orta
        { rows: 11, cols: 11 }    // genis: gercek 6'li dizilim rahat kurulur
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
    name: '',            // oyuncu adi (ilk aciliste bir kez sorulur)
    color: 'altin',      // 1. oyuncunun tas rengi (PIECE_COLORS id'si)
    color2: 'mor',       // 2. oyuncunun rengi (yalnizca iki kisilik modda)
    // Kilitlenince (kimse hedef dizilimi yapamaz hale gelince) ne olsun:
    //   'replay'  -> tur yeni bir tabla ile bastan baslar, skor degismez
    //   'longest' -> en uzun diziyi kuran turu alir (beraberlik birakmaz)
    lock: 'replay',
    muted: false
  };

  const STORE = 'fourhit.settings';

  /* Alti tas rengi ve her birinin RAKIP rengi.
   *
   * Eslesmeler elle secildi, ton farkina birakilmadi: iki acik mor tonu
   * (orkide/lavanta) ton cemberinde uzak gorunuyor ama ekranda birbirine
   * benziyordu. Kurallar:
   *   - her cift hem TON hem PARLAKLIK olarak ayrisir
   *   - kirmizi-yesil ciftinden kacinilir (en yaygin renk korlugu bunu karistirir)
   *   - eslesme karsiliklidir: A'nin rakibi B ise B'nin rakibi de A'dir
   */
  const PIECE_COLORS = [
    { id: 'altin',   name: 'ALTIN',   rival: 'mor',     main: '#ffc93c', light: '#fff0b0', dark: '#9a6a00' },
    { id: 'okyanus', name: 'OKYANUS', rival: 'mercan',  main: '#22d3ee', light: '#b6f3ff', dark: '#0b6b7e' },
    { id: 'mercan',  name: 'MERCAN',  rival: 'okyanus', main: '#ff4d6d', light: '#ffc2cd', dark: '#8f0523' },
    { id: 'yosun',   name: 'YOSUN',   rival: 'gumus',   main: '#4ade80', light: '#c6f6d5', dark: '#14663a' },
    { id: 'mor',     name: 'MOR',     rival: 'altin',   main: '#c15cff', light: '#f0d6ff', dark: '#6a1fb8' },
    { id: 'gumus',   name: 'GUMUS',   rival: 'yosun',   main: '#dfe7f5', light: '#ffffff', dark: '#5f6b84' }
  ];

  function load() {
    const s = Object.assign({}, DEFAULTS);
    try {
      const raw = localStorage.getItem(STORE);
      if (raw) Object.assign(s, JSON.parse(raw));
    } catch (e) { /* localStorage kapali olabilir */ }
    if (s.connect !== 6) s.connect = 4;
    if (s.lock !== 'longest') s.lock = 'replay';
    s.name = (s.name || '').toString().trim().slice(0, 16);
    if (!PIECE_COLORS.some(c => c.id === s.color)) s.color = DEFAULTS.color;
    if (!PIECE_COLORS.some(c => c.id === s.color2)) s.color2 = DEFAULTS.color2;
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
    WINS_TO_WIN: 3,           // ilk 3 galibiyete ulasan maci kazanir (3-5 oyun)
    TURN_SECONDS: 10,         // hamle basina sure
    DROP_MS: 420,             // tas dusme animasyonu suresi
    RECONNECT_GRACE_MS: 15000,
    WS_PATH: '/ws',

    /* Hizli eslesme: bu sure icinde gercek rakip bulunamazsa sunucu en zor
     * seviyede bir yapay rakip atar (bkz. server/bot.js). */
    MATCH_WAIT_MS: 30000,
    BOT_ENABLED: true,
    BOT_LEVEL: 'hard',
    BOT_THINK_MS: 800,        // sunucudaki arama butcesi
    BOT_DELAY_MS: [1200, 3400],   // hamleyi gonderme gecikmesi (insan hissi)

    /* Oyuncunun secebilecegi tas renkleri. Alti renk ton cemberine esit
     * dagitildi, boylece ikisi birbirine benzemez. Secilen renk mac boyunca
     * sabit kalir: oyuncunun kimligidir. */
    PIECE_COLORS,

    colorById(id) {
      return this.PIECE_COLORS.find(c => c.id === id) || this.PIECE_COLORS[0];
    },

    /* Secilen rengin rakip rengi. Eslesme karsiliklidir. */
    opponentOf(id) {
      const mine = this.colorById(id);
      return this.PIECE_COLORS.find(c => c.id === mine.rival) ||
             this.PIECE_COLORS.find(c => c.id !== mine.id);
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
        face: '#8c3a0c', dark: '#471a04', light: '#bf5c18', rim: '#2a1004',
        hole: '#190802', accent: '#ff9545'
      },
      {
        id: 'zirve', name: 'ZIRVE',
        bgDeep: '#0b0618', bgMid: '#1e1040', glowA: '#4a1f9e', glowB: '#2a1366',
        face: '#3a2185', dark: '#1a0d4a', light: '#5634ab', rim: '#160a3f',
        hole: '#0a0520', accent: '#a98bff'
      }
    ],

    /* 2-2 berabere kalindiginda acilan karar oyunu arenasi.
     * Siyah-altin: plaka neredeyse siyah oldugu icin alti tas renginin
     * hicbiriyle karismaz, altin yalnizca isik ve kenar olarak girer. */
    GOLD: {
      id: 'gold', name: 'GOLD TUR',
      bgDeep: '#0a0702', bgMid: '#241a06', glowA: '#7a5c10', glowB: '#3a2a06',
      face: '#3d2f0c', dark: '#1b1304', light: '#705516', rim: '#0a0701',
      hole: '#070500', accent: '#ffd766'
    },

    /* Skor 2-2 ise siradaki oyun GOLD TUR'dur. */
    isDecider(score) {
      const n = this.WINS_TO_WIN - 1;
      return !!score && score[0] === n && score[1] === n;
    },

    /* Menu ve ara ekranlar icin notr arena */
    LOBBY: {
      id: 'lobi', name: 'LOBI',
      bgDeep: '#07091a', bgMid: '#131b3c', glowA: '#2a3a8f', glowB: '#5a2a7a',
      face: '#2f5fd0', dark: '#16306e', light: '#5d8dff', rim: '#0d1a40',
      hole: '#090d22', accent: '#7aa2ff'
    },

    arenaFor(gameIndex) {
      const a = this.ARENAS;
      return a[((gameIndex % a.length) + a.length) % a.length];
    },

    /* Kacinci oyunda hangi olcu oynanir (liste bitince basa doner). */
    boardFor(connect, gameIndex) {
      const r = this.modeFor(connect).rounds;
      return r[((gameIndex % r.length) + r.length) % r.length];
    }
  };
});
