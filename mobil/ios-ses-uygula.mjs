/* FourHit mobil - iOS ses oturumu "playback" yapilir (KALICI)
 *
 *   node ios-ses-uygula.mjs
 *
 * SORUN: iOS'ta WKWebView (ve dolayisiyla Capacitor) sesi varsayilan olarak
 * "ambient" ses oturumu kategorisinde calar. Bu kategoride telefonun YAN
 * SESSIZ DUGMESI aciksa ses TAMAMEN susar - oyuncu hicbir sey duymaz ve
 * sebebini anlamaz (kod tarafinda hata YOK: config.js'de muted: false,
 * audio.js WebAudio uretiyor, main.js'de Sfx.unlock() dokunus olayina
 * baglanmis - hepsi dogru calisiyor, sorun NATIVE ses oturumu kategorisi).
 *
 * COZUM: uygulama acilisinda AVAudioSession kategorisi .playback yapilir.
 *
 * NEDEN ".playback" (bilincli URUN KARARI): .playback kategorisinin tam
 * anlami "sessiz dugmesi acik olsa bile ses cikar". FourHit bir oyun -
 * oyuncunun aksiyonlarina ses geri bildirimi (vurus, sayac, kazanma sesi)
 * oyunun bir parcasi, telefon cagrisi ya da bildirim sesi degil. Bu yuzden
 * sessiz dugmesine saygi duyan ".ambient" yerine ".playback" secildi.
 * Ileride biri "neden playback, neden ambient degil" diye sorarsa cevap
 * budur - varsayilani degistirmek kasitli, kazara degil.
 *
 * NEDEN URETILMIS DOSYAYA YAZIYOR: ios/ agaci depoda TUTULMAZ, her kosuda
 * `cap add ios` ile yeniden uretilir (ayni gerekce ats-uygula.mjs ve
 * ios-uyumluluk-uygula.mjs'de de var). Elle duzenleme degil, BETIKLE ve
 * idempotent sekilde yapilir.
 *
 * NEDEN ios-uyumluluk-uygula.mjs'YE EKLENMEDI: o betik Info.plist ve
 * project.pbxproj'a dokunuyor, bu betik ise FARKLI bir dosyaya
 * (AppDelegate.swift) FARKLI bir amacla (calisma zamani davranisi, magaza
 * beyani degil) dokunuyor. Ayri dosya, ayri sorumluluk - biri bozulursa
 * digeri calismaya devam eder.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const BURASI = path.dirname(fileURLToPath(import.meta.url));
/* FOURHIT_IOS: ios/ KOKUNU (App/ klasorunun ustu) gosterir. Normal
 * kullanimda VERILMEZ ve varsayilan yol kullanilir; degisken SADECE
 * testler icin var - ios-uyumluluk-uygula.mjs'deki FOURHIT_IOS ile ayni
 * fikir, boylece gercek ios/ agacina dokunmadan sahte bir agacta betik
 * kosturulup sonuc dogrulanabilir. */
const IOS_KOK = process.env.FOURHIT_IOS
  ? path.resolve(process.env.FOURHIT_IOS)
  : path.resolve(BURASI, 'ios');
const APPDELEGATE = path.join(IOS_KOK, 'App', 'App', 'AppDelegate.swift');

/* Eklenen blogun basindaki IMZA satiri - idempotentlik kontrolu ve
 * "bu blok FourHit tarafindan eklendi" isareti olarak kullanilir. */
const IMZA = '// FourHit: ses oturumu playback - sessiz dugmesi acik olsa bile ses cikar (urun karari)';

/* didFinishLaunchingWithOptions govdesine eklenecek blok. .ambient yerine
 * .playback: Capacitor sablonunda bu fonksiyon HER ZAMAN var (uygulamanin
 * giris noktasi), bu yuzden govdeye ekleme yapmak en guvenilir yer -
 * sablon ileride degisirse bile bu fonksiyon imzasi degismez varsayimi
 * ats-uygula.mjs / ios-uyumluluk-uygula.mjs'deki "sablonun degismeyen
 * parcasina baglan" deseniyle ayni. */
function sesBlogu() {
  return (
    '        ' + IMZA + '\n' +
    '        do {\n' +
    '            try AVAudioSession.sharedInstance().setCategory(.playback, mode: .default, options: [])\n' +
    '            try AVAudioSession.sharedInstance().setActive(true)\n' +
    '        } catch {\n' +
    '            print("FourHit: ses oturumu ayarlanamadi: \\(error)")\n' +
    '        }\n'
  );
}

/* didFinishLaunchingWithOptions fonksiyonunun ACILIS SUSLU PARANTEZINI
 * bulur. Imza Capacitor sablonlarinda tek satirda durur ama saglam olmak
 * icin coklu satira da izin verir (DOTALL): imza ile acilis parantezi
 * arasinda satir sonu olabilir. */
function fonksiyonAcilisIndeksi(metin) {
  const kalip = /func\s+application\s*\(\s*_\s+application\s*:\s*UIApplication\s*,\s*didFinishLaunchingWithOptions[^)]*\)\s*->\s*Bool\s*\{/;
  const m = metin.match(kalip);
  if (!m) return -1;
  return m.index + m[0].length;
}

function importEkle(metin) {
  if (/^\s*import\s+AVFoundation\s*$/m.test(metin)) {
    return metin; // zaten var, dokunulmadi
  }
  /* Son "import X" satirinin hemen ardina eklenir - import bloğunun
   * ortasina gelisigüzel satir eklemek yerine mevcut düzeni korur. */
  const importKalip = /^import .+$/gm;
  let sonEslesme = null;
  let e;
  while ((e = importKalip.exec(metin)) !== null) {
    sonEslesme = e;
  }
  if (!sonEslesme) {
    // import satiri hic yoksa dosyanin basina eklenir
    return 'import AVFoundation\n' + metin;
  }
  const eklemeNoktasi = sonEslesme.index + sonEslesme[0].length;
  return metin.slice(0, eklemeNoktasi) + '\nimport AVFoundation' + metin.slice(eklemeNoktasi);
}

function main() {
  if (!fs.existsSync(IOS_KOK)) {
    console.error('!!! ios/ bulunamadi. Once "npx cap add ios" calismali.');
    process.exit(1);
  }
  if (!fs.existsSync(APPDELEGATE)) {
    console.error('!!! AppDelegate.swift bulunamadi: ' + APPDELEGATE);
    console.error('    Once "npx cap add ios" calismali.');
    process.exit(1);
  }

  let s = fs.readFileSync(APPDELEGATE, 'utf8');

  if (s.includes(IMZA)) {
    console.log('Ses oturumu blogu zaten var, dokunulmadi.');
    return;
  }

  const acilisIndeksi = fonksiyonAcilisIndeksi(s);
  if (acilisIndeksi < 0) {
    /* SESSIZCE GECMEK yerine duruyoruz: fonksiyon bulunamadiginsa sablon
     * degismis demektir ve "uygulandi" diye basari basmak, ses sorununun
     * COZULMEDEN cozulmus sanilmasina yol acar. */
    console.error('!!! didFinishLaunchingWithOptions bulunamadi: ' + APPDELEGATE);
    console.error('    Capacitor sablonu degismis olabilir, elle bakilmali.');
    process.exit(1);
  }

  s = importEkle(s);
  // import eklemesi basa/ic kisimlara satir ekleyebilecegi icin fonksiyon
  // acilis indeksini import sonrasi metin uzerinde YENIDEN hesapla.
  const acilisIndeksiGuncel = fonksiyonAcilisIndeksi(s);
  if (acilisIndeksiGuncel < 0) {
    console.error('!!! didFinishLaunchingWithOptions bulunamadi (import eklendikten sonra): ' + APPDELEGATE);
    process.exit(1);
  }

  s = s.slice(0, acilisIndeksiGuncel) + '\n' + sesBlogu() + s.slice(acilisIndeksiGuncel);
  fs.writeFileSync(APPDELEGATE, s);

  console.log('Ses oturumu kategorisi .playback yapildi (sessiz modda da ses cikar).');
}

main();
