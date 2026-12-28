/* FourHit mobil - web varliklarini uygulamanin icine hazirlar
 *
 *   node hazirla.mjs
 *   FOURHIT_SUNUCU=wss://fourhit.ornek.com/ws node hazirla.mjs
 *
 * NE YAPAR: ../client klasorunu www/ altina kopyalar ve uygulamaya ozgu
 * uc degisiklik yapar. KAYNAGA DOKUNMAZ - oyunun kendi dosyalari
 * tarayicida calismaya aynen devam eder.
 *
 *   1. SUNUCU ADRESI yazilir. Tarayicida oyun sunucunun kendisinden
 *      gelir, yani adres sayfanin adresidir. Uygulamada sayfa cihazin
 *      icinden acilir ve location.host "localhost" olur; oraya baglanmak
 *      hicbir yere baglanmamaktir.
 *
 *   2. SERVIS ISCISI cikarilir. Varliklar zaten ipa'nin icinde; ustune
 *      bir de onbellek katmani koymak, guncelleme sonrasi eski dosyalari
 *      servis etme riskinden baska bir sey getirmez.
 *
 *   3. SECIM SAYFALARI atilir (tasarim secimi icin gecici sayfalar).
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const BURASI = path.dirname(fileURLToPath(import.meta.url));
const KAYNAK = path.resolve(BURASI, '..', 'client');
/* Cikti dizini disaridan verilebilir: test, gercek www'yi ezmeden
 * gecici bir dizine uretip sonucu dogrulayabilsin. */
const HEDEF = process.env.FOURHIT_WWW
  ? path.resolve(process.env.FOURHIT_WWW)
  : path.resolve(BURASI, 'www');

/* Uygulamanin baglanacagi sunucu.
 *
 * Varsayilan, bugun yayinda olan adres. Alan adi + TLS hazir olunca
 * FOURHIT_SUNUCU ile wss:// adresi verilmeli; o zaman asagidaki ATS
 * istisnasi da kalkar (bkz. ios-ats.md). */
const SUNUCU = process.env.FOURHIT_SUNUCU || 'ws://72.60.178.166:8090/ws';

/* www icine girmeyecek dosyalar: gecici secim sayfalari ve uretilmis
 * ornek veri. Bunlar oyunun parcasi degil.
 *
 * Eleme client/ kokune gore YOL ile yapilir, dosya ADIYLA degil: ad
 * karsilastirmasi listede yazani belirsiz birakir (ayni adli baska bir
 * dosyayi da sessizce atabilir) ve okuyana yanlis fikir verir. */
const ATILACAK = new Set([
  'turnuva-tasarim.html',
  'arena-tasarim.html',
  'arena-tasarim-2.html',
  'arena-tasarim-3.html',
  'ornek-tablo.js',
  // Vitrin bir GELISTIRICI sayfasidir (kupalar, madalyalar, tablo ve tepki
  // kiti yan yana). Oyunun parcasi degil; magaza paketinde yeri yok -
  // inceleme sirasinda karsilarina cikmasinin da anlami yok.
  'vitrin.html',
  'js/vitrin.js',
  'sw.js',
  /* Kurtarma kanalinin kaynagi (sunucu.json) UZAKTAN okunur. Pakete
   * gomulu bir kopyasi, tam da adres degistiginde - yani dosyanin isine
   * yarayacagi tek anda - YANLIS bilgi verirdi.
   *
   * Dosya BUGUN depo kokunde duruyor, yani client/ altinda eslesmiyor:
   * bu girdi SAVUNMA amaclidir. Birisi dosyayi bir gun client/ altina
   * tasirsa (orn. yerel sunucudan da servis edilsin diye) sessizce
   * pakete girmesin. Elemenin calistigi test/mobil.test.js icinde
   * gecici bir agac uzerinde GERCEKTEN olculuyor. */
  'sunucu.json'
]);

function temizle(dizin) {
  if (fs.existsSync(dizin)) fs.rmSync(dizin, { recursive: true, force: true });
  fs.mkdirSync(dizin, { recursive: true });
}

/* onek: client/ kokune gore su anki dizinin yolu ('' = kok). Eleme bu
 * yolla yapilir (bkz. ATILACAK). */
function kopyala(kaynak, hedef, onek) {
  for (const ad of fs.readdirSync(kaynak)) {
    const goreli = onek ? onek + '/' + ad : ad;
    if (ATILACAK.has(goreli)) continue;
    const k = path.join(kaynak, ad), h = path.join(hedef, ad);
    const st = fs.statSync(k);
    if (st.isDirectory()) {
      fs.mkdirSync(h, { recursive: true });
      kopyala(k, h, goreli);
    } else {
      fs.copyFileSync(k, h);
    }
  }
}

/* ------------------------------------------------------------------ AdMob
 *
 * Reklam BIRIMI kimlikleri (ca-app-pub-.../...) uygulamanin JS tarafina
 * yazilir; UYGULAMA kimligi (ca-app-pub-...~...) ise yerli projeye girer
 * ve onu admob-uygula.mjs yazar. Ikisi FARKLI kimliklerdir; biri digerinin
 * yerine konursa reklam SESSIZCE hic gelmez - en sik yapilan hata budur,
 * bu yuzden bicim burada dogrulanir.
 *
 * Kimlik verilmezse hicbir sey yazilmaz: client/js/ads-admob.js o zaman
 * kendini devre disi birakir ve oyun yer tutucu reklamla calisir. Yani
 * "AdMob hesabi henuz yok" ozel bir durum degil, VARSAYILAN durumdur. */
const BIRIM_BICIMI = /^ca-app-pub-\d{16}\/\d{10}$/;

function admobAyari() {
  const oku = (ad) => (process.env[ad] || '').trim();
  const sinama = oku('FOURHIT_ADMOB_SINAMA') === '1';
  const kisisellestirilmis = oku('FOURHIT_ADMOB_KISISELLESTIRILMIS') === '1';

  const ayar = {};
  for (const [platform, degisken] of [['android', 'FOURHIT_ADMOB_ANDROID_GECIS'],
                                      ['ios',     'FOURHIT_ADMOB_IOS_GECIS']]) {
    const gecis = oku(degisken);
    if (!gecis) continue;
    if (!BIRIM_BICIMI.test(gecis)) {
      console.error('!!! ' + degisken + ' bir REKLAM BIRIMI kimligi degil: ' + gecis);
      console.error('    Beklenen bicim: ca-app-pub-0000000000000000/0000000000 (egik cizgi)');
      console.error('    Tilde (~) iceren kimlik UYGULAMA kimligidir; o admob-uygula.mjs icin.');
      process.exit(1);
    }
    ayar[platform] = { gecis, sinama, kisisellestirilmis };
  }
  return Object.keys(ayar).length ? ayar : null;
}

function sunucuDosyasi() {
  let s = '/* URETILMISTIR - mobil/hazirla.mjs yazar, elle duzenleme.\n' +
          ' * Uygulama icinde sayfa cihazdan acilir, bu yuzden sunucunun\n' +
          ' * adresi burada acikca verilir (bkz. client/js/net.js). */\n' +
          'window.FOURHIT_SUNUCU = ' + JSON.stringify(SUNUCU) + ';\n';

  const admob = admobAyari();
  if (admob) {
    s += '\n/* AdMob reklam birimi kimlikleri (bkz. client/js/ads-admob.js). */\n' +
         'window.FOURHIT_ADMOB = ' + JSON.stringify(admob, null, 2) + ';\n';
  }
  return s;
}

function indexDuzenle(dosya) {
  let s = fs.readFileSync(dosya, 'utf8');

  // 1. servis iscisi kaydini cikar (acilis yorumuyla birlikte)
  s = s.replace(/\n<!-- Servis iscisi[\s\S]*?<\/script>\n/, '\n');
  s = s.replace(/<script>\s*\(function \(\) \{\s*if \(!\('serviceWorker'[\s\S]*?<\/script>/, '');

  // 2. manifest uygulama icinde gereksiz
  s = s.replace(/\n\s*<link rel="manifest"[^>]*>/, '');

  // 3. sunucu adresi + yerli kopru, oyun kodundan ONCE yuklenmeli
  if (!s.includes('js/sunucu.js')) {
    s = s.replace('<script src="js/config.js"></script>',
      '<script src="js/sunucu.js"></script>\n<script src="js/config.js"></script>');
  }
  if (!s.includes('js/native.js')) {
    s = s.replace('<script src="js/ui.js"></script>',
      '<script src="js/native.js"></script>\n<script src="js/ui.js"></script>');
  }
  fs.writeFileSync(dosya, s);
}

function main() {
  console.log('FourHit mobil varliklari hazirlaniyor');
  console.log('  kaynak : ' + KAYNAK);
  console.log('  hedef  : ' + HEDEF);
  console.log('  sunucu : ' + SUNUCU);
  const admobOzet = admobAyari();
  console.log('  admob  : ' + (admobOzet ? Object.keys(admobOzet).join(', ') : 'YOK (yer tutucu reklam)'));

  if (!fs.existsSync(KAYNAK)) {
    console.error('!!! client/ bulunamadi: ' + KAYNAK);
    process.exit(1);
  }

  temizle(HEDEF);
  kopyala(KAYNAK, HEDEF, '');
  fs.writeFileSync(path.join(HEDEF, 'js', 'sunucu.js'), sunucuDosyasi());
  indexDuzenle(path.join(HEDEF, 'index.html'));

  // dogrulama: kritik dosyalar yerinde mi
  const sart = ['index.html', 'js/main.js', 'js/sunucu.js', 'js/native.js',
                'css/style.css', 'assets/ikon-512.png'];
  const eksik = sart.filter(f => !fs.existsSync(path.join(HEDEF, f)));
  if (eksik.length) {
    console.error('!!! eksik dosyalar: ' + eksik.join(', '));
    process.exit(1);
  }
  const html = fs.readFileSync(path.join(HEDEF, 'index.html'), 'utf8');
  if (html.includes('serviceWorker')) {
    console.error('!!! servis iscisi kaydi cikarilamadi');
    process.exit(1);
  }

  let adet = 0;
  (function say(d) {
    for (const a of fs.readdirSync(d)) {
      const p = path.join(d, a);
      fs.statSync(p).isDirectory() ? say(p) : adet++;
    }
  })(HEDEF);

  console.log('  bitti  : ' + adet + ' dosya');
}

main();
