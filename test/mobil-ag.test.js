/* FourHit - Android ag guvenlik istisnasi
 *
 *   node --test test/mobil-ag.test.js
 *
 * mobil/android-ats-uygula.mjs, Android'de online macin onunu kesen IKI
 * kapiyi birden acar: (a) cleartext (TLS'siz) trafik istisnasi,
 * (b) uretilmis capacitor.config.json icindeki allowMixedContent. Sayfa
 * https://localhost kokeninden yuklendigi icin (b) acilmazsa WebView
 * ws:// baglantisini karisik icerik diye keser ve (a)'ya sira bile
 * gelmez. Her ikisi de SESSIZCE bozulabilir; sonuc ancak cihazda, online
 * mac/turnuva hic acilmayinca fark edilir:
 *
 *   1. istisna dar olmali - yalnizca oyun sunucusunun ana makinesi serbest,
 *      base-config geri kalan HER SEYI TLS'e zorunlu birakmali
 *   2. sunucu zaten guvenliyse (wss/https) HICBIR DOSYA yazilmamali -
 *      ne ag yapilandirmasi ne de karisik icerik bayragi; TLS'e gecen
 *      kisi elle hicbir seyi geri almak zorunda kalmamali
 *   3. betik iki kez kosulsa bile manifest'e oznitelik TEKRAR EKLENMEMELI
 *   4. oznitelik ONCEDEN BASKA bir degerle varsa betik SESSIZCE GECMEMELI -
 *      bu durumda "basari" basip arkada hicbir sey degismemis olmasi,
 *      tam da bu gorevin onlemeye calistigi sessiz hatanin kendisidir
 */
'use strict';

const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');

const KOK = path.resolve(__dirname, '..');
const BETIK = path.join(KOK, 'mobil', 'android-ats-uygula.mjs');

const ORNEK_MANIFEST =
  '<?xml version="1.0" encoding="utf-8"?>\n' +
  '<manifest xmlns:android="http://schemas.android.com/apk/res/android"\n' +
  '    package="com.fourhit.app">\n' +
  '    <application\n' +
  '        android:allowBackup="true"\n' +
  '        android:icon="@mipmap/ic_launcher"\n' +
  '        android:label="FourHit"\n' +
  '        android:theme="@style/AppTheme">\n' +
  '        <activity android:name=".MainActivity" android:exported="true">\n' +
  '            <intent-filter>\n' +
  '                <action android:name="android.intent.action.MAIN" />\n' +
  '            </intent-filter>\n' +
  '        </activity>\n' +
  '    </application>\n' +
  '</manifest>\n';

/* `npx cap sync android` ciktisinin kucuk bir benzeri: Capacitor kaynak
 * mobil/capacitor.config.json'u assets/ altina SEKME girintisiyle
 * kopyalar. Onemli olan iki alan burada: androidScheme "https" (karisik
 * icerik sorununun kaynagi) ve allowMixedContent false (varsayilan). */
const ORNEK_CAP_YAPILANDIRMA = JSON.stringify({
  appId: 'com.asmipos.fourhit',
  appName: 'FourHit',
  webDir: 'www',
  android: { backgroundColor: '#0b1020', allowMixedContent: false },
  server: { androidScheme: 'https', iosScheme: 'capacitor' }
}, null, '\t') + '\n';

/* Sahte android/app/src/main/ agaci kurar, gercek android/ klasorune
 * dokunmadan betigi FOURHIT_ANDROID uzerinden o agaca yonlendirir. */
function agacKur() {
  const kok = fs.mkdtempSync(path.join(os.tmpdir(), 'fourhit-android-'));
  const anaDizin = path.join(kok, 'app', 'src', 'main');
  fs.mkdirSync(path.join(anaDizin, 'assets'), { recursive: true });
  fs.writeFileSync(path.join(anaDizin, 'AndroidManifest.xml'), ORNEK_MANIFEST);
  fs.writeFileSync(path.join(anaDizin, 'assets', 'capacitor.config.json'), ORNEK_CAP_YAPILANDIRMA);
  return kok;
}

/* Gecici agaci testin SONUNDA sildirir. t.after kullaniliyor cunku
 * assert'lerden sonra duz bir fs.rmSync cagirmak, ilk patlayan assert'te
 * atlanir ve gecici dizin diskte birikir. */
function sonraSil(t, kok) {
  t.after(() => fs.rmSync(kok, { recursive: true, force: true }));
}

function calistir(kok, sunucu) {
  return execFileSync(process.execPath, [BETIK], {
    cwd: path.join(KOK, 'mobil'),
    env: Object.assign({}, process.env, { FOURHIT_ANDROID: kok, FOURHIT_SUNUCU: sunucu }),
    stdio: 'pipe'
  });
}

function xmlYolu(kok) {
  return path.join(kok, 'app', 'src', 'main', 'res', 'xml', 'network_security_config.xml');
}

function manifestYolu(kok) {
  return path.join(kok, 'app', 'src', 'main', 'AndroidManifest.xml');
}

function capYolu(kok) {
  return path.join(kok, 'app', 'src', 'main', 'assets', 'capacitor.config.json');
}

test('sunucu zaten guvenliyse (wss) hicbir dosya yazilmaz', (t) => {
  const kok = agacKur();
  sonraSil(t, kok);
  const manifestOnce = fs.readFileSync(manifestYolu(kok), 'utf8');

  calistir(kok, 'wss://ornek.test/ws');

  assert.equal(fs.existsSync(xmlYolu(kok)), false, 'ag yapilandirma dosyasi yazilmamali');
  const manifestSonra = fs.readFileSync(manifestYolu(kok), 'utf8');
  assert.equal(manifestSonra, manifestOnce, 'manifest degismemeli');
});

test('sunucu guvenliyse (https) hicbir dosya yazilmaz', (t) => {
  const kok = agacKur();
  sonraSil(t, kok);
  calistir(kok, 'https://ornek.test');
  assert.equal(fs.existsSync(xmlYolu(kok)), false, 'ag yapilandirma dosyasi yazilmamali');
});

test('ws:// icin ag yapilandirma dosyasi dogru ana makineyle olusur', (t) => {
  const kok = agacKur();
  sonraSil(t, kok);
  calistir(kok, 'ws://72.60.178.166:8090/ws');

  const xml = fs.readFileSync(xmlYolu(kok), 'utf8');
  assert.ok(xml.includes('<domain includeSubdomains="false">72.60.178.166</domain>'),
    'dogru ana makine istisna listesinde olmali:\n' + xml);
  assert.ok(/<domain-config cleartextTrafficPermitted="true">/.test(xml),
    'yalnizca o host icin cleartext acik olmali');
  assert.ok(/<base-config cleartextTrafficPermitted="false"\s*\/>/.test(xml),
    'base-config geri kalan HER SEYI TLS e zorunlu birakmali:\n' + xml);
});

test('manifete oznitelik eklenir ve ikinci kosuda tekrarlanmaz', (t) => {
  const kok = agacKur();
  sonraSil(t, kok);
  calistir(kok, 'ws://72.60.178.166:8090/ws');

  const ilk = fs.readFileSync(manifestYolu(kok), 'utf8');
  const sayi = (s) => (s.match(/android:networkSecurityConfig="@xml\/network_security_config"/g) || []).length;
  assert.equal(sayi(ilk), 1, 'oznitelik tam olarak bir kez eklenmeli:\n' + ilk);
  assert.ok(/<application[^>]*android:networkSecurityConfig="@xml\/network_security_config"[^>]*>/.test(ilk),
    'oznitelik <application> etiketinin icinde olmali');

  // betik ikinci kez kosulur - idempotent olmali
  calistir(kok, 'ws://72.60.178.166:8090/ws');
  const ikinci = fs.readFileSync(manifestYolu(kok), 'utf8');
  assert.equal(sayi(ikinci), 1, 'ikinci kosuda oznitelik TEKRARLANMAMALI:\n' + ikinci);
  assert.equal(ikinci, ilk, 'ikinci kosu manifesti degistirmemeli');
});

test('oznitelik BASKA bir degerle onceden varsa sessizce gecilmez', (t) => {
  const kok = agacKur();
  sonraSil(t, kok);
  // onceden FARKLI bir xml'e isaret eden bir manifest kuruluyor
  const manifestOnce = ORNEK_MANIFEST.replace(
    'android:theme="@style/AppTheme">',
    'android:theme="@style/AppTheme"\n        android:networkSecurityConfig="@xml/baska_bir_yapilandirma">'
  );
  fs.writeFileSync(manifestYolu(kok), manifestOnce);

  assert.throws(() => calistir(kok, 'ws://72.60.178.166:8090/ws'),
    'celiskili deger varsa betik basarisiz cikmali (SESSIZCE GECMEMELI)');

  const manifestSonra = fs.readFileSync(manifestYolu(kok), 'utf8');
  assert.equal(manifestSonra, manifestOnce,
    'betik UZERINE YAZMAMALI - manifest oldugu gibi kalmali');
  assert.ok(manifestSonra.includes('@xml/baska_bir_yapilandirma'),
    'onceki (bizim olmayan) deger korunmali');
  assert.equal(fs.existsSync(xmlYolu(kok)), false,
    'manifest duzenlenemediginden ag yapilandirma dosyasi da yazilmamali');
});

test('android/ klasoru yoksa anlasilir hata ile cikar', () => {
  const kok = fs.mkdtempSync(path.join(os.tmpdir(), 'fourhit-android-yok-'));
  fs.rmSync(kok, { recursive: true, force: true }); // kasitli: klasor yok

  /* assert.throws'un ikinci argumani METIN verilirse Node onu "hata
   * mesaji" sayar ve HICBIR SEY dogrulamaz - test herhangi bir hatayla
   * gecer. Burada REGEX veriliyor: execFileSync hatanin mesajina
   * stderr'i de ekledigi icin betigin gercekten dogru yonlendirmeyi
   * ("npx cap add android") bastigi dogrulanmis olur. */
  assert.throws(() => {
    execFileSync(process.execPath, [BETIK], {
      cwd: path.join(KOK, 'mobil'),
      env: Object.assign({}, process.env, { FOURHIT_ANDROID: kok, FOURHIT_SUNUCU: 'ws://72.60.178.166:8090/ws' }),
      stdio: 'pipe'
    });
  }, /cap add android/);
});

/* --- karisik icerik (allowMixedContent) ---
 *
 * BULGU: ag istisnasi TEK BASINA yetmiyor. Sayfa https://localhost
 * kokeninden aciliyor, oradan acilan ws:// baglantisi WebView'de karisik
 * icerik sayiliyor ve ag katmanina inmeden kesiliyor. Asagidaki testler
 * bayragin GERCEKTEN acildigini (ve TLS'e gecince acilmadigini)
 * dogrular. */

test('cleartext sunucuda allowMixedContent bayragi acilir', (t) => {
  const kok = agacKur();
  sonraSil(t, kok);

  const once = JSON.parse(fs.readFileSync(capYolu(kok), 'utf8'));
  assert.equal(once.android.allowMixedContent, false, 'baslangicta kapali olmali (yoksa test bir sey kanitlamaz)');

  calistir(kok, 'ws://72.60.178.166:8090/ws');

  const sonra = JSON.parse(fs.readFileSync(capYolu(kok), 'utf8'));
  assert.equal(sonra.android.allowMixedContent, true,
    'karisik icerik izni acilmali, yoksa WebView ws:// baglantisini keser');
  // geri kalan ayarlar BOZULMAMALI: dosyayi biz uretmiyoruz, sadece tek
  // bir bayragi degistiriyoruz.
  assert.equal(sonra.appId, once.appId, 'appId korunmali');
  assert.equal(sonra.android.backgroundColor, once.android.backgroundColor, 'diger android ayarlari korunmali');
  assert.deepEqual(sonra.server, once.server, 'server bolumu korunmali');

  // ikinci kosu: idempotent, dosya degismemeli
  const icerik = fs.readFileSync(capYolu(kok), 'utf8');
  calistir(kok, 'ws://72.60.178.166:8090/ws');
  assert.equal(fs.readFileSync(capYolu(kok), 'utf8'), icerik,
    'ikinci kosu dosyayi yeniden yazmamali (zaten acik)');
});

test('sunucu wss:// ise capacitor.config.json HIC degismez', (t) => {
  const kok = agacKur();
  sonraSil(t, kok);
  const once = fs.readFileSync(capYolu(kok), 'utf8');

  calistir(kok, 'wss://ornek.test/ws');

  const sonra = fs.readFileSync(capYolu(kok), 'utf8');
  assert.equal(sonra, once, 'TLS varken dosyaya BAYT duzeyinde dokunulmamali');
  assert.equal(JSON.parse(sonra).android.allowMixedContent, false,
    'TLS varken karisik icerik izni KAPALI kalmali - guvenlik gerilemesi kalici olmamali');
});

test('uretilmis capacitor.config.json yoksa sessizce gecilmez', (t) => {
  const kok = agacKur();
  sonraSil(t, kok);
  fs.rmSync(capYolu(kok)); // kasitli: cap sync kosmamis gibi

  assert.throws(() => calistir(kok, 'ws://72.60.178.166:8090/ws'),
    /cap sync android/);

  /* Dosya eksikken betik HENUZ HICBIR SEY yazmamis olmali: yarim bir
   * agacta "ag istisnasi uygulandi" diye basari basmak, tam da bu
   * betigin onlemeye calistigi sessiz hata. */
  assert.equal(fs.existsSync(xmlYolu(kok)), false,
    'eksik dosya fark edilince ag yapilandirmasi da yazilmamali');
  assert.ok(!fs.readFileSync(manifestYolu(kok), 'utf8').includes('networkSecurityConfig'),
    'eksik dosya fark edilince manifest de duzenlenmemeli');
});
