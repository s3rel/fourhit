/* FourHit - tepki kiti
 *
 * Oyunda SOHBET YOKTUR. Serbest metin, moderasyon gerektirir ve iki
 * yabancinin arasinda ise cogu zaman hakarete doner. Onun yerine kapali bir
 * kit var: alti emoji, alti yazili tepki. Hepsi oyunun icinden cikar
 * (NICE MOVE, NO WAY!), hicbiri rakibi asagilamak icin kullanilamaz.
 *
 * Tepki, gonderen oyuncunun ADININ ALTINDA bir balon olarak belirir ve kisa
 * surede soner. Kotuye kullanimi sinirlayan iki fren var:
 *   - iki tepki arasinda bekleme suresi (COOLDOWN_MS)
 *   - oyun basina toplam ust sinir (MAX_PER_GAME)
 * Sinira takilan oyuncu engellenmez, yalnizca tepkisi gonderilmez.
 *
 * Yapay rakipler de ayni kiti kullanir (bkz. sunucu): kaybedince 'hayir',
 * iyi bir hamleden sonra 'iyiHamle'. Masanin karsisinda biri varmis hissi
 * buyuk olcude bundan gelir.
 *
 * Bu dosyayi sunucu da yukler (gelen tepki kimligini dogrular), bu yuzden
 * tarayiciya ozgu hicbir seye dokunmaz.
 */
(function (root, factory) {
  const m = factory();
  if (typeof module === 'object' && module.exports) module.exports = m;
  else root.Reactions = m;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  /* ---------------- ekrana cikan tepki yazilari ----------------
   *
   * Tepki metni oyuncunun GORDUGU seydir, yani oyunun diliyle yazilmali.
   * Ad artik sozlukten gelir (bkz. js/i18n.js, 'tepki.*').
   *
   * Bu dosyayi sunucu da yukler ve orada i18n YOKTUR; cevirici bulunamazsa
   * YEDEK yazi doner. Yedekler saf ASCII'dir, sunucu gunlukleri ve testler
   * bozulmaz. id alanlarina DOKUNULMAZ: ag mesajlari onlara baglidir. */
  const KOK = (typeof self !== 'undefined') ? self
            : (typeof globalThis !== 'undefined') ? globalThis : {};

  function cevir(anahtar, yedek) {
    const T = KOK.T;
    if (!anahtar || typeof T !== 'function') return yedek;
    const m = T(anahtar);
    // T() eksik anahtarda anahtarin kendisini dondurur; o ekrana cikmasin.
    return (m && m !== anahtar) ? m : yedek;
  }

  /* Tepkiye, her okunusunda o anki dilde yazi veren alanlar takar. Dil oyun
   * acikken degisebilir; sabit dize takilsaydi kit eski dilde kalirdi.
   * Emoji tepkisinde yalnizca 'label' (ipucu), yazili tepkide hem 'text'
   * (balonun icindeki yazi) hem 'label' ayni metni verir. */
  function adli(r) {
    const oku = () => cevir(r.anahtar, r.yedek);
    Object.defineProperty(r, 'label', { enumerable: true, configurable: true, get: oku });
    if (r.kind === 'text') {
      Object.defineProperty(r, 'text', { enumerable: true, configurable: true, get: oku });
    }
    return r;
  }

  /* kind : 'emoji' yalnizca simge, 'text' simge + kisa yazi
   * tone : balonun rengi (css: .react.<tone>)
   * mood : sunucudaki yapay rakibin durumuna gore secim yapmasi icin
   *        iyi | kotu | notr | ovgu
   */
  const KIT = [
    /* --- alti emoji --------------------------------------------------- */
    { id: 'sasir',  kind: 'emoji', glyph: '😮', anahtar: 'tepki.sasir',  yedek: 'Whoa!',      tone: 'info', mood: 'notr' },
    { id: 'guldum', kind: 'emoji', glyph: '😅', anahtar: 'tepki.guldum', yedek: 'Close one',  tone: 'ok',   mood: 'iyi'  },
    { id: 'sinir',  kind: 'emoji', glyph: '😤', anahtar: 'tepki.sinir',  yedek: 'Annoyed',    tone: 'bad',  mood: 'kotu' },
    { id: 'rahat',  kind: 'emoji', glyph: '😎', anahtar: 'tepki.rahat',  yedek: 'Too easy',   tone: 'cool', mood: 'iyi'  },
    { id: 'patla',  kind: 'emoji', glyph: '🤯', anahtar: 'tepki.patla',  yedek: 'Mind blown', tone: 'hype', mood: 'notr' },
    { id: 'alkis',  kind: 'emoji', glyph: '👏', anahtar: 'tepki.alkis',  yedek: 'Nice one',   tone: 'ok',   mood: 'ovgu' },

    /* --- alti yazili tepki -------------------------------------------- */
    { id: 'iyiHamle', kind: 'text', glyph: '⚡', anahtar: 'tepki.iyiHamle', yedek: 'NICE MOVE', tone: 'hype', mood: 'ovgu' },
    { id: 'oh',       kind: 'text', glyph: '✦', anahtar: 'tepki.oh',       yedek: 'PHEW!',     tone: 'info', mood: 'iyi'  },
    { id: 'hayir',    kind: 'text', glyph: '✖', anahtar: 'tepki.hayir',    yedek: 'NO WAY!',   tone: 'bad',  mood: 'kotu' },
    { id: 'siraSende',kind: 'text', glyph: '◆', anahtar: 'tepki.siraSende',yedek: 'YOUR TURN', tone: 'cool', mood: 'notr' },
    { id: 'birDaha',  kind: 'text', glyph: '⟳', anahtar: 'tepki.birDaha',  yedek: 'AGAIN!',    tone: 'warn', mood: 'notr' },
    { id: 'helal',    kind: 'text', glyph: '★', anahtar: 'tepki.helal',    yedek: 'RESPECT',   tone: 'ok',   mood: 'ovgu' }
  ].map(adli);

  const INDEX = {};
  KIT.forEach(r => { INDEX[r.id] = r; });

  const COOLDOWN_MS = 2500;   // iki tepki arasi en az bekleme
  const MAX_PER_GAME = 12;    // tek oyunda gonderilebilecek toplam tepki
  const SHOW_MS = 2600;       // balonun ekranda kalma suresi

  function byId(id) { return INDEX[id] || null; }
  function isValid(id) { return !!INDEX[id]; }

  function emojis() { return KIT.filter(r => r.kind === 'emoji'); }
  function texts() { return KIT.filter(r => r.kind === 'text'); }

  /* Balonda gorunecek metin: emoji ise yalnizca simge, yazili ise simge+yazi */
  function render(id) {
    const r = byId(id);
    if (!r) return '';
    return r.kind === 'emoji' ? r.glyph : (r.glyph + ' ' + r.text);
  }

  /* --------------------------------------------------------------- fren
   *
   * Gonderen tarafta tutulan kucuk bir sayac. Sunucu da ayni sinirlari
   * bagimsiz uygular; istemci yalnizca dugmeyi kapatarak bosa mesaj
   * gondermeyi onler.
   */
  function limiter() {
    let last = 0, count = 0;
    return {
      reset() { last = 0; count = 0; },
      left() { return Math.max(0, MAX_PER_GAME - count); },
      /* Gonderilebilir mi? Hayirsa sebebini de soyler. */
      check(now) {
        const t = now || Date.now();
        if (count >= MAX_PER_GAME) return { ok: false, reason: 'limit' };
        const wait = COOLDOWN_MS - (t - last);
        if (wait > 0) return { ok: false, reason: 'bekle', waitMs: wait };
        return { ok: true };
      },
      note(now) { last = now || Date.now(); count++; }
    };
  }

  /* ------------------------------------------------------- yapay rakip
   *
   * Durum -> uygun tepki havuzu. Her durumda tepki VERILMEZ; cagiran taraf
   * bir olasilik suzgecinden gecirir, yoksa bot gevezelik etmis olur.
   */
  const SITUATIONS = {
    oyunKazandi:  ['guldum', 'rahat', 'oh'],
    oyunKaybetti: ['hayir', 'sinir', 'birDaha'],
    iyiHamleGordu:['iyiHamle', 'patla', 'sasir'],
    macKazandi:   ['rahat', 'helal', 'alkis'],
    macKaybetti:  ['helal', 'alkis', 'birDaha'],
    beraberlik:   ['sasir', 'birDaha']
  };

  function pickFor(situation, rnd) {
    const pool = SITUATIONS[situation];
    if (!pool || !pool.length) return null;
    const r = (rnd || Math.random)();
    return pool[Math.min(pool.length - 1, (r * pool.length) | 0)];
  }

  return {
    KIT, INDEX, SITUATIONS,
    COOLDOWN_MS, MAX_PER_GAME, SHOW_MS,
    byId, isValid, emojis, texts, render, limiter, pickFor
  };
});
