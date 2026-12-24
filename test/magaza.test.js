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
  'no draws', 'without draws',
  'beraberlik yok', 'berabere kalmaz',
  'kein remis', 'ohne remis',
  'sin empates',
  'no ads', 'ad-free', 'adfree',
  'reklamsiz', 'reklam yok',
  'reklams' + k(0x131) + 'z',              /* dogru harfli: reklamsiz */
  'werbefrei', 'ohne werbung',
  'sin anuncios',
  'contains ads', 'reklam iceriyor',
  'secure connection', 'encrypted',
  'guvenli baglanti',
  'g' + k(0xfc) + 'venli ba' + k(0x11f) + 'lant' + k(0x131), /* dogru harfli: guvenli baglanti */
  'sifreli',
  k(0x15f) + 'ifreli',                     /* dogru harfli: sifreli */
  'verschlusselt',
  'versch' + k(0xfc) + 'sselt',            /* dogru harfli: verschlusselt */
  'cifrado',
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

let VERI;

test('JSON ayristirilabiliyor ve tam olarak dort dil var', () => {
  assert.doesNotThrow(() => { VERI = JSON.parse(HAM); }, 'aciklamalar.json gecerli JSON olmali');
  assert.ok(VERI.diller && typeof VERI.diller === 'object', 'diller nesnesi olmali');

  const gelenDiller = Object.keys(VERI.diller).sort();
  assert.deepStrictEqual(gelenDiller, [...BEKLENEN_DILLER].sort(),
    'diller altinda TAM OLARAK en-US, tr-TR, de-DE, es-ES olmali - fazlasi da eksigi de hata');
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

    const parcalar = kw.split(',');
    assert.ok(parcalar.length > 1, dil + ' anahtarSozcukler birden fazla sozcuk icermeli');
    for (const p of parcalar) {
      assert.notEqual(p.trim(), '', dil + ' anahtarSozcukler bos sozcuk barindirmamali');
    }
    const tekil = new Set(parcalar);
    assert.equal(tekil.size, parcalar.length, dil + ' anahtarSozcukler tekrar eden sozcuk barindirmamali');
  }
});

test('yasak iddialar hicbir dilde gecmiyor', () => {
  for (const dil of BEKLENEN_DILLER) {
    const d = VERI.diller[dil];
    const parcalar = [];
    for (const grup of Object.values(d)) {
      for (const v of Object.values(grup)) parcalar.push(v);
    }
    const tumMetin = parcalar.join(' \n ').toLowerCase();
    for (const kalip of YASAK_KALIPLAR) {
      assert.ok(!tumMetin.includes(kalip.toLowerCase()),
        dil + ' metninde yasak kalip gecti: "' + kalip + '"');
    }
  }
});

test('tr-TR metinlerinde ASCII duzlenmis sozcuk yok, Turkce ozel karakter var', () => {
  const d = VERI.diller['tr-TR'];
  const parcalar = [];
  for (const grup of Object.values(d)) {
    for (const v of Object.values(grup)) parcalar.push(v);
  }
  const tumMetin = parcalar.join(' \n ').toLowerCase();

  for (const bicim of DUZLESMIS_BICIMLER) {
    assert.ok(!tumMetin.includes(bicim),
      'tr-TR metninde ASCII duzlenmis bicim gecti: "' + bicim + '" (dogru harfliyle yazilmali)');
  }

  assert.ok(TR_OZEL.test(parcalar.join(' ')),
    'tr-TR metinlerinde en az bir Turkce ozel karakter (s-cedilla, g-breve, noktasiz i, o-umlaut, u-umlaut, c-cedilla) olmali');
});

test('de-DE metinlerinde Almanca ozel karakter var', () => {
  const d = VERI.diller['de-DE'];
  const parcalar = [];
  for (const grup of Object.values(d)) {
    for (const v of Object.values(grup)) parcalar.push(v);
  }
  assert.ok(DE_OZEL.test(parcalar.join(' ')),
    'de-DE metinlerinde en az bir Almanca ozel karakter (a/o/u-umlaut, es-zet) olmali');
});

test('es-ES metinlerinde Ispanyolca ozel karakter var', () => {
  const d = VERI.diller['es-ES'];
  const parcalar = [];
  for (const grup of Object.values(d)) {
    for (const v of Object.values(grup)) parcalar.push(v);
  }
  assert.ok(ES_OZEL.test(parcalar.join(' ')),
    'es-ES metinlerinde en az bir Ispanyolca ozel karakter (aksanli sesli, n-tilde, ters unlem/soru) olmali');
});

test('dort dilin uzun aciklamalari birbirinden farkli', () => {
  const playUzun = BEKLENEN_DILLER.map((dil) => VERI.diller[dil].play.uzun);
  assert.equal(new Set(playUzun).size, BEKLENEN_DILLER.length,
    'play.uzun kopyala-yapistir unutulmus ceviri icermemeli - dort dil de birbirinden farkli olmali');

  const appleAciklama = BEKLENEN_DILLER.map((dil) => VERI.diller[dil].apple.aciklama);
  assert.equal(new Set(appleAciklama).size, BEKLENEN_DILLER.length,
    'apple.aciklama kopyala-yapistir unutulmus ceviri icermemeli - dort dil de birbirinden farkli olmali');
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
