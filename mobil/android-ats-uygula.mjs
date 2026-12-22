/* FourHit mobil - Android ag guvenlik istisnasi (GECICI)
 *
 *   node android-ats-uygula.mjs
 *
 * SORUN IKI KATLI - ikisi de kapali gelir ve ikisi de acilmadan online
 * mac/turnuva calismaz:
 *
 *   a) CLEARTEXT: Android, hedef SDK 28+ icin duz HTTP ve duz WebSocket
 *      (ws://) baglantisini varsayilan olarak engeller.
 *   b) KARISIK ICERIK: sayfa WebView'e https://localhost kokeninden
 *      yuklenir (capacitor.config.json -> server.androidScheme "https").
 *      O guvenli kokenden acilan ws:// baglantisini WebView karisik
 *      icerik sayip DAHA AG KATMANINA INMEDEN keser - yani (a) icin
 *      yazilan istisnaya sira BILE gelmez. (a) tek basina yetmez.
 *
 * Oyun sunucusu su an TLS'siz bir IP adresinde (ws://72.60.178.166:8090),
 * bu yuzden iki kapi birden acilmazsa uygulama online maca/turnuvaya hic
 * baglanamaz - sessizce baglanti kurulamaz ve oyuncu sebebini anlamaz.
 *
 * Betik ikisini birlikte yapar:
 *   a) res/xml/network_security_config.xml + manifestte oznitelik
 *   b) URETILMIS android/app/src/main/assets/capacitor.config.json
 *      icindeki android.allowMixedContent -> true
 * (b) yalnizca uretilmis kopyada yapilir; surumlenen kaynak
 * mobil/capacitor.config.json'daki false, TLS'e gecilince dogru olan
 * varsayilan oldugu icin oldugu gibi kalir.
 *
 * COZUM SIRASI:
 *   1. BUGUN  -> yalnizca O ADRESE ozel, dar bir istisna (bu dosya)
 *   2. YARIN  -> alan adi + TLS (fourhit.ornek.com). O zaman FOURHIT_SUNUCU
 *                wss:// olur, bu betik hicbir sey yapmaz ve istisna kalkar.
 *
 * Istisna neden "dar": tum cleartext trafigini actan bir ayar Play Console
 * incelemesinde gerekce ister (bu projede Play Console uyeligi zaten yok,
 * ama ilerde acilirsa sorun cikarmasin). Burada yalnizca tek bir ana
 * makine listelenir, geri kalan her sey (base-config) TLS zorunlu kalir.
 *
 * Betik FOURHIT_SUNUCU'ya bakar: adres wss:// ya da https:// ise
 * hicbir sey yapmaz - ne ag istisnasi yazilir ne de karisik icerik
 * bayragi acilir. Yani alan adi gelince kimsenin bir sey silmesi ya da
 * geri almasi gerekmez, HER IKI istisna da kendiliginden devre disi
 * kalir. (ats-uygula.mjs ile ayni mantik, iOS yerine Android icin.)
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const BURASI = path.dirname(fileURLToPath(import.meta.url));
/* FOURHIT_ANDROID: android/ KOKUNU (app/src/main/... in ustu) gosterir.
 * Bu betik olmadan ANDROID_KOK hep BURASI/android olur - yani betigin
 * kendi dosya konumuna sabit baglidir ve degistirilemez. Degisken SADECE
 * test icin var: CI/testler gercek android/ klasorunu ezmeden, gecici bir
 * agacta ayni betigi calistirip sonucu dogrulayabilsin (bkz. hazirla.mjs
 * icindeki FOURHIT_WWW ile ayni mantik). Normal kullanimda (gercek
 * `node android-ats-uygula.mjs`) bu degisken VERILMEZ, varsayilan yol
 * kullanilir. Kapsam, paralel gorevdeki android-ikon-uret.mjs'nin
 * FOURHIT_ANDROID_RES degiskeninden daha genistir: o yalnizca res/
 * dizinini gosterir, bu ise butun android/ agacini. */
const ANDROID_KOK = process.env.FOURHIT_ANDROID
  ? path.resolve(process.env.FOURHIT_ANDROID)
  : path.resolve(BURASI, 'android');
const MANIFEST = path.join(ANDROID_KOK, 'app', 'src', 'main', 'AndroidManifest.xml');
const AG_YAPILANDIRMA_DIZINI = path.join(ANDROID_KOK, 'app', 'src', 'main', 'res', 'xml');
const AG_YAPILANDIRMA = path.join(AG_YAPILANDIRMA_DIZINI, 'network_security_config.xml');
/* Capacitor'un `cap sync` sirasinda kaynak capacitor.config.json'dan
 * urettigi kopya; WebView ayarlarini cihazda BU dosyadan okur. */
const ASSET_YAPILANDIRMA = path.join(ANDROID_KOK, 'app', 'src', 'main', 'assets', 'capacitor.config.json');
const SUNUCU = process.env.FOURHIT_SUNUCU || 'ws://72.60.178.166:8090/ws';
/* Manifestteki android:networkSecurityConfig degerinin BIZIM yazdigimiz
 * xml dosyasina isaret edip etmedigini kontrol etmek icin. */
const AG_YAPILANDIRMA_KAYNAK = '@xml/network_security_config';

function anaMakine(adres) {
  const m = String(adres).match(/^[a-z]+:\/\/([^/:]+)/i);
  return m ? m[1] : null;
}

function agYapilandirmaYaz(makine) {
  /* Yalnizca bu ana makine icin cleartext (TLS'siz) trafik serbest;
   * base-config diger TUM baglantilari TLS'e zorunlu birakir. */
  const icerik =
    '<?xml version="1.0" encoding="utf-8"?>\n' +
    '<!-- URETILMISTIR - mobil/android-ats-uygula.mjs yazar, elle duzenleme. -->\n' +
    '<network-security-config>\n' +
    '    <domain-config cleartextTrafficPermitted="true">\n' +
    '        <domain includeSubdomains="false">' + makine + '</domain>\n' +
    '    </domain-config>\n' +
    '    <base-config cleartextTrafficPermitted="false" />\n' +
    '</network-security-config>\n';

  fs.mkdirSync(AG_YAPILANDIRMA_DIZINI, { recursive: true });
  fs.writeFileSync(AG_YAPILANDIRMA, icerik);
}

function karisikIcerigeIzinVer() {
  const ham = fs.readFileSync(ASSET_YAPILANDIRMA, 'utf8');
  let yapilandirma;
  try {
    yapilandirma = JSON.parse(ham);
  } catch (hata) {
    /* Bozuk JSON'a kor kor dokunmak yerine duruyoruz: dosyayi biz
     * uretmedik (Capacitor uretti), beklenmedik bir icerik varsa
     * uzerine yazmak baska ayarlari da sessizce silebilir. */
    console.error('!!! uretilmis capacitor.config.json cozumlenemedi: ' + ASSET_YAPILANDIRMA);
    console.error('    ' + hata.message);
    process.exit(1);
  }

  if (yapilandirma.android && yapilandirma.android.allowMixedContent === true) {
    console.log('allowMixedContent zaten acik, dokunulmadi.');
    return;
  }

  yapilandirma.android = Object.assign({}, yapilandirma.android, { allowMixedContent: true });
  /* Sekme girintisi + sondaki satir sonu: Capacitor'un kendi yazdigi
   * bicim. Dosya her `cap sync` ile yeniden uretildigi icin gereksiz
   * bicim farki cikarmanin anlami yok. */
  fs.writeFileSync(ASSET_YAPILANDIRMA, JSON.stringify(yapilandirma, null, '\t') + '\n');
  console.log('allowMixedContent acildi (karisik icerik izni).');
}

function manifestiDuzenle() {
  let s = fs.readFileSync(MANIFEST, 'utf8');

  const etiketUcu = s.match(/<application\b[^>]*>/);
  if (!etiketUcu) {
    console.error('!!! AndroidManifest.xml beklenen bicimde degil: <application> etiketi yok');
    process.exit(1);
  }
  const eskiEtiket = etiketUcu[0];

  /* ADINA degil DEGERINE bakilir. Yalnizca ad varligina bakmak tehlikeli:
   * oznitelik BASKA bir xml'e isaret ediyorken "zaten var" deyip
   * dokunmazsak, main() yine de altta "Android ag istisnasi uygulandi"
   * diye basari basar - ama manifest bizim xml dosyamiza hic isaret
   * etmedigi icin cihazda cleartext yine engellenir. Yani betigin onlemeye
   * calistigi "sessizce baglanamaz" durumu dar bir kenardan geri doner. */
  const mevcutDeger = eskiEtiket.match(/android:networkSecurityConfig\s*=\s*"([^"]*)"/);
  if (mevcutDeger) {
    if (mevcutDeger[1] === AG_YAPILANDIRMA_KAYNAK) {
      console.log('networkSecurityConfig zaten bizim dosyamiza isaret ediyor, dokunulmadi.');
      return;
    }
    /* Baska bir deger: SESSIZCE GECMEK yerine durup anlasilir hatayla
     * cikiyoruz (uzerine yazmak degil). Neden: o deger baska bir ag
     * yapilandirma dosyasina isaret ediyor olabilir ve o dosyanin icinde
     * sertifika sabitleme gibi bizim bilmedigimiz baska kurallar olabilir;
     * kor kor uzerine yazmak o kurallari sessizce iptal eder. Bu, "dar
     * istisna" felsefesiyle ayni yonde: belirsizlikte en az varsayimla
     * davran, insan karar versin. */
    console.error('!!! android:networkSecurityConfig zaten baska bir degere isaret ediyor: "' +
      mevcutDeger[1] + '" (bizim bekledigimiz: "' + AG_YAPILANDIRMA_KAYNAK + '"). ' +
      'Elle inceleyip karar vermek gerekiyor - betik UZERINE YAZMADI.');
    process.exit(1);
  }

  /* '/>' ile biten kendi kendini kapatan etiket Android uygulamalarinda
   * gorulmez (application her zaman alt ogeler icerir), ama yine de her
   * iki durumu da ele alalim ki betik kirilgan olmasin. */
  const kendiniKapatan = eskiEtiket.endsWith('/>');
  const govde = kendiniKapatan ? eskiEtiket.slice(0, -2) : eskiEtiket.slice(0, -1);
  const yeniEtiket = govde + ' android:networkSecurityConfig="' + AG_YAPILANDIRMA_KAYNAK + '"' +
    (kendiniKapatan ? '/>' : '>');

  s = s.replace(eskiEtiket, yeniEtiket);
  fs.writeFileSync(MANIFEST, s);
  console.log('networkSecurityConfig oznitelik eklendi.');
}

function main() {
  if (/^(wss|https):\/\//i.test(SUNUCU)) {
    console.log('Android ag istisnasi GEREKMIYOR: sunucu zaten guvenli (' + SUNUCU + ')');
    return;
  }
  const makine = anaMakine(SUNUCU);
  if (!makine) {
    console.error('!!! sunucu adresi cozulemedi: ' + SUNUCU);
    process.exit(1);
  }
  if (!fs.existsSync(ANDROID_KOK)) {
    console.error('!!! android/ bulunamadi. Once "npx cap add android" calismali.');
    process.exit(1);
  }
  if (!fs.existsSync(MANIFEST)) {
    console.error('!!! AndroidManifest.xml bulunamadi: ' + MANIFEST);
    process.exit(1);
  }
  if (!fs.existsSync(ASSET_YAPILANDIRMA)) {
    /* MANIFEST ile ayni cizgi: eksikse SESSIZCE GECILMEZ. Bu dosyayi
     * `cap sync` her zaman uretir; yoksa agac yarim demektir ve karisik
     * icerik izni olmadan online mac yine sessizce calismaz. */
    console.error('!!! uretilmis capacitor.config.json bulunamadi: ' + ASSET_YAPILANDIRMA);
    console.error('    Once "npx cap sync android" calismali.');
    process.exit(1);
  }

  /* Once manifest kontrol edilir (ve gerekirse duzenlenir): celiskili bir
   * deger varsa burada process.exit(1) ile durulur, boylece basarisiz bir
   * kosuda gereksiz yere xml dosyasi yazilmis olmaz. */
  manifestiDuzenle();
  agYapilandirmaYaz(makine);
  karisikIcerigeIzinVer();

  console.log('Android ag istisnasi uygulandi: ' + makine);
  console.log('  GECICI - alan adi + TLS hazir olunca FOURHIT_SUNUCU wss:// yapilsin,');
  console.log('  hem bu istisna hem karisik icerik izni kendiliginden devre disi kalir.');
}

main();
