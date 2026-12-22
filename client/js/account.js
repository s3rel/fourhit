/* FourHit - oyuncu hesabi (istemci tarafi)
 *
 * Hesap sunucuda acilir ve orada durur (bkz. server/accounts.js). Burada
 * yalnizca HESABIN ANAHTARI saklanir ve sunucudan gelen hesap goruntusu
 * profile.js'e aktarilir.
 *
 * AKIS:
 *   ilk acilis   -> anahtar yok  -> sunucu konuk hesap acar, anahtari yollar
 *   sonraki acilis -> anahtar var -> sunucu ayni hesabi dondurur
 *   "hesabimi koru" -> kullanici adi + sifre baglanir (hesap degismez)
 *   "baska cihaz"  -> kullanici adi + sifre ile girilir, O CIHAZA yeni anahtar
 *   "cikis"        -> yalnizca bu cihazin anahtari duser, yeni konuk hesap
 *
 * Anahtar sifre degildir: oyuncuya hic gosterilmez, kaybolursa (tarayici
 * verisi silinirse) hesap ancak kullanici adi + sifre ile geri alinabilir.
 * Oyuncuyu sifre belirlemeye yonlendiren uyari bu yuzden var.
 */
(function (root) {
  'use strict';

  const KEY = 'fourhit.account';

  const durum = {
    id: null,
    key: null,
    profile: null,     // sunucudan gelen son goruntu
    rank: 0,
    hazir: false       // sunucudan en az bir kez hesap geldi mi
  };

  function oku() {
    try {
      const raw = localStorage.getItem(KEY);
      if (!raw) return null;
      const o = JSON.parse(raw);
      if (o && o.id && o.key) { durum.id = o.id; durum.key = o.key; return o; }
    } catch (e) { /* localStorage kapali olabilir */ }
    return null;
  }

  function yaz() {
    try {
      if (durum.id && durum.key) localStorage.setItem(KEY, JSON.stringify({ id: durum.id, key: durum.key }));
      else localStorage.removeItem(KEY);
    } catch (e) {}
  }

  function sil() {
    durum.id = null; durum.key = null; durum.profile = null; durum.rank = 0;
    yaz();
  }

  /* Baglanirken 'hello' mesajina eklenen alanlar. */
  function helloFields() {
    oku();
    const alanlar = {
      device: root.Profile.deviceId(),
      pending: root.Profile.pending()
    };
    if (durum.id && durum.key) alanlar.auth = { id: durum.id, key: durum.key };
    else {
      // Ilk kez hesap aciliyor: hesap sistemi oncesi birikmis ilerleme varsa
      // bir kez aktarilsin ki eski oyuncu sifirdan baslamasin.
      const snap = root.Profile.snapshot();
      if (snap) alanlar.snapshot = snap;
    }
    return alanlar;
  }

  /* Sunucudan 'account' mesaji geldi. */
  function apply(m) {
    if (!m) return null;
    if (m.key) { durum.key = m.key; }
    if (m.profile && m.profile.id) durum.id = m.profile.id;
    yaz();
    durum.profile = m.profile || null;
    durum.rank = m.rank || 0;
    durum.hazir = true;
    root.Profile.clearPending();
    root.Profile.markMigrated();
    return root.Profile.applyRemote(m.profile);
  }

  /* Hesabin gorunur ozeti (hesap ekrani icin). */
  function info() {
    const p = durum.profile;
    return {
      hazir: durum.hazir,
      id: durum.id,
      korumali: !!(p && p.korumali),
      user: p ? p.user : null,
      name: p ? p.name : null,
      rank: durum.rank,
      sinceMs: p && p.created ? Date.now() - p.created : 0
    };
  }

  /* Sunucu hata kodlarinin oyuncuya gosterilecek karsiliklari.
   *
   * Kod -> anahtar esleme BURADA durur ki sozlukte hangi 'hata.*'
   * anahtarlarinin gercekten kullanildigi okunabilsin; metinler sozlukte,
   * yani dort dilde. Taninmayan kod genel mesaja duser. */
  const HATA = {
    kullanici: 'hata.kullanici',
    sifre: 'hata.sifre',
    dolu: 'hata.dolu',
    zaten: 'hata.zaten',
    hatali: 'hata.hatali',
    korumasiz: 'hata.korumasiz',
    macta: 'hata.macta',
    cokHizli: 'hata.cokHizli'
  };
  function hataMetni(kod) {
    const T = root.T;
    const anahtar = HATA[kod] || 'hata.genel';
    return typeof T === 'function' ? T(anahtar) : anahtar;
  }

  root.Account = {
    durum, oku, sil, helloFields, apply, info, hataMetni
  };
})(typeof self !== 'undefined' ? self : this);
