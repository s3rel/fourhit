/* FourHit - mobil varlik hazirligi
 *
 *   node --test test/mobil.test.js
 *
 * mobil/hazirla.mjs, client/ klasorunu uygulamanin icine kopyalarken uc
 * sey yapar. Ucu de SESSIZCE bozulabilir ve sonuc ancak TestFlight'ta,
 * cihazda fark edilir:
 *
 *   1. sunucu adresi yazilmazsa uygulama "localhost"a baglanmaya calisir
 *      ve online mac hic acilmaz
 *   2. servis iscisi kalirsa guncellemeden sonra eski dosyalar servis
 *      edilebilir
 *   3. gecici secim sayfalari ipa'nin icine girer
 */
'use strict';

const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');

const KOK = path.resolve(__dirname, '..');
const BETIK = path.join(KOK, 'mobil', 'hazirla.mjs');

function uret(sunucu) {
  const dizin = fs.mkdtempSync(path.join(os.tmpdir(), 'fourhit-www-'));
  execFileSync(process.execPath, [BETIK], {
    cwd: path.join(KOK, 'mobil'),
    env: Object.assign({}, process.env, { FOURHIT_WWW: dizin, FOURHIT_SUNUCU: sunucu }),
    stdio: 'pipe'
  });
  return dizin;
}

test('sunucu adresi uygulamanin icine yazilir', () => {
  const d = uret('wss://ornek.test/ws');
  const js = fs.readFileSync(path.join(d, 'js', 'sunucu.js'), 'utf8');
  assert.ok(js.includes('wss://ornek.test/ws'), 'adres yazilmali:\n' + js);

  const html = fs.readFileSync(path.join(d, 'index.html'), 'utf8');
  const i = html.indexOf('js/sunucu.js'), j = html.indexOf('js/net.js');
  assert.ok(i > 0, 'sunucu.js index.html e eklenmeli');
  assert.ok(i < j, 'sunucu.js, net.js ten ONCE yuklenmeli');
  fs.rmSync(d, { recursive: true, force: true });
});

test('servis iscisi uygulamadan cikarilir', () => {
  const d = uret('wss://ornek.test/ws');
  const html = fs.readFileSync(path.join(d, 'index.html'), 'utf8');
  assert.ok(!html.includes('serviceWorker'), 'servis iscisi kaydi kalmamali');
  assert.ok(!html.includes('rel="manifest"'), 'manifest uygulamada gereksiz');
  assert.equal(fs.existsSync(path.join(d, 'sw.js')), false, 'sw.js kopyalanmamali');
  fs.rmSync(d, { recursive: true, force: true });
});

/* Magaza paketine YALNIZCA oyun girer.
 *
 * Gecici secim sayfalari depodan kaldirildi; artik korunmasi gereken sey
 * VITRIN: kupalari, madalyalari ve tabloyu yan yana gosteren bir
 * GELISTIRICI sayfasi. Depoda duruyor (web'de ise yariyor) ama uygulamanin
 * parcasi degil - inceleyenin karsisina cikmamali.
 *
 * NOT: eleme listesi dosya ADIYLA karsilastirilir, yolla degil
 * (hazirla.mjs/kopyala). 'js/vitrin.js' yazmak hicbir seyi elemiyordu. */
test('gelistirici sayfalari ipa icine girmez', () => {
  const d = uret('wss://ornek.test/ws');
  for (const f of ['vitrin.html', 'js/vitrin.js', 'turnuva-tasarim.html', 'ornek-tablo.js']) {
    assert.equal(fs.existsSync(path.join(d, f)), false, f + ' kopyalanmamali');
  }
  // Elemenin gercekten calistigini gormek icin: oyunun kendi sayfasi DURMALI
  assert.ok(fs.existsSync(path.join(d, 'index.html')), 'oyunun kendisi kopyalanmali');
  assert.ok(fs.existsSync(path.join(d, 'js', 'main.js')), 'oyunun kodu kopyalanmali');
  fs.rmSync(d, { recursive: true, force: true });
});

test('oyunun calismasi icin gereken her sey kopyalanir', () => {
  const d = uret('wss://ornek.test/ws');
  const sart = [
    'index.html', 'css/style.css', 'gizlilik.html',
    'js/main.js', 'js/engine.js', 'js/ai.js', 'js/ai.worker.js',
    'js/cups.js', 'js/icons.js', 'js/career.js', 'js/profile.js',
    'js/account.js', 'js/native.js', 'js/btnicons.js', 'js/net.js',
    'assets/ikon-512.png'
  ];
  for (const f of sart) {
    assert.ok(fs.existsSync(path.join(d, f)), 'eksik: ' + f);
  }
  fs.rmSync(d, { recursive: true, force: true });
});

test('net.js disaridan verilen sunucu adresini kullanir', () => {
  // Kopya degil KAYNAK sinanir: uygulamanin calismasi buna bagli.
  const net = fs.readFileSync(path.join(KOK, 'client', 'js', 'net.js'), 'utf8');
  assert.ok(net.includes('FOURHIT_SUNUCU'),
    'net.js disaridan verilen adresi okumali, yoksa uygulama localhost a baglanir');
});
