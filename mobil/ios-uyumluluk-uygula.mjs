/* FourHit mobil - iOS magaza uyumlulugu (KALICI)
 *
 *   node ios-uyumluluk-uygula.mjs
 *
 * `npx cap add ios` ile URETILEN iOS projesinde, App Store Connect'in
 * SART KOSTUGU iki ayari yapar. Ikisi de sunucu adresinden, derleme
 * numarasindan ya da baska bir kosuldan BAGIMSIZDIR - her kosuda gerekir:
 *
 *   1. IHRACAT UYUMLULUGU BEYANI (Info.plist)
 *      ITSAppUsesNonExemptEncryption = false
 *
 *      Beyan yoksa yukleme BASARILI olur ama derleme TestFlight'ta
 *      "MISSING_EXPORT_COMPLIANCE" durumunda takilir ve test icin
 *      dagitilamaz (olculdu: kosu 46972868529, Build 10). O durumda
 *      beyani App Store Connect PANELINDEN elle vermek gerekir - yani
 *      otomatik hat her surumde yarim kalir.
 *
 *      Deger neden "false": FourHit kendi sifreleme algoritmasini
 *      ICERMIYOR; yalnizca isletim sisteminin standart TLS/HTTPS
 *      yiginini kullaniyor. Bu, Apple'in "muaf" (exempt) saydigi
 *      kategoridir, bu yuzden "muaf OLMAYAN sifreleme kullaniyor mu?"
 *      sorusunun cevabi HAYIR.
 *
 *   2. ASGARI iOS SURUMU (App.xcodeproj -> IPHONEOS_DEPLOYMENT_TARGET)
 *      13.0 -> 15.0
 *
 *      Apple yukleme gunlugunde uyardi (kod 90068): "Your app targets
 *      iOS 13.0. Starting in April 2027, iOS apps must target 15.0 or
 *      later." Bugun yalnizca uyari, Nisan 2027'den sonra RET sebebi.
 *      Capacitor 6 zaten iOS 13+ destekledigi icin 15.0'a cikmak
 *      hicbir seyi bozmaz.
 *
 * NEDEN ats-uygula.mjs'YE EKLENMEDI: o betik bilerek KOSULLU - sunucu
 * wss:// / https:// olunca HICBIR SEY yapmaz (ATS istisnasi o gun
 * gereksizlesir). Buradaki iki ayar ise sunucudan bagimsiz olarak HER
 * ZAMAN gerekir. Ayni kapinin arkasina konsaydi, TLS'e gecilen gun
 * ihracat beyani da sessizce kaybolur ve hat yeniden kirilirdi.
 *
 * NEDEN URETILMIS DOSYAYA YAZIYOR: ios/ agaci depoda TUTULMAZ, her
 * kosuda `cap add ios` ile yeniden uretilir. Capacitor 6'nin
 * capacitor.config.json'unda ne ihracat beyani ne de dagitim hedefi
 * icin bir ayar var, yani tek yer uretilmis dosyanin kendisi. Elle
 * duzenleme degil, BETIKLE ve idempotent sekilde yapilir - depodaki
 * ats-uygula.mjs / android-ats-uygula.mjs ile ayni desen.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const BURASI = path.dirname(fileURLToPath(import.meta.url));
/* FOURHIT_IOS: ios/ KOKUNU (App/ klasorunun ustu) gosterir. Normal
 * kullanimda VERILMEZ ve varsayilan yol kullanilir; degisken SADECE
 * testler icin var, boylece gercek ios/ agacina dokunmadan gecici bir
 * agacta ayni betik kosturulup sonuc dogrulanabilir (android-ats-
 * uygula.mjs'deki FOURHIT_ANDROID ile ayni fikir). */
const IOS_KOK = process.env.FOURHIT_IOS
  ? path.resolve(process.env.FOURHIT_IOS)
  : path.resolve(BURASI, 'ios');
const PLIST = path.join(IOS_KOK, 'App', 'App', 'Info.plist');
const PBXPROJ = path.join(IOS_KOK, 'App', 'App.xcodeproj', 'project.pbxproj');

const IHRACAT_ANAHTARI = 'ITSAppUsesNonExemptEncryption';
/* Apple'in Nisan 2027 esigi. Daha yuksek bir deger zaten uygun oldugu
 * icin ASGARI'dir, sabit bir hedef degil. */
const ASGARI_IOS = '15.0';

/* <key>AD</key> satirindan SONRAKI ilk etiketi dondurur ('<false/>',
 * '<true/>', '<string>' gibi). Anahtarin yalnizca VAR olup olmadigina
 * bakmak yetmez: baska bir degerle (true) duruyorsa sessizce gecmek,
 * "beyan uygulandi" diye basari basip derlemeyi yine
 * MISSING_EXPORT_COMPLIANCE'ta birakmak demektir. */
function plistEtiketi(metin, anahtar) {
  const kalip = new RegExp('<key>\\s*' + anahtar + '\\s*</key>\\s*(<[^>]+>)');
  const m = metin.match(kalip);
  return m ? m[1].trim() : null;
}

function ihracatBeyaniEkle() {
  let s = fs.readFileSync(PLIST, 'utf8');

  const etiket = plistEtiketi(s, IHRACAT_ANAHTARI);
  if (etiket === '<false/>') {
    console.log('Ihracat uyumlulugu beyani zaten var (false), dokunulmadi.');
    return;
  }
  if (etiket !== null) {
    /* UZERINE YAZMIYORUZ. Birisi bu anahtari bilerek true yapmis
     * olabilir (uygulamaya gercekten muaf olmayan bir sifreleme
     * eklendiyse dogrusu odur) ve false'a cevirmek Apple'a YANLIS
     * beyan vermek olur. Belirsizlikte en az varsayimla davran,
     * insan karar versin - android-ats-uygula.mjs'deki catisma
     * mantiginin aynisi. */
    console.error('!!! ' + IHRACAT_ANAHTARI + ' zaten baska bir degerle duruyor: ' +
      etiket + ' (bizim bekledigimiz: <false/>). Uygulamaya muaf olmayan bir ' +
      'sifreleme eklendiyse dogru olan odur - betik UZERINE YAZMADI, elle ' +
      'inceleyip karar vermek gerekiyor.');
    process.exit(1);
  }

  /* Kok <dict> her zaman dosyadaki SON </dict> ile kapanir; ATS betigi
   * daha once kosup ic ice sozlukler eklemis olsa bile bu dogru kalir. */
  const son = s.lastIndexOf('</dict>');
  if (son < 0) {
    console.error('!!! Info.plist beklenen bicimde degil: kapanan </dict> yok - ' + PLIST);
    process.exit(1);
  }

  const blok =
    '\t<key>' + IHRACAT_ANAHTARI + '</key>\n' +
    '\t<false/>\n';
  s = s.slice(0, son) + blok + s.slice(son);
  fs.writeFileSync(PLIST, s);
  console.log('Ihracat uyumlulugu beyani eklendi: ' + IHRACAT_ANAHTARI + ' = false');
}

function dagitimHedefiniYukselt() {
  const s = fs.readFileSync(PBXPROJ, 'utf8');

  const kalip = /IPHONEOS_DEPLOYMENT_TARGET = ([0-9]+(?:\.[0-9]+)*);/g;
  const bulunan = s.match(kalip);
  if (!bulunan) {
    /* Sablon degismis demektir: SESSIZCE GECMEK yerine duruyoruz, yoksa
     * "hedef yukseltildi" diye basari basip 13.0 ile yuklemeye devam
     * ederiz ve uyari her surumde geri gelir. */
    console.error('!!! IPHONEOS_DEPLOYMENT_TARGET bulunamadi: ' + PBXPROJ);
    console.error('    Capacitor sablonu degismis olabilir, elle bakilmali.');
    process.exit(1);
  }

  let yukseltilen = 0;
  const yeni = s.replace(kalip, (tam, surum) => {
    /* YUKSELTIR, sabitlemez: 15.0 ve ustu zaten Apple'in istedigini
     * karsiliyor, onlari dusurmek anlamsiz bir gerileme olurdu. Ayni
     * davranis Capacitor'un kendi pods_helpers.rb'sinde de var. */
    if (parseFloat(surum) >= parseFloat(ASGARI_IOS)) return tam;
    yukseltilen++;
    return 'IPHONEOS_DEPLOYMENT_TARGET = ' + ASGARI_IOS + ';';
  });

  if (yukseltilen === 0) {
    console.log('Dagitim hedefi zaten ' + ASGARI_IOS + ' ya da ustu, dokunulmadi.');
    return;
  }

  fs.writeFileSync(PBXPROJ, yeni);
  console.log('Dagitim hedefi ' + ASGARI_IOS + '\'a yukseltildi (' + yukseltilen + ' yapilandirma).');
}

function main() {
  if (!fs.existsSync(IOS_KOK)) {
    console.error('!!! ios/ bulunamadi. Once "npx cap add ios" calismali.');
    process.exit(1);
  }
  if (!fs.existsSync(PLIST)) {
    console.error('!!! Info.plist bulunamadi: ' + PLIST);
    console.error('    Once "npx cap add ios" calismali.');
    process.exit(1);
  }
  if (!fs.existsSync(PBXPROJ)) {
    console.error('!!! project.pbxproj bulunamadi: ' + PBXPROJ);
    console.error('    Once "npx cap add ios" calismali.');
    process.exit(1);
  }

  ihracatBeyaniEkle();
  dagitimHedefiniYukselt();

  console.log('iOS magaza uyumlulugu uygulandi.');
}

main();
