/* FourHit mobil - iOS uygulama ikonunu ve acilis gorselini yerlestirir
 *
 *   node ikon-uret.mjs
 *
 * UYGULAMA IKONU ARTIK PROSEDUREL URETILMIYOR: kaynak, kullanicinin verdigi
 * hazir gorsel (mobil/kaynak/ikon-1024.png). Kaynak zaten tam iOS'un
 * istedigi 1024x1024 "universal" boyutta VE zaten alfasiz (RGB) - bu
 * yuzden yeniden olceklendirmeye ya da zemine basmaya GEREK YOK, dosya
 * OLDUGU GIBI (bayt bayt) kopyalanir. Acilis gorseli hala Capacitor'un
 * Splash.imageset'ine yaziliyor ve ortasindaki onizleme de ayni kaynaktan
 * kesiliyor (bkz. tools/ikon.js -> acilis()).
 *
 * ONEMLI: ikon ALFA KANALI TASIYAMAZ. App Store Connect, saydamlik iceren
 * ikonu yuklemede reddeder ("Invalid large app icon"). Bu yuzden kaynagin
 * alfasiz oldugu VARSAYILMAZ - Ikon.kaynak() her cagrida dogrular (bkz.
 * tools/ikon.js), burada da kopyalamadan ONCE ayrica okunup dogrulanir.
 */
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const BURASI = path.dirname(fileURLToPath(import.meta.url));
const Ikon = require(path.resolve(BURASI, '..', 'tools', 'ikon.js'));

/* FOURHIT_IOS: ios/ KOKUNU gosterir (ios-uyumluluk-uygula.mjs'teki ayni
 * adli degiskenle AYNI fikir - bkz. o dosya). Test, gercek mobil/ios/
 * agacina dokunmadan gecici bir agac uzerinde dogrulama yapabilsin diye. */
const IOS_KOK = process.env.FOURHIT_IOS
  ? path.resolve(process.env.FOURHIT_IOS)
  : path.resolve(BURASI, 'ios');
const IOS = path.join(IOS_KOK, 'App', 'App', 'Assets.xcassets');

/* Saydam pikselleri opak zemine basar: App Store alfa kabul etmiyor. */
function alfasiz(t, zemin) {
  const z = zemin || [11, 16, 32];
  for (let i = 0; i < t.px.length; i += 4) {
    const a = t.px[i + 3] / 255;
    t.px[i]     = Math.round(t.px[i]     * a + z[0] * (1 - a));
    t.px[i + 1] = Math.round(t.px[i + 1] * a + z[1] * (1 - a));
    t.px[i + 2] = Math.round(t.px[i + 2] * a + z[2] * (1 - a));
    t.px[i + 3] = 255;
  }
  return t;
}

function yaz(dosya, tuval) {
  fs.mkdirSync(path.dirname(dosya), { recursive: true });
  // alfasiz: kanal tumden cikar (bkz. tools/ikon.js png)
  fs.writeFileSync(dosya, Ikon.png(tuval, { alfasiz: true }));
  const kb = (fs.statSync(dosya).size / 1024).toFixed(1);
  console.log('  ' + path.relative(BURASI, dosya) + '  ' +
              tuval.w + 'x' + tuval.h + '  ' + kb + ' KB');
}

function json(dosya, nesne) {
  fs.mkdirSync(path.dirname(dosya), { recursive: true });
  fs.writeFileSync(dosya, JSON.stringify(nesne, null, 2) + '\n');
}

function main() {
  if (!fs.existsSync(IOS)) {
    console.error('!!! Assets.xcassets bulunamadi: ' + IOS);
    console.error('    Once `npx cap add ios` calismali.');
    process.exit(1);
  }
  console.log('iOS gorselleri uretiliyor');

  // --- uygulama ikonu: GERCEK KAYNAKTAN, OLDUGU GIBI (1024, alfasiz) ---
  // Ikon.kaynak() dosyayi okur ve alfasiz oldugunu DOGRULAR (alfali ise
  // hata firlatir, bkz. tools/ikon.js). Kaynak zaten 1024x1024 ve RGB
  // oldugu icin yeniden olceklendirme/zemine basma YOK - dogrudan bayt
  // bayt kopyalanir, boylece yeniden sikistirmadan kaynaklanan kalite
  // kaybi da olmaz.
  Ikon.kaynak();
  const ikonDizin = path.join(IOS, 'AppIcon.appiconset');
  // Capacitor sablonunun biraktigi eski dosyalar kalmasin
  if (fs.existsSync(ikonDizin)) fs.rmSync(ikonDizin, { recursive: true, force: true });
  fs.mkdirSync(ikonDizin, { recursive: true });
  fs.copyFileSync(Ikon.KAYNAK_YOLU, path.join(ikonDizin, 'AppIcon-512@2x.png'));
  console.log('  ' + path.relative(BURASI, path.join(ikonDizin, 'AppIcon-512@2x.png')) +
              '  1024x1024  (kaynaktan bayt bayt kopyalandi)');
  json(path.join(ikonDizin, 'Contents.json'), {
    images: [{ filename: 'AppIcon-512@2x.png', idiom: 'universal',
               platform: 'ios', size: '1024x1024' }],
    info: { author: 'xcode', version: 1 }
  });

  // --- acilis gorseli ---
  // Capacitor acilis gorselini ortalar ve kirpar; tek bir buyuk kare
  // her cihaz oraninda calisir.
  const splashDizin = path.join(IOS, 'Splash.imageset');
  if (fs.existsSync(splashDizin)) fs.rmSync(splashDizin, { recursive: true, force: true });
  const splash = alfasiz(Ikon.acilis(2732, 2732));
  yaz(path.join(splashDizin, 'splash-2732x2732.png'), splash);
  json(path.join(splashDizin, 'Contents.json'), {
    images: [
      { filename: 'splash-2732x2732.png', idiom: 'universal', scale: '1x' },
      { filename: 'splash-2732x2732.png', idiom: 'universal', scale: '2x' },
      { filename: 'splash-2732x2732.png', idiom: 'universal', scale: '3x' }
    ],
    info: { author: 'xcode', version: 1 }
  });

  console.log('bitti.');
}

main();
