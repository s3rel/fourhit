/* FourHit - PNG okuyucu + kutu filtresi ile yeniden olcekleyici
 *
 * NEDEN AYRI DOSYA: tools/ikon.js'teki png() fonksiyonu bir ENCODER
 * (tuvali PNG baytina cevirir). Bu dosya onun TERSINI yapar: PNG baytini
 * tuvale (coz) ve bir tuvali baska boyuta (olcekle) cevirir. Ayni dosyada
 * iki yonu karistirmak yerine coz/yaz ayrimini net tutmak icin bolundu -
 * ikon.js'i degistirmeden, yalnizca require ederek kullanir.
 *
 * Disaridan kutuphane YOK: sadece Node'un kendi zlib'i (inflateSync).
 *
 * Desteklenen bicim: bit derinligi 8, renk turu 2 (RGB) ve 6 (RGBA),
 * interlace yok (adam7 degil). Baska bir bicim gelirse SESSIZCE
 * gecmek yerine acik hata firlatilir - kaynak gorsel ileride degisirse
 * bu fark sessizce bozuk bir ikon uretmek yerine hemen patlar.
 */
'use strict';

const zlib = require('zlib');

const PNG_IMZA = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

/* ------------------------------------------------------------- coz */

function parcalariAyikla(buf) {
  if (!buf.subarray(0, 8).equals(PNG_IMZA)) {
    throw new Error('gecersiz PNG imzasi');
  }
  const parcalar = [];
  let konum = 8;
  while (konum < buf.length) {
    const uzunluk = buf.readUInt32BE(konum);
    const tur = buf.toString('ascii', konum + 4, konum + 8);
    const veri = buf.subarray(konum + 8, konum + 8 + uzunluk);
    parcalar.push({ tur, veri });
    konum += 12 + uzunluk; // uzunluk(4) + tur(4) + veri + crc(4)
    if (tur === 'IEND') break;
  }
  return parcalar;
}

/* PaethPredictor - PNG spesifikasyonundaki standart fonksiyon. */
function paeth(a, b, c) {
  const p = a + b - c;
  const pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c);
  if (pa <= pb && pa <= pc) return a;
  if (pb <= pc) return b;
  return c;
}

/* Filtrelenmis satir verisini geri alir (None/Sub/Up/Average/Paeth).
 * ham: filtre baytiyla BIRLIKTE tum IDAT'in inflate edilmis hali.
 * bpp: piksel basi bayt (3 ya da 4, bit derinligi 8 oldugu icin). */
function filtreGeriAl(ham, genislik, yukseklik, bpp) {
  const satirUzunluk = genislik * bpp;
  const cikti = Buffer.alloc(satirUzunluk * yukseklik);
  let kaynak = 0;
  for (let y = 0; y < yukseklik; y++) {
    const filtre = ham[kaynak]; kaynak++;
    const satirBas = y * satirUzunluk;
    const oncekiSatirBas = satirBas - satirUzunluk;
    for (let x = 0; x < satirUzunluk; x++) {
      const filt = ham[kaynak + x];
      const a = x >= bpp ? cikti[satirBas + x - bpp] : 0;
      const b = y > 0 ? cikti[oncekiSatirBas + x] : 0;
      const c = (y > 0 && x >= bpp) ? cikti[oncekiSatirBas + x - bpp] : 0;
      let deger;
      switch (filtre) {
        case 0: deger = filt; break;                          // None
        case 1: deger = filt + a; break;                       // Sub
        case 2: deger = filt + b; break;                       // Up
        case 3: deger = filt + Math.floor((a + b) / 2); break; // Average
        case 4: deger = filt + paeth(a, b, c); break;          // Paeth
        default: throw new Error('desteklenmeyen PNG satir filtresi: ' + filtre);
      }
      cikti[satirBas + x] = deger & 0xff;
    }
    kaynak += satirUzunluk;
  }
  return cikti;
}

/* buf -> { w, h, px } . px daima RGBA (Uint8Array, w*h*4): kaynak RGB ise
 * alfa 255 ile doldurulur, boylece ikon.js'teki tuval bicimiyle (nokta,
 * ciz, png) birebir uyumlu olur. */
function coz(buf) {
  const parcalar = parcalariAyikla(buf);
  const ihdrParca = parcalar.find((p) => p.tur === 'IHDR');
  if (!ihdrParca) throw new Error('IHDR parcasi yok - gecersiz PNG');
  const ihdr = ihdrParca.veri;
  const w = ihdr.readUInt32BE(0);
  const h = ihdr.readUInt32BE(4);
  const bitDerinligi = ihdr[8];
  const renkTuru = ihdr[9];
  const interlace = ihdr[12];

  if (bitDerinligi !== 8) {
    throw new Error('desteklenmeyen bit derinligi: ' + bitDerinligi + ' (sadece 8 destekleniyor)');
  }
  if (renkTuru !== 2 && renkTuru !== 6) {
    throw new Error('desteklenmeyen PNG renk turu: ' + renkTuru + ' (sadece 2=RGB ve 6=RGBA destekleniyor)');
  }
  if (interlace !== 0) {
    throw new Error('interlaced (Adam7) PNG desteklenmiyor');
  }

  const bpp = renkTuru === 2 ? 3 : 4;
  const idatVeri = Buffer.concat(parcalar.filter((p) => p.tur === 'IDAT').map((p) => p.veri));
  if (!idatVeri.length) throw new Error('IDAT parcasi yok - gecersiz PNG');
  const ham = zlib.inflateSync(idatVeri);
  const satirlar = filtreGeriAl(ham, w, h, bpp);

  const px = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) {
    const satirBas = y * w * bpp;
    for (let x = 0; x < w; x++) {
      const kaynakIndeks = satirBas + x * bpp;
      const hedefIndeks = (y * w + x) * 4;
      px[hedefIndeks] = satirlar[kaynakIndeks];
      px[hedefIndeks + 1] = satirlar[kaynakIndeks + 1];
      px[hedefIndeks + 2] = satirlar[kaynakIndeks + 2];
      px[hedefIndeks + 3] = bpp === 4 ? satirlar[kaynakIndeks + 3] : 255;
    }
  }
  return { w, h, px, renkTuru, alfali: bpp === 4 };
}

/* ------------------------------------------------------------- olcekle */

/* Kutu filtresi (box filter): hedef her piksel icin kaynakta karsilik
 * gelen dikdortgen bolgenin RGBA ortalamasini alir. Buyukten kucuge
 * olceklerken (bu dosyanin tek kullanim amaci) komsu piksellerin ortalamasi
 * nearest-neighbour'a gore cok daha yumusak/az tirtikli sonuc verir.
 *
 * x0/x1 hesaplamasi hedef piksel araliklarinin KAYNAKTA BOSLUKSUZ VE
 * CAKISMASIZ bir bolume (partition) karsilik gelmesini saglar - standart
 * "alan ortalamali" kucultme yontemi budur. */
function kutuOlcek(kaynak, hedefW, hedefH) {
  if (hedefW <= 0 || hedefH <= 0) throw new Error('gecersiz hedef boyut: ' + hedefW + 'x' + hedefH);
  const { w: kw, h: kh, px: kpx } = kaynak;
  const hpx = new Uint8Array(hedefW * hedefH * 4);

  for (let dy = 0; dy < hedefH; dy++) {
    let y0 = Math.floor(dy * kh / hedefH);
    let y1 = Math.floor((dy + 1) * kh / hedefH);
    if (y1 <= y0) y1 = y0 + 1;
    if (y1 > kh) y1 = kh;

    for (let dx = 0; dx < hedefW; dx++) {
      let x0 = Math.floor(dx * kw / hedefW);
      let x1 = Math.floor((dx + 1) * kw / hedefW);
      if (x1 <= x0) x1 = x0 + 1;
      if (x1 > kw) x1 = kw;

      let r = 0, g = 0, b = 0, a = 0, n = 0;
      for (let sy = y0; sy < y1; sy++) {
        const satirBas = sy * kw * 4;
        for (let sx = x0; sx < x1; sx++) {
          const i = satirBas + sx * 4;
          r += kpx[i]; g += kpx[i + 1]; b += kpx[i + 2]; a += kpx[i + 3];
          n++;
        }
      }
      const hi = (dy * hedefW + dx) * 4;
      hpx[hi] = Math.round(r / n);
      hpx[hi + 1] = Math.round(g / n);
      hpx[hi + 2] = Math.round(b / n);
      hpx[hi + 3] = Math.round(a / n);
    }
  }
  return { w: hedefW, h: hedefH, px: hpx };
}

module.exports = { coz, kutuOlcek };
