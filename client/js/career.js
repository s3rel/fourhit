/* FourHit - kariyer matematigi (HEM tarayicida HEM sunucuda calisir)
 *
 * Seviye esikleri, derece basamaklari ve puan tablosu burada durur. Daha once
 * yalnizca client/js/profile.js icindeydi; hesap sistemiyle birlikte ayni
 * hesaplarin SUNUCUDA da yapilmasi gerekti (puani artik sunucu isler), bu
 * yuzden tek kaynak haline getirildi.
 *
 *   profile.js      -> cihazdaki kopya, cevrimdisi oynarken calisir
 *   server/accounts -> hesabin asil kaydi, online ve turnuva puani buradan
 *
 * Iki taraf da ayni sayilari uretmeli; bu dosya ikisinin ortak sozlesmesidir.
 */
(function (root, factory) {
  const m = factory();
  if (typeof module === 'object' && module.exports) module.exports = m;
  else root.Career = m;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  /* Sekiz basamak, her biri bes seviye. 36. seviyeden sonrasi EFSANE'dir:
   * tavan yok, seviye artmaya devam eder. */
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

  /* Online ve turnuva, tek kisilikten belirgin sekilde daha cok kazandirir:
   * ilerlemenin asil yolu insanlarla oynamak olmali. */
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

  /* Turnuva sampiyonlugu oyuncuyu TAM IKI SEVIYE atlatir.
   *
   * Sabit bir sayi vermek yerine hesaplaniyor, cunku esikler seviyeyle
   * buyuyor: 90 puan 1. seviyede buyuk, 30. seviyede hicbir sey demek.
   * Boylece sampiyonluk her seviyede ayni agirlikta kalir - gunun en buyuk
   * odulu, kupadan sonra. */
  function championXp(xp) {
    const cur = levelFromXp(xp);
    const kalan = cur.need - cur.into;               // bu seviyeyi bitir
    return kalan + xpForLevel(cur.level + 1);        // bir tam seviye daha
  }

  /* Bir olay icin kac puan verilir.
   *
   * Sunucunun tek dogru kaynagi olmasi icin MIKTARI ISTEMCI SOYLEMEZ, yalnizca
   * olayin adini soyler. Bilinmeyen ad 0 dondurur. */
  function xpFor(reason, xp, level) {
    switch (reason) {
      case 'oyun':          return XP.oyunKazan;
      case 'cpu':           return XP.cpuKazan[level] || 0;
      case 'onlineKazan':   return XP.onlineKazan;
      case 'onlineKayip':   return XP.onlineKayip;
      case 'turnuvaKatil':  return XP.turnuvaKatil;
      case 'turnuvaCeyrek': return XP.turnuvaCeyrek;
      case 'turnuvaYari':   return XP.turnuvaYari;
      case 'turnuvaSampiyon': return championXp(xp | 0);
      default: return 0;
    }
  }

  /* Istemcinin KENDI basina (sunucuya sormadan) isleyebilecegi olaylar.
   * Cevrimdisi oynanan tek kisilik oyunlar bu kumededir; online ve turnuva
   * puanini yalnizca sunucu verir. */
  const YEREL_SEBEPLER = ['oyun', 'cpu'];

  return {
    TIERS, LEVELS_PER_TIER, XP, YEREL_SEBEPLER,
    xpForLevel, levelFromXp, tierOf, toNextTier, championXp, xpFor
  };
});
