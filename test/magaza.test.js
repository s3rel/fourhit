/* FourHit - magaza vitrin metinleri testi
 *
 *   node test/magaza.test.js
 *
 * magaza/aciklamalar.json, Play Store ve App Store konsollarina oldugu
 * gibi yapistirilacak tek dogruluk kaynagidir. Burada sinanan sey "metin
 * guzel mi" degil, MAGAZANIN REDDEDECEGI ya da SONRADAN GERI ALDIRACAGI
 * seyler: karakter siniri asimi, dort dilden birinin eksik kalmasi, ASCII'ye
 * duzlenmis bir Turkce kelimenin sizmasi (bu depoda ekrana cikan metin
 * dogru harfli olmak ZORUNDA) ve daha once bir kez verilip geri alinmis
 * vaatlerin (beraberlik yok, reklamsiz, guvenli baglanti gibi) tekrar
 * metne girmesi.
 *
 * NOT: bu dosyanin KENDISI ASCII Turkcedir (depo kurali). Magaza metninin
 * ICERIGI ise dogru harflidir - onu tasiyan magaza/aciklamalar.json dosyasi
 * ASCII degildir ve olmamalidir.
 */
'use strict';

const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');

const DOSYA = path.join(__dirname, '..', 'magaza', 'aciklamalar.json');
const HAM = fs.readFileSync(DOSYA, 'utf8');

const BEKLENEN_DILLER = ['en-US', 'tr-TR', 'de-DE', 'es-ES'];

/* Magazadan dayatilan karakter sinirlari. Plandaki tablo ile birebir ayni,
 * degeri burada degistirmek sartnameyi degistirmek demektir. */
const SINIRLAR = {
  'play.baslik': 30,
  'play.kisa': 80,
  'play.uzun': 4000,
  'apple.ad': 30,
  'apple.altBaslik': 30,
  'apple.promosyon': 170,
  'apple.aciklama': 4000,
  'apple.anahtarSozcukler': 100
};
const ALANLAR = Object.keys(SINIRLAR);

/* Kod noktasi sayimi: '...metin'.length DEGIL [...metin].length. UTF-16
 * surrogate cifti (ornegin bir emoji) .length ile 2 sayilirdi; [...] ile
 * dogru kod noktasi adedi alinir. Emoji vitrin metninde ONERILMEZ ama
 * olcum yine de dogru olmali. */
function uzunluk(metin) {
  return [...metin].length;
}

function alanDegeri(dilNesnesi, yol) {
  const [grup, anahtar] = yol.split('.');
  return dilNesnesi[grup][anahtar];
}

/* Kod noktasindan tek karakter kurar. Bu dosya ASCII Turkce kalmak
 * ZORUNDA (depo kurali); asagida gereken birkac dogru harfli karsiligi
 * dogrudan yazamayiz, bu yuzden onlari SAYISAL kod noktasindan insa
 * ediyoruz. k(0x15f) -> Turkce kucuk s-cedilla harfi, k(0x131) -> noktasiz
 * kucuk i, k(0xfc) -> u-umlaut, k(0x11f) -> g-breve, k(0xe7) -> c-cedilla. */
function k(kod) {
  return String.fromCharCode(kod);
}

/* YASAK IDDIALAR. Daha once verilip geri alinmis ya da hic dogru olmayan
 * vaatler. Hem ASCII'ye duzlenmis hem dogru harfli bicim taranir, cunku
 * Turkce metin dogru harfli yazilacak ve lowerCase() duz 's' harfini
 * s-cedilla ile esit saymaz. Dogru harfli bicimler yukaridaki k() ile
 * kurulur (dosya ASCII kalsin diye), yaninda ASCII yorumla aciklanir. */
const YASAK_KALIPLAR = [
  /* "beraberlik yok" esanlamli ailesi (draw/tie) */
  'no draws', 'without draws', 'no ties', 'never a draw',
  'beraberlik yok', 'berabere kalmaz',
  'kein remis', 'ohne remis',
  'sin empates',
  'sin empate',                            /* duzeltme turu 3: tekil hali de eklendi (once yalnizca cogul vardi) */
  /* "reklamsiz/reklam var" esanlamli ailesi (ad/Werbung/anuncios/publicidad) */
  'no ads', 'ad-free', 'adfree', 'no advertisements',
  'reklamsiz', 'reklam yok',
  'reklams' + k(0x131) + 'z',              /* dogru harfli: reklamsiz */
  'reklam icermez',
  'reklam i' + k(0xe7) + 'ermez',         /* dogru harfli: reklam icermez */
  'werbefrei', 'ohne werbung', 'keine werbung',
  'sin anuncios', 'sin publicidad',
  'contains ads', 'reklam iceriyor',
  'reklam i' + k(0xe7) + 'eriyor',         /* dogru harfli: reklam iceriyor */
  /* "guvenlik/sifreleme" ailesi */
  'secure connection', 'encrypted',
  'guvenli baglanti',
  'g' + k(0xfc) + 'venli ba' + k(0x11f) + 'lant' + k(0x131), /* dogru harfli: guvenli baglanti */
  'sifreli',
  k(0x15f) + 'ifreli',                     /* dogru harfli: sifreli */
  'verschlusselt',
  'verschl' + k(0xfc) + 'sselt',           /* dogru harfli: verschlusselt (duzeltme turu 1: */
                                            /* onceki surumde yanlislikla 'l' eksikti)      */
  'cifrado',
  /* "satin alma" ailesi */
  'in-app purchase',
  'uygulama ici satin alma',
  'uygulama i' + k(0xe7) + 'i sat' + k(0x131) + 'n alma' /* dogru harfli: uygulama ici satin alma */
];

/* ASCII DUZLESTIRME taramasi, yalnizca tr-TR. Bu depoda ekrana cikan Turkce
 * metin dogru harfli olmak ZORUNDA; asagidaki bicimler hicbir tr-TR
 * alaninda GECMEMELI. Dogru karsiliklari, k() koduyla (bkz. yukarida):
 *   gunun       -> g + k(0xfc) + n + k(0xfc) + n
 *   gunluk      -> g + k(0xfc) + nl + k(0xfc) + k
 *   turnuvasi   -> turnuvas + k(0x131)
 *   kupasi      -> kupas + k(0x131)
 *   siralama    -> s + k(0x131) + ralama
 *   arkadasinla -> arkada + k(0x15f) + k(0x131) + nla
 *   cevrimici   -> k(0xe7) + evrimi + k(0xe7) + i
 *   degisir     -> de + k(0x11f) + i + k(0x15f) + ir
 *   kazanirsin  -> kazan + k(0x131) + rs + k(0x131) + n
 *   ucretsiz    -> k(0xfc) + cretsiz
 *   kisilik     -> ki + k(0x15f) + ilik
 * ('oyuncu' listede yok - zaten ASCII, duzlesecek bir seyi yok.) */
const DUZLESMIS_BICIMLER = [
  'gunun', 'gunluk', 'turnuvasi', 'kupasi', 'siralama',
  'arkadasinla', 'cevrimici', 'degisir', 'kazanirsin',
  'ucretsiz', 'kisilik'
];

/* Turkce/Almanca/Ispanyolca ozel karakterler, k() koduyla kurulur (pozitif
 * kontrol: metin GERCEKTEN dogru harfli mi yazilmis, bastan ASCII mi
 * kalmis anlamak icin). */
const TR_KODLARI = [0x15f, 0x11f, 0x131, 0x130, 0xf6, 0xfc, 0xe7, 0x15e, 0x11e, 0xd6, 0xdc, 0xc7];
const DE_KODLARI = [0xe4, 0xf6, 0xfc, 0xdf, 0xc4, 0xd6, 0xdc];
const ES_KODLARI = [0xe1, 0xe9, 0xed, 0xf3, 0xfa, 0xf1, 0xa1, 0xbf, 0xc1, 0xc9, 0xcd, 0xd3, 0xda, 0xd1];

const TR_OZEL = new RegExp('[' + TR_KODLARI.map(k).join('') + ']');
const DE_OZEL = new RegExp('[' + DE_KODLARI.map(k).join('') + ']');
const ES_OZEL = new RegExp('[' + ES_KODLARI.map(k).join('') + ']');

/* Duzeltme turu 1: ozel karakter kontrolu dil bazinda DEGIL alan bazinda
 * yapilir. Eskiden dilin TUM alanlari birlestirilip tek seferde taraniyordu;
 * bu, kisa bir alanin (orn. play.kisa) sessizce ASCII'ye duzlenmesini
 * YAKALAYAMAZDI, cunku ayni dildeki baska bir alan (uzun aciklama gibi)
 * zaten en az bir ozel karakter tasiyordu ve toplam kontrolu gecerdi.
 *
 * TUM DILLERDE muaf olan iki alan: play.baslik ve apple.ad - tasarim
 * geregi dort dilde de ayni marka adi 'FourHit'tir (cevrilmez, degismez -
 * cozulen belirsizlik #1), yani hicbir dilde ozel karakter tasimasi
 * BEKLENMEZ.
 *
 * Duzeltme turu 3 (ilk hali) + son kapi duzeltmesi (kapsam daraltma):
 * apple.altBaslik ONCE TUM DILLER icin muaf yapilmisti, ama olculen sorun
 * YALNIZCA es-ES'teydi - 30 karakterlik bu alanda es-ES'te HEM dogal bir
 * Ispanyolca ifade HEM aksan birlikte bulunamadi ("Cuatro en raya
 * reinventado", 26 karakter, tamamen dogal ama aksansiz; denenen
 * "aksanli" alternatifler zorlanmis, ceviri kokulu cikti). Istisnayi tum
 * dillere yaymak GEREGINDEN GENISTI: tr-TR ve de-DE alt basliklari icin
 * boyle bir celiski YOKTU, onlarin pozitif ozel-karakter korumasi
 * BEDAVADAN dusmus oluyordu (orn. tr-TR'de "Her macta" gibi bir ASCII
 * duzlenmesi artik hicbir testten gecmezdi). Bu yuzden istisna DIL
 * KAPSAMLI yapildi: yalnizca es-ES.apple.altBaslik muaf, digerleri
 * (tr-TR.apple.altBaslik ve de-DE.apple.altBaslik dahil) hala kendi
 * ozel karakterini tasimak ZORUNDA. Metin degil, SADECE ES-ES icin
 * gerekcelendirilmis kisim kadar kural esnetildi. */
const OZEL_KARAKTER_ISTISNASI_TUM_DILLER = ['play.baslik', 'apple.ad'];
const OZEL_KARAKTER_ISTISNASI_DIL_OZEL = {
  'es-ES': ['apple.altBaslik']
};

function ozelKarakterMuaf(dil, yol) {
  if (OZEL_KARAKTER_ISTISNASI_TUM_DILLER.includes(yol)) return true;
  const dilOzel = OZEL_KARAKTER_ISTISNASI_DIL_OZEL[dil] || [];
  return dilOzel.includes(yol);
}

let VERI;

test('JSON ayristirilabiliyor ve tam olarak dort dil var', () => {
  assert.doesNotThrow(() => { VERI = JSON.parse(HAM); }, 'aciklamalar.json gecerli JSON olmali');
  assert.ok(VERI.diller && typeof VERI.diller === 'object', 'diller nesnesi olmali');

  const gelenDiller = Object.keys(VERI.diller).sort();
  assert.deepStrictEqual(gelenDiller, [...BEKLENEN_DILLER].sort(),
    'diller altinda TAM OLARAK en-US, tr-TR, de-DE, es-ES olmali - fazlasi da eksigi de hata');

  assert.equal(VERI.surum, 1, 'surum alani 1 olmali (sema surumu, gelecekte degisirse test de guncellenmeli)');
});

/* Duzeltme turu 1: aciklamalar.json GERCEK UTF-8 karakterle yazilir; amac
 * "oldugu gibi magaza konsoluna yapistirilabilir" olmasidir. Eger biri
 * (insan ya da arac) bu dosyayi tekrar JSON '\u00XX' kacis dizileriyle
 * yazarsa, JSON.parse() bunu sessizce dogru karaktere cevirir ve yukaridaki
 * testler farki GOREMEZ - ama dosyayi acip kopyalayan bir insan ekranda
 * kacis dizisinin kendisini gorur, dogru harfli metni degil. Bu yuzden
 * HAM (henuz JSON.parse'tan GECMEMIS) metin dogrudan taranir. Arama dizgisi
 * bu dosyanin ASCII kalmasi icin String.fromCharCode ile kurulur: 92 = ters
 * egik cizgi, 117 = kucuk harf 'u'. Yani "o-umlaut" harfi iceren bir sozcuk
 * JSON'da ters-egik-cizgi + u + dort haneli kod ile yazilmissa (kacis
 * dizisi), bu kontrol onu yakalar; dosyada GERCEK UTF-8 karakter bekler. */
test('aciklamalar.json ham metninde JSON unicode kacis dizisi yok, BOM yok, CRLF yok', () => {
  const kacisArandi = String.fromCharCode(92, 117); // ters egik cizgi + u
  assert.ok(!HAM.includes(kacisArandi),
    'aciklamalar.json GERCEK UTF-8 karakterle yazilmali, JSON kacis dizisiyle degil ' +
    '(dosya oldugu gibi magaza konsoluna yapistirilabilir olmali)');
  assert.notEqual(HAM.charCodeAt(0), 0xfeff, 'aciklamalar.json BOM ile baslamamali');
  assert.ok(!HAM.includes('\r'), 'aciklamalar.json LF satir sonu kullanmali, CRLF degil');
});

test('her dilde sekiz alanin hepsi var, dizgi ve bos degil', () => {
  for (const dil of BEKLENEN_DILLER) {
    const d = VERI.diller[dil];
    for (const yol of ALANLAR) {
      const v = alanDegeri(d, yol);
      assert.equal(typeof v, 'string', dil + '.' + yol + ' dizgi olmali');
      assert.notEqual(v.trim(), '', dil + '.' + yol + ' bos olamaz');
    }
  }
});

test('her alan kendi karakter sinirini asmiyor', () => {
  for (const dil of BEKLENEN_DILLER) {
    const d = VERI.diller[dil];
    for (const yol of ALANLAR) {
      const v = alanDegeri(d, yol);
      const n = uzunluk(v);
      assert.ok(n <= SINIRLAR[yol],
        dil + '.' + yol + ' sinirin ustunde: ' + n + ' / ' + SINIRLAR[yol]);
    }
  }
});

test('apple anahtar sozcukler: virgulle ayrilmis, bosluksuz, tekrarsiz', () => {
  for (const dil of BEKLENEN_DILLER) {
    const kw = VERI.diller[dil].apple.anahtarSozcukler;
    assert.ok(!kw.includes(', ') && !kw.includes(' ,'),
      dil + ' anahtarSozcukler virgul etrafinda bosluk barindirmamali');
    assert.equal(kw, kw.trim(),
      dil + ' anahtarSozcukler dizginin basinda/sonunda bosluk barindirmamali');

    const parcalar = kw.split(',');
    assert.ok(parcalar.length > 1, dil + ' anahtarSozcukler birden fazla sozcuk icermeli');
    for (const p of parcalar) {
      assert.notEqual(p.trim(), '', dil + ' anahtarSozcukler bos sozcuk barindirmamali');
    }

    /* Duzeltme turu 3: tekrar kontrolu HARF DUYARLIYDI (orn. 'Puzzle' ile
     * 'puzzle' ayri sayiliyordu) ve yalnizca IFADE duzeyindeydi (orn.
     * 'masa oyunu' ile 'oyunu' arasindaki jeton tekrarini goremezdi).
     * Asagida IKI ayri kontrol var: once ifadeler kucuk harfe cevrilip
     * tekrar bakiliyor, sonra virgul/bosluktan JETONLARA ayrilip o
     * duzeyde de tekrar ariyor. */
    const parcalarKucuk = parcalar.map((p) => p.toLowerCase());
    const tekilIfade = new Set(parcalarKucuk);
    assert.equal(tekilIfade.size, parcalarKucuk.length,
      dil + ' anahtarSozcukler harf buyuklugunden bagimsiz tekrar eden ifade barindirmamali');

    const jetonlar = kw.toLowerCase().split(/[,\s]+/).filter(Boolean);
    const tekilJeton = new Set(jetonlar);
    const tekrarEdenler = jetonlar.filter((j, i) => jetonlar.indexOf(j) !== i);
    assert.equal(tekilJeton.size, jetonlar.length,
      dil + ' anahtarSozcukler jeton duzeyinde tekrar barindirmamali: ' + tekrarEdenler.join(', '));
  }
});

/* Duzeltme turu 2: Apple'in kendi ASO kurali - uygulama adi ve alt baslikta
 * GECEN sozcukler zaten indekslidir, anahtarSozcukler alaninda TEKRAR
 * yazmanin 100 karakterlik butceyi bosa harcamaktan baska faydasi yoktur.
 * Bu test apple.altBaslik ile apple.anahtarSozcukler arasindaki JETON
 * duzeyinde ortusmeyi olcer (ifade degil - "board game" ile "board" ayni
 * jeton sayilmaz, ama "board" hem altBaslik'ta hem anahtarSozcukler'de
 * AYNI jeton olarak gecerse yakalanir).
 *
 * Esik 0: su an dort dilde de ortusme yok, kontrolorun yeniden inceleme
 * sonucu olarak boyle duzeltildi. Kisa (1-3 harfli) sozcukler ("a", "in",
 * "the", "en", "ve"...) kapsam disi - bunlar zaten ASO acisindan anlamsiz
 * ve her dilde sikca rastlanir, yanlis pozitif verirlerdi. Regex Latin
 * harflerini VE Turkce/Almanca/Ispanyolca ozel karakterlerini (U+00C0-
 * U+024F araligi) kapsar, boylece dosya ASCII kalirken dogru harfli
 * kelimeler de dogru ayristirilir. */
/* a-z + Latin-1 Supplement/Latin Extended-A/B araligi (U+00C0 - U+024F):
 * Turkce/Almanca/Ispanyolca'nin ozel harflerinin hepsini kapsar, k() ile
 * kurulur (dosya ASCII kalsin diye, bkz. k() tanimi yukarida). En az 4 kod
 * noktali diziler "sozcuk" sayilir; "a", "in", "en", "ve" gibi kisa baglac/
 * edat/artikeller kapsam disi kalir - bunlar her dilde sikca rastlanir ve
 * ASO acisindan zaten anlamsizdir, dahil edilirse yanlis pozitif verirler. */
const SOZ_REGEX = new RegExp('[a-z' + k(0xc0) + '-' + k(0x24f) + ']{4,}', 'g');

test('apple.altBaslik sozcukleri apple.anahtarSozcukler ile asiri ortusmuyor', () => {
  const ESIK = 0;

  for (const dil of BEKLENEN_DILLER) {
    const alt = VERI.diller[dil].apple.altBaslik.toLowerCase();
    const kw = VERI.diller[dil].apple.anahtarSozcukler.toLowerCase();

    const altSozler = new Set(alt.match(SOZ_REGEX) || []);
    const kwParcalari = kw.split(/[,\s]+/).filter(Boolean);

    const ortusenler = kwParcalari.filter((p) => altSozler.has(p));
    assert.ok(ortusenler.length <= ESIK,
      dil + ' apple.anahtarSozcukler, apple.altBaslik ile ' + ortusenler.length +
      ' jeton paylasiyor (esik ' + ESIK + '): ' + ortusenler.join(', ') +
      ' - bu jetonlar zaten alt baslikta indeksli, anahtar sozcuklerde tekrarlanmasin');
  }
});

test('yasak iddialar hicbir dilde gecmiyor', () => {
  /* Son kapi duzeltmesi: burada da trKucult() (tr-locale) kullanilir, duz
   * .toLowerCase() DEGIL. Sebep M2'deki ile ayni: yerel-bagimsiz kucultme
   * Turkce buyuk 'I'yi (ozellikle noktali-buyuk-I bicimiyle) yanlis
   * kucultur. Olculen: "REKLAM ICERMEZ" sozcugu dogru Turkce yazimda
   * noktali buyuk I ile baslar (icermez -> dogrusu noktali i ile), ama
   * duz .toLowerCase() bunu birlesik noktali kucuk "i" + ayri bir nokta
   * karakteri cikarir ve kalibi KACIRIR; trKucult ile dogru kucultulup
   * yakalanir. Bu sinif bu gorevde ucuncu kez delik verdi (eksik harf,
   * eksik cift bicim, simdi locale) - ayni hatayi YASAK_KALIPLAR'a yeni
   * Turkce kalip (reklam icermez) eklerken fark ettik. */
  for (const dil of BEKLENEN_DILLER) {
    const d = VERI.diller[dil];
    const parcalar = [];
    for (const grup of Object.values(d)) {
      for (const v of Object.values(grup)) parcalar.push(v);
    }
    const tumMetin = trKucult(parcalar.join(' \n '));
    for (const kalip of YASAK_KALIPLAR) {
      assert.ok(!tumMetin.includes(trKucult(kalip)),
        dil + ' metninde yasak kalip gecti: "' + kalip + '"');
    }
  }
});

/* Duzeltme turu 3: TURKCE 'I' SORUNU. Yerel-bagimsiz .toLowerCase() buyuk
 * harfli 'I' (noktasiz) harfini kucuk 'i' (noktali) yapar - ama Turkce'de
 * buyuk 'I'nin kucugu 'i' DEGIL 'i' (noktasiz, k(0x131)) olmalidir. Bu
 * yuzden dogru yazilmis BUYUK HARFLI bir Turkce sozcuk ("TURNUVASI" gibi -
 * kucugu "turnuvas" + k(0x131) olmasi gereken) duz .toLowerCase() ile
 * yanlislikla "turnuvasi" (ASCII duzlenmis bicim!) olur ve asagidaki tarama
 * onu HAKSIZ YERE reddederdi. trKucult, 'tr' yerel ayarini kullanarak bunu
 * dogru yapar: 'TURNUVASI'.toLocaleLowerCase('tr') -> "turnuvas" + noktasiz
 * i, duz .toLowerCase() -> "turnuvasi" (yanlis). Asagidaki regresyon
 * testi bunu dogrudan kanitlar. */
function trKucult(metin) {
  return metin.toLocaleLowerCase('tr');
}

test('tr-TR metinlerinde ASCII duzlenmis sozcuk yok', () => {
  const d = VERI.diller['tr-TR'];
  const parcalar = [];
  for (const grup of Object.values(d)) {
    for (const v of Object.values(grup)) parcalar.push(v);
  }
  const tumMetin = trKucult(parcalar.join(' \n '));

  for (const bicim of DUZLESMIS_BICIMLER) {
    assert.ok(!tumMetin.includes(bicim),
      'tr-TR metninde ASCII duzlenmis bicim gecti: "' + bicim + '" (dogru harfliyle yazilmali)');
  }
});

test('tr kucultme buyuk harfli DOGRU Turkce sozcukleri yanlislikla reddetmiyor (gerileme testi)', () => {
  /* Bu ornekler kucultulunce DUZLESMIS_BICIMLER listesindeki ascii
   * bicimlerle AYNI harfleri tasiyacak sozcuklerdir ama BUYUK harfle ve
   * GERCEKTEN DOGRU Turkce yazimla yazilmislardir (Turkce'de buyuk harf,
   * noktasiz kucuk 'i' icin duz ASCII 'I' kullanir, noktali kucuk 'i'
   * icin noktali-buyuk-I (U+0130) kullanir). Son kapi duzeltmesi: ilk
   * surumde UCRETSIZ ve KISILIK ornekleri BUYUK-U ve BUYUK-S harfiyle
   * yaziliydi - ama dogrusu U-umlaut (U+00DC) ve S-cedilla (U+015E) + I
   * yerine noktali-buyuk-I (U+0130) ister; o hali GERCEKTEN dogru Turkce
   * degildi,
   * yalnizca kismen dogruydu. Simdi k() ile GERCEK buyuk harfli dogru
   * bicimler kuruldu: 'U-umlaut CRETS I-noktali Z' -> kucultulunce
   * "ucretsiz" (u-umlaut ile), 'K I-noktali S-cedilla I-noktali L
   * I-noktali K' -> kucultulunce "kisilik" (s-cedilla ile). Digerleri
   * (TURNUVASI, KUPASI, SIRALAMA, KAZANIRSIN) zaten yalnizca duz ASCII
   * buyuk 'I' iceriyor ve baska hic bir harf duzeltmesi gerektirmiyordu,
   * oldugu gibi dogruydu - degistirilmedi.
   *
   * Yalnizca buyuk 'I' ya da noktali-buyuk-I ICEREN ornekler secildi - bunlar gecmeyen bir
   * sozcukte (orn. 'GUNUN') tr-locale ile duz kucultme zaten AYNI sonucu
   * verir, o zaman notEqual kontrolu anlamsiz olurdu. */
  const buyukHarfliDogruOrnekler = [
    'TURNUVASI', 'KUPASI', 'SIRALAMA', 'KAZANIRSIN',
    k(0xdc) + 'CRETS' + k(0x130) + 'Z',                         /* dogru buyuk harfli yazim, bkz. yukaridaki aciklama */
    'K' + k(0x130) + k(0x15e) + k(0x130) + 'L' + k(0x130) + 'K' /* dogru buyuk harfli yazim, bkz. yukaridaki aciklama */
  ];
  for (const ornek of buyukHarfliDogruOrnekler) {
    const dogruKucultme = trKucult(ornek);
    const yanlisKucultme = ornek.toLowerCase(); // yerel-bagimsiz, Turkce icin HATALI
    assert.notEqual(dogruKucultme, yanlisKucultme,
      '"' + ornek + '" icin tr-locale kucultme ile duz kucultme AYNI cikti - ' +
      'bu, Turkce I sorununun test tarafindan hala cozulmedigini gosterir');
    assert.ok(!DUZLESMIS_BICIMLER.includes(dogruKucultme),
      'trKucult("' + ornek + '") = "' + dogruKucultme + '" yanlislikla ' +
      'ASCII duzlenmis bicimlerden biriyle AYNI cikmamali');
  }
});

/* Duzeltme turu 1 (genisletildi turu 3'te, kapsami daraltildi son kapi
 * duzeltmesinde): asagidaki uc test dil bazinda DEGIL ALAN BAZINDA
 * kontrol eder (bkz. ozelKarakterMuaf() tanimi). play.baslik ve apple.ad
 * ('FourHit' marka adi) HER DILDE muaf; apple.altBaslik ise YALNIZCA
 * es-ES'te muaf (gerekcesi yukarida) - tr-TR ve de-DE'nin alt basliklari
 * dahil geri kalan TUM alanlar kendi dilinin en az bir ozel karakterini
 * icermek ZORUNDA. */
test('tr-TR alanlarinin her birinde Turkce ozel karakter var (marka adi haric)', () => {
  const d = VERI.diller['tr-TR'];
  for (const yol of ALANLAR) {
    if (ozelKarakterMuaf('tr-TR', yol)) continue;
    const v = alanDegeri(d, yol);
    assert.ok(TR_OZEL.test(v),
      'tr-TR.' + yol + ' en az bir Turkce ozel karakter (s-cedilla, g-breve, noktasiz i, o-umlaut, u-umlaut, c-cedilla) icermeli: "' + v + '"');
  }
});

test('de-DE alanlarinin her birinde Almanca ozel karakter var (marka adi haric)', () => {
  const d = VERI.diller['de-DE'];
  for (const yol of ALANLAR) {
    if (ozelKarakterMuaf('de-DE', yol)) continue;
    const v = alanDegeri(d, yol);
    assert.ok(DE_OZEL.test(v),
      'de-DE.' + yol + ' en az bir Almanca ozel karakter (a/o/u-umlaut, es-zet) icermeli: "' + v + '"');
  }
});

test('es-ES alanlarinin her birinde Ispanyolca ozel karakter var (marka adi haric, apple.altBaslik ayrica muaf)', () => {
  const d = VERI.diller['es-ES'];
  for (const yol of ALANLAR) {
    if (ozelKarakterMuaf('es-ES', yol)) continue;
    const v = alanDegeri(d, yol);
    assert.ok(ES_OZEL.test(v),
      'es-ES.' + yol + ' en az bir Ispanyolca ozel karakter (aksanli sesli, n-tilde, ters unlem/soru) icermeli: "' + v + '"');
  }
});

test('dort dilin uzun aciklamalari birbirinden farkli', () => {
  const playUzun = BEKLENEN_DILLER.map((dil) => VERI.diller[dil].play.uzun);
  assert.equal(new Set(playUzun).size, BEKLENEN_DILLER.length,
    'play.uzun kopyala-yapistir unutulmus ceviri icermemeli - dort dil de birbirinden farkli olmali');

  const appleAciklama = BEKLENEN_DILLER.map((dil) => VERI.diller[dil].apple.aciklama);
  assert.equal(new Set(appleAciklama).size, BEKLENEN_DILLER.length,
    'apple.aciklama kopyala-yapistir unutulmus ceviri icermemeli - dort dil de birbirinden farkli olmali');
});

/* Gorev: "magaza metninde sayi bicimi dort dilde tutarli olur". Olcum:
 * play.uzun ve apple.aciklama alanlarinda en-US/de-DE/es-ES sayilari
 * YAZIYLA yaziyor (three/thirty/sixty, drei/dreissig/sechzig,
 * tres/treinta/sesenta - de-DE mod adini bile yaziyla yazmis); tr-TR ise
 * ayni paragrafta bazen yaziyla (sekiz, on, on bes, alti) bazen rakamla
 * (3, 30, 60) yaziyordu. Kural TEK dile ozel YAZILMAZ - tutarlilik iddiasi
 * DORT DIL ARASINDA oldugu icin kural da dort dili baglar; aksi halde ayni
 * hata yarin baska bir dilde sessizce dogabilirdi.
 *
 * Desen: play.uzun ve apple.aciklama icinde izin verilen TEK yalin rakam
 * mod adidir (6'li / 6-in-a-row / modo de 6) - KASITLI ve DORT dilde de
 * TUTARLI, bu yuzden ACIK bir istisna olarak kodlanir (bir desene
 * gizlenmez - depodan ogrenilen ders: desen tabanli sessiz muafiyet
 * ileride yeni bir sorunu yutabilir, bkz. BEKLEYEN_CEVIRI kararindaki
 * tek tek anahtar yazma tercihi). Mod adi disinda baska HERHANGI bir yalin
 * rakam gecerse (dort dilden HANGISINDE olursa olsun) test duser.
 *
 * KAPANIS TURU - ALANA BAGLI STANDART: ilk olcum apple.promosyon alanini
 * (kisa, 170 karakter tavanli tanitim metni) kapsam disi birakmisti, cunku
 * standardin TEK YONLU (her zaman yaziyla) oldugu varsayilmisti. Sonradan
 * yapilan olcum tersini gosterdi: apple.promosyon alaninda en-US, de-DE,
 * es-ES UCU de sayiyi RAKAMLA yaziyor ("8-player", "8-Spieler",
 * "8 jugadores"), yalnizca tr-TR yaziyla yaziyordu ("sekiz kisilik").
 * Yani depo standardi ALANA BAGLI: uzun aciklamada (play.uzun/
 * apple.aciklama) sayilar YAZIYLA, kisa tanitim metninde (apple.promosyon)
 * sayilar RAKAMLA - kisa alanda karakter butcesi dar oldugu icin rakam yer
 * kazandirir, bu da makul bir gerekce. tr-TR HER IKI alanda da, FARKLI
 * yonlerde, bu alana-bagli standarttan sapmisti; asagidaki ikinci test
 * apple.promosyon icin bu standardi kilitler. play.kisa ve apple.altBaslik
 * icin boyle bir kurala GEREK YOK - dort dilde de olcum rakam bulamadi,
 * kisitlama koymak sadece bos yere gelecekteki bir rakam kullanimini
 * yasaklamis olurdu. */
const MOD_ADI_RAKAM_ISTISNASI = '6';

function modAdiHaricYalinRakamlar(metin) {
  const bulunanlar = metin.match(/\d+/g) || [];
  return bulunanlar.filter((sayi) => sayi !== MOD_ADI_RAKAM_ISTISNASI);
}

test('play.uzun ve apple.aciklama icinde mod adi disinda yalin rakam yok (DORT dilde de)', () => {
  for (const dil of BEKLENEN_DILLER) {
    const d = VERI.diller[dil];
    for (const yol of ['play.uzun', 'apple.aciklama']) {
      const v = alanDegeri(d, yol);
      const fazlalik = modAdiHaricYalinRakamlar(v);
      assert.deepStrictEqual(fazlalik, [],
        dil + '.' + yol + ' icinde mod adi (' + MOD_ADI_RAKAM_ISTISNASI +
        ') disinda yalin rakam gecti: ' + JSON.stringify(fazlalik) +
        ' - sayilar dort dilde de YAZIYLA yazilmali (tutarlilik)');
    }
  }
});

/* apple.promosyon icin METNE degil DESENE bakan KARSILASTIRMALI kural:
 * "dort dilin hepsi rakam KULLANIYOR MU" sorusunun cevabi dort dilde AYNI
 * olmali (hepsi 'evet' ya da hepsi 'hayir'). Bu, "apple.promosyon'da sayi
 * rakamla yazilir" diye SABIT bir deger yazmaktan daha saglam: metin
 * ileride degisip uc dil de yaziyla sayi kullanmaya gecse bile kural
 * calismaya devam eder, cunku tek basina rakam/yazi tercihini DEGIL
 * dort dil arasindaki TUTARLILIGI olcer - ayni tasarim ilkesi play.uzun/
 * apple.aciklama testinde de (yukarida) gecerliydi. Mod adi istisnasi
 * BURADA yok, cunku apple.promosyon metninde hicbir dilde mod adi
 * (6'li/6-in-a-row) gecmiyor - olculdu. */
test('apple.promosyon alaninda sayi bicimi dort dilde TUTARLI (hepsi rakam ya da hepsi yaziyla)', () => {
  const rakamVarMi = {};
  for (const dil of BEKLENEN_DILLER) {
    const v = VERI.diller[dil].apple.promosyon;
    rakamVarMi[dil] = /\d/.test(v);
  }
  const benzersizDegerler = new Set(Object.values(rakamVarMi));
  assert.equal(benzersizDegerler.size, 1,
    'apple.promosyon alaninda sayi bicimi dort dil arasinda TUTARSIZ (bazilari rakam ' +
    'kullaniyor, bazilari yaziyla) - bulunan: ' + JSON.stringify(rakamVarMi));
});

test('hicbir metinde HTML etiketi yok', () => {
  for (const dil of BEKLENEN_DILLER) {
    const d = VERI.diller[dil];
    for (const yol of ALANLAR) {
      const v = alanDegeri(d, yol);
      assert.ok(!v.includes('<') && !v.includes('>'),
        dil + '.' + yol + ' icinde < veya > karakteri olmamali (HTML yok)');
    }
  }
});
