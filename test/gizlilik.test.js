/* FourHit - gizlilik.html <-> i18n sozlugu baglanti ve yazim/bicim testi
 *
 *   node test/gizlilik.test.js
 *
 * Gorev 0 (onceki adim) gizlilik.html'in gorunur Turkce metnini ASCII'ye
 * DUZLENMEMIS dogru harflerle onarmisti ve bu dosya o korumayi dogrudan
 * HTML uzerinde taariyordu. Gorev 1 (bu adim) sayfayi i18n'e bagladi:
 * gorunur TUM metin artik `data-i18n` uzerinden `client/js/i18n.js`
 * icindeki `gizlilik.*` anahtarlarindan geliyor; HTML'de kalan yedek
 * (JS'siz) icerik artik INGILIZCE (K2 - oyunun ana dili). Turkce metin
 * KAYBOLMADI: AYNEN sozluge tasindi. Bu yuzden DUZLESTIRME koruma taramasi
 * da HTML'den sozlugun `gizlilik.*` tr degerlerine TASINDI (K3) - koruma
 * ayni gucte, yalnizca BAKTIGI yer degisti.
 *
 * NOT: bu dosyanin KENDISI ASCII Turkcedir (depo kurali, bkz. test/magaza
 * .test.js). Sozlukten okunan tr degerleri GERCEK UTF-8 karakterle
 * yazilmistir; kod icinde dogru harfli dizgiler kacis dizisi / String.
 * fromCharCode yardimciyla kurulur (asagida kod() helper'i).
 */
'use strict';

const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const KOK = path.join(__dirname, '..');
const DOSYA = path.join(KOK, 'client', 'gizlilik.html');
const TAMPON = fs.readFileSync(DOSYA);
const HAM = TAMPON.toString('utf8');

/* Sozlugu (M nesnesini) ham i18n.js metninden okur. test/i18n.test.js'teki
 * sozluk() ile AYNI AMACA hizmet eder (M'i disariya aktarmayan bir IIFE'den
 * cekmek) ama KASITLI OLARAK ayri yazildi - iki dosya birbirinden BAGIMSIZ
 * calisabilmeli (biri bozulursa digeri yine de M'i okuyabilsin). */
function i18nSozlugu() {
  const kaynak = fs.readFileSync(path.join(KOK, 'client', 'js', 'i18n.js'), 'utf8');
  const bas = kaynak.indexOf('const M = {');
  const son = kaynak.indexOf('\n  };', bas);
  assert.ok(bas > 0 && son > bas, 'i18n.js icinde sozluk blogu bulunamadi');
  const kutu = {};
  vm.createContext(kutu);
  vm.runInContext(kaynak.slice(bas, son + 4) + '\nthis.M = M;', kutu);
  return kutu.M;
}

const M = i18nSozlugu();

/* Sozlukteki 'gizlilik.' onekli anahtarlar, TANIMLANDIKLARI SIRAYLA. Bu
 * sira onemli: ANLAM KORUNUMU kanitinda (bkz. rapor) sozluk degerleri bu
 * sirayla birlestirilip sayfanin ORIJINAL (Gorev 0 oncesi) gorunur metniyle
 * sozcuk sozcuk karsilastirildi. Object.keys sirasi insertion-order oldugu
 * icin (string anahtarlar), bu liste i18n.js'teki yazim sirasiyla ayni. */
const GIZLILIK_ANAHTARLARI = Object.keys(M).filter(a => a.startsWith('gizlilik.'));

test('i18n.js icinde en az bir gizlilik.* anahtari var (sozluk okuma calisiyor)', () => {
  assert.ok(GIZLILIK_ANAHTARLARI.length >= 30,
    'beklenenden az gizlilik.* anahtari bulundu: ' + GIZLILIK_ANAHTARLARI.length);
});

/* Kod noktasindan tek karakter kurar (bkz. dosya basindaki ASCII-Turkce
 * aciklamasi). kod(0x15f) -> s-cedilla kucuk, kod(0x131) -> noktasiz kucuk
 * i, kod(0xfc) -> u-umlaut, kod(0x11f) -> g-breve, kod(0xe7) -> c-cedilla,
 * kod(0xf6) -> o-umlaut, kod(0x130) -> noktali BUYUK I, kod(0x15e) -> buyuk
 * S-cedilla, kod(0x11e) -> buyuk G-breve. */
function kod(kodNoktasi) {
  return String.fromCharCode(kodNoktasi);
}

/* Yerel-dogru kucultme (bkz. ayrintili gerekce: test/magaza.test.js ve bu
 * dosyanin ASCII-oncesi surumu). Duz .toLowerCase() Turkce icin YANLIS
 * sonuc verir. */
function trKucult(metin) {
  return metin.toLocaleLowerCase('tr');
}

/* Regex ozel karakterlerini kacirir (bicim dizgisi dogrudan RegExp ile
 * kuruluyor; ileride regex meta karakteri tasiyan bir giris eklenirse
 * kacissiz SESSIZCE yanlis eslesirdi). */
function kacir(bicim) {
  return bicim.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/* Sozcuk sinirli eslesme. \b JS'de yalnizca ASCII sozcuk karakterine gore
 * calisir; Turkce ozel harfler \w sayilmaz - bu yuzden \b pratikte TAM
 * istedigimiz seyi yapar (bkz. asagidaki uzun gerekce, test/gizlilik
 * .test.js'in onceki (Gorev 0) surumunden tasindi). */
function bicimGectiMi(metin, bicim) {
  return new RegExp('\\b' + kacir(bicim) + '\\b').test(metin);
}

/* HER IKI kucultmeyle tara: tr-locale (dogru yazilmis metni dogru kucultur)
 * VE yerel-bagimsiz (ASCII'ye duzlenmis BUYUK metni dogru kucultur). Biri
 * olmadan diger tek basina kacirir (bkz. Gorev 0 raporu, "kapanis
 * duzeltmesi"). */
function herhangiBirKucultmedeGectiMi(metin, bicim) {
  return bicimGectiMi(trKucult(metin), bicim) || bicimGectiMi(metin.toLowerCase(), bicim);
}

/* --------------------------------------------------------------------
 * K3: DUZLESTIRME KORUMASI - artik sozlugun gizlilik.* TR DEGERLERINE
 * bakiyor, HTML'e degil. Liste Gorev 0'daki DUZLENMIS_BICIMLER'in TAMAMI
 * TASINDI (ayni gucte): hicbir aday "artik metinde gecmiyor" gerekcesiyle
 * CIKARILMADI.
 *
 * DUZELTME TURU 1 KAYDI: ilk surumde 'baglanti', 'kayitlar', 'mesajlari'
 * YANLISLIKLA cikarilmisti ("sozluge tasinan metinde gecmeyenler atildi"
 * iddiasiyla) - bu iddia YANLISTI: ucunun de dogru karsiligi
 * (gizlilik.gunlukMetin: "Baglanti kurulurken olusan teknik kayitlar
 * (zaman, hata mesajlari, IP adresi)...") sozlukte GERCEKTEN duruyor ve
 * ucu de ozel harf tasiyor. Inceleyici izole olcumle yakaladi: bu uc
 * sozcuk listeden eksikken sozluk degerinde bilerek duzlestirilince test
 * SESSIZ KALIYORDU (14/14 gecti), oysa AYNI duzlestirme TABAN HTML'e
 * (2cd26da) uygulandiginda DUSUYORDU - yani bu sabah kapatilan kural
 * ihlalinin bir parcasi, liste daraltilarak GERI ACILMISTI. Ucu de geri
 * eklendi; bugunku dogru metinde yanlis alarm URETMEDIKLERI AYRICA
 * dogrulandi (olcum: uc aday da su anki dogru yazimda eslesmiyor).
 * -------------------------------------------------------------------- */
const GIZLILIK_TR_METIN = GIZLILIK_ANAHTARLARI.map(a => M[a].tr).join(' ');

const DUZLENMIS_BICIMLER = [
  'politikasi',        /* politikasi -> politikas + kod(0x131) */
  'topladigi',          /* topladigi -> toplad + kod(0x131) + kod(0x11f) + kod(0x131) */
  'degistirilebilir',    /* degistirilebilir -> de + kod(0x11f) + i + kod(0x15f) + tirilebilir */
  'sifre',                 /* sifre -> kod(0x15f) + ifre */
  'kisisel',                /* kisisel -> ki + kod(0x15f) + isel */
  'yalnizca',                /* yalnizca -> yaln + kod(0x131) + zca */
  'gunlukleri',               /* gunlukleri -> g + kod(0xfc) + nl + kod(0xfc) + kleri */
  'baglanti',                  /* baglanti -> ba + kod(0x11f) + lant + kod(0x131) (duzeltme turu 1'de geri eklendi) */
  'kayitlar',                   /* kayitlar -> kay + kod(0x131) + tlar (duzeltme turu 1'de geri eklendi) */
  'mesajlari',                   /* mesajlari -> mesajlar + kod(0x131) (duzeltme turu 1'de geri eklendi) */
  'hesabinizda',               /* hesabinizda -> hesab + kod(0x131) + n + kod(0x131) + zda */
  'cihazinizda',                /* cihazinizda -> cihaz + kod(0x131) + n + kod(0x131) + zda */
  'kullanici',                   /* kullanici -> kullan + kod(0x131) + c + kod(0x131) */
  'iletisim',                      /* iletisim -> ileti + kod(0x15f) + im */
  'saklanir',                       /* saklanir -> saklan + kod(0x131) + r */
  'icin',                            /* icin -> + kod(0xe7) + in */
  'gordugu',                          /* gordugu -> g + kod(0xf6) + rd + kod(0xfc) + + kod(0x11f) + u */
  'adiniz',                            /* adiniz -> ad + kod(0x131) + n + kod(0x131) + z */
  'istediginiz',                        /* istediginiz -> istedi + kod(0x11f) + iniz */
  'kazanilan',                           /* kazanilan -> kazan + kod(0x131) + lan */
  'katilimlari',                          /* katilimlari -> kat + kod(0x131) + l + kod(0x131) + mlar + kod(0x131) */
  'turetilmez',                            /* turetilmez -> t + kod(0xfc) + retilmez */
  'paylasilmaz',                            /* paylasilmaz -> payla + kod(0x15f) + + kod(0x131) + lmaz */
  'calismasini',                             /* calismasini -> + kod(0xe7) + al + kod(0x131) + + kod(0x15f) + mas + kod(0x131) + n + kod(0x131) */
  'kotuye',                                   /* kotuye -> k + kod(0xf6) + t + kod(0xfc) + ye */
  'guncelleme',                                /* guncelleme -> g + kod(0xfc) + ncelleme */
  'aralik',                                     /* aralik -> aral + kod(0x131) + k */
  'ucuncu',                                      /* ucuncu -> + kod(0xfc) + + kod(0xe7) + + kod(0xfc) + ncu */
  'numarasi',                                     /* numarasi -> numaras + kod(0x131) */
  'tanimlayicilari',                               /* tanimlayicilari -> tan + kod(0x131) + mlay + kod(0x131) + c + kod(0x131) + lar + kod(0x131) */
  'kimligi',                                        /* kimligi -> kiml + kod(0x11f) + i */
  'icerik',                                          /* icerik -> + kod(0xe7) + erik */
  'tasarim',                                          /* tasarim -> tasar + kod(0x131) + m */
  'cocuklar',                                          /* cocuklar -> + kod(0xe7) + ocuklar */
  'mac',                                                /* mac -> ma + kod(0xe7) */
  'calismasi',                                           /* calismasi -> + kod(0xe7) + al + kod(0x131) + + kod(0x15f) + mas + kod(0x131) */
  'guvenlik',                                             /* guvenlik -> g + kod(0xfc) + venlik - metinde gecmiyor, bedava koruma */
  'don',                                                   /* don -> d + kod(0xf6) + n */
  'yas',                                                    /* yas -> ya + kod(0x15f) - "Yasal" ile cakismasin diye sozcuk siniri sart */
  'degisiklik',                                              /* degisiklik -> de + kod(0x11f) + i + kod(0x15f) + iklik */
  'silinecegi',                                               /* silinecegi -> silinece + kod(0x11f) + i */
  'gelistirilir'                                                /* gelistirilir -> geli + kod(0x15f) + tirilir */
];

/* NOT: 'tutulur', 'engellemek', 'olursa' gibi dogru Turkce yazimlarinda
 * HICBIR ozel harf TASIMAYAN bicimler listeye BILEREK KONMAZ (Gorev 0'daki
 * gerekceyle ayni): her zaman eslesirler ve her zaman yanlis alarm
 * verirler, cunku duzeltilecek bir sey yoktur. */

test('sozluge tasinan gizlilik.* TR metninde ASCII duzlenmis Turkce bicim yok', () => {
  for (const bicim of DUZLENMIS_BICIMLER) {
    assert.ok(!herhangiBirKucultmedeGectiMi(GIZLILIK_TR_METIN, bicim),
      'gizlilik.* TR metninde ASCII duzlenmis bicim gecti (tr-locale ya da ' +
      'yerel-bagimsiz kucultmede): "' + bicim + '"');
  }
});

/* GERILEME: tr-locale kucultme, dogru yazilmis BUYUK harfli Turkce
 * basliklari yanlislikla ascii-duzlenmis bicimlerden biriyle AYNI sonuca
 * INDIRGEMEMELI. Basliklar sozlukten OKUNUR (elle yeniden yazilmaz) ki
 * sozlukteki gercek deger degisirse bu test de otomatik guncel kalsin. */
test('tr kucultme, sozlukteki BUYUK harfli basliklari yanlis bicime indirgemiyor', () => {
  const baslikAnahtarlari = ['gizlilik.baslik', 'gizlilik.topBaslik', 'gizlilik.depoBaslik',
    'gizlilik.sohbetBaslik', 'gizlilik.cocukBaslik', 'gizlilik.haklarBaslik',
    'gizlilik.iletisimBaslik', 'gizlilik.degisiklikBaslik'];
  for (const anahtar of baslikAnahtarlari) {
    const baslik = M[anahtar].tr;
    assert.ok(baslik && baslik === baslik.toUpperCase(), anahtar + ' buyuk harfli olmali: ' + baslik);
    /* notEqual kontrolu yalniz basligin ASCII 'I' tasidigi durumda anlamli:
     * 'I' tasimayan bir baslikta (orn. "COCUKLAR") iki kucultme zaten AYNI
     * sonucu verir (ayirt edici bir sey yok test edilecek) - bu durumda
     * assert.notEqual HER ZAMAN patlar ve yanlis alarm olur. 'I' tasiyan
     * basliklarda (GIZLILIK POLITIKASI, TOPLANAN VERILER, HAKLARINIZ VE
     * VERI SILME, ILETISIM) ise iki kucultme GERCEKTEN ayrisir ve bu fark
     * burada dogrulanir. */
    if (baslik.includes('I')) {
      const dogruKucultme = trKucult(baslik);
      const yanlisKucultme = baslik.toLowerCase();
      assert.notEqual(dogruKucultme, yanlisKucultme,
        '"' + baslik + '" (' + anahtar + ') icin tr-locale kucultme ile yerel-bagimsiz ' +
        'kucultme AYNI cikti - Turkce I/i sorunu bu testte ayirt edilmiyor');
    }
    for (const bicim of DUZLENMIS_BICIMLER) {
      assert.ok(!herhangiBirKucultmedeGectiMi(baslik, bicim),
        '"' + baslik + '" (' + anahtar + ', iki kucultmeyle de) bir ASCII duzlenmis ' +
        'bicimi ("' + bicim + '") sozcuk olarak icermemeli');
    }
  }
});

/* POZITIF KONTROL: sozluge tasinan TR metin bastan ASCII'ye duzlenmis
 * olsaydi bu sayim 0 olurdu.
 *
 * DUZELTME TURU 1: ESIK ilk surumde 60'a GEVSETILMISTI, gerekcesi "metin
 * artik parcalara bolundu, HTML govdesiyle ayni uzunlukta degil" idi - bu
 * OLCULMEDEN yazilmis, OLGUSAL OLARAK YANLIS bir gerekceydi. Olcum (taban
 * commit 2cd26da'nin gorunur metni - govde + meta description - ile
 * bugunku sozluk degeri karsilastirilarak yapildi): taban HTML'de 237,
 * sozlukteki gizlilik.* tr metninde 236 ozel karakter - fark yalnizca 1
 * (parcalamanin pratik etkisi neredeyse SIFIR). 236'ya karsi esik 60
 * birakmak metnin ~%75'i duzlense bile testin SESSIZ kalmasi demekti.
 * Esik 200'e cekildi: 236 olcumune gore rahat ama gercekci bir pay. */
test('sozluge tasinan TR metin yeterli sayida Turkce ozel karakter iceriyor (pozitif kontrol)', () => {
  const OZEL_KODLAR = [0x15f, 0x11f, 0x131, 0x130, 0xf6, 0xfc, 0xe7, 0x15e, 0x11e, 0xd6, 0xdc, 0xc7];
  const ozelRegex = new RegExp('[' + OZEL_KODLAR.map(kod).join('') + ']', 'g');
  const ESIK = 200;
  const eslesmeler = GIZLILIK_TR_METIN.match(ozelRegex) || [];
  assert.ok(eslesmeler.length >= ESIK,
    'gizlilik.* TR metninde en az ' + ESIK + ' Turkce ozel karakter beklenir, ' +
    eslesmeler.length + ' bulundu - metin ASCII\'ye duzlenmis olabilir');
});

/* Sozluk degerleri gercek JS dizgileridir, HTML degil - normalde icinde
 * HTML varligi (&uuml; gibi) olmamali. Yine de Gorev 0'daki deligin
 * (yanlis kacis yontemi) sozluge tasinirken geri gelmedigini dogrulamak
 * icin ayni kontrol burada da tutulur (ucuz, zararsiz bir ag). */
test('sozluge tasinan TR metinde HTML varlik kacisi yok', () => {
  const varlikRegex = /&(#x?[0-9a-fA-F]+|[a-zA-Z]+);/g;
  const bulunanlar = GIZLILIK_TR_METIN.match(varlikRegex) || [];
  assert.deepStrictEqual(bulunanlar, [],
    'gizlilik.* TR degerlerinde HTML varlik kacisi bulundu: ' + bulunanlar.join(', ') +
    ' - sozluk degeri gercek karakter tasimali, kacis degil');
});

/* --------------------------------------------------------------------
 * K4: de/es BILEREK YOK - bu testte ACIKCA belgelenir (brief'in istedigi
 * gibi). test/i18n.test.js'teki BEKLEYEN_CEVIRI listesi ayni gercegi
 * ayrica, tek tek anahtar adiyla dogrular (curume testiyle birlikte);
 * burasi sadece gizlilik.* acisindan hizli bir ozet.
 * -------------------------------------------------------------------- */
test('gizlilik.* anahtarlarinda de/es BILEREK yok (K4), en ve tr dolu', () => {
  for (const anahtar of GIZLILIK_ANAHTARLARI) {
    const satir = M[anahtar];
    assert.ok(satir.en && satir.en.trim(), anahtar + ' icin en bos olmamali');
    assert.ok(satir.tr && satir.tr.trim(), anahtar + ' icin tr bos olmamali');
    assert.strictEqual(satir.de, undefined,
      anahtar + ' icin de alani tanimli - K4 geregi hic yazilmamali (BEKLEYEN_CEVIRI\'ye ' +
      'tasindiysa test/i18n.test.js guncellenmeli)');
    assert.strictEqual(satir.es, undefined,
      anahtar + ' icin es alani tanimli - K4 geregi hic yazilmamali');
  }
});

/* --------------------------------------------------------------------
 * dosya butunlugu (HTML dosyasinin kendisi uzerinde, degismedi)
 * -------------------------------------------------------------------- */

test('dosya okunabiliyor, gecerli UTF-8, BOM yok, CR yok', () => {
  assert.ok(TAMPON.length > 0, 'client/gizlilik.html bos olmamali');
  assert.doesNotThrow(() => {
    new TextDecoder('utf-8', { fatal: true }).decode(TAMPON);
  }, 'client/gizlilik.html gecerli UTF-8 olmali');
  const bomVarMi = TAMPON.length >= 3 &&
    TAMPON[0] === 0xef && TAMPON[1] === 0xbb && TAMPON[2] === 0xbf;
  assert.ok(!bomVarMi, 'client/gizlilik.html BOM ile baslamamali');
  assert.ok(!HAM.includes('\r'), 'client/gizlilik.html LF satir sonu kullanmali, CRLF/CR degil');
});

/* HTML'den gorunur metni cikarir (K1 icin ENGLISH yedek metin), script/
 * style/yorum silinir, meta content ayri yakalanir, geri kalan etiketler
 * silinir. */
function gorunurMetniCikar(ham) {
  let m = ham;
  m = m.replace(/<script[\s\S]*?<\/script>/gi, ' ');
  m = m.replace(/<style[\s\S]*?<\/style>/gi, ' ');
  m = m.replace(/<!--[\s\S]*?-->/g, ' ');
  const metaEslesme = m.match(/<meta\s+name=["']description["']\s+content=["']([^"']*)["']\s*\/?>/i);
  assert.ok(metaEslesme, 'meta name="description" oznitelik kalibiyla eslesmedi');
  const metaIcerik = metaEslesme[1];
  const govdeMetni = m.replace(/<[^>]+>/g, ' ');
  return govdeMetni + ' ' + metaIcerik;
}

const GORUNUR_METIN_EN = gorunurMetniCikar(HAM);

test('HTML yedek (JS\'siz) metinde harf tasiyan HTML varlik referansi yok', () => {
  const IZINLI_VARLIKLAR = new Set(['amp;', 'mdash;', 'ndash;', 'larr;', 'rarr;', 'nbsp;', 'lt;', 'gt;', 'quot;']);
  const varlikRegex = /&(#x?[0-9a-fA-F]+|[a-zA-Z]+);/g;
  let eslesme;
  const bulunanlar = [];
  while ((eslesme = varlikRegex.exec(GORUNUR_METIN_EN)) !== null) {
    const govde = eslesme[0].slice(1);
    if (!IZINLI_VARLIKLAR.has(govde)) bulunanlar.push(eslesme[0]);
  }
  assert.deepStrictEqual(bulunanlar, [],
    'HTML yedek metninde harf tasiyan HTML varlik referansi bulundu: ' + bulunanlar.join(', '));
});

test('yapisal butunluk: lang="en" (K1 yedek dili), charset=utf-8, iletisim adresi yerinde', () => {
  /* K1 karari: JS'siz durumda gorunen yedek icerik Ingilizce (K2), bu
   * yuzden baslangic <html lang> da Ingilizce olmali - gerekce ekran
   * okuyucu telaffuzu ve yedek icerigin GERCEK diliyle <html lang>
   * beyaninin TUTARLI olmasi. (NOT: i18n.js basindaki "BUYUK HARF
   * TUZAGI" notu - text-transform: uppercase + Turkce I/i - BU SAYFADA
   * GECERLI DEGIL: gizlilik.html'in kendi <style> blogunda ve yukledigi
   * css/style.css'teki ucuncu text-transform: uppercase kurali yalnizca
   * .logo / .join-row input / .arena-round secicilerine uygulanir, bu
   * sayfanin siniflari (g-wrap/g-box/g-date/g-back) hicbirine girmez -
   * bu yuzden burada tekrarlanmadi, M4 gerekcesiyle (bkz. rapor) celismesin
   * diye.) uygula() calisma aninda dogru dile gore bunu zaten
   * GUNCELLIYOR. */
  assert.ok(/<html\s+lang=["']en["']/.test(HAM), '<html lang="en"> yerinde olmali (K1 yedek dili)');
  assert.ok(/<meta\s+charset=["']utf-8["']/i.test(HAM), '<meta charset="utf-8"> yerinde olmali');
  assert.ok(HAM.includes('info@asmipos.com'),
    'iletisim adresi info@asmipos.com metinden kaybolmamali');
});

test('teknik terimler bozulmadan duruyor', () => {
  assert.ok(HAM.includes('FourHit'), 'marka adi FourHit degismeden durmali');
  assert.ok(HAM.includes('scrypt'), 'teknik terim scrypt degismeden durmali');
});

/* --------------------------------------------------------------------
 * GOREV 1: i18n BAGLANTISI
 * -------------------------------------------------------------------- */

/* Sayfadaki her data-i18n(-ph/-title) anahtari sozlukte 'en' icin var mi?
 * Eksik anahtar = T() ekranda ham anahtar adini basar (i18n.js:985-988). */
test('sayfadaki her data-i18n anahtarinin sozlukte (en) karsiligi var', () => {
  const eksik = new Set();
  let adet = 0;
  for (const m of HAM.matchAll(/data-i18n(?:-ph|-title)?="([\w.]+)"/g)) {
    adet++;
    if (!M[m[1]] || !M[m[1]].en) eksik.add(m[1]);
  }
  assert.ok(adet >= 35, 'sayfada en az 35 isaretli metin olmali, bulunan: ' + adet);
  assert.deepStrictEqual([...eksik], [],
    'sayfada sozlukte (en icin) olmayan anahtar: ' + [...eksik].join(', '));
});

/* K1: her data-i18n/-ph/-title elemaninin BOS OLMAYAN yedek icerigi var.
 * "<p data-i18n='...'></p>" KABUL EDILMEZ (JS'siz sayfa bos gorunurdu). */
test('K1: her data-i18n isaretli elemanin bos olmayan yedek icerigi var', () => {
  const bos = [];
  /* data-i18n (govde metni), data-i18n-ph (placeholder oznitelik degeri),
   * data-i18n-title (title/aria-label oznitelik degeri) ayri kaliplar. */
  for (const m of HAM.matchAll(/<([a-zA-Z][\w-]*)\s+[^>]*?\bdata-i18n="([\w.]+)"[^>]*>([^<]*)</g)) {
    const [, , anahtar, icerik] = m;
    const temiz = icerik.replace(/&[#\w]+;/g, ' ').replace(/\s+/g, ' ').trim();
    if (!temiz) bos.push(anahtar + ' (govde bos)');
  }
  for (const m of HAM.matchAll(/data-i18n-ph="([\w.]+)"/g)) {
    bos.push(m[1] + ' (data-i18n-ph gizlilik.html\'de beklenmiyordu, bulunduysa icerigi elle dogrula)');
  }
  for (const m of HAM.matchAll(/data-i18n-title="([\w.]+)"/g)) {
    bos.push(m[1] + ' (data-i18n-title gizlilik.html\'de beklenmiyordu, bulunduysa icerigi elle dogrula)');
  }
  /* Bu sayfada ne -ph ne -title kullanilmiyor (giris alani ya da simge-
   * yalniz dugme yok); yukaridaki iki dongu gercekten BOS KALDIGINI
   * (kullanilmadiklarini) dogrular - curume karsiti. */
  const phVeTitleVar = /data-i18n-ph=|data-i18n-title=/.test(HAM.replace(/<!--[\s\S]*?-->/g, ''));
  assert.ok(!phVeTitleVar, 'data-i18n-ph/-title eklenmis - bu testi guncelle (artik beklenen bir sey)');
  assert.deepStrictEqual(bos.filter(b => !b.includes('beklenmiyordu')), [],
    'bos yedek icerikli data-i18n elemani bulundu (K1 ihlali): ' + bos.join(', '));
});

/* TERS YON (K1 + kapsam butunlugu): gizlilik.html'de data-i18n tasimayan
 * GORUNUR metin dugumu KALMADI mi? test/i18n.test.js'teki index.html
 * agac-gezme deseninden ESINLENDI (BIREBIR KOPYA DEGIL): orada once tam
 * bir agac kurulup sonra gezilir, burada TEK GECISTE (regex ile tarama
 * sirasinda) metin dogrudan o anki UST elemana atfedilir - farkli
 * algoritma, ayni amac. */
const METIN_DISI_ETIKET = new Set(['title', 'script', 'style']);
const BOS_ETIKET = new Set(['meta', 'link', 'img', 'br', 'hr', 'input']);

function kacakMetinleriBul(html) {
  const yigin = [{ etiket: '#kok', cevirili: false }];
  const kacaklar = [];
  let i = 0;
  const re = /<!--[\s\S]*?-->|<\/([a-zA-Z][\w-]*)\s*>|<([a-zA-Z][\w-]*)((?:"[^"]*"|'[^']*'|[^>"'])*?)(\/?)>/g;
  let m;
  while ((m = re.exec(html))) {
    const ust = yigin[yigin.length - 1];
    const parca = html.slice(i, m.index);
    i = re.lastIndex;
    if (parca && ust.etiket !== '#kok' && !ust.cevirili && !METIN_DISI_ETIKET.has(ust.etiket)) {
      const temiz = parca.replace(/&[#\w]+;/g, ' ').replace(/\s+/g, ' ').trim();
      if (/[A-Za-z]/.test(temiz)) {
        kacaklar.push('<' + ust.etiket + '> "' + temiz.slice(0, 60) + '"');
      }
    }
    if (m[0].startsWith('<!--')) continue;
    if (m[1]) {
      const kapanan = m[1].toLowerCase();
      for (let k = yigin.length - 1; k > 0; k--) {
        if (yigin[k].etiket === kapanan) { yigin.length = k; break; }
      }
      continue;
    }
    const etiket = m[2].toLowerCase();
    const cevirili = /\bdata-i18n(?:-ph|-title)?\s*=/.test(m[3] || '');
    if (!BOS_ETIKET.has(etiket) && !m[4]) yigin.push({ etiket, cevirili });
  }
  return kacaklar;
}

test('TERS YON: data-i18n tasimayan gorunur metin dugumu kalmadi', () => {
  const kacaklar = kacakMetinleriBul(HAM);
  assert.deepStrictEqual(kacaklar, [],
    'data-i18n tasimayan gorunur metin bulundu:\n  ' + kacaklar.join('\n  '));
});

/* Taramanin kendisi CALISIYOR mu? Kasitli bir kacak uretip yakalandigini
 * dogrula - bos donen bir tarama "hicbir sey yok" ile "tarama bozuk"
 * arasini ayiramaz. */
test('ters yon taramasi gercekten calisiyor (yapma kacak yakalaniyor)', () => {
  const ornek = '<div><p data-i18n="x">Cevirili</p><p>Cevirisiz metin burada</p></div>';
  const bulunan = kacakMetinleriBul(ornek);
  assert.strictEqual(bulunan.length, 1, 'tarama tam olarak bir kacak bulmali: ' + JSON.stringify(bulunan));
  assert.ok(bulunan[0].includes('Cevirisiz metin burada'));

  const temiz = '<div><p data-i18n="x">Hepsi cevirili</p><title>Baslik sayilmaz</title><script>var a="js metni";</script></div>';
  assert.deepStrictEqual(kacakMetinleriBul(temiz), [], 'title/script metni kacak sayilmamali');
});
