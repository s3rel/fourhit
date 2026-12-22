/* FourHit - Android gorsel uretimi
 *
 *   node --test test/mobil-android.test.js
 *
 * mobil/android-ikon-uret.mjs, tools/ikon.js'teki tek kaynaktan Android'in
 * istedigi DORT FARKLI gorsel turunu uretir:
 *
 *   1. eski (legacy) launcher ikonu (mipmap-X/ic_launcher[_round].png):
 *      API<26 icin okunur, opak olmali.
 *   2. adaptive icon on katmani (mipmap-X/ic_launcher_foreground.png) +
 *      arka plan rengi (values/ic_launcher_background.xml): API 26+
 *      (bugun cihazlarin ezici cogunlugu) bunu gosterir, eski PNG'yi YOK
 *      SAYAR. Bu dosya ilk surumde EKSIKTI - kalite incelemesi gercek
 *      Capacitor sablonunu acip bunu yakaladi (bkz. asagidaki "DUZELTME"
 *      testleri).
 *   3. bildirim ikonu (drawable-X/ic_stat_icon.png): BEYAZ SILUET + ALFA
 *      olmali, Android rengi kendi uyguluyor. Zemin dahil siluete
 *      cevrilirse (ilk surumdeki hata) 24px'te duz bir bloga donusuyor -
 *      asagidaki testler bunu PIKSEL duzeyinde yakalar.
 *   4. acilis gorseli: yone+yogunluga gore secilen drawable-port-X/
 *      splash.png ve drawable-land-X/splash.png (10 dosya) + nitelik
 *      tasimayan varsayilan drawable/splash.png.
 *
 * Gercek android/ agacina dokunmadan calisir: FOURHIT_ANDROID_RES ile
 * gecici bir res/ klasoru verilir (bkz. hazirla.mjs/FOURHIT_WWW ayni fikir).
 * O gecici agac, GERCEK `npx cap add android` ciktisindan olculmus
 * dosyalarla (adaptive-icon XML'leri, varsayilan beyaz arka plan rengi,
 * yer tutucu PNG'ler) ONCEDEN doldurulur - uretec bunlarin UZERINE yazmak
 * zorunda, yoksa testler kirilir.
 */
'use strict';

const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const zlib = require('zlib');
const { execFileSync } = require('child_process');

const KOK = path.resolve(__dirname, '..');
const BETIK = path.join(KOK, 'mobil', 'android-ikon-uret.mjs');

const YOGUNLUKLAR = ['mdpi', 'hdpi', 'xhdpi', 'xxhdpi', 'xxxhdpi'];
const PNG_IMZA = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

const LAUNCHER_BOYLAR = { mdpi: 48, hdpi: 72, xhdpi: 96, xxhdpi: 144, xxxhdpi: 192 };
const ONKATMAN_BOYLAR = { mdpi: 108, hdpi: 162, xhdpi: 216, xxhdpi: 324, xxxhdpi: 432 };
const BILDIRIM_BOYLAR = { mdpi: 24, hdpi: 36, xhdpi: 48, xxhdpi: 72, xxxhdpi: 96 };
/* Bu degerler `npx cap add android` ile uretilen GERCEK sablondaki
 * dosyalardan OLCULDU (bkz. gorev-1-rapor.md "DUZELTME" bolumu) -
 * uydurulmadi. */
const SPLASH_PORT_BOYLAR = {
  mdpi: [320, 480], hdpi: [480, 800], xhdpi: [720, 1280],
  xxhdpi: [960, 1600], xxxhdpi: [1280, 1920]
};

/* Gercek sablonda mipmap-anydpi-v26/ic_launcher.xml ve
 * ic_launcher_round.xml BIREBIR bu icerige sahip (cap add android ile
 * dogrulandi). Uretec bunlara DOKUNMAMALI: tek yapmasi gereken
 * referans verdikleri iki kaynagi (ic_launcher_foreground,
 * ic_launcher_background) dogru doldurmak. */
const ADAPTIVE_ICON_XML =
  '<?xml version="1.0" encoding="utf-8"?>\n' +
  '<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">\n' +
  '    <background android:drawable="@color/ic_launcher_background"/>\n' +
  '    <foreground android:drawable="@mipmap/ic_launcher_foreground"/>\n' +
  '</adaptive-icon>\n';

/* Gercek sablonun VARSAYILANI (cap add android ile dogrulandi): beyaz.
 * Uretec bunu FourHit zeminiyle degistirmezse adaptive icon'un arkasinda
 * beyaz bir alan kalir. */
const VARSAYILAN_ARKAPLAN_XML =
  '<?xml version="1.0" encoding="utf-8"?>\n' +
  '<resources>\n' +
  '    <color name="ic_launcher_background">#FFFFFF</color>\n' +
  '</resources>\n';

const YER_TUTUCU = Buffer.from('YER-TUTUCU-SABLON-DOSYASI');

/* Gercek `npx cap add android` ciktisinin KUCUK bir benzerini kurar:
 * adaptive-icon XML'leri, varsayilan (beyaz) arka plan rengi ve her
 * yogunluk/yon icin yer tutucu dosyalar. Uretec calistiktan sonra
 * BUNLARIN USTUNE yazmis olmali - aksi halde gercek cihazda da ayni
 * eksiklik (bulgu 1) tekrarlanir. */
function sahteSablonKur(res) {
  fs.mkdirSync(path.join(res, 'mipmap-anydpi-v26'), { recursive: true });
  fs.writeFileSync(path.join(res, 'mipmap-anydpi-v26', 'ic_launcher.xml'), ADAPTIVE_ICON_XML);
  fs.writeFileSync(path.join(res, 'mipmap-anydpi-v26', 'ic_launcher_round.xml'), ADAPTIVE_ICON_XML);

  fs.mkdirSync(path.join(res, 'values'), { recursive: true });
  fs.writeFileSync(path.join(res, 'values', 'ic_launcher_background.xml'), VARSAYILAN_ARKAPLAN_XML);

  for (const y of YOGUNLUKLAR) {
    fs.mkdirSync(path.join(res, 'mipmap-' + y), { recursive: true });
    fs.writeFileSync(path.join(res, 'mipmap-' + y, 'ic_launcher.png'), YER_TUTUCU);
    fs.writeFileSync(path.join(res, 'mipmap-' + y, 'ic_launcher_round.png'), YER_TUTUCU);
    fs.writeFileSync(path.join(res, 'mipmap-' + y, 'ic_launcher_foreground.png'), YER_TUTUCU);

    fs.mkdirSync(path.join(res, 'drawable-' + y), { recursive: true });
    fs.writeFileSync(path.join(res, 'drawable-' + y, 'ic_stat_icon.png'), YER_TUTUCU);

    fs.mkdirSync(path.join(res, 'drawable-port-' + y), { recursive: true });
    fs.writeFileSync(path.join(res, 'drawable-port-' + y, 'splash.png'), YER_TUTUCU);
    fs.mkdirSync(path.join(res, 'drawable-land-' + y), { recursive: true });
    fs.writeFileSync(path.join(res, 'drawable-land-' + y, 'splash.png'), YER_TUTUCU);
  }

  fs.mkdirSync(path.join(res, 'drawable'), { recursive: true });
  fs.writeFileSync(path.join(res, 'drawable', 'splash.png'), YER_TUTUCU);
}

/* Sahte bir android/app/src/main/res agaci uretip (gercek sablona
 * benzer halde) ureteci onun uzerinde calistirir. Gercek dosya sistemine
 * (projenin kendi android/ klasorune) HIC dokunmaz. */
function uret() {
  const dizin = fs.mkdtempSync(path.join(os.tmpdir(), 'fourhit-res-'));
  const res = path.join(dizin, 'android', 'app', 'src', 'main', 'res');
  fs.mkdirSync(res, { recursive: true });
  sahteSablonKur(res);
  execFileSync(process.execPath, [BETIK], {
    cwd: path.join(KOK, 'mobil'),
    env: Object.assign({}, process.env, { FOURHIT_ANDROID_RES: res }),
    stdio: 'pipe'
  });
  return { kok: dizin, res };
}

/* Uretec TEK KEZ kosturulur ve butun testler ayni cikti uzerinde
 * dogrulama yapar. Her testte yeniden kosmak ~2.7 sn x test sayisi
 * demekti ve varsayilan `npm test`e yaklasik yarim dakika ekliyordu.
 * Paylasim guvenli: asagidaki testlerin hicbiri uretilen agaci
 * DEGISTIRMIYOR, yalnizca okuyor - yani birbirlerinin ciktisini
 * bozamazlar. Yeni bir test dosyaya yazacaksa kendi agacini kurmali. */
let FIKSTUR = null;
test.before(() => { FIKSTUR = uret(); });
test.after(() => {
  if (FIKSTUR) fs.rmSync(FIKSTUR.kok, { recursive: true, force: true });
});

/* tools/ikon.js'nin png() fonksiyonu her satiri FILTRESIZ (filtre tipi 0)
 * yazar, yani inflate sonrasi her satirin ilk baytini atip kalanini
 * dogrudan piksel verisi olarak okumak yeterli - ayri bir "unfilter"
 * adimi gerekmez. Bu test o varsayimi da dogrular: filtre bayti 0
 * degilse asagidaki assert'ler patlar.
 */
function pngCoz(buf) {
  assert.ok(buf.subarray(0, 8).equals(PNG_IMZA), 'PNG imzasi gecersiz');

  let konum = 8;
  let ihdr = null;
  const idatParcalari = [];
  while (konum < buf.length) {
    const uzunluk = buf.readUInt32BE(konum);
    const tur = buf.toString('ascii', konum + 4, konum + 8);
    const veri = buf.subarray(konum + 8, konum + 8 + uzunluk);
    if (tur === 'IHDR') {
      ihdr = {
        genislik: veri.readUInt32BE(0),
        yukseklik: veri.readUInt32BE(4),
        bitDerinligi: veri[8],
        renkTuru: veri[9]
      };
    } else if (tur === 'IDAT') {
      idatParcalari.push(veri);
    }
    konum += 12 + uzunluk; // uzunluk + tur(4) + veri + crc(4)
    if (tur === 'IEND') break;
  }
  assert.ok(ihdr, 'IHDR parcasi bulunamadi');

  const kanal = ihdr.renkTuru === 2 ? 3 : (ihdr.renkTuru === 6 ? 4 : null);
  assert.ok(kanal, 'beklenmeyen renk turu: ' + ihdr.renkTuru);

  const ham = zlib.inflateSync(Buffer.concat(idatParcalari));
  const satirUzunluk = ihdr.genislik * kanal;
  const satirlar = [];
  for (let y = 0; y < ihdr.yukseklik; y++) {
    const bas = y * (satirUzunluk + 1);
    assert.equal(ham[bas], 0, 'filtre tipi 0 bekleniyordu (satir ' + y + ')');
    satirlar.push(ham.subarray(bas + 1, bas + 1 + satirUzunluk));
  }
  return { ihdr, kanal, satirlar };
}

/* alfa > esik olan pikselleri 4-komsulukla gruplayip kac AYRI bolge
 * (bagli bilesen) oldugunu sayar. Duz bir blok -> 1 bolge. Kosegen
 * dizilmis ayri taslar -> birden fazla bolge. "Alfa kanali var mi"
 * sorusunun otesine gecip GERCEKTEN sekil var mi diye bakar - bulgu 2
 * tam da bunu kacirmisti. */
function bolgeSayisi(ihdr, kanal, satirlar, esik) {
  const w = ihdr.genislik, h = ihdr.yukseklik;
  const alfa = (x, y) => {
    const i = x * kanal;
    return kanal === 4 ? satirlar[y][i + 3] : 255;
  };
  const ziyaret = Array.from({ length: h }, () => new Array(w).fill(false));
  let sayac = 0;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (ziyaret[y][x] || alfa(x, y) <= esik) continue;
      sayac++;
      const yigin = [[x, y]];
      ziyaret[y][x] = true;
      while (yigin.length) {
        const [cx, cy] = yigin.pop();
        for (const [nx, ny] of [[cx + 1, cy], [cx - 1, cy], [cx, cy + 1], [cx, cy - 1]]) {
          if (nx >= 0 && nx < w && ny >= 0 && ny < h && !ziyaret[ny][nx] && alfa(nx, ny) > esik) {
            ziyaret[ny][nx] = true;
            yigin.push([nx, ny]);
          }
        }
      }
    }
  }
  return sayac;
}

function dosyaListesi(res) {
  const liste = [];
  for (const y of YOGUNLUKLAR) {
    liste.push(path.join(res, 'mipmap-' + y, 'ic_launcher.png'));
    liste.push(path.join(res, 'mipmap-' + y, 'ic_launcher_round.png'));
    liste.push(path.join(res, 'mipmap-' + y, 'ic_launcher_foreground.png'));
    liste.push(path.join(res, 'drawable-' + y, 'ic_stat_icon.png'));
    liste.push(path.join(res, 'drawable-port-' + y, 'splash.png'));
    liste.push(path.join(res, 'drawable-land-' + y, 'splash.png'));
  }
  liste.push(path.join(res, 'drawable', 'splash.png'));
  liste.push(path.join(res, 'values', 'ic_launcher_background.xml'));
  return liste;
}

/* Kendi gecici agacini kuran tek test (digerleri paylasilan fiksturu
 * okur). Temizlik t.after ile yapilir: assert'ten sonra duz bir rmSync
 * cagirmak, ilk patlayan assert'te atlanir ve dizin diskte kalirdi. */
test('res yoksa acik hata ile cikar (cap add android calismali uyarisi)', (t) => {
  const dizin = fs.mkdtempSync(path.join(os.tmpdir(), 'fourhit-res-bos-'));
  t.after(() => fs.rmSync(dizin, { recursive: true, force: true }));
  const yokRes = path.join(dizin, 'android', 'app', 'src', 'main', 'res');
  // execFileSync hatanin mesajina stderr'i de ekler, yani burada
  // betigin GERCEKTEN dogru yonlendirmeyi bastigi dogrulanir.
  assert.throws(() => {
    execFileSync(process.execPath, [BETIK], {
      cwd: path.join(KOK, 'mobil'),
      env: Object.assign({}, process.env, { FOURHIT_ANDROID_RES: yokRes }),
      stdio: 'pipe'
    });
  }, /cap add android/);
});

test('beklenen butun gorsel dosyalari olusur', () => {
  const res = FIKSTUR.res;
  for (const dosya of dosyaListesi(res)) {
    assert.ok(fs.existsSync(dosya), 'eksik: ' + path.relative(res, dosya));
  }
});

test('uretilen PNGler bos degil ve gecerli PNG imzasi tasir (yer tutucu degil)', () => {
  const res = FIKSTUR.res;
  for (const dosya of dosyaListesi(res)) {
    if (dosya.endsWith('.xml')) continue;
    const buf = fs.readFileSync(dosya);
    assert.ok(buf.length > 0, path.relative(res, dosya) + ' bos olmamali');
    assert.ok(!buf.equals(YER_TUTUCU),
      path.relative(res, dosya) + ' hala yer tutucu icerikte - uretec uzerine yazmamis');
    assert.ok(buf.subarray(0, 8).equals(PNG_IMZA),
      path.relative(res, dosya) + ' gecerli PNG imzasi tasimiyor');
  }
});

test('eski (legacy) launcher ikonlari dogru boyutta ve opak (saydam kose yok)', () => {
  const res = FIKSTUR.res;
  for (const y of YOGUNLUKLAR) {
    for (const ad of ['ic_launcher.png', 'ic_launcher_round.png']) {
      const dosya = path.join(res, 'mipmap-' + y, ad);
      const { ihdr, satirlar } = pngCoz(fs.readFileSync(dosya));
      assert.equal(ihdr.genislik, LAUNCHER_BOYLAR[y], ad + ' (' + y + ') genislik yanlis');
      assert.equal(ihdr.yukseklik, LAUNCHER_BOYLAR[y], ad + ' (' + y + ') yukseklik yanlis');
      // renk turu 2 = RGB, ALFA KANALI YOK -> fiziksel olarak opak:
      // dosyada saydamlik tasiyacak bir kanal bile bulunmuyor.
      assert.equal(ihdr.renkTuru, 2, ad + ' (' + y + ') opak (renk turu 2) olmali');
      let herBirSifirDegil = satirlar.some(s => s.some(b => b !== 0));
      assert.ok(herBirSifirDegil, ad + ' (' + y + ') tamamen bos (siyah) olmamali');
    }
  }
});

/* DUZELTME (bulgu 1): adaptive icon on katmani. API 26+ cihazlarda
 * (bugun ezici cogunluk) GOSTERILEN budur - eski ic_launcher.png degil.
 * Dogru boyutta, alfali (saydam zeminli) ve GUVENLI ALANA (merkez ~%66)
 * sigdirilmis olmali: kose saydam, merkez dolu. */
test('adaptive icon on katmani (ic_launcher_foreground) dogru boyutta, alfali ve guvenli alanda', () => {
  const res = FIKSTUR.res;
  for (const y of YOGUNLUKLAR) {
    const dosya = path.join(res, 'mipmap-' + y, 'ic_launcher_foreground.png');
    const { ihdr, kanal, satirlar } = pngCoz(fs.readFileSync(dosya));
    assert.equal(ihdr.genislik, ONKATMAN_BOYLAR[y], 'ic_launcher_foreground (' + y + ') genislik yanlis');
    assert.equal(ihdr.yukseklik, ONKATMAN_BOYLAR[y], 'ic_launcher_foreground (' + y + ') yukseklik yanlis');
    assert.equal(ihdr.renkTuru, 6, 'ic_launcher_foreground (' + y + ') alfali (renk turu 6) olmali');
    assert.equal(kanal, 4);

    const alfa = (x, yy) => satirlar[yy][x * kanal + 3];
    // kose: guvenli alanin disinda, launcher maskesi kirpacagi icin
    // SAYDAM olmali - degilse adaptive icon kare bir blok gibi gorunur.
    assert.equal(alfa(0, 0), 0, 'ic_launcher_foreground (' + y + ') sol-ust kose saydam olmali');
    assert.equal(alfa(ihdr.genislik - 1, 0), 0, 'ic_launcher_foreground (' + y + ') sag-ust kose saydam olmali');
    // merkez: guvenli alanin icinde, ikon burada DOLU olmali.
    const merkez = Math.floor(ihdr.genislik / 2);
    assert.equal(alfa(merkez, merkez), 255, 'ic_launcher_foreground (' + y + ') merkez dolu (opak) olmali');
  }
});

/* DUZELTME (bulgu 1): adaptive icon arka plan rengi. Gercek sablonun
 * varsayilani BEYAZ - uretec bunu FourHit zeminine cevirmezse adaptive
 * icon'un arkasinda yabanci bir beyaz alan kalir. */
test('adaptive icon arka plan rengi FourHit zeminine guncellenir (varsayilan beyaz kalmaz)', () => {
  const res = FIKSTUR.res;
  const icerik = fs.readFileSync(path.join(res, 'values', 'ic_launcher_background.xml'), 'utf8');
  assert.notEqual(icerik, VARSAYILAN_ARKAPLAN_XML, 'varsayilan beyaz renk degistirilmeden kalmis');
  assert.ok(!/#FFFFFF/i.test(icerik), 'hala beyaz (#FFFFFF) iceriyor');
  assert.match(icerik, /<color name="ic_launcher_background">#[0-9a-fA-F]{6}<\/color>/,
    'gecerli bir renk kaynagi tanimlamiyor');
});

/* DUZELTME (bulgu 1): uretec, mipmap-anydpi-v26 altindaki adaptive-icon
 * XML'lerine DOKUNMAMALI. Onlar zaten dogru iki kaynaga (ic_launcher_
 * foreground, ic_launcher_background) isaret ediyor - uretecin tek isi
 * o iki kaynagi doldurmak. Bu test, ileride biri yanlislikla bu
 * dosyalari da uretmeye/ezmeye kalkarsa (ya da bozarsa) kirilir. */
test('mipmap-anydpi-v26 adaptive-icon tanimlari degistirilmez', () => {
  const res = FIKSTUR.res;
  for (const ad of ['ic_launcher.xml', 'ic_launcher_round.xml']) {
    const icerik = fs.readFileSync(path.join(res, 'mipmap-anydpi-v26', ad), 'utf8');
    assert.equal(icerik, ADAPTIVE_ICON_XML, ad + ' beklenmedik sekilde degismis');
    assert.ok(icerik.includes('@mipmap/ic_launcher_foreground'), ad + ' yanlis on katmana isaret ediyor');
    assert.ok(icerik.includes('@color/ic_launcher_background'), ad + ' yanlis arka plan kaynagina isaret ediyor');
  }
});

test('bildirim ikonu (ic_stat_icon) beyaz siluet tasir VE gercekten tas seklini korur', () => {
  const res = FIKSTUR.res;
  for (const y of YOGUNLUKLAR) {
    const dosya = path.join(res, 'drawable-' + y, 'ic_stat_icon.png');
    const { ihdr, kanal, satirlar } = pngCoz(fs.readFileSync(dosya));
    assert.equal(ihdr.genislik, BILDIRIM_BOYLAR[y], 'ic_stat_icon (' + y + ') genislik yanlis');
    assert.equal(ihdr.yukseklik, BILDIRIM_BOYLAR[y], 'ic_stat_icon (' + y + ') yukseklik yanlis');
    // Android bildirim ikonu standardi: renk turu 6 (RGBA) ya da 4
    // (gri+alfa) - ikisi de alfa kanali TASIR.
    assert.ok(ihdr.renkTuru === 6 || ihdr.renkTuru === 4,
      'ic_stat_icon (' + y + ') alfa kanali tasimali (renk turu 6 ya da 4), bulunan: ' + ihdr.renkTuru);

    let rgbHepsiBeyazMi = true;
    let opakSayisi = 0;
    const toplamPiksel = ihdr.genislik * ihdr.yukseklik;
    for (const satir of satirlar) {
      for (let x = 0; x < ihdr.genislik; x++) {
        const i = x * kanal;
        const r = satir[i], g = satir[i + 1], b = satir[i + 2];
        const a = kanal === 4 ? satir[i + 3] : 255;
        if (r !== 255 || g !== 255 || b !== 255) rgbHepsiBeyazMi = false;
        if (a === 255) opakSayisi++;
      }
    }
    assert.ok(rgbHepsiBeyazMi, 'ic_stat_icon (' + y + ') RGB beyaz disinda renk tasimamali');

    /* DUZELTME (bulgu 2): "alfa kanali var mi" yetmiyordu - ilk surumde
     * zemin dahil siluete cevriliyordu, zemin opak oldugu icin opak
     * piksel orani ~1.0 cikiyordu (duz blok, incelemeci bunu yakaladi).
     * Simdi zeminsiz uretiliyor: opak oran DUSUK olmali ve birden fazla
     * AYRI bolge (tas) secilebilmeli. */
    const opakOran = opakSayisi / toplamPiksel;
    assert.ok(opakOran < 0.5,
      'ic_stat_icon (' + y + ') opak oran cok yuksek (' + opakOran.toFixed(2) + ') - duz blok gibi, ' +
      'zemin siluete karismis olabilir');

    const bolge = bolgeSayisi(ihdr, kanal, satirlar, 40);
    assert.ok(bolge >= 2,
      'ic_stat_icon (' + y + ') en az birkac ayri bolge (tas) secilebilir olmali, bulunan: ' + bolge);
  }
});

test('acilis gorseli (drawable/splash.png) dogru yolda ve dolu', () => {
  const res = FIKSTUR.res;
  const dosya = path.join(res, 'drawable', 'splash.png');
  const { ihdr } = pngCoz(fs.readFileSync(dosya));
  assert.equal(ihdr.genislik, 2732, 'splash genislik yanlis');
  assert.equal(ihdr.yukseklik, 2732, 'splash yukseklik yanlis');
});

/* DUZELTME (bulgu 1): yone+yogunluk nitelikli splash varyantlari.
 * Bunlar olmadan gercek cihazlarin COGUNDA acilis gorseli hic
 * gorunmuyordu (nitelikli dosyalar nitelikisiz drawable/splash.png'den
 * ONCELIKLI secilir). Boyutlar GERCEK sablondan olculdu. */
test('acilis gorselinin port/land varyantlari gercek sablon boyutlariyla birebir uyuyor', () => {
  const res = FIKSTUR.res;
  for (const y of YOGUNLUKLAR) {
    const [genislik, yukseklik] = SPLASH_PORT_BOYLAR[y];

    const port = pngCoz(fs.readFileSync(path.join(res, 'drawable-port-' + y, 'splash.png')));
    assert.equal(port.ihdr.genislik, genislik, 'drawable-port-' + y + '/splash.png genislik yanlis');
    assert.equal(port.ihdr.yukseklik, yukseklik, 'drawable-port-' + y + '/splash.png yukseklik yanlis');

    const land = pngCoz(fs.readFileSync(path.join(res, 'drawable-land-' + y, 'splash.png')));
    assert.equal(land.ihdr.genislik, yukseklik, 'drawable-land-' + y + '/splash.png genislik (port ile yer degistirmis) yanlis');
    assert.equal(land.ihdr.yukseklik, genislik, 'drawable-land-' + y + '/splash.png yukseklik (port ile yer degistirmis) yanlis');
  }
});
