/* FourHit - iOS magaza uyumlulugu
 *
 *   node --test test/mobil-ios.test.js
 *
 * mobil/ios-uyumluluk-uygula.mjs, `npx cap add ios` ile URETILEN iOS
 * projesinde App Store Connect'in sart kostugu iki ayari yapar:
 *
 *   1. Info.plist -> ITSAppUsesNonExemptEncryption = false
 *      (ihracat uyumlulugu beyani). Beyan yoksa yukleme basarili olur
 *      ama derleme TestFlight'ta MISSING_EXPORT_COMPLIANCE durumunda
 *      takilir - yani hata GEC ve SESSIZ gelir, derleme gunlugunde
 *      degil, gunler sonra panelde fark edilir. Testlerin yakalamasi
 *      gereken tam olarak bu.
 *   2. App.xcodeproj -> IPHONEOS_DEPLOYMENT_TARGET 13.0 -> 15.0
 *      (Apple uyarisi 90068; Nisan 2027'den sonra ret sebebi).
 *
 * Her ikisi de SESSIZCE bozulabilecek turden: betik "uygulandi" basip
 * arkada hicbir sey degismemis olabilir. Testler bu yuzden yalnizca
 * cikis kodunu degil, DOSYA ICERIGINI dogrular ve ayrica:
 *
 *   - ikinci kosuda anahtarin TEKRARLANMADIGINI (idempotentlik),
 *   - anahtar BASKA bir degerle (true) duruyorsa betigin UZERINE
 *     YAZMADIGINI ve exit 1 ile durdugunu,
 *   - agac yarimken (Info.plist / project.pbxproj yok) anlasilir bir
 *     yonlendirmeyle durdugunu
 *
 * olcer. Gercek mobil/ios/ agacina HIC dokunulmaz: betik FOURHIT_IOS
 * ile gecici bir agaca yonlendirilir (android-ats-uygula.mjs'deki
 * FOURHIT_ANDROID ile ayni fikir).
 */
'use strict';

const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');

const KOK = path.resolve(__dirname, '..');
const BETIK = path.join(KOK, 'mobil', 'ios-uyumluluk-uygula.mjs');

/* Capacitor 6'nin ios-pods-template'inden gelen Info.plist'in kucuk bir
 * benzeri (sekme girintisi dahil, cunku betik ayni girintiyle yaziyor).
 * ITSAppUsesNonExemptEncryption burada YOK - sablonda da yok, zaten
 * sorunun kaynagi bu. */
const ORNEK_PLIST =
  '<?xml version="1.0" encoding="UTF-8"?>\n' +
  '<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">\n' +
  '<plist version="1.0">\n' +
  '<dict>\n' +
  '\t<key>CFBundleDisplayName</key>\n' +
  '\t<string>FourHit</string>\n' +
  '\t<key>CFBundleIdentifier</key>\n' +
  '\t<string>$(PRODUCT_BUNDLE_IDENTIFIER)</string>\n' +
  '\t<key>LSRequiresIPhoneOS</key>\n' +
  '\t<true/>\n' +
  '\t<key>UISupportedInterfaceOrientations</key>\n' +
  '\t<array>\n' +
  '\t\t<string>UIInterfaceOrientationPortrait</string>\n' +
  '\t</array>\n' +
  '</dict>\n' +
  '</plist>\n';

/* project.pbxproj'un ilgili parcasi. GERCEK sablonda
 * IPHONEOS_DEPLOYMENT_TARGET DORT yapilandirmada birden geciyor
 * (proje Debug/Release + App hedefi Debug/Release) - olculdu:
 * @capacitor/cli/assets/ios-pods-template.tar.gz. Biri atlanirsa
 * Apple'in gordugu deger yine 13.0 kalabilir, o yuzden test DORDUNU
 * de kontrol eder. */
function ornekPbxproj(surum) {
  return '// !$*UTF8*$!\n' +
    '{\n' +
    '\tobjects = {\n' +
    '\t\t504EC3101FED79650016851F /* Debug */ = {\n' +
    '\t\t\tbuildSettings = {\n' +
    '\t\t\t\tGCC_C_LANGUAGE_STANDARD = gnu11;\n' +
    '\t\t\t\tIPHONEOS_DEPLOYMENT_TARGET = ' + surum + ';\n' +
    '\t\t\t};\n' +
    '\t\t};\n' +
    '\t\t504EC3111FED79650016851F /* Release */ = {\n' +
    '\t\t\tbuildSettings = {\n' +
    '\t\t\t\tIPHONEOS_DEPLOYMENT_TARGET = ' + surum + ';\n' +
    '\t\t\t};\n' +
    '\t\t};\n' +
    '\t\t504EC3131FED79650016851F /* Debug */ = {\n' +
    '\t\t\tbuildSettings = {\n' +
    '\t\t\t\tPRODUCT_BUNDLE_IDENTIFIER = com.asmipos.fourhit;\n' +
    '\t\t\t\tIPHONEOS_DEPLOYMENT_TARGET = ' + surum + ';\n' +
    '\t\t\t};\n' +
    '\t\t};\n' +
    '\t\t504EC3141FED79650016851F /* Release */ = {\n' +
    '\t\t\tbuildSettings = {\n' +
    '\t\t\t\tPRODUCT_BUNDLE_IDENTIFIER = com.asmipos.fourhit;\n' +
    '\t\t\t\tIPHONEOS_DEPLOYMENT_TARGET = ' + surum + ';\n' +
    '\t\t\t};\n' +
    '\t\t};\n' +
    '\t};\n' +
    '}\n';
}

/* Sahte ios/App/ agaci kurar; gercek mobil/ios/ klasorune dokunmadan
 * betigi FOURHIT_IOS uzerinden bu agaca yonlendirir. */
function agacKur(surum) {
  const kok = fs.mkdtempSync(path.join(os.tmpdir(), 'fourhit-ios-'));
  fs.mkdirSync(path.join(kok, 'App', 'App'), { recursive: true });
  fs.mkdirSync(path.join(kok, 'App', 'App.xcodeproj'), { recursive: true });
  fs.writeFileSync(plistYolu(kok), ORNEK_PLIST);
  fs.writeFileSync(pbxprojYolu(kok), ornekPbxproj(surum || '13.0'));
  return kok;
}

function plistYolu(kok) {
  return path.join(kok, 'App', 'App', 'Info.plist');
}

function pbxprojYolu(kok) {
  return path.join(kok, 'App', 'App.xcodeproj', 'project.pbxproj');
}

/* Gecici agaci testin SONUNDA sildirir. t.after kullaniliyor cunku
 * assert'lerden sonra duz bir fs.rmSync cagirmak, ilk patlayan
 * assert'te atlanir ve gecici dizin diskte birikir. */
function sonraSil(t, kok) {
  t.after(() => fs.rmSync(kok, { recursive: true, force: true }));
}

function calistir(kok) {
  return execFileSync(process.execPath, [BETIK], {
    cwd: path.join(KOK, 'mobil'),
    env: Object.assign({}, process.env, { FOURHIT_IOS: kok }),
    stdio: 'pipe'
  });
}

function hedefSayisi(metin, surum) {
  const kalip = new RegExp('IPHONEOS_DEPLOYMENT_TARGET = ' + surum.replace('.', '\\.') + ';', 'g');
  return (metin.match(kalip) || []).length;
}

/* Betik TEK KEZ kosturulur, asagidaki uc test ayni cikti uzerinde
 * okuma yapar. Paylasim guvenli: hicbiri agaci DEGISTIRMIYOR. Kendi
 * agacina ihtiyaci olan testler (idempotentlik, catisma, eksik dosya)
 * asagida ayri ayri kuruyor. */
let FIKSTUR = null;
test.before(() => {
  FIKSTUR = agacKur('13.0');
  calistir(FIKSTUR);
});
test.after(() => {
  if (FIKSTUR) fs.rmSync(FIKSTUR, { recursive: true, force: true });
});

test('ihracat uyumlulugu beyani Info.plist e eklenir (false)', () => {
  const plist = fs.readFileSync(plistYolu(FIKSTUR), 'utf8');
  assert.match(plist, /<key>ITSAppUsesNonExemptEncryption<\/key>\s*<false\/>/,
    'beyan false olarak eklenmeli:\n' + plist);
});

test('Info.plist gecerli yapida kalir (kok dict ve plist kapanisi bozulmaz)', () => {
  const plist = fs.readFileSync(plistYolu(FIKSTUR), 'utf8');
  // beyan KOK sozlugun ICINDE olmali, </dict></plist> disinda degil
  assert.ok(plist.indexOf('ITSAppUsesNonExemptEncryption') < plist.lastIndexOf('</dict>'),
    'beyan kok </dict> kapanisindan ONCE olmali');
  assert.ok(plist.trimEnd().endsWith('</plist>'), 'dosya </plist> ile bitmeli');
  // onceden var olan anahtarlar BOZULMAMALI: dosyayi biz uretmiyoruz
  assert.ok(plist.includes('<key>CFBundleDisplayName</key>'), 'mevcut anahtarlar korunmali');
  assert.ok(plist.includes('<string>$(PRODUCT_BUNDLE_IDENTIFIER)</string>'), 'mevcut degerler korunmali');
});

test('dagitim hedefi DORT yapilandirmada birden 15.0 a yukseltilir', () => {
  const pbx = fs.readFileSync(pbxprojYolu(FIKSTUR), 'utf8');
  assert.equal(hedefSayisi(pbx, '13.0'), 0, '13.0 kalmamali (Apple uyarisi 90068):\n' + pbx);
  assert.equal(hedefSayisi(pbx, '15.0'), 4, 'dort yapilandirmanin dordu de 15.0 olmali:\n' + pbx);
  // geri kalan ayarlar BOZULMAMALI
  assert.ok(pbx.includes('PRODUCT_BUNDLE_IDENTIFIER = com.asmipos.fourhit;'),
    'diger derleme ayarlari korunmali');
});

test('ikinci kosu hicbir seyi tekrarlamaz (idempotent)', (t) => {
  const kok = agacKur('13.0');
  sonraSil(t, kok);

  calistir(kok);
  const plistIlk = fs.readFileSync(plistYolu(kok), 'utf8');
  const pbxIlk = fs.readFileSync(pbxprojYolu(kok), 'utf8');
  const sayi = (plistIlk.match(/ITSAppUsesNonExemptEncryption/g) || []).length;
  assert.equal(sayi, 1, 'beyan tam olarak bir kez eklenmeli');

  calistir(kok);
  const plistIkinci = fs.readFileSync(plistYolu(kok), 'utf8');
  assert.equal((plistIkinci.match(/ITSAppUsesNonExemptEncryption/g) || []).length, 1,
    'ikinci kosuda beyan TEKRARLANMAMALI:\n' + plistIkinci);
  assert.equal(plistIkinci, plistIlk, 'ikinci kosu Info.plist i BAYT duzeyinde degistirmemeli');
  assert.equal(fs.readFileSync(pbxprojYolu(kok), 'utf8'), pbxIlk,
    'ikinci kosu project.pbxproj u BAYT duzeyinde degistirmemeli');
});

test('beyan BASKA bir degerle (true) onceden varsa sessizce gecilmez', (t) => {
  const kok = agacKur('13.0');
  sonraSil(t, kok);
  /* Birisi anahtari bilerek true yapmis olabilir (uygulamaya gercekten
   * muaf olmayan bir sifreleme eklendiyse dogrusu odur). Onu false'a
   * cevirmek Apple'a YANLIS beyan vermek olurdu. */
  const plistOnce = ORNEK_PLIST.replace(
    '\t<key>LSRequiresIPhoneOS</key>\n',
    '\t<key>ITSAppUsesNonExemptEncryption</key>\n\t<true/>\n\t<key>LSRequiresIPhoneOS</key>\n'
  );
  fs.writeFileSync(plistYolu(kok), plistOnce);
  const pbxOnce = fs.readFileSync(pbxprojYolu(kok), 'utf8');

  /* assert.throws'un ikinci argumani METIN verilirse Node onu "hata
   * mesaji" sayar ve HICBIR SEY dogrulamaz - test herhangi bir hatayla
   * gecer. REGEX veriliyor: execFileSync hatanin mesajina stderr'i de
   * ekledigi icin betigin gercekten anlasilir bir gerekce bastigi
   * dogrulanmis olur. */
  assert.throws(() => calistir(kok), /UZERINE YAZMADI/);

  assert.equal(fs.readFileSync(plistYolu(kok), 'utf8'), plistOnce,
    'betik UZERINE YAZMAMALI - Info.plist oldugu gibi kalmali');
  /* Beyan catisinca dagitim hedefine de GECILMEMELI: yarim uygulanmis
   * bir agac, "bir kismi oldu" belirsizligi yaratir. */
  assert.equal(fs.readFileSync(pbxprojYolu(kok), 'utf8'), pbxOnce,
    'beyan catistiginda project.pbxproj a da dokunulmamali');
});

test('dagitim hedefi zaten 15.0 ustundeyse DUSURULMEZ', (t) => {
  const kok = agacKur('16.0');
  sonraSil(t, kok);
  calistir(kok);

  const pbx = fs.readFileSync(pbxprojYolu(kok), 'utf8');
  assert.equal(hedefSayisi(pbx, '16.0'), 4, '16.0 oldugu gibi kalmali (gerileme olmamali):\n' + pbx);
  assert.equal(hedefSayisi(pbx, '15.0'), 0, '15.0 a DUSURULMEMELI');
});

test('Info.plist yoksa anlasilir hata ile cikar (cap add ios uyarisi)', (t) => {
  const kok = agacKur('13.0');
  sonraSil(t, kok);
  fs.rmSync(plistYolu(kok)); // kasitli: agac yarim

  assert.throws(() => calistir(kok), /cap add ios/);
});

test('project.pbxproj yoksa anlasilir hata ile cikar', (t) => {
  const kok = agacKur('13.0');
  sonraSil(t, kok);
  fs.rmSync(pbxprojYolu(kok)); // kasitli: agac yarim

  assert.throws(() => calistir(kok), /cap add ios/);
  /* Eksiklik ONCEDEN fark edilmeli: Info.plist e beyan yazilip sonra
   * pbxproj de patlarsa agac yari uygulanmis kalir. */
  assert.ok(!fs.readFileSync(plistYolu(kok), 'utf8').includes('ITSAppUsesNonExemptEncryption'),
    'eksik dosya fark edilince Info.plist e de dokunulmamali');
});

test('ios/ klasoru hic yoksa anlasilir hata ile cikar', () => {
  const kok = fs.mkdtempSync(path.join(os.tmpdir(), 'fourhit-ios-yok-'));
  fs.rmSync(kok, { recursive: true, force: true }); // kasitli: klasor yok

  assert.throws(() => calistir(kok), /cap add ios/);
});
