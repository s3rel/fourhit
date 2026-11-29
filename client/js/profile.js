/* FourHit - kariyer profili (DERECE + KARIYER tek sistemde)
 *
 * Iki ayri ilerleme yerine TEK bir profil var, cunku ikisi farkli sorulara
 * cevap verir ve birlikte calisirlar:
 *
 *   SEVIYE  -> "neden bir mac daha?"      her macta puan gelir, seviye hep yakin
 *   DERECE  -> "neyim ben?"               her 5 seviyede bir isim ve madalya
 *   KUPALAR -> "neden yarin yine gelsem?" gunun turnuvasini kazanmak
 *
 * Kaybedilen bir gun bile seviyeyi ilerletir: oyuncu turnuvayi kaybetse de
 * eli bos kalmaz. Kupa ise yalnizca kazanmakla gelir ve o gune kilitlidir.
 *
 * Her sey cihazda durur (localStorage). Hesap sistemi yok; bu yuzden gunluk
 * turnuva hakki hem burada hem sunucuda (cihaz kimligi ile) tutulur.
 */
(function (root) {
  'use strict';

  const C = root.CONFIG, Cups = root.Cups;
  const KEY = 'fourhit.profile';
  const DEV_KEY = 'fourhit.device';

  /* ---------------------------------------------------------------- derece
   *
   * Sekiz basamak, her biri bes seviye. 36. seviyeden sonrasi EFSANE'dir:
   * tavan yok, seviye artmaya devam eder.
   */
  const TIERS = [
    { id: 0, name: 'CIRAK',        color: '#8d99b8' },
    { id: 1, name: 'ACEMI',        color: '#cd7f32' },
    { id: 2, name: 'OYUNCU',       color: '#e2703a' },
    { id: 3, name: 'USTA ADAYI',   color: '#dfe7f5' },
    { id: 4, name: 'USTA',         color: '#cfd9e8' },
    { id: 5, name: 'KIDEMLI USTA', color: '#ffc93c' },
    { id: 6, name: 'SAMPIYON',     color: '#2fae6b' },
    { id: 7, name: 'EFSANE',       color: '#a855f7' }
  ];
  const LEVELS_PER_TIER = 5;

  /* n. seviyeden (n+1)'e gecmek icin gereken puan.
   *   seviye 1 -> 2 : 1000
   *   seviye 2 -> 3 : 1500
   *   seviye 3 -> 4 : 2000  ...
   * Esikler buyuk sayilarla ifade edildi: oyuncu "+500 puan" gordugunde
   * ilerledigini hissetmeli, "+3 puan" gordugunde degil. */
  function xpForLevel(n) { return 1000 + (Math.max(1, n) - 1) * 500; }

  /* ------------------------------------------------------------------ puan
   *
   * Online ve turnuva, tek kisilikten belirgin sekilde daha cok kazandirir:
   * ilerlemenin asil yolu insanlarla oynamak olmali.
   */
  const XP = {
    oyunKazan:   60,         // mac icindeki tek bir oyun
    cpuKazan:    { easy: 50, medium: 140, hard: 280 },
    onlineKazan: 500,
    onlineKayip: 140,        // katilim payi: kaybeden de ilerler
    turnuvaKatil:  250,
    turnuvaCeyrek: 420,
    turnuvaYari:   700
    // turnuvaFinal yok: sampiyonluk odulu SABIT DEGIL, bkz. championXp()
  };

  /* Turnuva sampiyonlugu oyuncuyu TAM IKI SEVIYE atlatir.
   *
   * Sabit bir sayi vermek yerine hesaplaniyor, cunku esikler seviyeyle
   * buyuyor: 90 puan 1. seviyede buyuk, 30. seviyede hicbir sey demek.
   * Boylece sampiyonluk her seviyede ayni agirlikta kalir - gunun en buyuk
   * odulu, kupadan sonra. */
  function championXp(xp) {
    const cur = levelFromXp(xp === undefined ? (load().xp) : xp);
    const kalan = cur.need - cur.into;               // bu seviyeyi bitir
    return kalan + xpForLevel(cur.level + 1);        // bir tam seviye daha
  }

  const BOS = {
    v: 1,
    xp: 0,                   // toplam puan
    level: 1,
    cups: {},                // { kupaId: adet }
    days: {},                // { "2026-03-12": { girdi: true, kupa: "k12" } }
    stats: {
      mac: 0, galip: 0,
      turnuva: 0, turnuvaGalip: 0,
      ceyrek: 0, yari: 0, final: 0,
      enIyiSeri: 0, seri: 0
    }
  };

  function clone(o) { return JSON.parse(JSON.stringify(o)); }

  let P = null;

  function load() {
    if (P) return P;
    P = clone(BOS);
    try {
      const raw = localStorage.getItem(KEY);
      if (raw) {
        const o = JSON.parse(raw);
        if (o && typeof o === 'object') {
          P.xp = Number(o.xp) || 0;
          P.cups = (o.cups && typeof o.cups === 'object') ? o.cups : {};
          P.days = (o.days && typeof o.days === 'object') ? o.days : {};
          P.stats = Object.assign(clone(BOS.stats), o.stats || {});
        }
      }
    } catch (e) { /* localStorage kapali olabilir */ }
    P.level = levelFromXp(P.xp).level;
    prune();
    return P;
  }

  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(P)); } catch (e) {}
    return P;
  }

  /* Gun kaydi sonsuza kadar birikmesin: 400 gunden eskisi atilir.
   * Koleksiyon (kupalar) ayri tutuldugu icin bundan etkilenmez. */
  function prune() {
    const keys = Object.keys(P.days);
    if (keys.length <= 400) return;
    keys.sort();
    for (const k of keys.slice(0, keys.length - 400)) delete P.days[k];
  }

  /* -------------------------------------------------------------- seviye */

  /* Toplam puandan seviye, o seviyedeki ilerleme ve bir sonraki esik. */
  function levelFromXp(xp) {
    let level = 1, kalan = Math.max(0, xp | 0), need = xpForLevel(1);
    while (kalan >= need && level < 999) {
      kalan -= need;
      level++;
      need = xpForLevel(level);
    }
    return { level, into: kalan, need, pct: Math.max(0, Math.min(1, kalan / need)) };
  }

  function tierOf(level) {
    return TIERS[Math.min(TIERS.length - 1, Math.floor((level - 1) / LEVELS_PER_TIER))];
  }

  /* Bir sonraki DERECE basamagina kac seviye kaldi (EFSANE'de 0). */
  function toNextTier(level) {
    const t = tierOf(level);
    if (t.id >= TIERS.length - 1) return 0;
    return (t.id + 1) * LEVELS_PER_TIER + 1 - level;
  }

  /* Puan ekler. Seviye atlandiysa cagiran taraf kutlamayi gosterir. */
  function addXp(n, reason) {
    load();
    const before = levelFromXp(P.xp).level;
    P.xp = Math.max(0, P.xp + (n | 0));
    const after = levelFromXp(P.xp);
    P.level = after.level;
    save();
    return {
      gain: n | 0,
      reason: reason || '',
      level: after.level,
      leveledUp: after.level > before,
      from: before,
      tier: tierOf(after.level),
      tierUp: tierOf(after.level).id > tierOf(before).id,
      pct: after.pct, into: after.into, need: after.need
    };
  }

  /* -------------------------------------------------------------- kupalar */

  function cupCount(id) { load(); return P.cups[id] | 0; }
  function hasCup(id) { return cupCount(id) > 0; }

  function awardCup(id) {
    load();
    P.cups[id] = (P.cups[id] | 0) + 1;
    save();
    return P.cups[id];
  }

  /* Koleksiyon ozeti: kac ayri kupa, kac toplam, hangi gunler eksik. */
  function collection() {
    load();
    const list = Cups.CUPS.map(c => ({
      cup: c,
      count: P.cups[c.id] | 0
    }));
    const farkli = list.filter(x => x.count > 0).length;
    const toplam = list.reduce((a, x) => a + x.count, 0);
    return {
      list, farkli, toplam, total: Cups.TOTAL,
      eksikGunler: list.filter(x => !x.count).map(x => x.cup.day)
    };
  }

  /* ------------------------------------------------------- gunluk turnuva
   *
   * Gunde TEK hak. Kaybedilirse o gunun kupasi o ay icin kapanir; ayni kupa
   * ancak gelecek ayin ayni gununde yeniden denenebilir. Koleksiyonun bir
   * aya sigmamasinin sebebi budur.
   */
  function dayState(key) {
    load();
    const k = key || Cups.dayKey();
    return P.days[k] || null;
  }

  function canEnter(key) { return !dayState(key); }

  function markEntered(key) {
    load();
    const k = key || Cups.dayKey();
    P.days[k] = P.days[k] || { girdi: true, at: Date.now() };
    P.stats.turnuva++;
    prune();
    save();
    return P.days[k];
  }

  function markWon(key, cupId) {
    load();
    const k = key || Cups.dayKey();
    P.days[k] = Object.assign({ girdi: true, at: Date.now() }, P.days[k], { kupa: cupId });
    P.stats.turnuvaGalip++;
    save();
    return awardCup(cupId);
  }

  /* Yarinki turnuvaya kalan sure (ms). Gun yerel gece yarisinda doner. */
  function msToTomorrow(now) {
    const d = now || new Date();
    const t = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1, 0, 0, 1);
    return Math.max(0, t.getTime() - d.getTime());
  }

  /* Belirli bir kupanin bir sonraki sansi hangi tarihte?
   * Bu ayin o gunu gecmisse gelecek ay. */
  function nextChanceFor(day, now) {
    const d = now || new Date();
    const bugun = d.getDate();
    if (day > bugun) return new Date(d.getFullYear(), d.getMonth(), day);
    if (day === bugun && canEnter()) return new Date(d.getFullYear(), d.getMonth(), day);
    return new Date(d.getFullYear(), d.getMonth() + 1, day);
  }

  /* ---------------------------------------------------------- istatistik */

  function recordMatch(won) {
    load();
    P.stats.mac++;
    if (won) {
      P.stats.galip++;
      P.stats.seri++;
      if (P.stats.seri > P.stats.enIyiSeri) P.stats.enIyiSeri = P.stats.seri;
    } else {
      P.stats.seri = 0;
    }
    save();
  }

  function recordStage(stage) {
    load();
    if (stage === 'ceyrek') P.stats.ceyrek++;
    else if (stage === 'yari') P.stats.yari++;
    else if (stage === 'final') P.stats.final++;
    save();
  }

  /* --------------------------------------------------------- cihaz kimligi
   *
   * Hesap sistemi yok. Sunucunun "bu cihaz bugun girdi mi" diyebilmesi icin
   * kalici bir kimlik gerekiyor; oturum anahtarindan farkli olarak bu sekme
   * kapansa da yasar. Hile korumasi degildir - localStorage silinirse hak
   * yenilenir. Gercek koruma ancak hesap sistemiyle gelir.
   */
  function deviceId() {
    let id = null;
    try { id = localStorage.getItem(DEV_KEY); } catch (e) {}
    if (!id) {
      id = 'c' + Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
      try { localStorage.setItem(DEV_KEY, id); } catch (e) {}
    }
    return id;
  }

  /* ------------------------------------------------------------- ozet */

  function summary() {
    load();
    const lv = levelFromXp(P.xp);
    const t = tierOf(lv.level);
    const col = collection();
    return {
      xp: P.xp,
      level: lv.level, into: lv.into, need: lv.need, pct: lv.pct,
      tier: t,
      nextTier: t.id < TIERS.length - 1 ? TIERS[t.id + 1] : null,
      toNextTier: toNextTier(lv.level),
      cups: col,
      stats: Object.assign({}, P.stats),
      rate: P.stats.mac ? Math.round(P.stats.galip * 100 / P.stats.mac) : 0,
      bugunOynadi: !canEnter(),
      bugunKupa: Cups.forDate()
    };
  }

  function reset() {
    P = clone(BOS);
    save();
    return P;
  }

  root.Profile = {
    TIERS, XP, LEVELS_PER_TIER,
    load, save, summary, reset,
    addXp, levelFromXp, tierOf, toNextTier, xpForLevel, championXp,
    cupCount, hasCup, awardCup, collection,
    dayState, canEnter, markEntered, markWon, msToTomorrow, nextChanceFor,
    recordMatch, recordStage, deviceId
  };
})(typeof self !== 'undefined' ? self : this);
