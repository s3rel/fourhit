/* FourHit - AdMob baglantisi
 *
 *   node --test test/mobil-admob.test.js
 *
 * Reklam agi baglamak uc ayri yerde dogru olmayi gerektirir ve ucunun de
 * hata kipi SESSIZDIR - yanlis yapildiginda ekranda hicbir sey olmaz:
 *
 *   1. UYGULAMA kimligi (ca-app-pub-...~...) yerli projeye girer
 *      (AndroidManifest.xml / Info.plist)  -> mobil/admob-uygula.mjs
 *   2. REKLAM BIRIMI kimligi (ca-app-pub-.../...) JS tarafina girer
 *      (www/js/sunucu.js)                  -> mobil/hazirla.mjs
 *   3. Kimlik yoksa HICBIR SEY olmamali: oyun yer tutucu reklamla calisir
 *
 * Ikisinin birbirinin yerine konmasi en sik yapilan hatadir ve SDK bu
 * durumda sessizce reklam getirmez. Testler bu yuzden bicim dogrulamasini
 * da olcer.
 *
 * EN ONEMLI TEST: gizlilik kapisi. Gizlilik politikasi bugun dort dilde
 * "reklam agi yoktur" diyor. O metin yerinde dururken reklam agi baglanmis
 * bir paket uretmek Play ve App Store'da YANLIS BEYANDIR. admob-uygula.mjs
 * bunu kontrol edip durur; asagidaki test o kapinin gercekten kapali
 * oldugunu olcer - "uyari basiliyor" degil, "YAZMIYOR" olculur.
 */
'use strict';

const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const vm = require('vm');
const { spawnSync } = require('child_process');

const KOK = path.resolve(__dirname, '..');
const BETIK = path.join(KOK, 'mobil', 'admob-uygula.mjs');
const HAZIRLA = path.join(KOK, 'mobil', 'hazirla.mjs');

const UYGULAMA_KIMLIK = 'ca-app-pub-1234567890123456~1234567890';
const BIRIM_KIMLIK = 'ca-app-pub-1234567890123456/0987654321';

/* `npx cap add android` ciktisindan olculmus asgari manifest iskeleti. */
const MANIFEST = `<?xml version="1.0" encoding="utf-8"?>
<manifest xmlns:android="http://schemas.android.com/apk/res/android">
    <application
        android:allowBackup="true"
        android:icon="@mipmap/ic_launcher"
        android:label="@string/app_name">
        <activity android:name=".MainActivity" />
    </application>
</manifest>
`;

const PLIST = `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
	<key>CFBundleDisplayName</key>
	<string>FourHit</string>
</dict>
</plist>
`;

/* Gizlilik kapisinin ACIK oldugu hal: iddialar metinden cikarilmis. */
const SOZLUK_GUNCEL = "const S = { 'gizlilik.girisYok': { en: 'This game shows ads from Google AdMob.' } };\n";

function gecici(ad) {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'fourhit-admob-' + ad + '-'));
}

/* Gecici bir android/ + ios/ agaci kurar. */
function agacKur() {
  const dizin = gecici('agac');
  const manifestDizin = path.join(dizin, 'android', 'app', 'src', 'main');
  fs.mkdirSync(manifestDizin, { recursive: true });
  fs.writeFileSync(path.join(manifestDizin, 'AndroidManifest.xml'), MANIFEST);

  const plistDizin = path.join(dizin, 'ios', 'App', 'App');
  fs.mkdirSync(plistDizin, { recursive: true });
  fs.writeFileSync(path.join(plistDizin, 'Info.plist'), PLIST);
  return dizin;
}

function manifestOku(dizin) {
  return fs.readFileSync(
    path.join(dizin, 'android', 'app', 'src', 'main', 'AndroidManifest.xml'), 'utf8');
}
function plistOku(dizin) {
  return fs.readFileSync(path.join(dizin, 'ios', 'App', 'App', 'Info.plist'), 'utf8');
}

function kostur(dizin, env) {
  return spawnSync(process.execPath, [BETIK], {
    cwd: path.join(KOK, 'mobil'),
    encoding: 'utf8',
    env: Object.assign({}, process.env, {
      FOURHIT_ANDROID: path.join(dizin, 'android'),
      FOURHIT_IOS: path.join(dizin, 'ios'),
      // varsayilan: GERCEK sozluk (kapi kapali olmali)
      FOURHIT_SOZLUK: path.join(KOK, 'client', 'js', 'i18n.js'),
      FOURHIT_ADMOB_ANDROID_UYGULAMA: '',
      FOURHIT_ADMOB_IOS_UYGULAMA: ''
    }, env || {})
  });
}

/* ------------------------------------------------------- kimlik yoksa */

test('kimlik verilmezse yerli projelere HIC dokunulmaz', () => {
  const dizin = agacKur();
  const once = manifestOku(dizin);
  const r = kostur(dizin, {});
  assert.equal(r.status, 0, 'kimliksiz kosu basarili bitmeli');
  assert.equal(manifestOku(dizin), once, 'manifest degismemeli');
  assert.equal(plistOku(dizin), PLIST, 'Info.plist degismemeli');
});

/* --------------------------------------------------------- gizlilik kapisi */

test('GIZLILIK KAPISI: metin hala "reklam agi yoktur" derken kimlik YAZILMAZ', () => {
  const dizin = agacKur();
  const once = manifestOku(dizin);
  const r = kostur(dizin, { FOURHIT_ADMOB_ANDROID_UYGULAMA: UYGULAMA_KIMLIK });

  assert.notEqual(r.status, 0, 'betik durmali, basariyla bitmemeli');
  assert.equal(manifestOku(dizin), once,
               'DURMASI YETMEZ: manifeste hicbir sey yazilmamis olmali');
  assert.match(r.stderr, /GIZLILIK METNI HENUZ GUNCELLENMEMIS/,
               'sebep anlasilir sekilde soylenmeli');
});

test('gizlilik kapisi, depodaki GERCEK sozluge bakar', () => {
  /* Kapinin aradigi parcalar gercekten client/js/i18n.js icinde olmali.
   * Degilse kapi hicbir seyi korumuyor demektir - sessizce acik kalir. */
  const sozluk = fs.readFileSync(path.join(KOK, 'client', 'js', 'i18n.js'), 'utf8');
  const betik = fs.readFileSync(BETIK, 'utf8');
  const parcalar = [...betik.matchAll(/parca:\s*'([^']+)'/g)].map(m => m[1]);
  assert.ok(parcalar.length >= 3, 'kapi en az uc iddia aramali');
  for (const p of parcalar) {
    assert.ok(sozluk.includes(p),
      'kapi "' + p + '" ariyor ama sozlukte boyle bir metin yok - ' +
      'iddia yeniden yazilmissa kapi da guncellenmeli');
  }
});

/* --------------------------------------------------------- bicim kontrolu */

test('BIRIM kimligi UYGULAMA kimligi yerine verilirse betik duser', () => {
  const dizin = agacKur();
  const r = kostur(dizin, { FOURHIT_ADMOB_ANDROID_UYGULAMA: BIRIM_KIMLIK });
  assert.notEqual(r.status, 0, 'egik cizgili kimlik kabul edilmemeli');
  assert.match(r.stderr, /REKLAM BIRIMI kimligi/,
               'hata mesaji hangi kimligin karistirildigini soylemeli');
});

/* ------------------------------------------------------------- yazma */

function sozlukGuncelle() {
  const d = gecici('sozluk');
  const y = path.join(d, 'i18n.js');
  fs.writeFileSync(y, SOZLUK_GUNCEL);
  return y;
}

test('gizlilik metni guncellenmisse kimlik manifeste ve plist e yazilir', () => {
  const dizin = agacKur();
  const r = kostur(dizin, {
    FOURHIT_SOZLUK: sozlukGuncelle(),
    FOURHIT_ADMOB_ANDROID_UYGULAMA: UYGULAMA_KIMLIK,
    FOURHIT_ADMOB_IOS_UYGULAMA: UYGULAMA_KIMLIK
  });
  assert.equal(r.status, 0, 'basarili bitmeli: ' + r.stderr);

  const m = manifestOku(dizin);
  assert.match(m, /com\.google\.android\.gms\.ads\.APPLICATION_ID/, 'meta-data adi yazilmali');
  assert.ok(m.includes(UYGULAMA_KIMLIK), 'kimlik degeri yazilmali');
  assert.ok(m.indexOf('<meta-data') > m.indexOf('<application'),
            'meta-data <application> icinde olmali');

  const p = plistOku(dizin);
  assert.match(p, /<key>GADApplicationIdentifier<\/key>/, 'plist anahtari yazilmali');
  assert.ok(p.includes(UYGULAMA_KIMLIK), 'plist degeri yazilmali');
});

test('ikinci kosu ayni kimlikle hicbir sey degistirmez', () => {
  const dizin = agacKur();
  const sozluk = sozlukGuncelle();
  const env = {
    FOURHIT_SOZLUK: sozluk,
    FOURHIT_ADMOB_ANDROID_UYGULAMA: UYGULAMA_KIMLIK,
    FOURHIT_ADMOB_IOS_UYGULAMA: UYGULAMA_KIMLIK
  };
  assert.equal(kostur(dizin, env).status, 0);
  const birinci = manifestOku(dizin);
  assert.equal(kostur(dizin, env).status, 0, 'ikinci kosu da basarili olmali');
  assert.equal(manifestOku(dizin), birinci, 'ikinci kosu dosyayi degistirmemeli');
});

test('manifestte BASKA bir kimlik varsa uzerine YAZILMAZ, betik duser', () => {
  const dizin = agacKur();
  const sozluk = sozlukGuncelle();
  assert.equal(kostur(dizin, {
    FOURHIT_SOZLUK: sozluk,
    FOURHIT_ADMOB_ANDROID_UYGULAMA: UYGULAMA_KIMLIK
  }).status, 0);
  const once = manifestOku(dizin);

  const baska = 'ca-app-pub-9999999999999999~9999999999';
  const r = kostur(dizin, {
    FOURHIT_SOZLUK: sozluk,
    FOURHIT_ADMOB_ANDROID_UYGULAMA: baska
  });
  assert.notEqual(r.status, 0, 'celiskili kimlikte durmali');
  assert.equal(manifestOku(dizin), once, 'eski kimlik korunmali');
  assert.ok(!manifestOku(dizin).includes(baska), 'yeni kimlik yazilmamali');
});

/* ------------------------------------------------- hazirla.mjs / birim */

function hazirlaKostur(env) {
  const www = gecici('www');
  const r = spawnSync(process.execPath, [HAZIRLA], {
    cwd: path.join(KOK, 'mobil'),
    encoding: 'utf8',
    env: Object.assign({}, process.env, {
      FOURHIT_WWW: www,
      FOURHIT_ADMOB_ANDROID_GECIS: '',
      FOURHIT_ADMOB_IOS_GECIS: ''
    }, env || {})
  });
  return { r, www };
}

test('birim kimligi verilmezse sunucu.js icinde FOURHIT_ADMOB OLMAZ', () => {
  const { r, www } = hazirlaKostur({});
  assert.equal(r.status, 0, r.stderr);
  const s = fs.readFileSync(path.join(www, 'js', 'sunucu.js'), 'utf8');
  assert.ok(!s.includes('FOURHIT_ADMOB'),
            'kimlik yokken ayar yazilmamali - ads-admob.js kendini kapatmali');
});

test('birim kimligi verilirse sunucu.js icine yazilir', () => {
  const { r, www } = hazirlaKostur({ FOURHIT_ADMOB_ANDROID_GECIS: BIRIM_KIMLIK });
  assert.equal(r.status, 0, r.stderr);
  const s = fs.readFileSync(path.join(www, 'js', 'sunucu.js'), 'utf8');
  assert.ok(s.includes('FOURHIT_ADMOB'), 'ayar yazilmali');
  assert.ok(s.includes(BIRIM_KIMLIK), 'birim kimligi yazilmali');
  assert.ok(s.includes('"gecis"'), 'gecis reklami alani olmali');
});

test('UYGULAMA kimligi BIRIM yerine verilirse hazirla.mjs duser', () => {
  const { r } = hazirlaKostur({ FOURHIT_ADMOB_ANDROID_GECIS: UYGULAMA_KIMLIK });
  assert.notEqual(r.status, 0, 'tilde iceren kimlik birim olarak kabul edilmemeli');
  assert.match(r.stderr, /REKLAM BIRIMI kimligi degil/);
});

/* --------------------------------------------------- istemci kapisi */

/* client/js/ads-admob.js UC KOSUL birden saglanmadan FourHitAds
 * TANIMLAMAMALI. Tanimlarsa tarayicida ads.js yer tutucuyu atlar ve
 * oyuncu bos bir kapiya carpar. */
function adsAdmobCalistir(kure) {
  const kod = fs.readFileSync(path.join(KOK, 'client', 'js', 'ads-admob.js'), 'utf8');
  const baglam = vm.createContext(Object.assign({ setTimeout, clearTimeout, console }, kure));
  baglam.self = baglam;
  vm.runInContext(kod, baglam);
  return baglam;
}

test('tarayicida (Capacitor yok) FourHitAds tanimlanmaz', () => {
  const g = adsAdmobCalistir({});
  assert.equal(g.FourHitAds, undefined, 'tarayicida yer tutucu kalmali');
});

test('eklenti var ama kimlik yoksa FourHitAds tanimlanmaz', () => {
  const g = adsAdmobCalistir({
    Capacitor: {
      isNativePlatform: () => true,
      getPlatform: () => 'android',
      Plugins: { AdMob: { initialize() {}, addListener() {} } }
    }
  });
  assert.equal(g.FourHitAds, undefined, 'kimliksiz eklenti devreye girmemeli');
});

test('eklenti ve kimlik varsa FourHitAds tanimlanir', () => {
  const g = adsAdmobCalistir({
    Capacitor: {
      isNativePlatform: () => true,
      getPlatform: () => 'android',
      Plugins: {
        AdMob: {
          initialize: () => Promise.resolve(),
          prepareInterstitial: () => Promise.resolve(),
          showInterstitial: () => Promise.resolve(),
          addListener: () => ({ remove() {} })
        }
      }
    },
    FOURHIT_ADMOB: { android: { gecis: BIRIM_KIMLIK, sinama: true } }
  });
  assert.ok(g.FourHitAds && typeof g.FourHitAds.play === 'function',
            'kimlik varken saglayici kurulmali');
});

test('baska platformun kimligi bu platformda kullanilmaz', () => {
  const g = adsAdmobCalistir({
    Capacitor: {
      isNativePlatform: () => true,
      getPlatform: () => 'ios',
      Plugins: { AdMob: { initialize: () => Promise.resolve(), addListener: () => ({}) } }
    },
    FOURHIT_ADMOB: { android: { gecis: BIRIM_KIMLIK } }
  });
  assert.equal(g.FourHitAds, undefined,
               'iOS cihazda Android birim kimligi kullanilmamali');
});
