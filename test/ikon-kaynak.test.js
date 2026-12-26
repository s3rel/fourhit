/* FourHit - kaynak gorselden uretilen ikonlarin boyut/bicim bekcisi
 *
 *   node --test test/ikon-kaynak.test.js
 *
 * Uygulama ikonu artik PROSEDUREL URETILMIYOR: tek kaynak
 * mobil/kaynak/ikon-1024.png (1024x1024, RGB, alfasiz). Bu dosya uc seyi
 * dogrular:
 *
 *   1. tools/png-oku.js'in coz()/kutuOlcek() fonksiyonlari dogru calisiyor
 *      (kendi encoder'imizla urettigimiz bir PNG'yi geri cozup boyut/renk
 *      turunu dogru okuyor mu, kutu filtresi dogru boyut veriyor mu).
 *   2. client/assets/ altindaki web/PWA ikonlari kaynaktan dogru boyut ve
 *      bicimde (alfasiz RGB) uretiliyor.
 *   3. iOS ve Android uretecleri (mobil/ikon-uret.mjs,
 *      mobil/android-ikon-uret.mjs) GERCEK mobil/ios|android agaclarina
 *      dokunmadan, gecici agaclar uzerinde calistirilip her dosyanin
 *      OLCULEN boyutu/renk turu dogrulaniyor - ozellikle iOS ikonunun
 *      ALFA TASIMADIGI (App Store sarti) burada PIKSEL duzeyinde kontrol
 *      edilir.
 *
 * Gecici agaclar android-ikon-uret.mjs/mobil-android.test.js ile ayni
 * fikirde kuruluyor (sahte Capacitor sablonu + FOURHIT_ANDROID_RES /
 * FOURHIT_IOS ile yonlendirme) - gercek dosya sistemine dokunulmaz.
 */
'use strict';

const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const zlib = require('zlib');
const { execFileSync } = require('child_process');

const KOK = path.resolve(__dirname, '..');
const PngOku = require(path.join(KOK, 'tools', 'png-oku.js'));
const Ikon = require(path.join(KOK, 'tools', 'ikon.js'));

const KAYNAK_YOLU = path.join(KOK, 'mobil', 'kaynak', 'ikon-1024.png');

/* ------------------------------------------------------- png-oku birimi */

test('png-oku: kendi encoder imizin uretttigi PNG geri cozulebiliyor (RGB)', () => {
  const t = { w: 10, h: 6, px: new Uint8Array(10 * 6 * 4) };
  for (let i = 0; i < t.px.length; i += 4) {
    t.px[i] = 10; t.px[i + 1] = 20; t.px[i + 2] = 30; t.px[i + 3] = 255;
  }
  const buf = Ikon.png(t, { alfasiz: true });
  const coz = PngOku.coz(buf);
  assert.equal(coz.w, 10);
  assert.equal(coz.h, 6);
  assert.equal(coz.renkTuru, 2);
  assert.equal(coz.alfali, false);
  assert.equal(coz.px[0], 10);
  assert.equal(coz.px[1], 20);
  assert.equal(coz.px[2], 30);
  assert.equal(coz.px[3], 255, 'alfasiz kaynaktan cozulen piksel tam opak sayilmali');
});

test('png-oku: alfali (RGBA) PNG de dogru cozuluyor', () => {
  const t = { w: 4, h: 4, px: new Uint8Array(4 * 4 * 4) };
  for (let i = 0; i < t.px.length; i += 4) {
    t.px[i] = 200; t.px[i + 1] = 100; t.px[i + 2] = 50; t.px[i + 3] = 128;
  }
  const buf = Ikon.png(t); // alfali (varsayilan)
  const coz = PngOku.coz(buf);
  assert.equal(coz.renkTuru, 6);
  assert.equal(coz.alfali, true);
  assert.equal(coz.px[3], 128);
});

test('png-oku: desteklenmeyen bit derinligi/renk turunde ACIK hata firlatir', () => {
  // Elle bozuk bir IHDR ureterek (renk turu 3 = indeksli palet) decoder in
  // sessizce gecmedigini, anlasilir bir hatayla durdugunu dogrular.
  const t = { w: 2, h: 2, px: new Uint8Array(2 * 2 * 4).fill(255) };
  const buf = Buffer.from(Ikon.png(t, { alfasiz: true }));
  // IHDR renk turu bayti: imza(8) + uzunluk(4) + tur(4) + w(4) + h(4) + bitDerinligi(1) -> renkTuru
  const renkTuruKonumu = 8 + 4 + 4 + 4 + 4 + 1;
  const bozuk = Buffer.from(buf);
  bozuk[renkTuruKonumu] = 3; // indeksli palet - desteklenmiyor
  // CRC artik uyusmuyor ama coz() CRC dogrulamiyor, IHDR alanini okuyup
  // hemen renk turunu reddediyor - bu da yeterli: sessizce gecmiyor.
  assert.throws(() => PngOku.coz(bozuk), /renk turu/);
});

test('png-oku: kutu filtresi dogru hedef boyut uretir ve duz renkte degeri korur', () => {
  const t = { w: 100, h: 100, px: new Uint8Array(100 * 100 * 4) };
  for (let i = 0; i < t.px.length; i += 4) {
    t.px[i] = 90; t.px[i + 1] = 91; t.px[i + 2] = 92; t.px[i + 3] = 255;
  }
  const k = PngOku.kutuOlcek(t, 25, 10);
  assert.equal(k.w, 25);
  assert.equal(k.h, 10);
  // duz renkli bir kaynagin ortalamasi ayni rengi vermeli (yuvarlama kaybi olmamali)
  assert.equal(k.px[0], 90);
  assert.equal(k.px[1], 91);
  assert.equal(k.px[2], 92);
  assert.equal(k.px[3], 255);
});

/* ------------------------------------------------------------ kaynak dosya */

test('kaynak gorsel 1024x1024, RGB (renk turu 2), alfasiz', () => {
  const t = PngOku.coz(fs.readFileSync(KAYNAK_YOLU));
  assert.equal(t.w, 1024);
  assert.equal(t.h, 1024);
  assert.equal(t.renkTuru, 2);
  assert.equal(t.alfali, false);
});

/* ------------------------------------------------------------- web/PWA */

const CLIENT_ASSETS = path.join(KOK, 'client', 'assets');
const WEB_IKONLAR = [
  ['ikon-32.png', 32, 32],
  ['ikon-192.png', 192, 192],
  ['ikon-512.png', 512, 512],
  ['ikon-maskable-512.png', 512, 512],
  ['ikon-apple-180.png', 180, 180]
];

test('web/PWA ikonlari kaynaktan uretilmis boyutta ve alfasiz (RGB)', () => {
  for (const [ad, w, h] of WEB_IKONLAR) {
    const t = PngOku.coz(fs.readFileSync(path.join(CLIENT_ASSETS, ad)));
    assert.equal(t.w, w, ad + ' genislik yanlis');
    assert.equal(t.h, h, ad + ' yukseklik yanlis');
    assert.equal(t.renkTuru, 2, ad + ' alfasiz (renk turu 2) olmali');
  }
});

test('ikon-maskable-512 tum tuvali kapliyor (magaza/launcher kirpmasi icin bos kose yok)', () => {
  const t = PngOku.coz(fs.readFileSync(path.join(CLIENT_ASSETS, 'ikon-maskable-512.png')));
  // kose piksellerinin HEPSI ayni "bos" renk (orn. 0,0,0) olmamali - kaynak
  // zaten kenara kadar zemin iceriyor, kirpilacak bos saydam/siyah bosluk kalmamali.
  const kose = (x, y) => { const i = (y * t.w + x) * 4; return [t.px[i], t.px[i + 1], t.px[i + 2]]; };
  const koseler = [kose(0, 0), kose(t.w - 1, 0), kose(0, t.h - 1), kose(t.w - 1, t.h - 1)];
  for (const c of koseler) {
    assert.ok(!(c[0] === 0 && c[1] === 0 && c[2] === 0), 'kose tamamen siyah/bos olmamali: ' + c.join(','));
  }
});

/* ------------------------------------------------------------------ iOS */

function iosAgacKur() {
  const kok = fs.mkdtempSync(path.join(os.tmpdir(), 'fourhit-ikon-ios-'));
  fs.mkdirSync(path.join(kok, 'App', 'App', 'Assets.xcassets'), { recursive: true });
  return kok;
}

function iosUret(kok) {
  execFileSync(process.execPath, [path.join(KOK, 'mobil', 'ikon-uret.mjs')], {
    cwd: path.join(KOK, 'mobil'),
    env: Object.assign({}, process.env, { FOURHIT_IOS: kok }),
    stdio: 'pipe'
  });
}

test('iOS uygulama ikonu: 1024x1024, alfasiz, kaynakla bayt bayt ayni', (t) => {
  const kok = iosAgacKur();
  t.after(() => fs.rmSync(kok, { recursive: true, force: true }));
  iosUret(kok);

  const ikonYolu = path.join(kok, 'App', 'App', 'Assets.xcassets', 'AppIcon.appiconset', 'AppIcon-512@2x.png');
  const buf = fs.readFileSync(ikonYolu);
  const coz = PngOku.coz(buf);
  assert.equal(coz.w, 1024, 'iOS ikonu 1024 genislikte olmali');
  assert.equal(coz.h, 1024, 'iOS ikonu 1024 yukseklikte olmali');
  assert.equal(coz.renkTuru, 2, 'iOS ikonu ALFA TASIMAMALI (renk turu 2 = RGB)');
  assert.equal(coz.alfali, false, 'iOS ikonu alfali olamaz - App Store reddeder');
  assert.ok(buf.equals(fs.readFileSync(KAYNAK_YOLU)),
    'iOS ikonu kaynaktan BAYT BAYT ayni olmali (yeniden olceklenmemeli/sikistirilmamali)');
});

test('iOS acilis gorseli 2732x2732 ve alfasiz uretilir', (t) => {
  const kok = iosAgacKur();
  t.after(() => fs.rmSync(kok, { recursive: true, force: true }));
  iosUret(kok);

  const splashYolu = path.join(kok, 'App', 'App', 'Assets.xcassets', 'Splash.imageset', 'splash-2732x2732.png');
  const coz = PngOku.coz(fs.readFileSync(splashYolu));
  assert.equal(coz.w, 2732);
  assert.equal(coz.h, 2732);
  assert.equal(coz.renkTuru, 2, 'iOS acilis gorseli de alfasiz olmali');
});

/* -------------------------------------------------------------- Android */
/* mobil-android.test.js'teki sahteSablonKur ile AYNI fikir: gercek
 * `cap add android` ciktisinin kucuk bir benzerini kurar. Bu dosya o
 * testle AYNI uretme kosusunu TEKRARLAMAZ (pahali) - yalnizca kendi
 * odagi olan "boyut/renk turu kaynaktan dogru mu" sorusuna bakar, ayri
 * ve kucuk bir fikstur ile (tek yogunluk: xxhdpi) tek seferlik calisir. */
function androidAgacKur() {
  const kok = fs.mkdtempSync(path.join(os.tmpdir(), 'fourhit-ikon-android-'));
  const res = path.join(kok, 'android', 'app', 'src', 'main', 'res');
  fs.mkdirSync(path.join(res, 'mipmap-anydpi-v26'), { recursive: true });
  const adaptiveXml = '<?xml version="1.0" encoding="utf-8"?>\n' +
    '<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">\n' +
    '    <background android:drawable="@color/ic_launcher_background"/>\n' +
    '    <foreground android:drawable="@mipmap/ic_launcher_foreground"/>\n' +
    '</adaptive-icon>\n';
  fs.writeFileSync(path.join(res, 'mipmap-anydpi-v26', 'ic_launcher.xml'), adaptiveXml);
  fs.writeFileSync(path.join(res, 'mipmap-anydpi-v26', 'ic_launcher_round.xml'), adaptiveXml);
  fs.mkdirSync(path.join(res, 'values'), { recursive: true });
  fs.writeFileSync(path.join(res, 'values', 'ic_launcher_background.xml'),
    '<?xml version="1.0" encoding="utf-8"?>\n<resources>\n    <color name="ic_launcher_background">#FFFFFF</color>\n</resources>\n');
  for (const y of ['mdpi', 'hdpi', 'xhdpi', 'xxhdpi', 'xxxhdpi']) {
    fs.mkdirSync(path.join(res, 'mipmap-' + y), { recursive: true });
    fs.writeFileSync(path.join(res, 'mipmap-' + y, 'ic_launcher.png'), 'YT');
    fs.writeFileSync(path.join(res, 'mipmap-' + y, 'ic_launcher_round.png'), 'YT');
    fs.writeFileSync(path.join(res, 'mipmap-' + y, 'ic_launcher_foreground.png'), 'YT');
    fs.mkdirSync(path.join(res, 'drawable-' + y), { recursive: true });
    fs.writeFileSync(path.join(res, 'drawable-' + y, 'ic_stat_icon.png'), 'YT');
    fs.mkdirSync(path.join(res, 'drawable-port-' + y), { recursive: true });
    fs.writeFileSync(path.join(res, 'drawable-port-' + y, 'splash.png'), 'YT');
    fs.mkdirSync(path.join(res, 'drawable-land-' + y), { recursive: true });
    fs.writeFileSync(path.join(res, 'drawable-land-' + y, 'splash.png'), 'YT');
  }
  fs.mkdirSync(path.join(res, 'drawable'), { recursive: true });
  fs.writeFileSync(path.join(res, 'drawable', 'splash.png'), 'YT');
  return { kok, res };
}

let ANDROID_FIKSTUR = null;
test.before(() => {
  ANDROID_FIKSTUR = androidAgacKur();
  execFileSync(process.execPath, [path.join(KOK, 'mobil', 'android-ikon-uret.mjs')], {
    cwd: path.join(KOK, 'mobil'),
    env: Object.assign({}, process.env, { FOURHIT_ANDROID_RES: ANDROID_FIKSTUR.res }),
    stdio: 'pipe'
  });
});
test.after(() => {
  if (ANDROID_FIKSTUR) fs.rmSync(ANDROID_FIKSTUR.kok, { recursive: true, force: true });
});

test('Android eski launcher ikonu kaynaktan uretilmis boyutta ve alfasiz', () => {
  const t = PngOku.coz(fs.readFileSync(path.join(ANDROID_FIKSTUR.res, 'mipmap-xxhdpi', 'ic_launcher.png')));
  assert.equal(t.w, 144);
  assert.equal(t.h, 144);
  assert.equal(t.renkTuru, 2);
});

test('Android uyarlanabilir ikon on katmani kaynaktan uretilmis boyutta ve alfali', () => {
  const t = PngOku.coz(fs.readFileSync(path.join(ANDROID_FIKSTUR.res, 'mipmap-xxhdpi', 'ic_launcher_foreground.png')));
  assert.equal(t.w, 324);
  assert.equal(t.h, 324);
  assert.equal(t.renkTuru, 6, 'on katman saydam kenar icin alfali olmali');
});

test('Android bildirim ikonu HALA prosedurel (beyaz siluet + alfa), kaynaktan degil', () => {
  // Bu test turunun amaci degisiklik degil, DEGISMEDIGINI kilitlemek:
  // bildirim ikonu Android kurali geregi renkli kaynaktan URETILEMEZ.
  const t = PngOku.coz(fs.readFileSync(path.join(ANDROID_FIKSTUR.res, 'drawable-xxhdpi', 'ic_stat_icon.png')));
  assert.equal(t.w, 72);
  assert.equal(t.h, 72);
  assert.ok(t.renkTuru === 6 || t.renkTuru === 4, 'bildirim ikonu alfa kanali tasimali');
  // RGB beyaz olmali (sistem rengi kendi uyguluyor)
  for (let i = 0; i < t.px.length; i += 4) {
    if (t.px[i + 3] === 0) continue; // saydam piksellerde renk onemsiz
    assert.equal(t.px[i], 255);
    assert.equal(t.px[i + 1], 255);
    assert.equal(t.px[i + 2], 255);
  }
});

test('Android uyarlanabilir ikon arka plan rengi kaynaktan turetilmis gecerli bir hex renk', () => {
  const xml = fs.readFileSync(path.join(ANDROID_FIKSTUR.res, 'values', 'ic_launcher_background.xml'), 'utf8');
  assert.match(xml, /<color name="ic_launcher_background">#[0-9a-fA-F]{6}<\/color>/);
  assert.ok(!/#FFFFFF/i.test(xml), 'varsayilan beyazdan degismis olmali');
});
