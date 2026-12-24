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
 * SONRAKI ADIM (de/es ceviri turu): o gorevde BILEREK bos birakilan de ve
 * es degerleri 42 anahtarin tamami icin dolduruldu. Bu dosyadaki "de/es
 * tanimli OLMAMALI" iddiasi TERSINE cevrildi ve tr korumasinin DENGI bir
 * koruma de/es icin de eklendi (ozel karakter pozitif kontrolu, HTML
 * varlik yasagi, Ispanyolca icin aksan dusurme taramasi). Almanca'da
 * aksan dusurme KARA LISTESI bilerek YAZILMADI - gerekcesi ilgili bolumde.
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
 * K4 KAPANDI: de/es ARTIK VAR.
 *
 * Gorev 1'de alinan K4 karari de/es'i BILEREK bos birakmisti ("bu HUKUKI
 * bir metin, kendi inceleme turunu hak ediyor") ve bu dosya o kararin
 * BEKCISIYDI: "de alani tanimli OLMAMALI" diye dogruluyordu. O tur
 * yapildi - 42 gizlilik.* anahtarinin tamami Almanca ve Ispanyolca
 * ceviriyi aldi. Iddia bu yuzden GERCEGE UYDURULDU ve TERSINE cevrildi:
 * artik dort dilin de DOLU oldugu dogrulaniyor. test/i18n.test.js'teki
 * BEKLEYEN_CEVIRI listesi de ayni gercekle bosaltildi (gerekcesi orada).
 * -------------------------------------------------------------------- */
test('gizlilik.* anahtarlarinda DORT DIL de dolu (K4 kapandi)', () => {
  const eksik = [];
  for (const anahtar of GIZLILIK_ANAHTARLARI) {
    for (const dil of ['en', 'tr', 'de', 'es']) {
      const deger = M[anahtar][dil];
      if (typeof deger !== 'string' || !deger.trim()) eksik.push(anahtar + ' [' + dil + ']');
    }
  }
  assert.deepStrictEqual(eksik, [],
    'gizlilik.* icin eksik ya da bos dil degeri: ' + eksik.join(', '));
});

/* --------------------------------------------------------------------
 * DE/ES KORUMASI - tr icin var olan korumanin DENGI, ama KORUKORUNE
 * KOPYASI DEGIL.
 *
 * tr tarafinda iki ayri ag var: (1) ASCII'ye duzlenmis bicim taramasi
 * (DUZLENMIS_BICIMLER) ve (2) ozel karakter POZITIF kontrolu. Bu ikisi
 * Almanca ve Ispanyolca'ya AYNEN tasinmadi, cunku iki dilin duzlestirme
 * riski AYNI DEGIL:
 *
 *   ALMANCA - ONCE yazilmadi, INCELEME TURUNDE HEDEFLI bir liste eklendi.
 *   Ilk gerekce suydu: ae/oe/ue ve ss Almanca'da mesru alternatif
 *   yazimlardir, korukorune yasaklamak dogru metni isaretlerdi. Bu gerekce
 *   bir parca GENIS tutulmustu: o alternatifler yalnizca ozel harf
 *   YAZILAMADIGINDA (daktilo, alan adi, pasaport) mesrudur; UTF-8 bir JS
 *   dosyasinda "fuer" ya da "loeschen" yazim HATASIDIR. Inceleyici ayrica
 *   OLCTU: pozitif kontrolun 7 karakterlik payi, EN YOGUN iki anahtarin
 *   (hesapMetin2 + depoMetin) tamamen duzlenmesine tam tamina yetiyordu -
 *   yani toptan duzlestirme yakalaniyor ama HEDEFLI hasar kaciyordu,
 *   ustelik o iki anahtardan biri scrypt vaadini tasiyor. Bosluk asagidaki
 *   IKI KURALLA kapatildi (gerekceleri yanlarinda). "ss" kurali BILEREK
 *   YAZILMADI: "gross"/"Masse" belirsizligi (Isvicre yazimi + Masse/Masze
 *   ayrimi) yanlis alarm uretirdi - yani ss icin ILK gerekce hala gecerli.
 *
 *   ISPANYOLCA - kara liste YAZILDI. Ispanyolca'da aksan dusurmek
 *   Turkcedeki gibi YAZIM HATASIDIR: "politica", "numero", "dia" diye bir
 *   sozcuk yoktur. Liste, tr tarafindaki AYNI DISIPLINLE kuruldu -
 *   aksansiz hali BASLI BASINA SIK KULLANILAN bir sozcuk olan adaylar
 *   BILEREK DISARIDA birakildi: esta, mas, si, donde, que, como, aun, el
 *   (hepsinin aksansiz hali gecerli ve bu metinde ya da ileride dogru
 *   kullanimda gecebilir - listeye konsalardi dogru metni isaretlerlerdi).
 *   Bu, tr tarafindaki "tutulur / engellemek listeye KONMAZ" gerekcesinin
 *   birebir karsiligi. Sinirda kalan adaylar (ultima, numero, telefono -
 *   aksansiz halleri teorik olarak gecerli FIIL cekimleridir) listeye
 *   ALINDI: bir gizlilik metninde "ben numaralandiriyorum" turu bir
 *   cekimin gecmesi gercekci degil, oysa "numero" yazim hatasi gercek bir
 *   risk.
 * -------------------------------------------------------------------- */
const GIZLILIK_DE_METIN = GIZLILIK_ANAHTARLARI.map(a => M[a].de || '').join(' ');
const GIZLILIK_ES_METIN = GIZLILIK_ANAHTARLARI.map(a => M[a].es || '').join(' ');

/* Almanca ozel harfler: a/o/u-umlaut + eszett, kucuk ve BUYUK.
 * kod(0xe4)=a-umlaut, kod(0xf6)=o-umlaut, kod(0xfc)=u-umlaut,
 * kod(0xdf)=eszett, kod(0xc4/0xd6/0xdc)=buyuk A/O/U-umlaut. Buyuk eszett
 * (0x1e9e) kullanilmiyor: buyuk harfli Almanca basliklarda SS yazilir. */
const DE_OZEL_KODLAR = [0xe4, 0xf6, 0xfc, 0xdf, 0xc4, 0xd6, 0xdc];

/* Ispanyolca ozel harfler: aeiou-akut + n-tilde + u-dieresis, kucuk ve
 * BUYUK. Ters soru/unlem isaretleri (0xbf, 0xa1) SAYIMA KATILMAZ: bu
 * metinde soru ya da unlem cumlesi yok, yani her zaman 0 katki verir ve
 * esigi anlamsizca sulandirirlardi. (Deger icinde kullanilmalari elbette
 * serbest - depo kurali onlari zaten "dogru harfler" arasinda sayiyor.) */
const ES_OZEL_KODLAR = [0xe1, 0xe9, 0xed, 0xf3, 0xfa, 0xf1, 0xfc,
                        0xc1, 0xc9, 0xcd, 0xd3, 0xda, 0xd1, 0xdc];

function ozelSay(metin, kodlar) {
  return (metin.match(new RegExp('[' + kodlar.map(kod).join('') + ']', 'g')) || []).length;
}

/* ESIK, tr pozitif kontrolunun YONTEMIYLE ayni mantikla secildi: once
 * metindeki ozel karakter sayisi OLCULDU, sonra o olcumun altinda
 * gercekci bir pay birakildi. tr'de olcum 236, esik 200 (yaklasik %85);
 * ayni oran burada da uygulandi:
 *     de: olcum 45 -> esik 38,
 *     es: olcum 42 -> esik 35.
 * ONEMLI FARK ve neden KABUL EDILDI: Almanca/Ispanyolca metin, Turkcenin
 * beste biri kadar ozel karakter tasiyor (45 ve 42'ye karsi 236), yani
 * AYNI ORAN burada cok daha az MUTLAK pay demek - metni genis capta
 * yeniden yazan bir duzenleme esigin altina dusebilir. Bu bilerek kabul
 * edildi, cunku alternatifi daha kotu: gevsek bir esik (orn. 10) metnin
 * dortte ucunun duzlenmesine SESSIZ kalirdi. (Almanca artik Kural A ve B
 * ile IKINCI bir aga da sahip - esik yine de gevsetilmedi: pozitif kontrol
 * TOPTAN duzlestirmeyi, kara listeler HEDEFLI duzlestirmeyi yakalar; ikisi
 * farkli hasarlara bakiyor, biri digerinin yerine gecmiyor.)
 * Dusen test bir felaket degil, "yeniden OLC ve sabiti guncelle" diyen
 * gurultusuz bir uyaridir. */
const DE_ESIK = 38;
const ES_ESIK = 35;

/* ALMANCA KURAL A - "ae" / "oe" IKILISI (buyuk-kucuk fark etmez).
 *
 * OLCUM (inceleme turunde yapildi, bkz. rapor): bu depodaki 410 anahtarin
 * TUM de degerlerinde "ae" ve "oe" ikilisinin vurus sayisi SIFIR - yani
 * kural bugun hicbir dogru Almanca sozcugu isaretlemiyor. Buna karsilik
 * a-umlaut ve o-umlaut'un HER duzlenmesini, BILESIK sozcukler dahil
 * (Geraetewechsel, Datenhaendler, DATENLOESCHUNG, zufaelliger,
 * vollstaendig, Aenderungen...) kendiliginden yakaliyor - sozcuk sozcuk
 * liste tutmaya gerek kalmadan.
 *
 * SINIRI ve neden kabul edildi: Almanca'da "ae"/"oe" alinti sozcuklerde ve
 * ozel adlarda GECEBILIR (Aerosol, Poesie, Michael, Boeing). Boyle bir
 * sozcuk ileride gizlilik metnine girerse bu test duser ve o sozcugun
 * burada MUAF edilmesi gerekir. Sessiz kalmasindan iyidir ve bugunku
 * olcume gore olasiligi dusuk. */
function aeOeVuruslari(metin) {
  return metin.match(/[A-Za-zÀ-ɏ]*(?:ae|oe)[A-Za-zÀ-ɏ]*/gi) || [];
}

/* ALMANCA KURAL B - u-umlaut duzlemesi ("ue").
 *
 * Kural A'nin dengi bir IKILI kurali "ue" icin YAZILAMAZ: OLCUM, dogru
 * Almanca metinde "ue" dizisinin 16 kez gectigini gosterdi (neue, neuer,
 * neues, zuerst, baue, zuschauen, wiederzuerkennen - hepsinde "u" bir
 * hece/bicimbirim sonunda, "e" sonrakinin basinda). Yani duz bir "ue"
 * yasagi DOGRU metni isaretlerdi. Bu yuzden "ue" icin tr ve es
 * taraflarindaki AYNI DISIPLIN kullanildi: tek tek, sozcuk sinirli,
 * duzlenmis BICIM listesi. Liste gizlilik.* Almanca metnindeki u-umlaut
 * tasiyan sozcuklerden uretildi; son uc madde metinde GECMIYOR (tr
 * listesindeki 'guvenlik' gibi bedava koruma).
 *
 * OLCUM: asagidaki bicimlerin hicbiri 410 anahtarin de degerlerinde
 * gecmiyor (sifir yanlis alarm). */
const DE_DUZLENMIS_BICIMLER = [
  'fuer',                /* fuer -> f + kod(0xfc) + r */
  'zurueck',              /* zurueck -> zur + kod(0xfc) + ck */
  'schuetzen',             /* schuetzen -> sch + kod(0xfc) + tzen */
  'schuetzt',               /* schuetzt -> sch + kod(0xfc) + tzt */
  'schluessel',              /* schluessel -> schl + kod(0xfc) + ssel */
  'geraeteschluessel',        /* bilesik; "ae" yuzunden Kural A da yakalar */
  'genuegt',                   /* genuegt -> gen + kod(0xfc) + gt */
  'uebermittelt',               /* uebermittelt -> + kod(0xfc) + bermittelt */
  'ueberpruefen',                /* ueberpruefen -> + kod(0xfc) + berpr + kod(0xfc) + fen */
  'ueberwachen',                  /* ueberwachen -> + kod(0xfc) + berwachen */
  'ueber',                         /* metinde tek basina gecmiyor - bedava koruma */
  'muessen',                        /* metinde gecmiyor - bedava koruma */
  'ungueltig'                        /* metinde gecmiyor - bedava koruma */
];

test('gizlilik.* DE metninde a/o-umlaut duzlemesi yok (ae/oe ikilisi)', () => {
  const vuruslar = aeOeVuruslari(GIZLILIK_DE_METIN);
  assert.deepStrictEqual(vuruslar, [],
    'gizlilik.* DE metninde "ae"/"oe" ikilisi gecti - a/o-umlaut ASCII\'ye ' +
    'duzlenmis olabilir: ' + vuruslar.join(', ') + ' (gercekten dogru bir ' +
    'alinti sozcukse bu testte MUAF edilmeli)');
});

test('gizlilik.* DE metninde u-umlaut duzlemesi yok (bilinen bicimler)', () => {
  const kucuk = GIZLILIK_DE_METIN.toLowerCase();
  for (const bicim of DE_DUZLENMIS_BICIMLER) {
    assert.ok(!bicimGectiMi(kucuk, bicim),
      'gizlilik.* DE metninde u-umlaut duzlemesi gecti: "' + bicim + '"');
  }
});

test('gizlilik.* DE metni yeterli sayida Almanca ozel karakter iceriyor (pozitif kontrol)', () => {
  const bulunan = ozelSay(GIZLILIK_DE_METIN, DE_OZEL_KODLAR);
  assert.ok(bulunan >= DE_ESIK,
    'gizlilik.* DE metninde en az ' + DE_ESIK + ' Almanca ozel karakter beklenir, ' +
    bulunan + ' bulundu - metin ASCII\'ye duzlenmis (ae/oe/ue/ss) ya da bastan ' +
    'ASCII yazilmis olabilir');
});

test('gizlilik.* ES metni yeterli sayida Ispanyolca ozel karakter iceriyor (pozitif kontrol)', () => {
  const bulunan = ozelSay(GIZLILIK_ES_METIN, ES_OZEL_KODLAR);
  assert.ok(bulunan >= ES_ESIK,
    'gizlilik.* ES metninde en az ' + ES_ESIK + ' Ispanyolca ozel karakter beklenir, ' +
    bulunan + ' bulundu - aksanlar dusurulmus olabilir');
});

/* Ispanyolca kara liste: aksani DUSURULMUS bicimler. Yorum satirlari saf
 * ASCII oldugu icin dogru yazim kod noktasiyla anlatiliyor; 0xe1=a-akut,
 * 0xe9=e-akut, 0xed=i-akut, 0xf3=o-akut, 0xfa=u-akut, 0xf1=n-tilde. */
const ES_DUZLENMIS_BICIMLER = [
  'politica',        /* politica -> pol + kod(0xed) + tica */
  'ultima',           /* ultima -> + kod(0xfa) + ltima */
  'actualizacion',     /* actualizacion -> actualizaci + kod(0xf3) + n */
  'minimos',            /* minimos -> m + kod(0xed) + nimos */
  'analisis',            /* analisis -> an + kod(0xe1) + lisis */
  'direccion',            /* direccion -> direcci + kod(0xf3) + n */
  'numero',                /* numero -> n + kod(0xfa) + mero */
  'telefono',               /* telefono -> tel + kod(0xe9) + fono */
  'ubicacion',               /* ubicacion -> ubicaci + kod(0xf3) + n */
  'electronico',              /* electronico -> electr + kod(0xf3) + nico */
  'estadisticas',              /* estadisticas -> estad + kod(0xed) + sticas */
  'informacion',                /* informacion -> informaci + kod(0xf3) + n */
  'contrasena',                  /* contrasena -> contra + kod(0xf1) + a */
  'unicamente',                   /* unicamente -> + kod(0xfa) + nicamente */
  'unico',                         /* unico -> + kod(0xfa) + nico */
  'dia',                            /* dia -> d + kod(0xed) + a */
  'tecnicos',                        /* tecnicos -> t + kod(0xe9) + cnicos */
  'conexion',                         /* conexion -> conexi + kod(0xf3) + n */
  'asi',                               /* asi -> as + kod(0xed) */
  'ninos',                              /* ninos -> ni + kod(0xf1) + os */
  'eliminacion',                         /* eliminacion -> eliminaci + kod(0xf3) + n */
  'configuracion',                        /* configuracion -> configuraci + kod(0xf3) + n */
  'aplicacion',                            /* aplicacion -> aplicaci + kod(0xf3) + n */
  'peticion',                               /* peticion -> petici + kod(0xf3) + n */
  'recibiras'                                /* recibiras -> recibir + kod(0xe1) + s */
];

/* Ispanyolca'da tr'deki CIFT KUCULTME dansina gerek YOK: Turkcenin I/i
 * sorununun karsiligi burada yok, duz toLowerCase() hem akutlu hem
 * n-tildeli BUYUK harfleri dogru kucultur (buyuk O-akut -> kucuk o-akut).
 * Tek gecis yeterli - fazlasi gurultu olurdu. */
test('gizlilik.* ES metninde aksani dusurulmus bicim yok', () => {
  const kucuk = GIZLILIK_ES_METIN.toLowerCase();
  for (const bicim of ES_DUZLENMIS_BICIMLER) {
    assert.ok(!bicimGectiMi(kucuk, bicim),
      'gizlilik.* ES metninde aksani dusurulmus bicim gecti: "' + bicim + '"');
  }
});

test('gizlilik.* DE/ES degerlerinde HTML varlik kacisi yok', () => {
  const varlikRegex = /&(#x?[0-9a-fA-F]+|[a-zA-Z]+);/g;
  const bulunanlar = ((GIZLILIK_DE_METIN + ' ' + GIZLILIK_ES_METIN).match(varlikRegex) || []);
  assert.deepStrictEqual(bulunanlar, [],
    'gizlilik.* DE/ES degerlerinde HTML varlik kacisi bulundu: ' + bulunanlar.join(', ') +
    ' - sozluk degeri gercek karakter tasimali (u-umlaut, n-tilde), kacis degil');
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
