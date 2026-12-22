/* FourHit - uygulama ikonlarini ve acilis gorselini uretir
 *
 *   node tools/ikon.js
 *
 * NEDEN KODLA CIZILIYOR: projede baska hicbir resim dosyasi yok - kupalar,
 * madalyalar ve tablalar hep canvas'ta ciziliyor. Ikon icin bir grafik
 * programina bagimli olmamak ayni cizgiyi surduruyor: renk degisirse tek
 * sayi degistirip betigi yeniden calistirmak yetiyor.
 *
 * Disaridan kutuphane kullanmaz; PNG'yi elle kodlar (zlib Node'da hazir).
 * Kenarlar 3x3 ornekleme ile yumusatilir.
 */
'use strict';

const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

const CIKTI = path.resolve(__dirname, '..', 'client', 'assets');

/* --------------------------------------------------------------- tuval */

function tuval(w, h) {
  return { w, h, px: new Uint8Array(w * h * 4) };
}

function nokta(t, x, y, r, g, b, a) {
  if (x < 0 || y < 0 || x >= t.w || y >= t.h || a <= 0) return;
  const i = (y * t.w + x) * 4;
  const ea = a / 255;
  t.px[i]     = Math.round(t.px[i]     * (1 - ea) + r * ea);
  t.px[i + 1] = Math.round(t.px[i + 1] * (1 - ea) + g * ea);
  t.px[i + 2] = Math.round(t.px[i + 2] * (1 - ea) + b * ea);
  t.px[i + 3] = Math.max(t.px[i + 3], a);
}

function hex(h) {
  const s = h.replace('#', '');
  return [parseInt(s.slice(0, 2), 16), parseInt(s.slice(2, 4), 16), parseInt(s.slice(4, 6), 16)];
}

/* Bir sekli 3x3 ornekleyerek cizer: ic(x, y) o noktada seklin icinde miyiz
 * diye soruyor, renk(x, y) oradaki rengi veriyor. */
function ciz(t, ic, renk) {
  const ORNEK = 3;
  for (let y = 0; y < t.h; y++) {
    for (let x = 0; x < t.w; x++) {
      let n = 0;
      for (let sy = 0; sy < ORNEK; sy++) {
        for (let sx = 0; sx < ORNEK; sx++) {
          if (ic(x + (sx + 0.5) / ORNEK, y + (sy + 0.5) / ORNEK)) n++;
        }
      }
      if (!n) continue;
      const c = renk(x, y);
      nokta(t, x, y, c[0], c[1], c[2], Math.round(255 * n / (ORNEK * ORNEK)));
    }
  }
}

function yuvarlakKare(x0, y0, w, h, r) {
  return (x, y) => {
    const dx = Math.max(x0 + r - x, 0, x - (x0 + w - r));
    const dy = Math.max(y0 + r - y, 0, y - (y0 + h - r));
    return dx * dx + dy * dy <= r * r;
  };
}

function daire(cx, cy, r) {
  return (x, y) => {
    const dx = x - cx, dy = y - cy;
    return dx * dx + dy * dy <= r * r;
  };
}

function duzRenk(h) { const c = hex(h); return () => c; }

/* Dikey gecis: ustten alta iki renk arasi. */
function dikeyGecis(h1, h2, y0, y1) {
  const a = hex(h1), b = hex(h2);
  return (x, y) => {
    const t = Math.max(0, Math.min(1, (y - y0) / (y1 - y0)));
    return [
      Math.round(a[0] + (b[0] - a[0]) * t),
      Math.round(a[1] + (b[1] - a[1]) * t),
      Math.round(a[2] + (b[2] - a[2]) * t)
    ];
  };
}

/* ----------------------------------------------------------------- PNG */

/* opts.alfasiz: alfa KANALINI tumden cikarir (RGB, renk turu 2).
 *
 * App Store, uygulama ikonunda alfa kanali ISTEMEZ - pikseller tamamen
 * opak olsa bile kanalin varligi yuklemede "Invalid large app icon"
 * hatasi verir. Bu yuzden ikon icin saydamligi dolduruyor olmak yetmez,
 * kanalin kendisi yazilmamali. */
function png(t, opts) {
  const alfasiz = !!(opts && opts.alfasiz);
  const kanal = alfasiz ? 3 : 4;
  const satirlar = Buffer.alloc((t.w * kanal + 1) * t.h);
  for (let y = 0; y < t.h; y++) {
    const satirBas = y * (t.w * kanal + 1);
    satirlar[satirBas] = 0;                      // filtre yok
    if (alfasiz) {
      for (let x = 0; x < t.w; x++) {
        const k = (y * t.w + x) * 4, h = satirBas + 1 + x * 3;
        satirlar[h] = t.px[k];
        satirlar[h + 1] = t.px[k + 1];
        satirlar[h + 2] = t.px[k + 2];
      }
    } else {
      Buffer.from(t.px.buffer, y * t.w * 4, t.w * 4)
        .copy(satirlar, satirBas + 1);
    }
  }

  function parca(tur, veri) {
    const uzunluk = Buffer.alloc(4);
    uzunluk.writeUInt32BE(veri.length, 0);
    const govde = Buffer.concat([Buffer.from(tur, 'ascii'), veri]);
    const crc = Buffer.alloc(4);
    crc.writeUInt32BE(crc32(govde) >>> 0, 0);
    return Buffer.concat([uzunluk, govde, crc]);
  }

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(t.w, 0);
  ihdr.writeUInt32BE(t.h, 4);
  ihdr[8] = 8;                     // bit derinligi
  ihdr[9] = alfasiz ? 2 : 6;       // renk turu: 2 = RGB, 6 = RGBA
  ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;

  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    parca('IHDR', ihdr),
    parca('IDAT', zlib.deflateSync(satirlar, { level: 9 })),
    parca('IEND', Buffer.alloc(0))
  ]);
}

const CRC_TABLO = (() => {
  const t = new Int32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
    t[n] = c;
  }
  return t;
})();

function crc32(buf) {
  let c = -1;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLO[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return c ^ -1;
}

/* -------------------------------------------------------------- ikonlar */

const MAVI_UST = '#2a5cff';
const MAVI_ALT = '#0d2a8a';
const ALTIN = '#ffc93c';
const MERCAN = '#ff4d6d';
const ZEMIN = '#0b1020';

/* Uygulama ikonu: mavi yuvarlak kare uzerinde KAZANAN DIZILIM.
 *
 * Ikon oyunun adini soylemeli: dort altin tas kosegen bir cizgi olusturur
 * (oyunun kazanma ani), kalan iki yuva rakibin mercan tasiyla doludur.
 * Tek bir tas cifti "dort" demiyordu; kosegen dizilim 48 pikselde bile
 * sayilabiliyor.
 *
 * dolgu = 1 ise kare tum tuvali kaplar (maskable: magaza isterse kirpabilsin),
 * daha kucuk degerlerde kenarda bosluk kalir (normal ikon).
 */
/* opts.zeminsiz: arka plan karesini (mavi gecisli zemin) HIC CIZMEZ,
 * sadece taslari saydam bir tuvale birakir.
 *
 * NEDEN GEREKLI: Android bildirim ikonu (durum cubugu) kucuk boyutta
 * (24px) BEYAZ SILUET + ALFA bekliyor. Tum ikon (zemin dahil) siluete
 * cevrilirse zemin de opak oldugu icin alfa her yerde dolu cikiyor -
 * sonuc yuvarlak koseli duz bir blok, "16 yuvali tabla 48 pikselde
 * bulaniklasti" dersiyle ayni hata: detay kayboluyor. Zemin cizilmezse
 * alfa sadece taslarin (ve onlari cevreleyen koyu halkanin) oldugu
 * yerde doluyor, kosegen dizilim kucuk boyutta da secilebiliyor. */
function ikon(boy, dolgu, opts) {
  const t = tuval(boy, boy);
  const d = dolgu === undefined ? 0.92 : dolgu;
  const zeminsiz = !!(opts && opts.zeminsiz);
  const kenar = boy * (1 - d) / 2;
  const kare = boy * d;

  if (!zeminsiz) {
    // maskable surumde kose yuvarlakligi azaltilir: magaza zaten kirpacak
    const r = kare * (d >= 1 ? 0.14 : 0.22);
    ciz(t, yuvarlakKare(kenar, kenar, kare, kare, r),
        dikeyGecis(MAVI_UST, MAVI_ALT, kenar, kenar + kare));
  }

  /* Yalnizca DORT tas, kosegen. Bos yuva izgarasi denendi ve 48 pikselde
   * bulaniklasti: ikon kucukken okunmak zorunda, tabla hissi icin kalabalik
   * etmeye degmez. Dort buyuk daire hem "dort" hem "dizi" diyor. */
  const ic = kare * 0.74;                       // dizinin kapladigi alan
  const g0 = kenar + (kare - ic) / 2;
  const adim = ic / 4;
  const tr = adim * 0.56;                       // tas yaricapi
  const yer = (i) => g0 + adim * (i + 0.5);

  for (let i = 0; i < 4; i++) {
    const cx = yer(i), cy = yer(i);
    // koyu halka: mavi zeminde tasin kenari kaybolmasin
    ciz(t, daire(cx, cy, tr * 1.18), duzRenk('#071436'));
    ciz(t, daire(cx, cy, tr), dikeyGecis('#ffe79a', ALTIN, cy - tr, cy + tr));
    ciz(t, daire(cx - tr * 0.3, cy - tr * 0.36, tr * 0.33), duzRenk('#fff6d5'));
  }

  // Rakip tek bir mercan tasla temsil edilir: oyunun iki renkli oldugu
  // anlasilsin ama kosegen cizgi bolunmesin.
  const mx = yer(3), my = yer(0);
  ciz(t, daire(mx, my, tr * 1.18), duzRenk('#071436'));
  ciz(t, daire(mx, my, tr), dikeyGecis('#ff8ea3', MERCAN, my - tr, my + tr));
  ciz(t, daire(mx - tr * 0.3, my - tr * 0.36, tr * 0.33), duzRenk('#ffd3dc'));

  return t;
}

/* Acilis gorseli (splash): ortada ikon, cevresi koyu zemin. */
function acilis(w, h) {
  const t = tuval(w, h);
  ciz(t, () => true, dikeyGecis('#0b1020', '#070b18', 0, h));
  const boy = Math.round(Math.min(w, h) * 0.34);
  const ik = ikon(boy, 0.98);
  const x0 = Math.round((w - boy) / 2), y0 = Math.round((h - boy) / 2);
  for (let y = 0; y < boy; y++) {
    for (let x = 0; x < boy; x++) {
      const i = (y * boy + x) * 4;
      nokta(t, x0 + x, y0 + y, ik.px[i], ik.px[i + 1], ik.px[i + 2], ik.px[i + 3]);
    }
  }
  return t;
}

/* ------------------------------------------------------------------ cikti */

function yaz(ad, t) {
  const yol = path.join(CIKTI, ad);
  fs.writeFileSync(yol, png(t));
  console.log('  ' + ad + '  ' + t.w + 'x' + t.h + '  ' +
              (fs.statSync(yol).size / 1024).toFixed(1) + ' KB');
}

function main() {
  fs.mkdirSync(CIKTI, { recursive: true });
  console.log('FourHit ikonlari uretiliyor -> client/assets/');
  yaz('ikon-192.png', ikon(192));
  yaz('ikon-512.png', ikon(512));
  yaz('ikon-maskable-512.png', ikon(512, 1));       // magaza/launcher kirpmasi icin
  yaz('ikon-apple-180.png', ikon(180, 1));          // iOS kose yuvarlamayi kendi yapar
  yaz('ikon-32.png', ikon(32, 1));
  yaz('acilis-1242x2688.png', acilis(1242, 2688));  // iOS acilis gorseli
  console.log('bitti.');
}

if (require.main === module) main();
module.exports = { ikon, acilis, png };
