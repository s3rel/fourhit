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
    // Kilitlenince (kimse hedef dizilimi yapamaz hale gelince) ne olsun:
    //   'replay'  -> tur yeni bir tabla ile bastan baslar, skor degismez
    //   'longest' -> en uzun diziyi kuran turu alir (beraberlik birakmaz)
    lock: 'replay',
    muted: false
  };

  const STORE = 'fourhit.settings';

  function load() {
    const s = Object.assign({}, DEFAULTS);
    try {
      const raw = localStorage.getItem(STORE);
      if (raw) Object.assign(s, JSON.parse(raw));
    } catch (e) { /* localStorage kapali olabilir */ }
    if (s.connect !== 6) s.connect = 4;
    if (s.lock !== 'longest') s.lock = 'replay';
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
    COLORS: {
      p1: '#ffd42a', p1d: '#b98a00', p1l: '#fff6b8',
      p2: '#ff3b5c', p2d: '#9e0c26', p2l: '#ffa3b2',
      board: '#1f74e8', boardD: '#0d3f8f', boardL: '#4f9bff',
      hole: '#0b1738'
    }
  };
});
