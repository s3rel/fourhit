/* FourHit - reklam kapisi
 *
 * Oyunda iki yerde reklam izletilir:
 *   1. tek kisilikte ust uste 2 yenilgiden sonra siradaki oyuna baslarken
 *   2. online rovans istegi gonderirken
 *
 * BURADA GERCEK REKLAM YOKTUR. Bir reklam agi baglanana kadar yer tutucu
 * oynatici calisir: tam ekran bir sayac, sonunda "DEVAM" dugmesi.
 *
 * Gercek saglayiciya gecmek icin tek yapilacak sey play() icindeki
 * playPlaceholder cagrisini saglayicinin odullu video cagrisiyla degistirmek:
 *
 *   window.FourHitAds = {
 *     play(onDone, onFail) { ... saglayici SDK ... }
 *   };
 *
 * Boyle bir nesne tanimliysa ads.js otomatik olarak onu kullanir. Reklam
 * yuklenemezse ya da saglayici hata verirse OYUN ENGELLENMEZ: kapi acilir,
 * cunku oyuncuyu reklam yuzunden kilitlemek dogru degildir.
 */
(function (root) {
  'use strict';
  const C = root.CONFIG;

  let busy = false;

  function el(id) { return document.getElementById(id); }

  function playPlaceholder(onDone) {
    const box = el('ad');
    const count = el('ad-count');
    const skip = el('ad-skip');
    if (!box) { onDone(); return; }

    let left = C.AD_SECONDS;
    box.hidden = false;
    skip.hidden = true;
    count.textContent = left;

    const t = setInterval(() => {
      left--;
      count.textContent = Math.max(0, left);
      if (left <= 0) {
        clearInterval(t);
        count.textContent = '✓';
        skip.hidden = false;
        skip.onclick = () => {
          box.hidden = true;
          skip.onclick = null;
          onDone();
        };
      }
    }, 1000);
  }

  /* Reklamı gosterir, bitince onDone cagrilir. */
  function play(onDone) {
    if (busy) return;
    busy = true;
    const done = () => { busy = false; onDone && onDone(); };

    const provider = root.FourHitAds;
    if (provider && typeof provider.play === 'function') {
      let settled = false;
      const finish = () => { if (!settled) { settled = true; done(); } };
      try {
        provider.play(finish, finish);
        // saglayici hic cevap vermezse oyuncuyu bekletme
        setTimeout(finish, 30000);
      } catch (e) { finish(); }
      return;
    }
    playPlaceholder(done);
  }

  root.Ads = { play };
})(typeof self !== 'undefined' ? self : this);
