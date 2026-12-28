/* FourHit mobil - AdMob UYGULAMA kimligini yerli projelere yazar
 *
 *   FOURHIT_ADMOB_ANDROID_UYGULAMA=ca-app-pub-0000000000000000~0000000000 \
 *   FOURHIT_ADMOB_IOS_UYGULAMA=ca-app-pub-0000000000000000~0000000000 \
 *   node admob-uygula.mjs
 *
 * IKI AYRI KIMLIK VAR, karistirilmasi en sik yapilan hatadir:
 *
 *   UYGULAMA kimligi  ca-app-pub-...~...  (TILDE)  -> BU BETIK yazar,
 *                     AndroidManifest.xml ve Info.plist icine girer.
 *   REKLAM BIRIMI     ca-app-pub-.../...  (EGIK)   -> hazirla.mjs yazar,
 *                     JS tarafina girer (client/js/ads-admob.js okur).
 *
 * Biri digerinin yerine konursa SDK sessizce reklam getirmez; hata mesaji
 * yoktur, yalnizca bos bir ekran olur. Bu yuzden iki tarafta da bicim
 * dogrulanir.
 *
 * KIMLIK VERILMEZSE BETIK HICBIR SEY YAPMAZ. Bu bir eksiklik degil,
 * tasarim: AdMob hesabi acilana kadar oyun yer tutucu reklamla calisir ve
 * yerli projelere hic dokunulmaz (ats-uygula.mjs ile ayni mantik).
 *
 * GIZLILIK KAPISI - BETIGIN EN ONEMLI PARCASI
 *
 * Gercek bir reklam agi baglamak gizlilik metnini YANLIS hale getirir.
 * `client/gizlilik.html` bugun dort dilde su uc seyi soyluyor:
 *   - "Reklam agi, analitik izleyici ve ucuncu taraf veri paylasimi yoktur"
 *   - "cihaz tanimlayicilari (reklam kimligi, IMEI vb.) istenmez"
 *   - "veri saticilara, reklamcilara, veri simsarlarina paylasilmaz"
 * AdMob'un kendisi reklam kimligi okur ve veriyi Google'a gonderir. Bu
 * metinlerden biri bile yerinde dururken reklam agi baglanmis bir surum
 * yayinlamak, Play'de ve App Store'da YANLIS BEYAN demektir - ayrica
 * hukuki bir belgede yalan demektir.
 *
 * Betik bu yuzden metni KONTROL EDER ve iddialar hala yerindeyse
 * DURUR. Bunu bir uyari degil, hata yapar: uyari atlanir, hata atlanmaz.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const BURASI = path.dirname(fileURLToPath(import.meta.url));

/* FOURHIT_ANDROID / FOURHIT_IOS: yalnizca TEST icin. Testler gercek
 * android/ ve ios/ agaclarini ezmeden, gecici bir agacta ayni betigi
 * kosturup sonucu dogrulayabilsin (bkz. android-ats-uygula.mjs). */
const ANDROID_KOK = process.env.FOURHIT_ANDROID
  ? path.resolve(process.env.FOURHIT_ANDROID)
  : path.resolve(BURASI, 'android');
const IOS_KOK = process.env.FOURHIT_IOS
  ? path.resolve(process.env.FOURHIT_IOS)
  : path.resolve(BURASI, 'ios');

/* Gizlilik metni de disaridan verilebilir: testin kendi ornegini
 * gostermesi icin. Normal kullanimda depodaki sozluk okunur. */
const SOZLUK = process.env.FOURHIT_SOZLUK
  ? path.resolve(process.env.FOURHIT_SOZLUK)
  : path.resolve(BURASI, '..', 'client', 'js', 'i18n.js');

const MANIFEST = path.join(ANDROID_KOK, 'app', 'src', 'main', 'AndroidManifest.xml');
const PLIST = path.join(IOS_KOK, 'App', 'App', 'Info.plist');

const UYGULAMA_BICIMI = /^ca-app-pub-\d{16}~\d{10}$/;
const META_AD = 'com.google.android.gms.ads.APPLICATION_ID';
const PLIST_ANAHTAR = 'GADApplicationIdentifier';

/* Gizlilik metninde "reklam yok" anlamina gelen iddialar. Metnin TAMAMI
 * degil, her iddianin ayirt edici bir parcasi aranir: cumle yeniden
 * yazilinca kapinin sessizce acilmasi istenmiyor, ama noktalama
 * degisikligi de yanlis alarm vermemeli. */
const YASAK_IDDIALAR = [
  { anahtar: 'gizlilik.girisYok',      parca: 'There is no ad network' },
  { anahtar: 'gizlilik.girisIstenmez', parca: 'are not requested' },
  { anahtar: 'gizlilik.depoMetin',     parca: 'advertisers, or data brokers' }
];

function oku(ad) { return (process.env[ad] || '').trim(); }

function kimlikDogrula(degisken, deger) {
  if (UYGULAMA_BICIMI.test(deger)) return;
  console.error('!!! ' + degisken + ' bir AdMob UYGULAMA kimligi degil: ' + deger);
  console.error('    Beklenen bicim: ca-app-pub-0000000000000000~0000000000 (TILDE)');
  if (deger.includes('/')) {
    console.error('    Verilen deger egik cizgi iceriyor - bu bir REKLAM BIRIMI kimligi.');
    console.error('    Birim kimlikleri FOURHIT_ADMOB_*_GECIS ile hazirla.mjs tarafina verilir.');
  }
  process.exit(1);
}

/* ------------------------------------------------------------- gizlilik */

function gizlilikKapisi() {
  if (!fs.existsSync(SOZLUK)) {
    console.error('!!! gizlilik metni bulunamadi: ' + SOZLUK);
    console.error('    Kontrol edilemeyen bir metinle reklam agi baglanmaz.');
    process.exit(1);
  }
  const s = fs.readFileSync(SOZLUK, 'utf8');
  const kalanlar = YASAK_IDDIALAR.filter(i => s.includes(i.parca));
  if (!kalanlar.length) return;

  console.error('!!! GIZLILIK METNI HENUZ GUNCELLENMEMIS - reklam agi BAGLANMADI.');
  console.error('');
  console.error('    Gizlilik politikasi su an reklam agi OLMADIGINI soyluyor.');
  console.error('    AdMob reklam kimligi okur ve veriyi Google ile paylasir;');
  console.error('    bu metinler yerinde dururken yayinlamak yanlis beyandir.');
  console.error('');
  console.error('    Hala duran iddialar (client/js/i18n.js, DORT DILDE):');
  for (const i of kalanlar) console.error('      - ' + i.anahtar + ': "' + i.parca + '..."');
  console.error('');
  console.error('    Yapilacaklar (bkz. mobil/ADMOB.md):');
  console.error('      1. Bu uc anahtar dort dilde de reklam gercegini anlatacak');
  console.error('         sekilde yeniden yazilir.');
  console.error('      2. Magaza formlarinda "reklam iceriyor" beyani verilir.');
  console.error('      3. Veri guvenligi formunda reklam kimligi toplandigi isaretlenir.');
  process.exit(1);
}

/* -------------------------------------------------------------- android */

function androidYaz(kimlik) {
  if (!fs.existsSync(MANIFEST)) {
    console.error('!!! AndroidManifest.xml bulunamadi: ' + MANIFEST);
    console.error('    Once "npx cap add android" calismali.');
    process.exit(1);
  }
  let s = fs.readFileSync(MANIFEST, 'utf8');

  /* Zaten var mi? ADINA degil DEGERINE bakilir: baska bir kimlige isaret
   * ediyorken "var" deyip gecmek, yanlis hesaba reklam yazdirmak demektir
   * (android-ats-uygula.mjs ile ayni cizgi). */
  const mevcut = s.match(new RegExp(
    '<meta-data[^>]*android:name="' + META_AD.replace(/\./g, '\\.') +
    '"[^>]*android:value="([^"]*)"'));
  if (mevcut) {
    if (mevcut[1] === kimlik) {
      console.log('  android: kimlik zaten yazili, dokunulmadi.');
      return;
    }
    console.error('!!! AndroidManifest.xml BASKA bir AdMob kimligi tasiyor: ' + mevcut[1]);
    console.error('    Beklenen: ' + kimlik);
    console.error('    Uzerine yazilmadi - hangisinin dogru oldugunu insan bilmeli.');
    process.exit(1);
  }

  const etiket = s.match(/<application\b[^>]*>/);
  if (!etiket) {
    console.error('!!! AndroidManifest.xml beklenen bicimde degil: <application> etiketi yok');
    process.exit(1);
  }
  const satir = '\n        <!-- URETILMISTIR - mobil/admob-uygula.mjs yazar. -->\n' +
                '        <meta-data android:name="' + META_AD + '"\n' +
                '                   android:value="' + kimlik + '" />';
  s = s.replace(etiket[0], etiket[0] + satir);
  fs.writeFileSync(MANIFEST, s);
  console.log('  android: uygulama kimligi manifeste yazildi.');
}

/* ------------------------------------------------------------------ ios */

function iosYaz(kimlik) {
  if (!fs.existsSync(PLIST)) {
    console.error('!!! Info.plist bulunamadi: ' + PLIST);
    console.error('    Once "npx cap add ios" calismali.');
    process.exit(1);
  }
  let s = fs.readFileSync(PLIST, 'utf8');

  const mevcut = s.match(new RegExp(
    '<key>' + PLIST_ANAHTAR + '</key>\\s*<string>([^<]*)</string>'));
  if (mevcut) {
    if (mevcut[1].trim() === kimlik) {
      console.log('  ios: kimlik zaten yazili, dokunulmadi.');
      return;
    }
    console.error('!!! Info.plist BASKA bir AdMob kimligi tasiyor: ' + mevcut[1]);
    console.error('    Beklenen: ' + kimlik);
    console.error('    Uzerine yazilmadi - hangisinin dogru oldugunu insan bilmeli.');
    process.exit(1);
  }

  /* Plist'te sozluk kokune ekleriz. <dict> ilk acildigi yer koktur. */
  const kok = s.indexOf('<dict>');
  if (kok < 0) {
    console.error('!!! Info.plist beklenen bicimde degil: <dict> yok');
    process.exit(1);
  }
  const ek = '\n\t<!-- URETILMISTIR - mobil/admob-uygula.mjs yazar. -->\n' +
             '\t<key>' + PLIST_ANAHTAR + '</key>\n' +
             '\t<string>' + kimlik + '</string>';
  s = s.slice(0, kok + '<dict>'.length) + ek + s.slice(kok + '<dict>'.length);
  fs.writeFileSync(PLIST, s);
  console.log('  ios: uygulama kimligi Info.plist icine yazildi.');
  console.log('  ios: SKAdNetworkItems EKLENMEDI - Google\'in guncel listesi');
  console.log('       yuzlerce girdi, elle ve bilerek eklenmeli (bkz. ADMOB.md).');
}

/* ----------------------------------------------------------------- main */

function main() {
  const android = oku('FOURHIT_ADMOB_ANDROID_UYGULAMA');
  const ios = oku('FOURHIT_ADMOB_IOS_UYGULAMA');

  if (!android && !ios) {
    console.log('AdMob kimligi verilmedi: yerli projelere dokunulmadi.');
    console.log('  Oyun yer tutucu reklamla calisir (client/js/ads.js).');
    return;
  }

  // once bicim, sonra gizlilik: ikisi de yazmadan ONCE
  if (android) kimlikDogrula('FOURHIT_ADMOB_ANDROID_UYGULAMA', android);
  if (ios) kimlikDogrula('FOURHIT_ADMOB_IOS_UYGULAMA', ios);
  gizlilikKapisi();

  console.log('AdMob uygulama kimligi yaziliyor');
  if (android) androidYaz(android);
  if (ios) iosYaz(ios);
  console.log('Bitti.');
}

main();
