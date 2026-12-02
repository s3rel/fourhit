/* FourHit - dugme ikonlari
 *
 * Projede resim dosyasi yok: kupalar, madalyalar ve tablalar hep kodla
 * cizilir. Dugme ikonlari da ayni cizgide, satir ici SVG olarak durur.
 * Boylece renk CSS'ten gelir (currentColor), her boyutta keskin kalir ve
 * ag uzerinden fazladan tek bir dosya inmez.
 *
 * KULLANIM: dugmeye `data-ikon="kariyer"` yaz, gerisi burada halledilir.
 * Ikon dugmenin basina eklenir, metin oldugu gibi kalir.
 *
 * Hepsi 24x24 kutusunda, yalnizca cizgi (stroke) - dolu ikonlar kucuk
 * boyda lekeye donusuyor, cizgi ikonlar okunakli kaliyor.
 */
(function (root) {
  'use strict';

  const KUTU = 24;

  /* Cizgi tabanli ikonlar. Ortak ozellikler disarida verilir (bkz. svg). */
  const IKONLAR = {
    /* kupa: gunun turnuvasi */
    kupa: '<path d="M7 4h10v5a5 5 0 0 1-10 0V4Z"/>' +
          '<path d="M7 6H4.5a2.5 2.5 0 0 0 2.5 2.5M17 6h2.5A2.5 2.5 0 0 1 17 8.5"/>' +
          '<path d="M12 14v3M9 20h6M10 17h4l.5 3h-5l.5-3Z"/>',

    /* tek kisi: bir oyuncu + tas */
    tek: '<circle cx="9" cy="8" r="3"/>' +
         '<path d="M4 20a5 5 0 0 1 10 0"/>' +
         '<circle cx="18" cy="15" r="3.2"/>',

    /* iki kisi: iki oyuncu */
    iki: '<circle cx="8.5" cy="8" r="2.8"/><circle cx="16" cy="9" r="2.4"/>' +
         '<path d="M3.5 19a5 5 0 0 1 10 0M14 19a4.4 4.4 0 0 1 6.8-3.7"/>',

    /* online: dunya + sinyal */
    online: '<circle cx="12" cy="12" r="8.2"/>' +
            '<path d="M3.8 12h16.4M12 3.8c2.3 2.4 3.4 5.2 3.4 8.2S14.3 18 12 20.2C9.7 17.8 8.6 15 8.6 12S9.7 6.2 12 3.8Z"/>',

    /* kariyer: yukari giden cubuklar + yildiz */
    kariyer: '<path d="M4 20V13M9.3 20V9M14.6 20v-6"/>' +
             '<path d="M19.6 20V5.5"/>' +
             '<path d="M19.6 2.4l1 2.1 2.3.3-1.7 1.6.4 2.3-2-1.1-2 1.1.4-2.3L16.3 4.8l2.3-.3 1-2.1Z"/>',

    /* gecmis: saat + geri ok */
    gecmis: '<path d="M3.5 12a8.5 8.5 0 1 0 2.6-6.1"/>' +
            '<path d="M3 4v4h4"/>' +
            '<path d="M12 7.6V12l3 1.8"/>',

    /* ayarlar: disli */
    ayarlar: '<circle cx="12" cy="12" r="3.1"/>' +
             '<path d="M12 2.6v2.6M12 18.8v2.6M21.4 12h-2.6M5.2 12H2.6' +
             'M18.6 5.4l-1.8 1.8M7.2 16.8l-1.8 1.8M18.6 18.6l-1.8-1.8M7.2 7.2 5.4 5.4"/>',

    /* siralama: podyum */
    siralama: '<path d="M3 20h18"/>' +
              '<path d="M4.5 20v-5h5v5M9.5 20V9.5h5V20M14.5 20v-7h5v7"/>',

    /* hesap: kisi karti */
    hesap: '<rect x="2.8" y="4.8" width="18.4" height="14.4" rx="2.6"/>' +
           '<circle cx="8.6" cy="11" r="2.1"/>' +
           '<path d="M5.2 16.6a3.6 3.6 0 0 1 6.8 0M14.6 10.4h4.2M14.6 13.8h4.2"/>',

    /* koleksiyon: izgara */
    koleksiyon: '<rect x="3.2" y="3.2" width="7.2" height="7.2" rx="1.8"/>' +
                '<rect x="13.6" y="3.2" width="7.2" height="7.2" rx="1.8"/>' +
                '<rect x="3.2" y="13.6" width="7.2" height="7.2" rx="1.8"/>' +
                '<rect x="13.6" y="13.6" width="7.2" height="7.2" rx="1.8"/>',

    /* geri */
    geri: '<path d="M15 5.5 8 12l7 6.5"/>',

    /* oyna / devam */
    oyna: '<path d="M7.5 5.2 18.5 12l-11 6.8V5.2Z"/>',

    /* ev */
    ev: '<path d="M3.5 10.6 12 3.6l8.5 7M5.8 9v10.4h12.4V9"/>',

    /* bilgi / nasil oynanir */
    soru: '<circle cx="12" cy="12" r="8.6"/>' +
          '<path d="M9.6 9.4a2.5 2.5 0 1 1 3.3 2.4c-.6.3-.9.8-.9 1.5v.5"/>' +
          '<path d="M12 17.2h.01"/>',

    /* paylas */
    paylas: '<path d="M8.7 13.4a3 3 0 1 1 0-2.8"/>' +
            '<circle cx="18" cy="6" r="2.8"/><circle cx="18" cy="18" r="2.8"/>' +
            '<path d="M15.5 7.4 8.9 10.8M8.9 13.2l6.6 3.4"/>',

    /* yeniden */
    yeniden: '<path d="M20.5 12a8.5 8.5 0 1 1-2.6-6.1"/><path d="M21 4v4h-4"/>'
  };

  function svg(ad) {
    const d = IKONLAR[ad];
    if (!d) return '';
    // xmlns SART: DOMParser icerigi XML olarak ayristirir ve ad alani
    // bildirilmezse ogeler SVG ad alanina DEGIL, hicbir ad alanina duser;
    // belge gecerli gorunur ama ekranda hicbir sey cizilmez.
    return '<svg xmlns="http://www.w3.org/2000/svg" ' +
           'class="btn-ikon" viewBox="0 0 ' + KUTU + ' ' + KUTU + '" aria-hidden="true" ' +
           'fill="none" stroke="currentColor" stroke-width="1.9" ' +
           'stroke-linecap="round" stroke-linejoin="round">' + d + '</svg>';
  }

  /* Ikon metnini DOM'a cevirir.
   *
   * innerHTML / insertAdjacentHTML kullanilmiyor. Icerik burada sabit bir
   * listeden geliyor, yani bugun zararsiz; ama bu dosya buyurse ya da ikon
   * adi bir gun disaridan gelirse sessizce bir acik olurdu. DOMParser ile
   * ayristirmak o kapiyi bastan kapatir: ayristirici belge betik
   * calistirmaz ve yalnizca dugumu iceri alir. */
  function dugum(ad) {
    const kod = svg(ad);
    if (!kod) return null;
    try {
      const belge = new DOMParser().parseFromString(kod, 'image/svg+xml');
      const kok = belge.documentElement;
      if (!kok || kok.nodeName === 'parsererror') return null;
      return document.importNode(kok, true);
    } catch (e) { return null; }
  }

  /* Sayfadaki butun [data-ikon] ogelerini bir kez suseler.
   * Iki kez cagrilsa da ikon iki kez eklenmez. */
  function uygula(kok) {
    const alan = (kok || document).querySelectorAll('[data-ikon]');
    for (const el of alan) {
      if (el.querySelector('.btn-ikon')) continue;
      const ik = dugum(el.getAttribute('data-ikon'));
      if (ik) el.insertBefore(ik, el.firstChild);
    }
  }

  root.BtnIcons = { IKONLAR, svg, dugum, uygula };
})(typeof self !== 'undefined' ? self : this);
