/* FourHit - yerli (native) kopru
 *
 * Oyun hem TARAYICIDA hem iOS/Android uygulamasinda ayni kodla calisir.
 * Bu dosya aradaki farki tek yerde toplar: uygulama icindeysek Capacitor
 * eklentilerini kullanir, tarayicidaysak sessizce hicbir sey yapmaz.
 *
 * NEDEN VAR (iki sebep, ikisi de onemli):
 *
 *   1. Oyun telefonda OYUN gibi dursun. Tas yere carpinca parmagin
 *      hissetmesi, kupayi arkadasina gonderebilmek, yarinki turnuvanin
 *      hatirlatilmasi - bunlar tarayicida yok.
 *
 *   2. App Store Rehber 4.2 ("minimum functionality"): yalnizca bir
 *      siteyi acan kabuk uygulamalar, ozellikle OYUN kategorisinde
 *      reddediliyor. FourHit zaten varliklarini uygulamanin icinde
 *      tasiyor (ucak modunda da oynanir), bu kopru de uygulamayi
 *      siteden ayiran yerli yuzeyi ekliyor.
 *
 * TASARIM KURALI: buradaki hicbir cagri oyunu BEKLETMEZ ve hicbiri
 * basarisiz olunca oyunu durdurmaz. Yerli taraf yoksa ya da izin
 * verilmediyse oyun aynen devam eder.
 */
(function (root) {
  'use strict';

  const Cap = root.Capacitor;
  const yerli = !!(Cap && Cap.isNativePlatform && Cap.isNativePlatform());
  const platform = (Cap && Cap.getPlatform && Cap.getPlatform()) || 'web';

  function eklenti(ad) {
    return (Cap && Cap.Plugins && Cap.Plugins[ad]) || null;
  }

  /* Bildirim yazilari oyuncunun gordugu metindir, sozlukten gelir
   * (bkz. js/i18n.js). I18N yuklenmemisse anahtar doner - bos bildirim
   * gondermektense eksiklik gorunur olsun. */
  const cevir = (a) => (root.I18N ? root.I18N.T(a) : a);

  /* --------------------------------------------------------------- haptik
   *
   * Dokunsal geri bildirim, ekrandaki olayi parmaga tasir. Siddetler
   * olaya gore ayrilir: her sey ayni siddette titrerse kisa surede
   * gurultuye donusur ve oyuncu titresimi kapatir.
   */
  const HAPTIK = {
    tas:    { tur: 'impact', stil: 'LIGHT'  },   // tas yere oturdu
    kazan:  { tur: 'notification', stil: 'SUCCESS' },
    kaybet: { tur: 'notification', stil: 'WARNING' },
    hata:   { tur: 'impact', stil: 'MEDIUM' },   // gecersiz hamle
    kupa:   { tur: 'notification', stil: 'SUCCESS' }
  };

  let haptikAcik = true;

  function titret(olay) {
    if (!yerli || !haptikAcik) return;
    const h = HAPTIK[olay];
    const H = eklenti('Haptics');
    if (!h || !H) return;
    try {
      if (h.tur === 'impact') H.impact({ style: h.stil });
      else H.notification({ type: h.stil });
    } catch (e) { /* titresim olmazsa oyun yine oynanir */ }
  }

  /* -------------------------------------------------------------- paylas
   *
   * Kupa ve mac sonucu paylasimi. Tarayicida Web Share API varsa o
   * kullanilir, uygulamada yerli paylasim sayfasi acilir. */
  function paylas(baslik, metin, url) {
    const S = eklenti('Share');
    if (yerli && S) {
      try { S.share({ title: baslik, text: metin, url: url, dialogTitle: baslik }); return true; }
      catch (e) { return false; }
    }
    if (root.navigator && navigator.share) {
      try { navigator.share({ title: baslik, text: metin, url: url }); return true; }
      catch (e) { return false; }
    }
    return false;
  }

  function paylasilabilir() {
    return !!(yerli && eklenti('Share')) || !!(root.navigator && navigator.share);
  }

  /* -------------------------------------------------- gunluk hatirlatma
   *
   * Turnuva gunde tek hak veriyor ve gece yarisi yenileniyor. Oyuncunun
   * geri gelmesinin yolu bunu HATIRLAMASI. Bildirim ISTEGE BAGLI: izin
   * sorulmadan hicbir sey planlanmaz.
   */
  const BILDIRIM_ID = 4100;

  async function hatirlatmaAc(saat, dakika) {
    const N = eklenti('LocalNotifications');
    if (!yerli || !N) return { ok: false, sebep: 'yerli degil' };
    try {
      const izin = await N.requestPermissions();
      if (izin && izin.display !== 'granted') return { ok: false, sebep: 'izin yok' };
      await N.cancel({ notifications: [{ id: BILDIRIM_ID }] });
      await N.schedule({
        notifications: [{
          id: BILDIRIM_ID,
          title: cevir('bildirim.baslik'),
          body: cevir('bildirim.govde'),
          // her gun ayni saatte
          schedule: { on: { hour: saat | 0, minute: dakika | 0 }, allowWhileIdle: true },
          smallIcon: 'ic_stat_icon'
        }]
      });
      return { ok: true };
    } catch (e) { return { ok: false, sebep: 'hata' }; }
  }

  async function hatirlatmaKapat() {
    const N = eklenti('LocalNotifications');
    if (!yerli || !N) return false;
    try { await N.cancel({ notifications: [{ id: BILDIRIM_ID }] }); return true; }
    catch (e) { return false; }
  }

  /* ------------------------------------------------------------ ekran
   *
   * Oyun sirasinda ekran kendiliginden kararmamali: oyuncu dusunurken
   * on saniyelik hamle suresi isliyor olabilir ve ekranin sonmesi suresi
   * kaybettirir.
   *
   * Capacitor eklentisi yerine tarayicinin Screen Wake Lock API'si
   * kullaniliyor: WKWebView'da (iOS 16.4+) ve masaustu/Android
   * tarayicilarinda calisiyor, yani AYNI KOD her yerde is goruyor ve
   * fazladan bir bagimlilik gelmiyor.
   *
   * Kilit, sekme arkaya alininca isletim sistemi tarafindan kendiliginden
   * birakilir; geri donuldugunde yeniden alinmasi gerekir (bkz. main.js
   * durumDinle). */
  let kilit = null;

  async function ekraniUyanikTut(acik) {
    try {
      if (!acik) {
        if (kilit) { await kilit.release(); kilit = null; }
        return;
      }
      if (kilit) return;
      if (!root.navigator || !navigator.wakeLock) return;
      kilit = await navigator.wakeLock.request('screen');
      // Isletim sistemi kilidi birakirsa elimizdeki baska bir sey kalmasin
      kilit.addEventListener('release', () => { kilit = null; });
    } catch (e) {
      // Izin yok, pil tasarrufu acik ya da desteklenmiyor: oyun yine oynanir
      kilit = null;
    }
  }

  function ekranKilidiVar() { return !!kilit; }

  /* --------------------------------------------------------- acilista
   *
   * Durum cubugu oyunun koyu zeminiyle ayni olmali, acilis gorseli de
   * oyun cizilir cizilmez kalkmali. */
  async function hazirla() {
    if (!yerli) return;
    const SB = eklenti('StatusBar');
    if (SB) {
      try {
        await SB.setStyle({ style: 'DARK' });     // acik yazi, koyu zemin
        if (platform === 'android') await SB.setBackgroundColor({ color: '#0b1020' });
        await SB.setOverlaysWebView({ overlay: false });
      } catch (e) {}
    }
    const SS = eklenti('SplashScreen');
    if (SS) { try { await SS.hide(); } catch (e) {} }
  }

  /* Uygulama one/arkaya alindiginda: arkadayken ekran kilidini birak. */
  function durumDinle(onDurum) {
    const A = eklenti('App');
    if (!yerli || !A || !onDurum) return;
    try { A.addListener('appStateChange', (s) => onDurum(!!s.isActive)); } catch (e) {}
  }

  /* iOS'ta donanim geri tusu yok; Android'de geri tusunu oyun yakalar. */
  function geriTusu(fn) {
    const A = eklenti('App');
    if (!yerli || !A || !fn) return;
    try { A.addListener('backButton', fn); } catch (e) {}
  }

  root.Native = {
    yerli, platform,
    titret, haptikAyarla: (a) => { haptikAcik = !!a; },
    paylas, paylasilabilir,
    hatirlatmaAc, hatirlatmaKapat,
    ekraniUyanikTut, ekranKilidiVar, hazirla, durumDinle, geriTusu
  };
})(typeof self !== 'undefined' ? self : this);
