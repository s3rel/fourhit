/* FourHit mobil - Android YAYIN imzasi ve surum numarasi
 *
 *   FOURHIT_KEYSTORE=/yol/upload.jks \
 *   FOURHIT_KEYSTORE_SIFRE=... FOURHIT_ANAHTAR_ADI=... FOURHIT_ANAHTAR_SIFRE=... \
 *   FOURHIT_SURUM_KODU=12 FOURHIT_SURUM_ADI=1.0.0 \
 *   node android-imza-uygula.mjs
 *
 * NEDEN GEREKLI: bugun uretilen paket IMZASIZ DEBUG APK'dir. Play Console
 * iki sebeple onu kabul etmez - Android'in genel hata ayiklama anahtariyla
 * imzalidir ve Play artik APK degil AAB ister. Bu betik uretilmis Gradle
 * projesine yayin imzasini ve benzersiz surum numarasini yazar, boylece
 * `./gradlew bundleRelease` yuklenebilir bir paket uretir.
 *
 * SIFRELER DOSYAYA YAZILMAZ. build.gradle'a yazilan sey System.getenv()
 * cagrilaridir; degerler yalnizca gradle kosarken ortamda bulunur. Boylece
 * uretilmis dosya sizsa bile icinde sifre olmaz.
 *
 * ANAHTAR BURADA URETILMEZ - bilerek. Play'e ilk yuklenen anahtar o
 * uygulamanin UPLOAD ANAHTARIDIR ve sonradan degistirmek Google destek
 * talebi gerektirir. Boyle bir karari bir derleme betigi kendi basina
 * veremez; anahtar disarida bilincli olarak uretilip gizli degere konur.
 *
 * KEYSTORE VERILMEZSE BETIK HICBIR SEY YAPMAZ (ats-uygula.mjs ile ayni
 * mantik): yayin imzasi olmadan da debug APK uretilmeye devam eder.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const BURASI = path.dirname(fileURLToPath(import.meta.url));

/* FOURHIT_ANDROID: yalnizca TEST icin - gercek android/ agacini ezmeden
 * gecici bir agacta ayni betigi kosturmak icin (bkz. android-ats-uygula.mjs). */
const ANDROID_KOK = process.env.FOURHIT_ANDROID
  ? path.resolve(process.env.FOURHIT_ANDROID)
  : path.resolve(BURASI, 'android');
const GRADLE = path.join(ANDROID_KOK, 'app', 'build.gradle');

const ISARET = '// URETILMISTIR - mobil/android-imza-uygula.mjs yazar.';

function oku(ad) { return (process.env[ad] || '').trim(); }

/* Yayin imzasi blogu. Degerler ORTAMDAN okunur, buraya gomulmez. */
const IMZA_BLOGU =
  '\n    ' + ISARET + '\n' +
  '    signingConfigs {\n' +
  '        release {\n' +
  '            storeFile file(System.getenv("FOURHIT_KEYSTORE"))\n' +
  '            storePassword System.getenv("FOURHIT_KEYSTORE_SIFRE")\n' +
  '            keyAlias System.getenv("FOURHIT_ANAHTAR_ADI")\n' +
  '            keyPassword System.getenv("FOURHIT_ANAHTAR_SIFRE")\n' +
  '        }\n' +
  '    }\n';

function imzaYaz(s) {
  if (s.includes('signingConfigs')) {
    /* Zaten bir imza yapilandirmasi var. Uzerine yazmiyoruz: baska bir
     * anahtara isaret ediyor olabilir ve yanlis anahtarla imzalanmis bir
     * paket Play'de "anahtar eslesmiyor" hatasina duser - ama bu ancak
     * YUKLERKEN anlasilir. Durup insanin bakmasini istiyoruz. */
    if (s.includes(ISARET)) {
      console.log('  imza yapilandirmasi zaten bizim, dokunulmadi.');
      return s;
    }
    console.error('!!! app/build.gradle BASKA bir signingConfigs tasiyor.');
    console.error('    Uzerine yazilmadi - hangi anahtarin dogru oldugunu insan bilmeli.');
    process.exit(1);
  }

  const android = s.match(/^android\s*\{/m);
  if (!android) {
    console.error('!!! app/build.gradle beklenen bicimde degil: "android {" blogu yok');
    process.exit(1);
  }
  s = s.replace(android[0], android[0] + IMZA_BLOGU);

  /* buildTypes.release bu yapilandirmayi KULLANMALI. Blogu yazip burayi
   * atlamak en sinsi hata olurdu: gradle sorunsuz derler, cikan paket yine
   * imzasizdir ve bu ancak Play yuklemesinde anlasilir. */
  const release = s.match(/buildTypes\s*\{\s*release\s*\{/);
  if (!release) {
    console.error('!!! app/build.gradle beklenen bicimde degil: buildTypes.release yok');
    console.error('    Imza blogu yazildi ama KULLANILMIYOR olurdu - durduruldu.');
    process.exit(1);
  }
  s = s.replace(release[0], release[0] + '\n            signingConfig signingConfigs.release');
  return s;
}

/* Play ayni versionCode'u iki kez kabul etmez. iOS tarafinda da ayni sey
 * yapiliyor (agvtool new-version, github.run_number). */
function surumYaz(s, kod, ad) {
  if (kod) {
    if (!/versionCode\s+\d+/.test(s)) {
      console.error('!!! app/build.gradle icinde versionCode bulunamadi');
      process.exit(1);
    }
    s = s.replace(/versionCode\s+\d+/, 'versionCode ' + kod);
    console.log('  versionCode = ' + kod);
  }
  if (ad) {
    if (!/versionName\s+"[^"]*"/.test(s)) {
      console.error('!!! app/build.gradle icinde versionName bulunamadi');
      process.exit(1);
    }
    s = s.replace(/versionName\s+"[^"]*"/, 'versionName "' + ad + '"');
    console.log('  versionName = ' + ad);
  }
  return s;
}

function main() {
  const keystore = oku('FOURHIT_KEYSTORE');
  const kod = oku('FOURHIT_SURUM_KODU');
  const ad = oku('FOURHIT_SURUM_ADI');

  if (!keystore && !kod && !ad) {
    console.log('Yayin imzasi ve surum verilmedi: build.gradle a dokunulmadi.');
    console.log('  Debug APK uretilmeye devam eder (Play e YUKLENEMEZ).');
    return;
  }
  if (!fs.existsSync(GRADLE)) {
    console.error('!!! app/build.gradle bulunamadi: ' + GRADLE);
    console.error('    Once "npx cap add android" calismali.');
    process.exit(1);
  }

  if (keystore) {
    /* Yolu BURADA dogruluyoruz. Gradle bu dosyayi bulamazsa verdigi hata
     * uzun bir yigin izinin icinde kaybolur; burada tek satirda soyleriz. */
    if (!fs.existsSync(keystore)) {
      console.error('!!! keystore bulunamadi: ' + keystore);
      process.exit(1);
    }
    for (const d of ['FOURHIT_KEYSTORE_SIFRE', 'FOURHIT_ANAHTAR_ADI', 'FOURHIT_ANAHTAR_SIFRE']) {
      if (!oku(d)) {
        console.error('!!! ' + d + ' verilmedi - imzalama eksik bilgiyle yapilamaz.');
        process.exit(1);
      }
    }
  }

  let s = fs.readFileSync(GRADLE, 'utf8');
  console.log('Android yayin ayarlari uygulaniyor');
  if (keystore) s = imzaYaz(s);
  s = surumYaz(s, kod, ad);
  fs.writeFileSync(GRADLE, s);

  if (keystore) console.log('  imza: ./gradlew bundleRelease artik imzali AAB uretir.');
  console.log('Bitti.');
}

main();
