/* FourHit - AdMob kopruSU (yalnizca iOS/Android uygulamasinda)
 *
 * ads.js bir saglayici arar: `window.FourHitAds.play(onDone, onFail)` tanimliysa
 * onu kullanir, yoksa yer tutucu sayaci oynatir. Bu dosya o saglayiciyi
 * AdMob icin kurar.
 *
 * UC KOSUL birden saglanmazsa dosya HICBIR SEY YAPMAZ ve oyun yer tutucuyla
 * devam eder - tarayicida, eklenti kurulu degilken ve reklam kimligi
 * verilmemisken hepsi bu duruma duser:
 *
 *   1. Capacitor yerli platformda calisiyor olmali
 *   2. @capacitor-community/admob eklentisi kurulu olmali
 *   3. `window.FOURHIT_ADMOB` bu platform icin bir REKLAM BIRIMI kimligi
 *      tasimali (mobil/hazirla.mjs yazar, bkz. mobil/ADMOB.md)
 *
 * NEDEN GECIS REKLAMI (interstitial), odullu degil: oyunda reklam iki yerde
 * cikar - tek kisilikte ust uste iki yenilgiden sonra ve online rovans
 * isteginde. Ikisi de "devam etmeden once" anidir, "odul karsiligi izle"
 * anlasmasi degil. Odullu reklam kullanmak oyuncuya vermedigimiz bir soz
 * verirdi.
 *
 * TASARIM KURALI (ads.js ile ayni): reklam OYUNU ENGELLEMEZ. Yuklenemezse,
 * gosterilemezse, eklenti hata verirse ya da hic cevap vermezse kapi yine
 * acilir. Oyuncuyu reklam yuzunden kilitlemek dogru degildir.
 */
(function (root) {
  'use strict';

  const Cap = root.Capacitor;
  if (!(Cap && Cap.isNativePlatform && Cap.isNativePlatform())) return;

  const AdMob = (Cap.Plugins && Cap.Plugins.AdMob) || null;
  if (!AdMob) return;

  const platform = (Cap.getPlatform && Cap.getPlatform()) || '';
  const ayar = (root.FOURHIT_ADMOB && root.FOURHIT_ADMOB[platform]) || null;
  const birim = ayar && ayar.gecis;
  if (!birim) return;          // kimlik verilmemis: yer tutucu kalsin

  /* Sinama kipi. GERCEK kimliklerle sinama reklami istemek AdMob
   * sozlesmesine aykiridir (hesap kapatilabilir); tersi de dogru:
   * gelistirirken gercek reklam istemek gecersiz tiklama uretir. Bu
   * yuzden bayrak kimlikle BIRLIKTE gelir, burada tahmin edilmez. */
  const sinama = !!(ayar.sinama);

  /* Kisisellestirilmemis reklam VARSAYILAN. Kisisellestirilmis reklam
   * izin (consent) ister; izin akisi kurulmadan kisisellestirilmis reklam
   * istemek AB'de ihlaldir. Varsayilani guvenli tarafta birakip bilincli
   * bir kararla acilmasini bekliyoruz (bkz. mobil/ADMOB.md). */
  const npa = ayar.kisisellestirilmis !== true;

  let kuruldu = false;
  let hazirlaniyor = false;
  let hazir = false;

  function log(/* ... */) {
    if (root.FOURHIT_ADMOB && root.FOURHIT_ADMOB.gunluk) {
      try { console.log.apply(console, ['[admob]'].concat([].slice.call(arguments))); } catch (e) {}
    }
  }

  /* --------------------------------------------------------------- kurulum */

  function kur() {
    if (kuruldu) return Promise.resolve();
    kuruldu = true;
    return AdMob.initialize({ initializeForTesting: sinama })
      .then(() => log('kuruldu, sinama =', sinama))
      .catch((e) => { log('kurulamadi', e); });
  }

  /* Bir sonraki reklami ONCEDEN yukler. Gosterim aninda yuklemeye baslamak
   * oyuncuyu bos ekranda saniyelerce bekletir; AdMob'un kendi onerisi de
   * budur. Ilk yukleme oyun acilisindan birkac saniye sonra yapilir -
   * acilista yapmak ilk kareyi geciktirirdi. */
  function hazirla() {
    if (hazirlaniyor || hazir) return;
    hazirlaniyor = true;
    kur()
      .then(() => AdMob.prepareInterstitial({ adId: birim, isTesting: sinama, npa: npa }))
      .then(() => { hazir = true; hazirlaniyor = false; log('hazir'); })
      .catch((e) => { hazir = false; hazirlaniyor = false; log('hazirlanamadi', e); });
  }

  /* ------------------------------------------------------------- gosterim */

  /* Eklentinin olay adlari. Surum farklarina dayanikli olmak icin hepsi
   * dinlenir: biri yoksa addListener sessizce bos bir dinleyici dondurur. */
  const BITTI = ['interstitialAdDismissed', 'onInterstitialAdDismissed'];
  const PATLADI = ['interstitialAdFailedToShow', 'interstitialAdFailedToLoad',
                   'onInterstitialAdFailedToShow', 'onInterstitialAdFailedToLoad'];

  function play(onDone, onFail) {
    const bitir = onDone || function () {};
    const patla = onFail || bitir;

    let kapandi = false;
    const dinleyiciler = [];

    /* Tek kapi: hangi yoldan gelirse gelsin bir kez calisir. Reklamin
     * "kapandi" ve "patladi" olaylarinin ikisi birden gelebiliyor. */
    function kapat(basarili) {
      if (kapandi) return;
      kapandi = true;
      clearTimeout(bekci);
      for (const d of dinleyiciler) {
        try { d && d.remove && d.remove(); } catch (e) {}
      }
      hazir = false;
      // bir sonrakini simdiden yukle
      setTimeout(hazirla, 1000);
      basarili ? bitir() : patla();
    }

    function dinle(adlar, basarili) {
      for (const ad of adlar) {
        try {
          const d = AdMob.addListener(ad, () => kapat(basarili));
          if (d && typeof d.then === 'function') d.then(h => dinleyiciler.push(h));
          else dinleyiciler.push(d);
        } catch (e) { /* bu surumde yoksa onemli degil */ }
      }
    }

    /* Bekci: eklenti hic cevap vermezse oyuncu kilitli kalmasin. ads.js'in
     * kendi 30 sn'lik bekcisi de var, bu onun ONUNDE durur ki oyuncu yarim
     * dakika beklemesin. */
    const bekci = setTimeout(() => { log('bekci dustu'); kapat(false); }, 12000);

    dinle(BITTI, true);
    dinle(PATLADI, false);

    const goster = hazir
      ? Promise.resolve()
      : kur().then(() => AdMob.prepareInterstitial({ adId: birim, isTesting: sinama, npa: npa }));

    goster
      .then(() => AdMob.showInterstitial())
      .catch((e) => { log('gosterilemedi', e); kapat(false); });
  }

  root.FourHitAds = { play };

  /* Ilk yukleme: acilistan sonra, ilk kareyi geciktirmeyecek kadar gec. */
  setTimeout(hazirla, 4000);
})(typeof self !== 'undefined' ? self : this);
