/* FourHit mobil - Android uygulama ikonunu, bildirim ikonunu ve acilis
 * gorselini yerlestirir
 *
 *   node android-ikon-uret.mjs
 *
 * UYGULAMA IKONU ARTIK PROSEDUREL URETILMIYOR: launcher ikonlari (eski +
 * uyarlanabilir on katman) artik kullanicinin verdigi hazir kaynaktan
 * (mobil/kaynak/ikon-1024.png) kutu filtresiyle olcekleniyor - bkz.
 * tools/ikon.js -> kaynakOlcekli() / kaynakOnKatman(). BILDIRIM IKONU BU
 * DEGISIKLIGIN DISINDA: Android onu beyaz siluet olarak cizdigi icin
 * renkli kaynaktan URETILEMEZ, eskisi gibi prosedurel ikon()'dan turer
 * (bkz. asagidaki "bildirim ikonu" bolumu).
 *
 * DUZELTME (kalite incelemesinden sonra): `npx cap add android` ile
 * GERCEK Capacitor 6 sablonu acilip incelendi (bkz. gorev-1-rapor.md /
 * "DUZELTME" bolumu). Iki onemli gercek ortaya cikti:
 *
 *   1. API 26+ (Android 8.0+) adaptive icon XML'ini (mipmap-anydpi-v26/
 *      ic_launcher.xml) tercih ediyor, eski mipmap-X/ic_launcher.png'yi
 *      YOK SAYIYOR. O XML @mipmap/ic_launcher_foreground (saydam zeminli
 *      bir PNG) + @color/ic_launcher_background (duz bir renk) istiyor.
 *      Bu yuzden launcher ikonu icin UC parca gerekiyor: eski PNG (API<26
 *      icin, degismedi), YENI on-katman PNG'si, YENI bir arka plan rengi.
 *   2. Capacitor splash gorselini YONE VE YOGUNLUGA gore secer
 *      (drawable-port-X/splash.png, drawable-land-X/splash.png), bunlar
 *      nitelik tasimadigi icin duz drawable/splash.png'den ONCELIKLIDIR.
 *      O 10 dosya da uretilmezse gercek cihazda acilis gorseli hic
 *      gorunmez.
 *
 * Android UC FARKLI gorsel turu ister, hepsi ayni kaynaktan turer ama
 * farkli islenir:
 *   - eski (legacy) launcher ikonu (mipmap-X/ic_launcher[_round].png):
 *     API<26 icin hala okunur, normal RENKLI + OPAK ikon.
 *   - adaptive icon on katmani (mipmap-X/ic_launcher_foreground.png):
 *     API 26+ icin BU gosterilir. Saydam zeminli olmali (sistem
 *     arkasina kendi rengini/maskesini koyar) ve GUVENLI ALANA (canvas'in
 *     ortadaki ~%66'si) sigmali - disina tasan kisim launcher maskesi
 *     tarafindan kirpilir.
 *   - bildirim ikonu (drawable-X/ic_stat_icon.png): Android SADECE
 *     SILUET + ALFA kabul eder. Durum cubugunda rengi sistem belirler
 *     (bkz. capacitor.config.json -> LocalNotifications.iconColor),
 *     ikonun kendi rengi yok sayilir.
 *   - acilis gorseli (drawable[-port|-land]-X/splash.png): yone ve
 *     yogunluga gore secilen, aralarinda sadece en/boy farki olan ayni
 *     gorsel.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const BURASI = path.dirname(fileURLToPath(import.meta.url));
const Ikon = require(path.resolve(BURASI, '..', 'tools', 'ikon.js'));

/* Cikti dizini disaridan verilebilir: test, gercek android/ agacini
 * ezmeden gecici bir res/ uretip sonucu dogrulayabilsin (bkz.
 * hazirla.mjs'teki FOURHIT_WWW ile ayni fikir). */
const RES = process.env.FOURHIT_ANDROID_RES
  ? path.resolve(process.env.FOURHIT_ANDROID_RES)
  : path.resolve(BURASI, 'android', 'app', 'src', 'main', 'res');

/* Adaptive icon'un arka plan rengi: sablonun varsayilani (#FFFFFF, beyaz)
 * FourHit zeminiyle cakisiyordu. Deger artik SABIT GOMULMUYOR, kaynak
 * gorselden TURETILIYOR (bkz. tools/ikon.js -> kaynakZeminRengiHex()):
 * kaynagin kosesi/kenari duz tek renk degil hafif bir gecis oldugundan,
 * sistemin cizecegi tek duz renk o gecisin bir ORTALAMASIDIR - mukemmel
 * degil ama eskiden kullanilan sabit '#0b1020' degerinden daha isabetli,
 * cunku gercekten BU kaynaga gore hesaplaniyor. */
const ZEMIN_HEX = Ikon.kaynakZeminRengiHex();

/* legacy launcher ikonu icin yogunluk -> piksel boyu (API<26) */
const LAUNCHER_BOYLAR = { mdpi: 48, hdpi: 72, xhdpi: 96, xxhdpi: 144, xxxhdpi: 192 };
/* adaptive icon on katmani icin yogunluk -> piksel boyu. Android Studio'nun
 * urettigi sablonla AYNI olcek: viewport 108dp, yogunluk carpani ayni
 * (mdpi 1x, hdpi 1.5x, xhdpi 2x, xxhdpi 3x, xxxhdpi 4x) - `cap add
 * android` ile gelen gercek dosyalardan olculdu (108/162/216/324/432). */
const ONKATMAN_BOYLAR = { mdpi: 108, hdpi: 162, xhdpi: 216, xxhdpi: 324, xxxhdpi: 432 };
/* bildirim ikonu icin yogunluk -> piksel boyu (launcher'dan kucuk: durum
 * cubugunda kucuk gosterilir) */
const BILDIRIM_BOYLAR = { mdpi: 24, hdpi: 36, xhdpi: 48, xxhdpi: 72, xxxhdpi: 96 };
/* acilis gorseli: dikey (port) yogunluk -> [genislik, yukseklik].
 * Yatay (land) ayni cift ama ters - cihaz dondugunde kullanilir.
 * Degerler gercek Capacitor sablonundaki dosyalardan OLCULDU (bkz.
 * gorev-1-rapor.md), uydurulmadi. */
const SPLASH_PORT_BOYLAR = {
  mdpi: [320, 480], hdpi: [480, 800], xhdpi: [720, 1280],
  xxhdpi: [960, 1600], xxxhdpi: [1280, 1920]
};

/* Saydam pikselleri opak zemine basar (bkz. ikon-uret.mjs/alfasiz): eski
 * launcher ikonu kenarda saydamlik beklemiyor, bazi launcher'larda kirpma
 * sirasinda bulanik/siyah kose cikar. */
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

/* Renkli ikonu BEYAZ SILUETE cevirir: Android bildirim ikonu rengini
 * sistemden alir, kendi rengini yok sayar - RGB'yi beyaza sabitleyip
 * alfayi (seklin kendisini) oldugu gibi birakmak yeterli ve dogru olan.
 *
 * ONEMLI: bu fonksiyon zemin CIZILMEMIS bir tuval bekler (bkz.
 * Ikon.ikon(boy, dolgu, { zeminsiz: true })). Zemin dahil tam ikona
 * uygulanirsa zemin zaten opak oldugu icin alfa her yerde dolar, sonuc
 * duz bir blok olur - kosegen tas dizilimi kayip gider (ilk surumdeki
 * hata buydu). */
function siluet(t) {
  for (let i = 0; i < t.px.length; i += 4) {
    t.px[i] = 255;
    t.px[i + 1] = 255;
    t.px[i + 2] = 255;
  }
  return t;
}

function yaz(dosya, tuval, opts) {
  fs.mkdirSync(path.dirname(dosya), { recursive: true });
  fs.writeFileSync(dosya, Ikon.png(tuval, opts));
  const kb = (fs.statSync(dosya).size / 1024).toFixed(1);
  console.log('  ' + path.relative(RES, dosya) + '  ' +
              tuval.w + 'x' + tuval.h + '  ' + kb + ' KB');
}

/* res/values/ic_launcher_background.xml - adaptive icon'un arka plan
 * rengi. Sablonun varsayilani #FFFFFF; burada ezilir. Tek bir renk
 * kaynagi oldugu icin dosyayi bastan yazmak guvenli (baska hicbir sey bu
 * dosyada tutulmuyor - bkz. gorev-1-rapor.md, grep ile dogrulandi). */
function yazArkaPlanRengi(dosya, hex) {
  fs.mkdirSync(path.dirname(dosya), { recursive: true });
  const xml = '<?xml version="1.0" encoding="utf-8"?>\n' +
    '<resources>\n' +
    '    <color name="ic_launcher_background">' + hex + '</color>\n' +
    '</resources>\n';
  fs.writeFileSync(dosya, xml);
  console.log('  ' + path.relative(RES, dosya) + '  -> ' + hex);
}

function main() {
  if (!fs.existsSync(RES)) {
    console.error('!!! res klasoru bulunamadi: ' + RES);
    console.error('    Once `cap add android` calismali.');
    process.exit(1);
  }
  console.log('Android gorselleri uretiliyor');

  // --- eski (legacy) launcher ikonu: API<26 icin hala okunuyor ---
  // ic_launcher_round icin ayri bir sekil yok: dairesel launcher
  // destekleyen eski cihazlarda kirpmayi launcher'in kendisi yapar,
  // burada ayni opak kare tekrar yazilir. Kaynak zaten alfasiz oldugu
  // icin alfasiz() blend fonksiyonuna gerek yok (bkz. kaynak() -> alfa
  // 255 hep dolu geliyor, kutu filtresi ortalamasi da hep 255 kalir) -
  // sadece png() encoder'ina { alfasiz: true } verilip kanal CIKARILIYOR.
  for (const yogunluk of Object.keys(LAUNCHER_BOYLAR)) {
    const boy = LAUNCHER_BOYLAR[yogunluk];
    const dizin = path.join(RES, 'mipmap-' + yogunluk);
    yaz(path.join(dizin, 'ic_launcher.png'), Ikon.kaynakOlcekli(boy), { alfasiz: true });
    yaz(path.join(dizin, 'ic_launcher_round.png'), Ikon.kaynakOlcekli(boy), { alfasiz: true });
  }

  // --- adaptive icon on katmani: API 26+ bunu gosterir ---
  // guvenliOran=0.66: Android'in guvenli alan kurali (108dp tuval icinde
  // ~72dp/66dp merkez bolge disina tasan kisim launcher maskesi
  // tarafindan kirpilir). KAYNAK GORSELIN KENDI ZEMINI VAR ve KARE - onu
  // dogrudan tam tuvali kaplayan bir on katman yapmak guvenli alan disina
  // tasirip kirpilmaya yol acardi (bkz. dosya basindaki "UC TUZAK"
  // yorumu). Bu yuzden Ikon.kaynakOnKatman(): kaynagi guvenliOran kadar
  // KUCULTUP tuvalin TAM ORTASINA, kenarda SAYDAM pay birakarak koyar;
  // o saydam pay disinda sistemin @color/ic_launcher_background katmani
  // gorunur (bkz. ZEMIN_HEX - kaynaktan turetilen renk).
  for (const yogunluk of Object.keys(ONKATMAN_BOYLAR)) {
    const boy = ONKATMAN_BOYLAR[yogunluk];
    const dizin = path.join(RES, 'mipmap-' + yogunluk);
    yaz(path.join(dizin, 'ic_launcher_foreground.png'), Ikon.kaynakOnKatman(boy, 0.66));
  }
  yazArkaPlanRengi(path.join(RES, 'values', 'ic_launcher_background.xml'), ZEMIN_HEX);

  // --- bildirim ikonu: beyaz siluet + alfa, ZEMINSIZ ---
  // dolgu=1 (tam genis) + zeminsiz: taslar kucuk boyutta (24px) elden
  // geldigince buyuk ve ayri ayri secilebilsin diye once-kaplamadan.
  for (const yogunluk of Object.keys(BILDIRIM_BOYLAR)) {
    const boy = BILDIRIM_BOYLAR[yogunluk];
    const dizin = path.join(RES, 'drawable-' + yogunluk);
    yaz(path.join(dizin, 'ic_stat_icon.png'), siluet(Ikon.ikon(boy, 1, { zeminsiz: true })));
  }

  // --- acilis gorseli: yone ve yogunluga gore 10 dosya + 1 varsayilan ---
  for (const yogunluk of Object.keys(SPLASH_PORT_BOYLAR)) {
    const [genislik, yukseklik] = SPLASH_PORT_BOYLAR[yogunluk];
    yaz(path.join(RES, 'drawable-port-' + yogunluk, 'splash.png'),
        alfasiz(Ikon.acilis(genislik, yukseklik)), { alfasiz: true });
    // land = port'un eni/boyu yer degistirmis hali - ayni gorsel, farkli
    // cerceve; acilis() zaten her orana ortalayarak uyuyor.
    yaz(path.join(RES, 'drawable-land-' + yogunluk, 'splash.png'),
        alfasiz(Ikon.acilis(yukseklik, genislik)), { alfasiz: true });
  }
  // Nitelik tasimayan varsayilan: Capacitor SplashScreen eklentisinin
  // dokumani bu yolu istiyor, bazi API/eklenti surumlerinde dogrudan
  // buna basvuruluyor. Yone/yogunluk varyantlari VARSA onlar oncelikli
  // secilir, bu sadece onlar eksik kalirsa devreye giren bir guvenlik agi.
  yaz(path.join(RES, 'drawable', 'splash.png'),
      alfasiz(Ikon.acilis(2732, 2732)), { alfasiz: true });

  console.log('bitti.');
}

main();
