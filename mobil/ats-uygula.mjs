/* FourHit mobil - App Transport Security istisnasi (GECICI)
 *
 *   node ats-uygula.mjs
 *
 * SORUN: iOS, uygulamalarin duz HTTP ve duz WebSocket (ws://) baglantisini
 * varsayilan olarak engeller. Oyun sunucusu su an TLS'siz bir IP adresinde
 * (http://72.60.178.166:8090), bu yuzden uygulama online maca hic
 * baglanamaz - sessizce baglanti kurulamaz ve oyuncu sebebini anlamaz.
 *
 * COZUM SIRASI:
 *   1. BUGUN  -> yalnizca O ADRESE ozel, dar bir istisna (bu dosya)
 *   2. YARIN  -> alan adi + TLS (fourhit.ornek.com). O zaman FOURHIT_SUNUCU
 *                wss:// olur, bu betik hicbir sey yapmaz ve istisna kalkar.
 *
 * Istisna neden "dar": NSAllowsArbitraryLoads TUM baglantilari acar ve
 * Apple inceleme sirasinda gerekce ister. Burada yalnizca tek bir ana
 * makine listelenir, geri kalan her sey TLS zorunlu kalir.
 *
 * Betik FOURHIT_SUNUCU'ya bakar: adres wss:// ya da https:// ise
 * hicbir sey yapmaz. Yani alan adi gelince kimsenin bir sey silmesi
 * gerekmez, istisna kendiliginden devre disi kalir.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const BURASI = path.dirname(fileURLToPath(import.meta.url));
const PLIST = path.resolve(BURASI, 'ios', 'App', 'App', 'Info.plist');
const SUNUCU = process.env.FOURHIT_SUNUCU || 'ws://72.60.178.166:8090/ws';

function anaMakine(adres) {
  const m = String(adres).match(/^[a-z]+:\/\/([^/:]+)/i);
  return m ? m[1] : null;
}

function main() {
  if (/^(wss|https):\/\//i.test(SUNUCU)) {
    console.log('ATS istisnasi GEREKMIYOR: sunucu zaten guvenli (' + SUNUCU + ')');
    return;
  }
  const makine = anaMakine(SUNUCU);
  if (!makine) {
    console.error('!!! sunucu adresi cozulemedi: ' + SUNUCU);
    process.exit(1);
  }
  if (!fs.existsSync(PLIST)) {
    console.error('!!! Info.plist bulunamadi: ' + PLIST);
    process.exit(1);
  }

  let s = fs.readFileSync(PLIST, 'utf8');
  if (s.includes('NSAppTransportSecurity')) {
    console.log('ATS bolumu zaten var, dokunulmadi.');
    return;
  }

  /* Yalnizca bu ana makine icin TLS zorunlulugu kalkar; diger tum
   * baglantilar guvenli kalmak zorundadir. */
  const blok =
    '\t<key>NSAppTransportSecurity</key>\n' +
    '\t<dict>\n' +
    '\t\t<key>NSExceptionDomains</key>\n' +
    '\t\t<dict>\n' +
    '\t\t\t<key>' + makine + '</key>\n' +
    '\t\t\t<dict>\n' +
    '\t\t\t\t<key>NSExceptionAllowsInsecureHTTPLoads</key>\n' +
    '\t\t\t\t<true/>\n' +
    '\t\t\t\t<key>NSIncludesSubdomains</key>\n' +
    '\t\t\t\t<false/>\n' +
    '\t\t\t</dict>\n' +
    '\t\t</dict>\n' +
    '\t</dict>\n';

  const son = s.lastIndexOf('</dict>');
  if (son < 0) {
    console.error('!!! Info.plist beklenen bicimde degil');
    process.exit(1);
  }
  s = s.slice(0, son) + blok + s.slice(son);
  fs.writeFileSync(PLIST, s);

  console.log('ATS istisnasi eklendi: ' + makine);
  console.log('  GECICI - alan adi + TLS hazir olunca FOURHIT_SUNUCU wss://');
  console.log('  yapilsin, bu istisna kendiliginden devre disi kalir.');
}

main();
