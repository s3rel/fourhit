/* FourHit - oyuncu hesaplari (sunucu tarafi kalici kayit)
 *
 * NEDEN VAR: kariyer, koleksiyon ve "gunde tek turnuva hakki" daha once
 * yalnizca cihazda (localStorage) duruyordu. Tarayici verisi silinince oyuncu
 * her seyini kaybediyor, hakki da yenileniyordu. Artik asil kayit BURADA.
 *
 * KAYIT MODELI - iki asamali, surtunmesiz:
 *
 *   1. Konuk hesap (otomatik). Oyuncu ilk baglandiginda sunucu bir hesap acar
 *      ve "anahtar" verir; anahtar cihazda durur, oyuncuya hicbir sey sorulmaz.
 *      Ilerleme ilk andan itibaren sunucuda birikir.
 *
 *   2. Hesabi koruma (istege bagli). Oyuncu kullanici adi + sifre belirlerse
 *      ayni hesaba BASKA CIHAZDAN da girebilir. Cihazi kaybetmek artik
 *      hesabi kaybetmek degildir.
 *
 * Anahtar da sifre de duz metin tutulmaz:
 *   - anahtar 32 bayt rastgeledir, SHA-256 ozeti saklanir (tahmin edilemez,
 *     bu yuzden yavas ozet gerekmez)
 *   - sifre insan secimidir, scrypt ile tuzlanip yavaslatilir
 *
 * DEPOLAMA: tek bir JSON dosyasi. Veritabani kurmaya deger bir yuk yok
 * (binlerce hesap, saniyede birkac yazma). Yazma once gecici dosyaya yapilir,
 * sonra rename edilir: surec ortasinda olse bile dosya yarim kalmaz.
 */
'use strict';

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const Career = require('../client/js/career.js');

const SURUM = 1;
const AD_SINIR = 16;
const KULLANICI_SINIR = 16;
const ANAHTAR_SINIR = 5;        // bir hesapta en fazla kac cihaz anahtari
const GUN_SINIR = 400;          // gunluk kayitlar sonsuza kadar birikmesin
const YAZMA_GECIKME_MS = 1500;  // ardi ardina gelen degisiklikler tek yazmada

/* ---------------------------------------------------------------- yardimci */

function sha(s) { return crypto.createHash('sha256').update(String(s)).digest('hex'); }
function rnd(n) { return crypto.randomBytes(n).toString('hex'); }

/* Zamanlamadan bilgi sizmasin diye sabit surede karsilastirma. */
function esit(a, b) {
  const x = Buffer.from(String(a || ''));
  const y = Buffer.from(String(b || ''));
  if (x.length !== y.length) return false;
  return crypto.timingSafeEqual(x, y);
}

function sifreOzet(pass, salt) {
  const s = salt || rnd(16);
  return { salt: s, hash: crypto.scryptSync(String(pass), s, 32).toString('hex') };
}

function temizAd(s) {
  return String(s || '').replace(/[\u0000-\u001f]/g, '').trim().slice(0, AD_SINIR);
}

/* Kullanici adi benzersizdir ve buyuk/kucuk harf ayirt etmez.
 * Turkce 'i' tuzagina dusmemek icin ASCII'ye sabitlenir: yalnizca harf,
 * rakam, alt cizgi ve nokta kabul edilir. */
function kullaniciAnahtari(s) {
  return String(s || '').trim().toLowerCase().slice(0, KULLANICI_SINIR);
}
function kullaniciGecerli(s) {
  return /^[a-z0-9._]{3,16}$/.test(kullaniciAnahtari(s));
}
function sifreGecerli(s) {
  return typeof s === 'string' && s.length >= 4 && s.length <= 64;
}

/* ------------------------------------------------------------------ hesap */

function bosHesap(id, name, color) {
  const now = Date.now();
  return {
    id,
    name: temizAd(name) || 'OYUNCU',
    color: color || null,
    user: null,                 // sifre belirlendiyse giris adi
    pass: null,                 // { salt, hash }
    keys: [],                   // cihaz anahtarlarinin SHA-256 ozetleri
    xp: 0,
    cups: {},                   // { kupaId: adet }
    days: {},                   // { "2026-03-12": { girdi, kupa } }
    stats: {
      mac: 0, galip: 0,
      turnuva: 0, turnuvaGalip: 0,
      ceyrek: 0, yari: 0, final: 0,
      enIyiSeri: 0, seri: 0
    },
    created: now,
    seen: now
  };
}

/* Istemciye gonderilen gorunum: gizli alanlar (anahtar ozeti, sifre) CIKAR. */
function gorunum(a) {
  const lv = Career.levelFromXp(a.xp);
  return {
    id: a.id,
    name: a.name,
    user: a.user,
    korumali: !!a.pass,
    xp: a.xp,
    level: lv.level,
    cups: a.cups,
    days: a.days,
    stats: a.stats,
    created: a.created
  };
}

/* ------------------------------------------------------------------ depo */

function open(opts) {
  const o = opts || {};
  const file = o.file || path.resolve(__dirname, 'data', 'accounts.json');
  const log = o.log || function () {};

  const byId = new Map();       // id            -> hesap
  const byKey = new Map();      // anahtar ozeti -> hesap
  const byUser = new Map();     // kullanici adi -> hesap

  let kirli = false, yazmaTimer = null, yaziliyor = false;

  /* -------------------------------------------------------------- okuma */

  function yukle() {
    let raw = null;
    try { raw = fs.readFileSync(file, 'utf8'); }
    catch (e) {
      if (e.code !== 'ENOENT') log('hesap dosyasi okunamadi:', e.message);
      // Yarim kalmis bir yazmadan artan gecici dosya varsa son care olarak o
      try { raw = fs.readFileSync(file + '.tmp', 'utf8'); log('gecici hesap dosyasindan kurtarildi'); }
      catch (e2) { return; }
    }
    let o2 = null;
    try { o2 = JSON.parse(raw); }
    catch (e) { log('hesap dosyasi bozuk, yedeklenip sifirlaniyor'); yedekle(raw); return; }
    if (!o2 || !Array.isArray(o2.accounts)) return;
    for (const a of o2.accounts) ekle(duzelt(a));
    log('hesaplar yuklendi:', byId.size);
  }

  function yedekle(raw) {
    try { fs.writeFileSync(file + '.bozuk-' + Date.now(), raw); } catch (e) {}
  }

  /* Eski ya da elle bozulmus kayitlari guvenli bicime cevirir. */
  function duzelt(a) {
    const h = bosHesap(a.id || ('h' + rnd(6)), a.name, a.color);
    h.user = a.user ? kullaniciAnahtari(a.user) : null;
    h.pass = (a.pass && a.pass.salt && a.pass.hash) ? a.pass : null;
    h.keys = Array.isArray(a.keys) ? a.keys.slice(0, ANAHTAR_SINIR) : [];
    h.xp = Math.max(0, Number(a.xp) || 0);
    h.cups = (a.cups && typeof a.cups === 'object') ? a.cups : {};
    h.days = (a.days && typeof a.days === 'object') ? a.days : {};
    h.stats = Object.assign(h.stats, a.stats || {});
    h.created = Number(a.created) || Date.now();
    h.seen = Number(a.seen) || h.created;
    return h;
  }

  function ekle(a) {
    byId.set(a.id, a);
    for (const k of a.keys) byKey.set(k, a);
    if (a.user) byUser.set(a.user, a);
    return a;
  }

  /* -------------------------------------------------------------- yazma */

  function isaretle() {
    kirli = true;
    if (yazmaTimer) return;
    yazmaTimer = setTimeout(() => { yazmaTimer = null; flush(); }, YAZMA_GECIKME_MS);
    if (yazmaTimer.unref) yazmaTimer.unref();
  }

  /* Once .tmp dosyasina yazilir, sonra rename edilir. rename ayni dosya
   * sisteminde atomiktir: okuyan taraf ya eski ya yeni dosyayi gorur, yarim
   * dosyayi asla gormez. */
  function flush() {
    if (!kirli || yaziliyor) return false;
    yaziliyor = true;
    kirli = false;
    try {
      fs.mkdirSync(path.dirname(file), { recursive: true });
      const veri = JSON.stringify({ v: SURUM, saved: Date.now(), accounts: Array.from(byId.values()) });
      fs.writeFileSync(file + '.tmp', veri);
      fs.renameSync(file + '.tmp', file);
      return true;
    } catch (e) {
      kirli = true;                       // bir dahaki sefere yine denensin
      log('hesaplar yazilamadi:', e.message);
      return false;
    } finally { yaziliyor = false; }
  }

  /* ----------------------------------------------------------- hesap acma */

  function anahtarVer(a) {
    const key = rnd(32);
    const ozet = sha(key);
    a.keys.push(ozet);
    while (a.keys.length > ANAHTAR_SINIR) byKey.delete(a.keys.shift());
    byKey.set(ozet, a);
    isaretle();
    return key;
  }

  function create(name, color) {
    let id;
    do { id = 'h' + rnd(6); } while (byId.has(id));
    const a = ekle(bosHesap(id, name, color));
    const key = anahtarVer(a);
    isaretle();
    return { acc: a, key };
  }

  /* Cihaz anahtariyla giris. Anahtar yanlissa null doner; cagiran taraf yeni
   * bir konuk hesap acar (oyuncu hicbir zaman kapida kalmaz). */
  function auth(id, key) {
    if (!id || !key) return null;
    const a = byKey.get(sha(key));
    if (!a || a.id !== id) return null;
    a.seen = Date.now();
    isaretle();
    return a;
  }

  /* ------------------------------------------------------ hesabi koruma */

  /* Konuk hesaba kullanici adi + sifre baglar. Hesabin kendisi degismez:
   * biriken puan, kupa ve gunluk hak oldugu gibi kalir. */
  function claim(a, user, pass) {
    if (!a) return { err: 'hesap' };
    if (a.pass) return { err: 'zaten' };
    const u = kullaniciAnahtari(user);
    if (!kullaniciGecerli(u)) return { err: 'kullanici' };
    if (!sifreGecerli(pass)) return { err: 'sifre' };
    if (byUser.has(u)) return { err: 'dolu' };
    a.user = u;
    a.pass = sifreOzet(pass);
    byUser.set(u, a);
    isaretle();
    return { ok: true, acc: a };
  }

  /* Baska cihazdan giris: dogrulanirsa O CIHAZA yeni bir anahtar verilir.
   * Eski cihazin anahtari gecerli kalir (sinir ANAHTAR_SINIR). */
  function login(user, pass) {
    const u = kullaniciAnahtari(user);
    const a = byUser.get(u);
    // Kullanici yoksa da scrypt calistirilir: "bu ad var mi" sorusu cevabin
    // SURESINDEN anlasilmasin.
    const ref = (a && a.pass) ? a.pass : sifreOzet('x', 'tuz');
    const den = sifreOzet(pass, ref.salt);
    if (!a || !a.pass || !esit(den.hash, ref.hash)) return { err: 'hatali' };
    a.seen = Date.now();
    const key = anahtarVer(a);
    return { ok: true, acc: a, key };
  }

  /* Sifre degistirme: eskisini bilmek gerekir. */
  function changePass(a, oldPass, newPass) {
    if (!a || !a.pass) return { err: 'korumasiz' };
    const den = sifreOzet(oldPass, a.pass.salt);
    if (!esit(den.hash, a.pass.hash)) return { err: 'hatali' };
    if (!sifreGecerli(newPass)) return { err: 'sifre' };
    a.pass = sifreOzet(newPass);
    isaretle();
    return { ok: true };
  }

  /* Bu cihazin anahtarini iptal eder (CIKIS). Hesap ve diger cihazlar durur. */
  function revoke(a, key) {
    if (!a || !key) return false;
    const h = sha(key);
    const i = a.keys.indexOf(h);
    if (i < 0) return false;
    a.keys.splice(i, 1);
    byKey.delete(h);
    isaretle();
    return true;
  }

  function rename(a, name) {
    const n = temizAd(name);
    if (!a || !n || n === a.name) return false;
    a.name = n;
    isaretle();
    return true;
  }

  function setColor(a, color) {
    if (!a || !color || a.color === color) return false;
    a.color = color;
    isaretle();
    return true;
  }

  /* ------------------------------------------------------------- ilerleme */

  /* Puani SUNUCU verir: istemci yalnizca olayin adini soyler, miktari
   * Career.xpFor belirler (bkz. client/js/career.js). */
  function addXp(a, reason, level) {
    if (!a) return null;
    const n = Career.xpFor(reason, a.xp, level);
    if (!n) return null;
    const onceki = Career.levelFromXp(a.xp).level;
    a.xp += n;
    isaretle();
    const sonra = Career.levelFromXp(a.xp);
    return {
      gain: n, reason: reason,
      xp: a.xp, level: sonra.level,
      leveledUp: sonra.level > onceki, from: onceki,
      tier: Career.tierOf(sonra.level),
      tierUp: Career.tierOf(sonra.level).id > Career.tierOf(onceki).id,
      into: sonra.into, need: sonra.need, pct: sonra.pct
    };
  }

  function awardCup(a, cupId) {
    if (!a || !cupId) return 0;
    a.cups[cupId] = (a.cups[cupId] | 0) + 1;
    isaretle();
    return a.cups[cupId];
  }

  /* --------------------------------------------------- gunluk turnuva hakki
   *
   * Hak artik HESABA baglidir, cihaza degil: tarayici verisini silmek ya da
   * ikinci bir sekme acmak yeni hak kazandirmaz. */
  function canEnter(a, dayKey) {
    if (!a) return true;
    return !a.days[dayKey];
  }

  function markEntered(a, dayKey) {
    if (!a || !dayKey) return null;
    if (!a.days[dayKey]) {
      a.days[dayKey] = { girdi: true, at: Date.now() };
      a.stats.turnuva++;
    }
    budaGunler(a);
    isaretle();
    return a.days[dayKey];
  }

  function markWon(a, dayKey, cupId) {
    if (!a || !dayKey) return 0;
    a.days[dayKey] = Object.assign({ girdi: true, at: Date.now() }, a.days[dayKey], { kupa: cupId });
    a.stats.turnuvaGalip++;
    isaretle();
    return awardCup(a, cupId);
  }

  function budaGunler(a) {
    const keys = Object.keys(a.days);
    if (keys.length <= GUN_SINIR) return;
    keys.sort();
    for (const k of keys.slice(0, keys.length - GUN_SINIR)) delete a.days[k];
  }

  function recordMatch(a, won) {
    if (!a) return;
    a.stats.mac++;
    if (won) {
      a.stats.galip++;
      a.stats.seri++;
      if (a.stats.seri > a.stats.enIyiSeri) a.stats.enIyiSeri = a.stats.seri;
    } else a.stats.seri = 0;
    isaretle();
  }

  function recordStage(a, stage) {
    if (!a || !stage) return;
    if (stage === 'ceyrek') a.stats.ceyrek++;
    else if (stage === 'yari') a.stats.yari++;
    else if (stage === 'final') a.stats.final++;
    isaretle();
  }

  /* ----------------------------------------------- ilk aktarma (gecis)
   *
   * Hesap sistemi gelmeden once oynamis oyuncunun cihazindaki ilerlemesi
   * kaybolmasin diye BIR KEZ aktarilir. Yalnizca HENUZ HIC OYNANMAMIS bir
   * hesaba uygulanir, boylece sunucudaki kayit istemciden ezilemez. */
  function migrate(a, snap) {
    if (!a || !snap || a.xp > 0 || Object.keys(a.cups).length) return false;
    a.xp = Math.max(0, Math.min(Number(snap.xp) || 0, 5000000));
    if (snap.cups && typeof snap.cups === 'object') {
      for (const k of Object.keys(snap.cups).slice(0, 60)) {
        a.cups[String(k).slice(0, 12)] = Math.max(0, Math.min(snap.cups[k] | 0, 999));
      }
    }
    if (snap.days && typeof snap.days === 'object') {
      for (const k of Object.keys(snap.days).slice(0, GUN_SINIR)) {
        const d = snap.days[k];
        if (d && typeof d === 'object') {
          a.days[String(k).slice(0, 10)] = {
            girdi: true,
            at: Number(d.at) || Date.now(),
            kupa: d.kupa ? String(d.kupa).slice(0, 12) : undefined
          };
        }
      }
    }
    if (snap.stats && typeof snap.stats === 'object') {
      for (const k of Object.keys(a.stats)) {
        a.stats[k] = Math.max(0, Math.min(Number(snap.stats[k]) || 0, 1000000));
      }
    }
    isaretle();
    return true;
  }

  /* ------------------------------------------------------------- siralama */

  /* En yuksek puanli oyuncular. Liste kucuk oldugu icin her istekte
   * hesaplanir; binlerce hesapta bile milisaniyelik is. */
  function top(n, dayKey) {
    const liste = Array.from(byId.values())
      .filter(a => a.xp > 0)
      .sort((x, y) => y.xp - x.xp || x.created - y.created)
      .slice(0, Math.max(1, Math.min(100, n || 50)));
    return liste.map((a, i) => {
      const lv = Career.levelFromXp(a.xp);
      const kupaSayisi = Object.values(a.cups).reduce((t, v) => t + (v | 0), 0);
      return {
        sira: i + 1,
        id: a.id,
        name: a.name,
        level: lv.level,
        tier: Career.tierOf(lv.level).name,
        xp: a.xp,
        cups: kupaSayisi,
        farkli: Object.keys(a.cups).length,
        turnuva: a.stats.turnuvaGalip | 0,
        bugun: dayKey ? !!a.days[dayKey] : false
      };
    });
  }

  function rankOf(a) {
    if (!a || !a.xp) return 0;
    let n = 1;
    for (const o2 of byId.values()) if (o2.xp > a.xp) n++;
    return n;
  }

  function stats() {
    let korumali = 0, aktif = 0;
    const gun = Date.now() - 86400000;
    for (const a of byId.values()) { if (a.pass) korumali++; if (a.seen > gun) aktif++; }
    return { toplam: byId.size, korumali, aktif24: aktif };
  }

  yukle();

  return {
    file,
    create, auth, claim, login, changePass, revoke, rename, setColor,
    addXp, awardCup, recordMatch, recordStage,
    canEnter, markEntered, markWon, migrate,
    top, rankOf, stats, flush, gorunum,
    get size() { return byId.size; },
    byId: (id) => byId.get(id) || null
  };
}

module.exports = { open, gorunum, kullaniciGecerli, sifreGecerli, kullaniciAnahtari };
