/* FourHit - Android yayin imzasi ve surum numarasi
 *
 *   node --test test/mobil-imza.test.js
 *
 * mobil/android-imza-uygula.mjs, uretilmis Gradle projesine yayin imzasini
 * ve benzersiz surum numarasini yazar. Bugune kadar uretilen paket IMZASIZ
 * DEBUG APK'ydi ve Play Console onu iki sebeple reddeder: hata ayiklama
 * anahtariyla imzali ve APK (Play AAB ister).
 *
 * EN SINSI HATA, bu testlerin asil sebebi: imza blogu build.gradle'a
 * yazilir ama buildTypes.release onu KULLANMAZSA gradle sorunsuz derler,
 * cikan paket yine imzasizdir ve bu ancak Play'e yuklerken anlasilir.
 * Asagida "blok yazildi mi" degil, "release blogu onu kullaniyor mu"
 * olculur.
 *
 * IKINCI OLCUM: sifreler dosyaya yazilmamali. build.gradle uretilmis bir
 * dosyadir ama yine de bir makinede durur; icine sifre gommek gereksiz bir
 * sizinti yuzeyidir. Betik System.getenv() yazar, test de dosyada sifrenin
 * KENDISININ gecmedigini dogrular.
 */
'use strict';

const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');

const KOK = path.resolve(__dirname, '..');
const BETIK = path.join(KOK, 'mobil', 'android-imza-uygula.mjs');

const SIFRE = 'cok-gizli-parola-123';
const ANAHTAR_SIFRE = 'anahtar-parolasi-456';
const ANAHTAR_ADI = 'fourhit-upload';

/* `npx cap add android` ciktisindan olculmus asgari app/build.gradle. */
const GRADLE = `apply plugin: 'com.android.application'

android {
    namespace "com.asmipos.fourhit"
    compileSdk rootProject.ext.compileSdkVersion
    defaultConfig {
        applicationId "com.asmipos.fourhit"
        minSdkVersion rootProject.ext.minSdkVersion
        targetSdkVersion rootProject.ext.targetSdkVersion
        versionCode 1
        versionName "1.0"
    }
    buildTypes {
        release {
            minifyEnabled false
            proguardFiles getDefaultProguardFile('proguard-android.txt'), 'proguard-rules.pro'
        }
    }
}

dependencies {
    implementation fileTree(include: ['*.jar'], dir: 'libs')
}
`;

function agacKur(gradle) {
  const dizin = fs.mkdtempSync(path.join(os.tmpdir(), 'fourhit-imza-'));
  const app = path.join(dizin, 'android', 'app');
  fs.mkdirSync(app, { recursive: true });
  fs.writeFileSync(path.join(app, 'build.gradle'), gradle || GRADLE);
  return dizin;
}

function gradleOku(dizin) {
  return fs.readFileSync(path.join(dizin, 'android', 'app', 'build.gradle'), 'utf8');
}

/* Gercek bir keystore uretmiyoruz: betik dosyanin VARLIGINA bakar,
 * icerigini acmaz (onu gradle yapar). Yer tutucu yeterli ve testi
 * keytool'un kurulu olmasina bagimli kilmaz. */
function sahteKeystore() {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'fourhit-ks-'));
  const y = path.join(d, 'upload.jks');
  fs.writeFileSync(y, Buffer.alloc(2048, 7));
  return y;
}

function kostur(dizin, env) {
  return spawnSync(process.execPath, [BETIK], {
    cwd: path.join(KOK, 'mobil'),
    encoding: 'utf8',
    env: Object.assign({}, process.env, {
      FOURHIT_ANDROID: path.join(dizin, 'android'),
      FOURHIT_KEYSTORE: '',
      FOURHIT_KEYSTORE_SIFRE: '',
      FOURHIT_ANAHTAR_ADI: '',
      FOURHIT_ANAHTAR_SIFRE: '',
      FOURHIT_SURUM_KODU: '',
      FOURHIT_SURUM_ADI: ''
    }, env || {})
  });
}

function imzaEnv(ks) {
  return {
    FOURHIT_KEYSTORE: ks,
    FOURHIT_KEYSTORE_SIFRE: SIFRE,
    FOURHIT_ANAHTAR_ADI: ANAHTAR_ADI,
    FOURHIT_ANAHTAR_SIFRE: ANAHTAR_SIFRE
  };
}

/* ------------------------------------------------------- hicbir sey yok */

test('deger verilmezse build.gradle a HIC dokunulmaz', () => {
  const dizin = agacKur();
  const r = kostur(dizin, {});
  assert.equal(r.status, 0, 'basarili bitmeli');
  assert.equal(gradleOku(dizin), GRADLE, 'dosya degismemeli');
});

/* ------------------------------------------------------------- imza */

test('imza blogu yazilir VE release blogu onu KULLANIR', () => {
  const dizin = agacKur();
  const r = kostur(dizin, imzaEnv(sahteKeystore()));
  assert.equal(r.status, 0, 'basarili bitmeli: ' + r.stderr);

  const g = gradleOku(dizin);
  assert.match(g, /signingConfigs\s*\{/, 'imza blogu yazilmali');

  /* ASIL OLCUM: blok yazilmis ama kullanilmiyorsa gradle sessizce imzasiz
   * paket uretir. release blogunun ICINDE olmali. */
  const release = g.slice(g.indexOf('buildTypes'));
  assert.match(release, /signingConfig\s+signingConfigs\.release/,
               'buildTypes.release imza yapilandirmasini KULLANMALI');
});

test('sifreler build.gradle a YAZILMAZ, ortamdan okunur', () => {
  const dizin = agacKur();
  assert.equal(kostur(dizin, imzaEnv(sahteKeystore())).status, 0);
  const g = gradleOku(dizin);

  assert.ok(!g.includes(SIFRE), 'keystore sifresi dosyaya girmemeli');
  assert.ok(!g.includes(ANAHTAR_SIFRE), 'anahtar sifresi dosyaya girmemeli');
  assert.ok(!g.includes(ANAHTAR_ADI), 'anahtar adi bile gomulmemeli');
  assert.match(g, /System\.getenv\("FOURHIT_KEYSTORE_SIFRE"\)/,
               'sifre ortamdan okunmali');
});

test('keystore dosyasi yoksa betik duser', () => {
  const dizin = agacKur();
  const r = kostur(dizin, Object.assign(imzaEnv('/olmayan/yol/upload.jks')));
  assert.notEqual(r.status, 0, 'olmayan keystore kabul edilmemeli');
  assert.match(r.stderr, /keystore bulunamadi/);
  assert.equal(gradleOku(dizin), GRADLE, 'dosya degismemeli');
});

test('sifre eksikse betik duser', () => {
  const dizin = agacKur();
  const env = imzaEnv(sahteKeystore());
  env.FOURHIT_ANAHTAR_SIFRE = '';
  const r = kostur(dizin, env);
  assert.notEqual(r.status, 0, 'eksik bilgiyle imzalanmamali');
  assert.match(r.stderr, /FOURHIT_ANAHTAR_SIFRE verilmedi/);
  assert.equal(gradleOku(dizin), GRADLE, 'dosya degismemeli');
});

test('ikinci kosu dosyayi degistirmez', () => {
  const dizin = agacKur();
  const env = imzaEnv(sahteKeystore());
  assert.equal(kostur(dizin, env).status, 0);
  const birinci = gradleOku(dizin);
  assert.equal(kostur(dizin, env).status, 0, 'ikinci kosu da gecmeli');
  assert.equal(gradleOku(dizin), birinci, 'ikinci kosu dosyayi degistirmemeli');
});

test('BASKA bir signingConfigs varsa uzerine YAZILMAZ', () => {
  const yabanci = GRADLE.replace('    buildTypes {',
    '    signingConfigs {\n        release {\n            storeFile file("baska.jks")\n        }\n    }\n    buildTypes {');
  const dizin = agacKur(yabanci);
  const r = kostur(dizin, imzaEnv(sahteKeystore()));
  assert.notEqual(r.status, 0, 'yabanci imza yapilandirmasinda durmali');
  assert.ok(gradleOku(dizin).includes('baska.jks'), 'mevcut yapilandirma korunmali');
});

test('buildTypes.release yoksa imza blogu YAZILMADAN durulur', () => {
  /* Blok yazilip kullanilamamasi sessiz imzasiz pakete yol acar.
   * Betik bu durumda hic yazmadan durmali. */
  const eksik = GRADLE.replace(/    buildTypes \{[\s\S]*?\n    \}\n/, '');
  const dizin = agacKur(eksik);
  const r = kostur(dizin, imzaEnv(sahteKeystore()));
  assert.notEqual(r.status, 0, 'release blogu yokken durmali');
  assert.equal(gradleOku(dizin), eksik, 'dosyaya hicbir sey yazilmamali');
});

/* ------------------------------------------------------------ surum */

test('surum kodu ve adi yazilir', () => {
  const dizin = agacKur();
  const r = kostur(dizin, { FOURHIT_SURUM_KODU: '42', FOURHIT_SURUM_ADI: '1.2.3' });
  assert.equal(r.status, 0, r.stderr);
  const g = gradleOku(dizin);
  assert.match(g, /versionCode 42/, 'versionCode degismeli');
  assert.match(g, /versionName "1\.2\.3"/, 'versionName degismeli');
  assert.ok(!/versionCode 1\b/.test(g), 'eski versionCode kalmamali');
});

test('surum tek basina da yazilir (imza olmadan)', () => {
  const dizin = agacKur();
  assert.equal(kostur(dizin, { FOURHIT_SURUM_KODU: '7' }).status, 0);
  const g = gradleOku(dizin);
  assert.match(g, /versionCode 7/);
  assert.ok(!g.includes('signingConfigs'), 'imza istenmediyse yazilmamali');
});
