/* FourHit - paket script kapsami bekci testi
 *
 *   node test/paket-kapsami.test.js
 *
 * Duzeltme turu 1'de bulunan GERCEK bosluk: yeni bir test/*.test.js dosyasi
 * eklendiginde, onu server/package.json'daki "test" ya da "test:tam"
 * script'ine BAGLAMAYI UNUTMAK SESSIZCE olur - dosya diskte durur, elle
 * `node test/X.test.js` ile kosulunca YESIL gorunur, ama standart
 * `npm test` (CI'nin ve gelistiricinin fiilen cagirdigi komut) o dosyayi
 * HICBIR ZAMAN calistirmaz. gizlilik.test.js VE magaza.test.js ikisi de
 * bu sekilde "sessizce disarida" kalmisti - biri onceki adimdan (magaza),
 * biri bu adimdan (gizlilik). Bu test, test/ dizinindeki HER *.test.js
 * dosyasinin server/package.json'daki iki script'ten (test, test:tam)
 * EN AZ BIRINDE adiyla gectigini dogrular; baglanmayan bir dosya varsa
 * bu test DUSER - boylece bosluk bir dahaki sefere SESSIZCE gecmez.
 *
 * Secilen yontem: ACIK LISTE + BEKCI TEST (dizin/joker tabanli `node --test
 * ../test/` degil). Gerekce: dizin taramasi turnuva.test.js'i de hizli
 * kosuya (`npm test`) sokar - repo BILINCLI olarak iki katmanli bir yapi
 * kullaniyor (hizli `test` + `turnuva` eklenmis yavas `test:tam`,
 * ~5 dakika). Acik liste + bekci bu ayrimi BOZMADAN korur; eklenen her
 * dosya icin GELISTIRICI hangi katmana (hizli/yavas) girecegine bilerek
 * karar verir, bekci yalnizca "hic karar verilmedi" durumunu yakalar.
 *
 * NOT: bu dosyanin KENDISI de test/*.test.js kalibina uyar - yani
 * server/package.json'a EKLENMEZSE, bu bekci test gelecekte KENDI
 * kendini de yakalardi (elle kosulmadikca). Bu yuzden bu dosya YAZILIRKEN
 * ayni commit'te server/package.json script'lerine EKLENDI - bkz. "test"
 * script'i.
 */
'use strict';

const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');

const TEST_DIZINI = path.join(__dirname);
const PAKET_JSON_YOLU = path.join(__dirname, '..', 'server', 'package.json');

function testDosyalariniListele() {
  return fs.readdirSync(TEST_DIZINI)
    .filter((ad) => ad.endsWith('.test.js'))
    .sort();
}

/* server/package.json'daki "test" ve "test:tam" script metinlerinde gecen
 * "../test/XXXX.test.js" kaliplarini cikarir. Dosya adi harf/rakam/tire/
 * alt-cizgi icerebilir (depodaki mevcut adlandirma boyle: mobil-android,
 * sunucu-kesif gibi). */
function scriptlerdenBagliDosyalariCikar(paket) {
  const scriptler = paket.scripts || {};
  const butunMetin = Object.values(scriptler).join(' \n ');
  const kalipRegex = /\.\.\/test\/([A-Za-z0-9_-]+\.test\.js)/g;
  const bagliOlanlar = new Set();
  let eslesme;
  while ((eslesme = kalipRegex.exec(butunMetin)) !== null) {
    bagliOlanlar.add(eslesme[1]);
  }
  return bagliOlanlar;
}

let PAKET;
test('server/package.json okunabiliyor ve gecerli JSON', () => {
  const ham = fs.readFileSync(PAKET_JSON_YOLU, 'utf8');
  assert.doesNotThrow(() => { PAKET = JSON.parse(ham); }, 'server/package.json gecerli JSON olmali');
  assert.ok(PAKET.scripts && typeof PAKET.scripts.test === 'string',
    'server/package.json icinde bir "test" scripti olmali');
});

test('test/ dizinindeki her *.test.js dosyasi npm script lerinden birine baglanmis', () => {
  const dosyalar = testDosyalariniListele();
  const bagliOlanlar = scriptlerdenBagliDosyalariCikar(PAKET);

  const baglanmamislar = dosyalar.filter((d) => !bagliOlanlar.has(d));

  assert.deepStrictEqual(baglanmamislar, [],
    'asagidaki test dosyalari server/package.json "test" ya da "test:tam" ' +
    'scriptlerinden hicbirine baglanmamis - "npm test" bunlari HICBIR ' +
    'ZAMAN calistirmaz: ' + baglanmamislar.join(', '));
});

/* Bonus guvence (bekci testin ANA gorevi disinda ama ayni dosyada ucuz):
 * repo'nun BILINCLI iki-katmanli tasarimini (hizli test / yavas test:tam)
 * sessizce bozacak bir degisikligi de yakalar - turnuva.test.js'in HIZLI
 * "test" scriptine kaymasi ~5 dakikalik suremi sessizce buyutur. */
test('turnuva.test.js hizli "test" scriptine degil yalnizca "test:tam"a bagli (iki katmanli tasarim korunuyor)', () => {
  const hizliScript = PAKET.scripts.test;
  assert.ok(!/\.\.\/test\/turnuva\.test\.js/.test(hizliScript),
    'turnuva.test.js hizli "test" scriptine sizmis - bu, ~5 dakikalik ' +
    'kararsiz testi her "npm test" kosusuna sessizce ekler; yalnizca ' +
    '"test:tam" icinde kalmali');
});
