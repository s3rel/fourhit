/* FourHit - dil sozlugu butunlugu
 *
 *   node test/i18n.test.js
 *
 * Ceviri hatalarinin cogu sessizdir: bir anahtar bir dilde unutulur,
 * oyuncunun ekraninda bos ya da yabanci bir satir kalir ve kimse fark
 * etmez. Bu test o sessizligi bozar.
 *
 * Sinanan seyler:
 *   - her anahtar DORT dilde de var mi,
 *   - bir dildeki {yer} tutucular Ingilizcesiyle birebir ayni mi
 *     (eksik tutucu = ekranda kaybolan sayi, fazlasi = "{n}" yazisi),
 *   - kodda cagrilan her anahtar sozlukte var mi,
 *   - index.html'deki her data-i18n karsiligini buluyor mu,
 *   - ulkeye gore acilis dili dogru mu.
 */
'use strict';

const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const KOK = path.resolve(__dirname, '..');
const DILLER = ['en', 'tr', 'de', 'es'];

/* i18n.js tarayici modulu; dusak bir pencere icinde calistirilir. */
function yukle(navigator, timeZone) {
  const kutu = {
    navigator: navigator || {},
    localStorage: { getItem: () => null, setItem: () => {} },
    document: null,
    Intl: {
      DateTimeFormat: () => ({ resolvedOptions: () => ({ timeZone: timeZone || 'UTC' }) })
    }
  };
  kutu.self = kutu;
  vm.createContext(kutu);
  vm.runInContext(fs.readFileSync(path.join(KOK, 'client/js/i18n.js'), 'utf8'), kutu);
  return kutu.I18N;
}

/* Sozlugu ham metinden okur: T() yalnizca SECILI dili verir, biz hepsini
 * gormek istiyoruz. */
function sozluk() {
  const kaynak = fs.readFileSync(path.join(KOK, 'client/js/i18n.js'), 'utf8');
  const bas = kaynak.indexOf('const M = {');
  const son = kaynak.indexOf('\n  };', bas);
  assert.ok(bas > 0 && son > bas, 'sozluk blogu bulunamadi');
  const kutu = {};
  vm.createContext(kutu);
  vm.runInContext(kaynak.slice(bas, son + 4) + '\nthis.M = M;', kutu);
  return kutu.M;
}

const M = sozluk();

/* ------------------------------------------------------------------ */

test('her anahtar dort dilde de var', () => {
  const eksik = [];
  for (const [anahtar, satir] of Object.entries(M)) {
    for (const d of DILLER) {
      if (!satir[d] || !String(satir[d]).trim()) eksik.push(anahtar + ' [' + d + ']');
    }
  }
  assert.deepEqual(eksik, [], 'eksik ceviri: ' + eksik.join(', '));
});

test('yer tutucular her dilde ayni', () => {
  const tut = (m) => (String(m).match(/\{\w+\}/g) || []).slice().sort().join(',');
  const bozuk = [];
  for (const [anahtar, satir] of Object.entries(M)) {
    const olcu = tut(satir.en);
    for (const d of DILLER) {
      if (tut(satir[d]) !== olcu) {
        bozuk.push(anahtar + ' [' + d + ']: "' + tut(satir[d]) + '" != "' + olcu + '"');
      }
    }
  }
  assert.deepEqual(bozuk, [], 'yer tutucu uyusmazligi:\n  ' + bozuk.join('\n  '));
});

test('kodda cagrilan her anahtar sozlukte var', () => {
  const eksik = new Set();
  for (const dosya of ['client/js/main.js', 'client/js/screens.js']) {
    const kaynak = fs.readFileSync(path.join(KOK, dosya), 'utf8');
    for (const m of kaynak.matchAll(/\bT\('([\w.]+)'/g)) {
      // T('tour.' + st.id) gibi PARCALI anahtarlar burada yakalanamaz;
      // onlar asagidaki ayri testte tek tek dogrulanir.
      if (m[1].endsWith('.')) continue;
      if (!M[m[1]]) eksik.add(dosya + ': ' + m[1]);
    }
  }
  assert.deepEqual([...eksik], [], 'sozlukte olmayan anahtar: ' + [...eksik].join(', '));
});

test('index.html icindeki her data-i18n karsiligini buluyor', () => {
  const html = fs.readFileSync(path.join(KOK, 'client/index.html'), 'utf8');
  const eksik = new Set();
  let adet = 0;
  for (const m of html.matchAll(/data-i18n(?:-ph|-title)?="([\w.]+)"/g)) {
    adet++;
    if (!M[m[1]]) eksik.add(m[1]);
  }
  assert.ok(adet > 100, 'sayfada en az 100 isaretli metin olmali, bulunan: ' + adet);
  assert.deepEqual([...eksik], [], 'sayfada sozlukte olmayan anahtar: ' + [...eksik].join(', '));
});

test('oyunun ana dili Ingilizce', () => {
  const I = yukle({ languages: ['ja-JP'], language: 'ja-JP' }, 'Asia/Tokyo');
  assert.equal(I.kur(), 'en', 'taninmayan dilde Ingilizceye dusulmeli');
});

test('cihazin dili taninir', () => {
  for (const [kod, dil] of [['tr-TR', 'tr'], ['de-AT', 'de'], ['es-MX', 'es'], ['en-GB', 'en']]) {
    const I = yukle({ languages: [kod], language: kod }, 'UTC');
    assert.equal(I.kur(), dil, kod + ' -> ' + dil);
  }
});

test('cihaz dili Ingilizce olsa bile Turkiye Turkce acilir', () => {
  // Magazadan Turkiye'de indirilen cihazlarin dili Ingilizce birakilmis
  // olabilir; ulkeyi ele veren sey saat dilimi.
  const I = yukle({ languages: ['en-US'], language: 'en-US' }, 'Europe/Istanbul');
  assert.equal(I.kur(), 'tr');
});

test('eksik ceviri sessizce Ingilizceye duser, anahtar ekrana yazilmaz', () => {
  const I = yukle({ languages: ['tr-TR'] }, 'Europe/Istanbul');
  I.kur();
  assert.equal(I.T('tanimsiz.anahtar'), 'tanimsiz.anahtar',
               'olmayan anahtar kendi adini dondurmeli ki eksik gorunur olsun');
  assert.ok(I.T('menu.tek').length > 0);
});

test('yer tutucular degerlerle doldurulur', () => {
  const I = yukle({ languages: ['en-US'] }, 'UTC');
  I.kur();
  const m = I.T('tour.toplaniyor', { kisi: 3, hedef: 8 });
  assert.ok(m.includes('3') && m.includes('8'), 'degerler yerine gecmeli: ' + m);
  assert.ok(!m.includes('{'), 'doldurulmamis tutucu kalmamali: ' + m);
});

test('ad kutusunun yazisi dort dilde de dolu', () => {
  // Oyuncunun gordugu ILK kutu bu; bos kalmasi en gorunur hata olurdu.
  for (const d of DILLER) assert.ok(M['ad.placeholder'][d].length >= 3);
  assert.equal(M['ad.placeholder'].tr, 'Adınız');
  assert.equal(M['ad.placeholder'].en, 'Your name');
});

/* Asama adi T('tour.' + stageInfo.id) ile kurulur; parcali oldugu icin
 * yukaridaki tarama goremez. Uc asamanin da karsiligi olmak zorunda. */
test('turnuva asamalarinin adlari eksiksiz', () => {
  const config = require('../client/js/config.js');
  for (const st of config.TOURNEY.STAGES) {
    assert.ok(M['tour.' + st.id], 'eksik asama anahtari: tour.' + st.id);
    for (const d of DILLER) assert.ok(M['tour.' + st.id][d], st.id + ' [' + d + ']');
  }
});

/* ULKE dile karar verir, cihaz dili ikinci sirada gelir.
 *
 * Istenen davranis buydu: oyun hangi ulkede indirildiyse o dille acilsin.
 * Cihaz dilini once bakmak kurali bozuyordu - Turkiye'de Ingilizce telefon
 * siradan bir sey. */
test('ulke dili belirler, cihaz dili degil', () => {
  const durumlar = [
    [{ languages: ['en-US'] }, 'Europe/Istanbul', 'tr', 'Turkiye + Ingilizce telefon'],
    [{ languages: ['en-US'] }, 'Europe/Berlin',   'de', 'Almanya + Ingilizce telefon'],
    [{ languages: ['en-US'] }, 'America/Mexico_City', 'es', 'Meksika + Ingilizce telefon'],
    [{ languages: ['en-TR'] }, 'UTC',             'tr', 'dildeki bolge eki de sayilir'],
    [{ languages: ['tr-TR'] }, 'Europe/Istanbul', 'tr', 'Turkiye + Turkce telefon'],
    [{ languages: ['en-US'] }, 'America/New_York','en', 'ABD -> ana dil'],
    [{ languages: ['tr'] },    'America/New_York','tr', 'ulke bilinmiyorsa cihaz dili'],
    [{ languages: ['ja-JP'] }, 'Asia/Tokyo',      'en', 'taninmayan her sey -> Ingilizce']
  ];
  for (const [nav, tz, beklenen, not] of durumlar) {
    assert.equal(yukle(nav, tz).kur(), beklenen, not);
  }
});

/* Secim yapildiktan sonra ulke de cihaz dili de konusmaz. */
test('oyuncunun secimi her seyin onunde', () => {
  const kutu = yukle({ languages: ['en-US'] }, 'Europe/Istanbul');
  assert.equal(kutu.kur(), 'tr', 'secim yokken ulke konusur');
});
