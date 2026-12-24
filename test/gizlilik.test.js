/* FourHit - gizlilik.html yazim/bicim gerileme testi
 *
 *   node test/gizlilik.test.js
 *
 * client/gizlilik.html, Google Play'in SART kostugu gizlilik politikasi
 * URL'sinin icerigidir - magaza incelemecisinin ACTIGI metin. Bu dosya,
 * ekrana cikan Turkce metnin dogru harflerle (s-cedilla, g-breve, noktasiz
 * i, o-umlaut, u-umlaut, c-cedilla ve buyukleri) yazildigini, ASCII'ye
 * DUZLENMEDIGINI ve kacis/varlik (&uuml; gibi) kullanilmadigini dogrular.
 *
 * NOT: bu dosyanin KENDISI ASCII Turkcedir (depo kurali, bkz. test/magaza
 * .test.js). gizlilik.html'in ICERIGI ise dogru harflidir ve GERCEK UTF-8
 * karakterle yazilmistir - kacis dizisi ya da HTML varligi degil.
 */
'use strict';

const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');

const DOSYA = path.join(__dirname, '..', 'client', 'gizlilik.html');
const TAMPON = fs.readFileSync(DOSYA);
const HAM = TAMPON.toString('utf8');

/* Kod noktasindan tek karakter kurar. Bu dosya ASCII Turkce kalmak ZORUNDA
 * (depo kurali); asagida gereken birkac dogru harfli karsiligi dogrudan
 * yazamayiz, bu yuzden SAYISAL kod noktasindan insa ediyoruz (ayni teknik
 * test/magaza.test.js'teki k() yardimcisinda da kullanilir, burada farkli
 * isimle yeniden yazilmistir - kopya degil benzer amacli yardimci).
 * kod(0x15f) -> s-cedilla kucuk, kod(0x131) -> noktasiz kucuk i,
 * kod(0xfc) -> u-umlaut, kod(0x11f) -> g-breve, kod(0xe7) -> c-cedilla,
 * kod(0xf6) -> o-umlaut, kod(0x130) -> noktali BUYUK I. */
function kod(kodNoktasi) {
  return String.fromCharCode(kodNoktasi);
}

/* Yerel-dogru kucultme. Duz .toLowerCase() Turkce icin YANLIS sonuc verir:
 * 'POLITIKASI'.toLowerCase() -> 'politikasi' kalir (ascii duzlenmis bicimle
 * AYNI gorunur, oysa dogru Turkce kucultmede son harf noktasiz i olmali) ve
 * noktali-buyuk-I iceren sozcuklerde birlesik noktali kucuk i uretip kalibi
 * kacirir. Bu depoda bu hata UC KEZ (magaza.test.js gecmisi) delik verdi;
 * burada da toLocaleLowerCase('tr') kullanilir. */
function trKucult(metin) {
  return metin.toLocaleLowerCase('tr');
}

/* HTML'den gorunur metni cikarir: <script> ve <style> bloklari ve HTML
 * yorumlari silinir (duzeltme turu 1: <script> ONCE eksikti - bugun dosyada
 * script yok ama ileride satir ici bir scripte yorum/dizgi eklenirse bu
 * olmadan yanlis alarm cikardi), meta aciklamasinin content oznitelik
 * degeri AYRICA yakalanir (etiket silinince kaybolacagi icin), sonra kalan
 * TUM etiketler silinir. Sonuc, govde metni + title + meta aciklamasinin
 * birlesimidir - Global Constraint 1'in kapsadigi her sey (title, meta
 * aciklamasi, govde, baglanti metni). */
function gorunurMetniCikar(ham) {
  let m = ham;
  m = m.replace(/<script[\s\S]*?<\/script>/gi, ' ');
  m = m.replace(/<style[\s\S]*?<\/style>/gi, ' ');
  m = m.replace(/<!--[\s\S]*?-->/g, ' ');

  const metaEslesme = m.match(/<meta\s+name=["']description["']\s+content=["']([^"']*)["']\s*\/?>/i);
  /* duzeltme turu 1: metaEslesme bulunamazsa SESSIZCE bos dize kullanmak
   * Global Constraint 1'in acikca saydigi bir alani (meta description)
   * fark ettirmeden taramadan dusururdu - bunun yerine ACIKCA patlat. */
  assert.ok(metaEslesme,
    'meta name="description" oznitelik kalibiyla eslesmedi - regex HTML ile ' +
    'uyumsuzlasmis olabilir, meta aciklamasi taramadan SESSIZCE dusebilir');
  const metaIcerik = metaEslesme[1];

  const govdeMetni = m.replace(/<[^>]+>/g, ' ');
  return govdeMetni + ' ' + metaIcerik;
}

const GORUNUR_METIN = gorunurMetniCikar(HAM);

/* Regex ozel karakterlerini kacirir. Su an DUZLENMIS_BICIMLER'deki 41
 * girisin hepsi duz [a-z] oldugu icin bugun pratik etkisi yok, ama bicim
 * dizgisi dogrudan `new RegExp(...)` ile birlestirilip kuruluyor - ileride
 * regex meta karakteri (`.`, `(`, `-` gibi) iceren bir giris eklenirse
 * kacis olmadan SESSIZCE yanlis eslesirdi (kapanis duzeltmesi, madde 2). */
function kacir(bicim) {
  return bicim.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/* Sozcuk-sinirli eslesme. Duz .includes() ALT-DIZGI arar; bu, bir ASCII
 * duzlenmis adayin, dogru yazilmis DAHA UZUN bir sozcugun ASCII onekiyle
 * CAKISIP yanlis alarm uretmesine acikti (duzeltme turu 1'de bulundu:
 * 'don' -> "donanimindan" ve 'yas' -> "Yasal" sozcuklerinin ASCII onekiyle
 * cakisiyordu). \b ile sozcuk sinirina tasindi.
 * DIKKAT: \b, JS'de YALNIZCA ASCII sozcuk karakterine ([A-Za-z0-9_]) gore
 * calisir; Turkce ozel harfler (i, s, g, o, u, c ve buyukleri) \w SAYILMAZ.
 * Bu, \b'nin pratikte TAM OLARAK istedigimiz seyi yapmasini saglar: aday
 * "don" gibi bir ASCII dizginin hemen ardindan bir ASCII harfi (orn.
 * "donanimindan" icindeki 'a') geliyorsa sinir OLUSMAZ ve eslesme
 * REDDEDILIR (dogru - "donanimindan" dogru yazilmis, yakalanmamali); ama
 * aday Turkce ozel bir harften hemen sonra bitiyorsa (orn. "silinecegi"
 * sonrasi bosluk ya da noktalama), o da zaten \W sayildigindan sinir
 * OLUSUR. Riskli durum TEK yon: adayin hemen ardindan bir Turkce ozel
 * harf gelmesi (o zaman \b her zaman olusur, ayirt etmez) - bu depodaki
 * GERCEK metin uzerinde her aday icin TEK TEK negatif sonuc (eslesme YOK)
 * olcup dogrulandi (bkz. raporda "duzeltme turu 1" olcum ciktisi). */
function bicimGectiMi(metin, bicim) {
  return new RegExp('\\b' + kacir(bicim) + '\\b').test(metin);
}

/* KAPANIS DUZELTMESI, madde 1 - GERCEK bir delik: trKucult() TEK BASINA
 * kullanilinca BUYUK HARFLI basliklar taramadan tamamen KACIYORDU.
 * tr-locale'de 'I'.toLocaleLowerCase('tr') === 'i' (noktasiz kucuk i),
 * 'i' DEGIL - yani ASCII'ye duzlenmis BUYUK bir baslik ("ILETISIM",
 * "POLITIKASI") tr-locale ile kucultulunce "iletisim"/"politikasi" OLMAZ,
 * HER 'I' harfi noktasiz kucuk i'ye donusur (ASCII 'i' DEGIL, Turkce'ye
 * ozgu noktasiz kucuk i kod noktasi) - bu da listedeki hicbir ASCII adayla
 * ESLESMEZ (aday dizgileri duz ASCII 'i' ile yazili). Olculdu: dosyadaki
 * sekiz h1/h2 basligi
 * TAMAMEN duzlendiginde (orn. butun baslik metni buyuk ASCII'ye donse)
 * tr-locale-TEK tarama yalnizca 'cocuklar'i (icinde I harfi olmadigi
 * icin tesadufen) yakaliyor, digerlerinin HICBIRINI yakalamiyor.
 *
 * COZUM: HER IKI kucultmeyle birden tara - tr-locale VE yerel-bagimsiz
 * (.toLowerCase()). Biri eslesirse YAKALANMIS sayilir. Gerekce: tr-locale
 * DOGRU yazilmis metni dogru kucultur (M2'de duzeltilen ayni sebep - bu
 * yuzden trKucult hala TEK BASINA KULLANILMAZ birakilmadi, birlikte
 * kullaniliyor); yerel-bagimsiz kucultme ise ASCII'ye DUZLENMIS BUYUK
 * harfli metni dogru kucultur (ASCII 'I' -> ascii 'i', ki aradigimiz tam
 * olarak budur). Ikisi birbirinin YERINE gecmiyor, TAMAMLIYOR - biri
 * olmadan diger tek basina kacirir (bkz. yukaridaki olcum ve M2'nin
 * orijinal gerekcesi). */
function herhangiBirKucultmedeGectiMi(ham, bicim) {
  return bicimGectiMi(trKucult(ham), bicim) || bicimGectiMi(ham.toLowerCase(), bicim);
}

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

/* ASCII DUZLESTIRME taramasi. Asagidaki bicimlerin HICBIRI gorunur metinde
 * GECMEMELI - her biri, dogru Turkce yaziminda ozel harf (s-cedilla,
 * g-breve, noktasiz i, o-umlaut, u-umlaut, c-cedilla) tasiyan bir sozcugun
 * ASCII'ye duzlenmis halidir. Liste gizlilik.html'in GERCEK icerigine
 * bakilarak kuruldu (brief'teki taban listeden genisletildi); listeye
 * konan HER bicim asagidaki yorumda dogru karsiligiyla birlikte yazilidir
 * ve dogru karsiliginin GERCEKTEN ozel harf tasidigi ayrica dogrulandi
 * (DIKKAT bolumune bakiniz, su dosyanin altinda). */
const DUZLENMIS_BICIMLER = [
  'politikasi',        /* politikasi -> politikas + kod(0x131) */
  'topladigi',          /* topladigi -> toplad + kod(0x131) + kod(0x11f) + kod(0x131) */
  'silinecegi',          /* silinecegi -> silinece + kod(0x11f) + i */
  'degistirilebilir',    /* degistirilebilir -> de + kod(0x11f) + i + kod(0x15f) + tirilebilir */
  'degisiklik',           /* degisiklik -> de + kod(0x11f) + i + kod(0x15f) + iklik */
  'sifre',                 /* sifre -> kod(0x15f) + ifre */
  'kisisel',                /* kisisel -> ki + kod(0x15f) + isel */
  'yalnizca',                /* yalnizca -> yaln + kod(0x131) + zca */
  'gunlukleri',               /* gunlukleri -> g + kod(0xfc) + nl + kod(0xfc) + kleri */
  'hesabinizda',               /* hesabinizda -> hesab + kod(0x131) + n + kod(0x131) + zda */
  'cihazinizda',                /* cihazinizda -> cihaz + kod(0x131) + n + kod(0x131) + zda */
  'kullanici',                   /* kullanici -> kullan + kod(0x131) + c + kod(0x131) */
  'baglanti',                     /* baglanti -> ba + kod(0x11f) + lant + kod(0x131) */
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
  'kimligi',                                        /* kimligi -> kiml + kod(0x11f) + i (ikinci i) */
  'icerik',                                          /* icerik -> + kod(0xe7) + erik */
  'tasarim',                                          /* tasarim -> tasar + kod(0x131) + m */
  'cocuklar',                                          /* cocuklar -> + kod(0xe7) + ocuklar */
  'mac',                                                /* mac -> ma + kod(0xe7) */
  'kayitlar',                                            /* kayitlar -> kay + kod(0x131) + tlar */
  'mesajlari',                                            /* mesajlari -> mesajlar + kod(0x131) */
  'calismasi',                                             /* calismasi -> + kod(0xe7) + al + kod(0x131) + + kod(0x15f) + mas + kod(0x131) */
  'guvenlik',                                               /* guvenlik -> g + kod(0xfc) + venlik (duzeltme turu 1: geri eklendi) */
  'don',                                                     /* don -> d + kod(0xf6) + n (duzeltme turu 1: boundary ile guvenli, geri eklendi) */
  'yas'                                                       /* yas -> ya + kod(0x15f) (duzeltme turu 1: boundary ile guvenli, geri eklendi) */
];

/* DIKKAT - sartnamenin kendi onerdigi taban listesinden BILEREK CIKARILAN
 * iki bicim, gerekcesiyle:
 *   - 'tutulur' ve 'engellemek': dogru Turkce yazimlarinda HICBIR ozel harf
 *     yok ("tutulur", "engellemek" zaten tamamen ASCII dogru bicimdir). Bu
 *     ikisini listeye koymak her zaman eslesirdi (metinde gercekten boyle
 *     gecerler) ve HER ZAMAN yanlis alarm verirdi - duzeltilecek bir sey
 *     yok cunku zaten dogru.
 *
 * DUZELTME TURU 1: 'guvenlik', 'don' ve 'yas' GERI EKLENDI. Ilk surumde
 * bu ucu CIKARILMISTI cunku eslesme DUZ ALT-DIZGI (.includes()) ile
 * yapiliyordu: 'don' "donanimindan" sozcugunun (dogru yazilmis) ASCII
 * onekiyle, 'yas' "Yasal" sozcugunun (dogru yazilmis) ASCII onekiyle
 * CAKISIYORDU ve 'guvenlik' metinde hic gecmiyordu. Simdi eslesme SOZCUK
 * SINIRINA (bicimGectiMi, yukarida) tasindi: \bdon\b "donanimindan" icinde
 * ARTIK eslesmiyor (hemen ardindan 'a' geliyor, sinir olusmuyor), \byas\b
 * "Yasal" icinde ARTIK eslesmiyor (hemen ardindan 'a' geliyor) - bu REPO
 * KOKUNDE node ile OLCULDU (bkz. rapor, "duzeltme turu 1" olcum ciktisi).
 * 'guvenlik' zaten alt-dizgi sorunlu degildi (metinde hic gecmiyor), ama
 * dogru yaziminda GERCEKTEN ozel harf (u-umlaut) tasidigi icin listede
 * durmasi zararsiz VE ileride faydali (bedava koruma).
 *
 * 'calismasini' KORUNDU (dusurulMEDI) - bu, incelemeyle TEK FARKLI gorus
 * noktasi: \b'ye gecince 'calismasi' (boundary'li) ARTIK "calismasini"
 * icinde eslesmiyor (onceki duz-altdizgi rejiminde eslesirdi, o yuzden
 * 'calismasini' o zaman OLU/gereksizdi). Boundary'li rejimde ikisi ARTIK
 * BAGIMSIZ iki farkli gercek sozcugu (calismasi / calismasini) temsil
 * ediyor ve biri digerini kapsamiyor - node ile dogrudan olculdu:
 * /\bcalismasi\b/.test('calismasini') === false. 'calismasini' silinirse
 * "sunucunun calismasini izlemek" cumlesinin olasi bir gelecek duzlenmesi
 * YAKALANMAZ olurdu; bu yuzden iki ayri giris olarak TUTULDU. */

test('gorunur metinde ASCII duzlenmis Turkce bicim yok', () => {
  for (const bicim of DUZLENMIS_BICIMLER) {
    assert.ok(!herhangiBirKucultmedeGectiMi(GORUNUR_METIN, bicim),
      'gizlilik.html gorunur metninde ASCII duzlenmis bicim gecti (tr-locale ya da ' +
      'yerel-bagimsiz kucultmede): "' + bicim + '"');
  }
});

/* GERILEME: tr-locale kucultme, dogru yazilmis BUYUK harfli Turkce
 * basliklari (bu dosyada GERCEKTEN var - orn. h1/h2'ler) yanlislikla
 * ascii-duzlenmis bicimlerden biriyle AYNI sonuca INDIRGEMEMELI. Asagidaki
 * ornekler gizlilik.html'in kendi buyuk harfli basliklaridir. */
test('tr kucultme, dosyadaki BUYUK harfli basliklari yanlis bicime indirgemiyor', () => {
  /* Basliklar gizlilik.html'den BIREBIR alinir ama bu dosya ASCII kalmak
   * zorunda oldugu icin noktali-buyuk-I (kod 0x130) ve buyuk S-cedilla
   * (kod 0x15e) sayisal kod noktasindan kurulur; sade ASCII 'I' (dotless
   * buyuk) oldugu gibi yazilir. */
  const basliklar = [
    'G' + kod(0x130) + 'ZL' + kod(0x130) + 'L' + kod(0x130) + 'K ' +
      'POL' + kod(0x130) + 'T' + kod(0x130) + 'KASI',             // GIZLILIK POLITIKASI
    'TOPLANAN VER' + kod(0x130) + 'LER',                            // TOPLANAN VERILER
    'HAKLARINIZ VE VER' + kod(0x130) + ' S' + kod(0x130) + 'LME',    // HAKLARINIZ VE VERI SILME
    kod(0x130) + 'LET' + kod(0x130) + kod(0x15e) + kod(0x130) + 'M'  // ILETISIM
  ];
  for (const baslik of basliklar) {
    const dogruKucultme = trKucult(baslik);
    const yanlisKucultme = baslik.toLowerCase();
    assert.notEqual(dogruKucultme, yanlisKucultme,
      '"' + baslik + '" icin tr-locale kucultme ile yerel-bagimsiz kucultme AYNI ' +
      'cikti - Turkce I/i sorununun bu testte hala ayirt edilmedigini gosterir');
    /* duzeltme turu 1: bu ic dongu TOTOLOJIKTI - basliklar COK SOZCUKLU tam
     * ifadeler, DUZLENMIS_BICIMLER TEK sozcuk; tam ESITLIK (notEqual) iki
     * taraf farkli uzunlukta oldugu icin HICBIR ZAMAN cakismazdi, yani test
     * hicbir sey sinamiyordu. Simdi "ICERIYOR mu" kontrolune (bicimGectiMi,
     * sozcuk sinirli) cevrildi: basligin tr-locale kucultulmus hali, hicbir
     * ASCII duzlenmis bicimi TAM SOZCUK olarak barindirmamali.
     *
     * KAPANIS DUZELTMESI: artik SADECE dogruKucultme (tr-locale) degil,
     * herhangiBirKucultmedeGectiMi ile HER IKI kucultme birden kontrol
     * ediliyor - gercek taramanin (yukaridaki test) artik iki kucultme de
     * kullandigi icin, bu gerileme testinin de AYNI iki kucultmeyi kontrol
     * etmesi gerekir; yoksa yeni dual-kucultme taramasinin dogru yazilmis
     * basliklarda yanlis alarm uretmedigini bu test KORUYAMAZDI. */
    for (const bicim of DUZLENMIS_BICIMLER) {
      assert.ok(!herhangiBirKucultmedeGectiMi(baslik, bicim),
        '"' + baslik + '" (iki kucultmeyle de) bir ASCII duzlenmis bicimi ' +
        '("' + bicim + '") sozcuk olarak icermemeli');
    }
  }
});

/* POZITIF KONTROL: dosya bastan ASCII'ye duzlenmis olsaydi bu sayim 0
 * olurdu. Esik 100 secildi - gercek sayim 200'un uzerinde (olculdu), 100
 * hem rahat bir guvenlik payi birakir hem de "birkac karakter kaldi,
 * gerisi duzlendi" turu kismi regresyonu da yakalayacak kadar yuksektir. */
test('gorunur metin yeterli sayida Turkce ozel karakter iceriyor (pozitif kontrol)', () => {
  const OZEL_KODLAR = [0x15f, 0x11f, 0x131, 0x130, 0xf6, 0xfc, 0xe7, 0x15e, 0x11e, 0xd6, 0xdc, 0xc7];
  const ozelRegex = new RegExp('[' + OZEL_KODLAR.map(kod).join('') + ']', 'g');
  const ESIK = 100;
  const eslesmeler = GORUNUR_METIN.match(ozelRegex) || [];
  assert.ok(eslesmeler.length >= ESIK,
    'gorunur metinde en az ' + ESIK + ' Turkce ozel karakter beklenir, ' +
    eslesmeler.length + ' bulundu - dosya ASCII\'ye duzlenmis olabilir');
});

/* HTML VARLIK REFERANSI YOK: &uuml; / &#351; / &ccedil; gibi HARF
 * varliklari YASAK - gercek karakter yazilmali. &mdash; / &rarr; / &larr; /
 * &amp; gibi TIPOGRAFIK/sozdizimsel varliklar harf olmadiklari icin
 * SERBEST. Genel kural: metinde gecen HER `&...;` kalibi, asagidaki izin
 * listesinde olmak ZORUNDA; olmayan HERHANGI bir varlik (adlandirilmis ya
 * da sayisal) reddedilir. */
const IZINLI_VARLIKLAR = new Set(['amp;', 'mdash;', 'ndash;', 'larr;', 'rarr;', 'nbsp;', 'lt;', 'gt;', 'quot;']);

test('gorunur metinde harf tasiyan HTML varlik referansi yok', () => {
  const varlikRegex = /&(#x?[0-9a-fA-F]+|[a-zA-Z]+);/g;
  let eslesme;
  const bulunanlar = [];
  while ((eslesme = varlikRegex.exec(GORUNUR_METIN)) !== null) {
    const govde = eslesme[0].slice(1); // bastaki '&' atilir, ';' dahil kalan kisim
    if (!IZINLI_VARLIKLAR.has(govde)) bulunanlar.push(eslesme[0]);
  }
  assert.deepStrictEqual(bulunanlar, [],
    'gorunur metinde harf tasiyan HTML varlik referansi bulundu: ' + bulunanlar.join(', ') +
    ' - gercek UTF-8 karakter yazilmali');
});

test('yapisal butunluk: lang="tr", charset=utf-8, iletisim adresi yerinde', () => {
  assert.ok(/<html\s+lang=["']tr["']/.test(HAM), '<html lang="tr"> yerinde olmali');
  assert.ok(/<meta\s+charset=["']utf-8["']/i.test(HAM), '<meta charset="utf-8"> yerinde olmali');
  assert.ok(HAM.includes('info@asmipos.com'),
    'iletisim adresi info@asmipos.com metinden kaybolmamali');
});

test('teknik terimler bozulmadan duruyor', () => {
  /* Bu sayfada GERCEKTEN gecen teknik terimler yalnizca bunlardir (dogrulandi,
   * grep ile olculdu); SHA-256 ve localStorage BU DOSYADA hic gecmiyor, o
   * yuzden onlari burada sinamak anlamsiz/yanlis olurdu. */
  assert.ok(HAM.includes('FourHit'), 'marka adi FourHit degismeden durmali');
  assert.ok(HAM.includes('scrypt'), 'teknik terim scrypt degismeden durmali');
});

test('data-i18n eklenmedi, ceviri mimarisine dokunulmadi (kapsam disi kontrolu)', () => {
  assert.ok(!HAM.includes('data-i18n'),
    'bu adim yalnizca yazim duzeltir; data-i18n ceviri adimina ait, buraya eklenmemeli');
});
