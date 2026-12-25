/* FourHit - iOS ses oturumu "playback" bekci testi
 *
 *   node --test test/mobil-ios-ses.test.js
 *
 * mobil/ios-ses-uygula.mjs, `npx cap add ios` ile URETILEN iOS projesinde
 * AppDelegate.swift icine ses oturumu kategorisini .playback yapan bir blok
 * ekler. KOK SEBEP: iOS'ta WKWebView sesi varsayilan olarak "ambient" ses
 * oturumu kategorisinde calar - bu kategoride telefonun yan sessiz dugmesi
 * aciksa ses TAMAMEN susar. Oyun kodunda hata yoktu (config.js: muted:
 * false, audio.js WebAudio uretiyor, main.js Sfx.unlock() dokunusa bagli) -
 * eksik olan NATIVE ses oturumu ayariydi.
 *
 * Testler SESSIZCE bozulabilecek turleri yakalar:
 *   - blok hic eklenmezse (fonksiyon bulunamadi) sessizce basari basmamali,
 *   - ikinci kosuda blok TEKRARLANMAMALI (idempotentlik),
 *   - AVFoundation import'u TEKRARLANMAMALI,
 *   - agac yarimken (ios/ ya da AppDelegate.swift yok) anlasilir bir
 *     yonlendirmeyle durmali.
 *
 * Gercek mobil/ios/ agacina HIC dokunulmaz: betik FOURHIT_IOS ile gecici
 * bir agaca yonlendirilir (ios-uyumluluk-uygula.mjs'deki FOURHIT_IOS ile
 * ayni fikir).
 */
'use strict';

const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');

const KOK = path.resolve(__dirname, '..');
const BETIK = path.join(KOK, 'mobil', 'ios-ses-uygula.mjs');

/* Capacitor 6'nin gercek ios-pods-template'inden alinan AppDelegate.swift
 * (olculdu: @capacitor/cli/assets/ios-pods-template.tar.gz). */
const ORNEK_APPDELEGATE =
  'import UIKit\n' +
  'import Capacitor\n' +
  '\n' +
  '@UIApplicationMain\n' +
  'class AppDelegate: UIResponder, UIApplicationDelegate {\n' +
  '\n' +
  '    var window: UIWindow?\n' +
  '\n' +
  '    func application(_ application: UIApplication, didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]?) -> Bool {\n' +
  '        // Override point for customization after application launch.\n' +
  '        return true\n' +
  '    }\n' +
  '\n' +
  '    func applicationWillResignActive(_ application: UIApplication) {\n' +
  '    }\n' +
  '\n' +
  '}\n';

function agacKur(appDelegateIcerik) {
  const kok = fs.mkdtempSync(path.join(os.tmpdir(), 'fourhit-ios-ses-'));
  fs.mkdirSync(path.join(kok, 'App', 'App'), { recursive: true });
  fs.writeFileSync(appDelegateYolu(kok), appDelegateIcerik || ORNEK_APPDELEGATE);
  return kok;
}

function appDelegateYolu(kok) {
  return path.join(kok, 'App', 'App', 'AppDelegate.swift');
}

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

test('ses oturumu blogu didFinishLaunchingWithOptions govdesine eklenir', (t) => {
  const kok = agacKur();
  sonraSil(t, kok);
  calistir(kok);

  const s = fs.readFileSync(appDelegateYolu(kok), 'utf8');
  assert.match(s, /AVAudioSession\.sharedInstance\(\)\.setCategory\(\.playback/,
    'kategori .playback olarak ayarlanmali:\n' + s);
  assert.match(s, /AVAudioSession\.sharedInstance\(\)\.setActive\(true\)/,
    'ses oturumu aktif edilmeli:\n' + s);
  assert.match(s, /^import AVFoundation$/m, 'AVFoundation import edilmeli:\n' + s);

  // blok fonksiyonun ICINDE olmali, disinda degil
  const fonksiyonIndeksi = s.indexOf('func application(_ application: UIApplication, didFinishLaunchingWithOptions');
  const blokIndeksi = s.indexOf('setCategory(.playback');
  assert.ok(fonksiyonIndeksi >= 0 && blokIndeksi > fonksiyonIndeksi,
    'ses blogu didFinishLaunchingWithOptions govdesinin ICINDE olmali');

  // dosyanin geri kalani BOZULMAMALI
  assert.ok(s.includes('class AppDelegate: UIResponder, UIApplicationDelegate {'),
    'mevcut sinif tanimi korunmali');
  assert.ok(s.includes('func applicationWillResignActive'),
    'diger fonksiyonlar korunmali');
});

test('ikinci kosu hicbir seyi tekrarlamaz (idempotent)', (t) => {
  const kok = agacKur();
  sonraSil(t, kok);

  calistir(kok);
  const ilk = fs.readFileSync(appDelegateYolu(kok), 'utf8');
  assert.equal((ilk.match(/setCategory\(\.playback/g) || []).length, 1,
    'blok tam olarak bir kez eklenmeli');
  assert.equal((ilk.match(/^import AVFoundation$/gm) || []).length, 1,
    'import tam olarak bir kez eklenmeli');

  calistir(kok);
  const ikinci = fs.readFileSync(appDelegateYolu(kok), 'utf8');
  assert.equal(ikinci, ilk, 'ikinci kosu dosyayi BAYT duzeyinde degistirmemeli');
});

test('AVFoundation onceden import edilmisse tekrar eklenmez', (t) => {
  const onceden = ORNEK_APPDELEGATE.replace(
    'import Capacitor\n',
    'import Capacitor\nimport AVFoundation\n'
  );
  const kok = agacKur(onceden);
  sonraSil(t, kok);

  calistir(kok);
  const s = fs.readFileSync(appDelegateYolu(kok), 'utf8');
  assert.equal((s.match(/^import AVFoundation$/gm) || []).length, 1,
    'import TEKRARLANMAMALI:\n' + s);
});

test('didFinishLaunchingWithOptions bulunamazsa anlasilir hatayla durur, dosyaya dokunulmaz', (t) => {
  const bozukIcerik =
    'import UIKit\n' +
    'import Capacitor\n' +
    '\n' +
    'class AppDelegate: UIResponder, UIApplicationDelegate {\n' +
    '    var window: UIWindow?\n' +
    '}\n';
  const kok = agacKur(bozukIcerik);
  sonraSil(t, kok);

  assert.throws(() => calistir(kok), /didFinishLaunchingWithOptions bulunamadi/);
  assert.equal(fs.readFileSync(appDelegateYolu(kok), 'utf8'), bozukIcerik,
    'betik basarisiz olunca dosyaya DOKUNMAMALI');
});

test('AppDelegate.swift yoksa anlasilir hata ile cikar (cap add ios uyarisi)', (t) => {
  const kok = fs.mkdtempSync(path.join(os.tmpdir(), 'fourhit-ios-ses-'));
  fs.mkdirSync(path.join(kok, 'App', 'App'), { recursive: true });
  sonraSil(t, kok);

  assert.throws(() => calistir(kok), /cap add ios/);
});

test('ios/ klasoru hic yoksa anlasilir hata ile cikar', () => {
  const kok = fs.mkdtempSync(path.join(os.tmpdir(), 'fourhit-ios-ses-yok-'));
  fs.rmSync(kok, { recursive: true, force: true }); // kasitli: klasor yok

  assert.throws(() => calistir(kok), /cap add ios/);
});
