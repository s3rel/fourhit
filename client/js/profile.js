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
 * NEREDE DURUYOR: asil kayit SUNUCUDA, oyuncunun hesabinda (bkz.
 * server/accounts.js). Buradaki kopya iki ise yarar:
 *
 *   1. Cevrimdisi oynanabilsin - tek kisilik oyun internetsiz de calisir;
 *      kazanilan puan 'bekleyen' listesine yazilir ve baglanti kurulunca
 *      sunucuya iletilir.
 *   2. Ekran aninda cizilebilsin - sunucu cevabi beklenmeden menu dolu gelir.
 *
 * Catisma halinde SUNUCU HAKLIDIR: gelen hesap goruntusu buradaki kopyayi
 * oldugu gibi ezer (bkz. applyRemote).
 *
 * Seviye esikleri ve puan tablosu burada degil, client/js/career.js'te:
 * ayni hesaplari sunucu da yapiyor, tek kaynaktan okunmali.
 */
(function (root) {
  'use strict';

  const Cups = root.Cups, Career = root.Career;
  const KEY = 'fourhit.profile';
  const DEV_KEY = 'fourhit.device';

  const TIERS = Career.TIERS;
  const LEVELS_PER_TIER = Career.LEVELS_PER_TIER;
  const XP = Career.XP;

  const BOS = {
    v: 2,
    xp: 0,                   // toplam puan
    level: 1,
    cups: {},                // { kupaId: adet }
    days: {},                // { "2026-03-12": { girdi: true, kupa: "k12" } }
    stats: {
      mac: 0, galip: 0,
      turnuva: 0, turnuvaGalip: 0,
      ceyrek: 0, yari: 0, final: 0,
      enIyiSeri: 0, seri: 0
    },
    /* Sunucuya HENUZ iletilmemis yerel olaylar: [{ r: 'cpu', lv: 'hard' }]
     * Yalnizca cevrimdisi oynanabilen olaylar girer; online ve turnuva
     * puanini zaten sunucu verir. */
    bekleyen: [],
    /* Hesap sistemi gelmeden onceki ilerleme bir kez aktarildi mi? */
    aktarildi: false
  };

  const BEKLEYEN_SINIR = 60;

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
          P.bekleyen = Array.isArray(o.bekleyen) ? o.bekleyen.slice(0, BEKLEYEN_SINIR) : [];
          P.aktarildi = !!o.aktarildi;
        }
      }
    } catch (e) { /* localStorage kapali olabilir */ }
    P.level = Career.levelFromXp(P.xp).level;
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

  function levelFromXp(xp) { return Career.levelFromXp(xp); }
  function tierOf(level) { return Career.tierOf(level); }
  function toNextTier(level) { return Career.toNextTier(level); }
  function xpForLevel(n) { return Career.xpForLevel(n); }
  function championXp(xp) { return Career.championXp(xp === undefined ? load().xp : xp); }

  /* Puan sonucunu yerel kopyaya isler ve cagirana kutlama bilgisi dondurur. */
  function sonuc(oncekiXp, yeniXp, gain, reason) {
    const before = Career.levelFromXp(oncekiXp).level;
    const after = Career.levelFromXp(yeniXp);
    P.xp = yeniXp;
    P.level = after.level;
    save();
    return {
      gain: gain | 0,
      reason: reason || '',
      xp: yeniXp,
      level: after.level,
      leveledUp: after.level > before,
      from: before,
      tier: Career.tierOf(after.level),
      tierUp: Career.tierOf(after.level).id > Career.tierOf(before).id,
      pct: after.pct, into: after.into, need: after.need
    };
  }

  /* Dogrudan puan ekler. Yalnizca cevrimdisi yedek yol olarak kullanilir;
   * normalde addLocal ya da applyXp cagrilir. */
  function addXp(n, reason) {
    load();
    return sonuc(P.xp, Math.max(0, P.xp + (n | 0)), n, reason);
  }

  /* ------------------------------------------------- yerel (cevrimdisi) olay
   *
   * Tek kisilik oyunun puani. Yerel kopyaya hemen islenir ki oyuncu beklemesin;
   * ayrica 'bekleyen' listesine yazilir. Baglanti varsa listeyi Account hemen
   * gonderir, yoksa bir sonraki aciliste gider. */
  function addLocal(reason, level) {
    load();
    const n = Career.xpFor(reason, P.xp, level);
    if (!n) return null;
    if (P.bekleyen.length < BEKLEYEN_SINIR) P.bekleyen.push({ r: reason, lv: level });
    return sonuc(P.xp, P.xp + n, n, reason);
  }

  function pending() { load(); return P.bekleyen.slice(); }
  function clearPending() { load(); P.bekleyen = []; save(); }

  /* -------------------------------------------------- sunucudan gelen kayit */

  /* Sunucunun verdigi puan sonucu. Toplam puan SUNUCUDAN gelir (gain degil):
   * iki taraf arasinda kayma olmaz. */
  function applyXp(r) {
    load();
    if (!r || typeof r.xp !== 'number') return null;
    return sonuc(P.xp, r.xp, r.gain, r.reason);
  }

  /* Hesap goruntusu geldi: yerel kopya tamamen degistirilir. */
  function applyRemote(p) {
    load();
    if (!p || typeof p !== 'object') return summary();
    P.xp = Math.max(0, Number(p.xp) || 0);
    P.cups = (p.cups && typeof p.cups === 'object') ? p.cups : {};
    P.days = (p.days && typeof p.days === 'object') ? p.days : {};
    P.stats = Object.assign(clone(BOS.stats), p.stats || {});
    P.level = Career.levelFromXp(P.xp).level;
    P.bekleyen = [];           // sunucu bunlari zaten isledi
    P.aktarildi = true;
    prune();
    save();
    return summary();
  }

  /* Hesap sistemi oncesi birikmis ilerleme. Sunucuya BIR KEZ gonderilir ve
   * yalnizca hic oynanmamis bir hesaba uygulanir. */
  function snapshot() {
    load();
    if (P.aktarildi) return null;
    if (!P.xp && !Object.keys(P.cups).length) return null;
    return { xp: P.xp, cups: P.cups, days: P.days, stats: P.stats };
  }
  function markMigrated() { load(); P.aktarildi = true; save(); }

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
   *
   * Son soz SUNUCUNUNDUR: buradaki kayit yalnizca ekrani dogru cizmek icin.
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
   * Hesap anahtarindan ayridir: anahtar hesabin kimligi, bu ise cihazin.
   * Sunucu bununla "ayni cihazdan ayni anda iki tablo" durumunu yakalar.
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
    const lv = Career.levelFromXp(P.xp);
    const t = Career.tierOf(lv.level);
    const col = collection();
    return {
      xp: P.xp,
      level: lv.level, into: lv.into, need: lv.need, pct: lv.pct,
      tier: t,
      nextTier: t.id < TIERS.length - 1 ? TIERS[t.id + 1] : null,
      toNextTier: Career.toNextTier(lv.level),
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
    addXp, addLocal, applyXp, applyRemote, pending, clearPending, snapshot, markMigrated,
    levelFromXp, tierOf, toNextTier, xpForLevel, championXp,
    cupCount, hasCup, awardCup, collection,
    dayState, canEnter, markEntered, markWon, msToTomorrow, nextChanceFor,
    recordMatch, recordStage, deviceId
  };
})(typeof self !== 'undefined' ? self : this);
