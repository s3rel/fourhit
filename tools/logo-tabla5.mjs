/* FourHit - "Tabla Icinde" 5x5 tablada, 6 stil.
 *
 *   node tools/logo-tabla5.mjs
 *
 * GEOMETRI (uzun arastirma sonucu; degistirmeden once asagiyi oku):
 *   ALTIN dizilimler, her biri TAM DORT tas:
 *     DIKEY   (4,0) (4,1) (4,2) (4,3)
 *     KOSEGEN (4,0) (3,1) (2,2) (1,3)
 *     YATAY   (1,3) (2,3) (3,3) (4,3)
 *   Kuyruk (4,4) RAKIBIN mercan tasidir, altin dizilime dahil DEGILDIR.
 *
 * NEDEN KUYRUK GEREKLI: 45 derecelik kol dort tasla tam uc satir iner.
 * Govdenin tepesi kolun tepesiyle ayni tas olmak zorunda, dolayisiyla
 * govdenin dort tasi tam orta cizgide biter -> rakamin alt kuyrugu olmaz
 * ve sekil UCGENE doner. Kuyruk olmadan okunakli bir "4" matematiksel
 * olarak mumkun degil. Mercan tas sutunun EN ALTINDA durur, yani once
 * oynanmistir: fizik de dogrudur.
 *
 * Cikti: tasarim/logo/tabla5/
 */
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';

const req = createRequire('C:/Users/s3rel/asmipos/');
const { chromium } = req('playwright-core');
const CHROME = 'C:/Users/s3rel/AppData/Local/ms-playwright/chromium-1228/chrome-win64/chrome.exe';
const KOK = 'C:/Users/s3rel/fourhit/tasarim/logo/tabla5';
fs.mkdirSync(KOK, { recursive: true });

const P = {
  altin:  ['#ffeaa8', '#ffc93c', '#d2850a'],
  mercan: ['#ffb6c2', '#ff4d6d', '#b31639'],
};
let sayac = 0; const yeni = () => 'f' + (++sayac);

/* ---------------------------------------------------------------- izgara */
const DIKEY   = [[4, 0], [4, 1], [4, 2], [4, 3]];
const KOSEGEN = [[4, 0], [3, 1], [2, 2], [1, 3]];
const YATAY   = [[1, 3], [2, 3], [3, 3], [4, 3]];
const KUYRUK  = [4, 4];

const N = 5, S = 82, R = 34, PAD = 13;
const nk = ([c, r]) => [256 - 2 * S + c * S, 256 - 2 * S + r * S];

const ALTIN = [];
for (const g of [DIKEY, KOSEGEN, YATAY])
  for (const h of g) if (!ALTIN.some((k) => k[0] === h[0] && k[1] === h[1])) ALTIN.push(h);

const TUM = [];
for (let c = 0; c < N; c++) for (let r = 0; r < N; r++) TUM.push([c, r]);
const var_ = (l, h) => l.some((k) => k[0] === h[0] && k[1] === h[1]);

const TB = { x: 256 - 2 * S - R - PAD, w: 4 * S + 2 * (R + PAD) };

/* --------------------------------------------------------------- parcalar */
function plaka(ust, alt, o = {}) {
  const g = yeni();
  return `
  <defs><linearGradient id="p${g}" x1="0.12" y1="0" x2="0.72" y2="1">
    <stop offset="0" stop-color="${ust}"/><stop offset="1" stop-color="${alt}"/></linearGradient>
    <radialGradient id="i${g}" cx="${o.ix || '28%'}" cy="${o.iy || '16%'}" r="${o.ir || '82%'}">
      <stop offset="0" stop-color="${o.isikRenk || '#ffffff'}" stop-opacity="${o.isik === undefined ? 0.16 : o.isik}"/>
      <stop offset="1" stop-color="${o.isikRenk || '#ffffff'}" stop-opacity="0"/></radialGradient></defs>
  <rect width="512" height="512" rx="112" fill="url(#p${g})"/>
  <rect width="512" height="512" rx="112" fill="url(#i${g})"/>`;
}

function tahta(ust, alt, rx = 42) {
  const g = yeni();
  return `
  <defs><linearGradient id="t${g}" x1="0.1" y1="0" x2="0.45" y2="1">
    <stop offset="0" stop-color="${ust}"/><stop offset="1" stop-color="${alt}"/></linearGradient></defs>
  <rect x="${TB.x}" y="${TB.x}" width="${TB.w}" height="${TB.w}" rx="${rx}" fill="url(#t${g})"/>
  <rect x="${TB.x + 1}" y="${TB.x + 1}" width="${TB.w - 2}" height="${TB.w - 2}" rx="${rx - 1}"
        fill="none" stroke="#ffffff" stroke-opacity="0.10" stroke-width="2"/>`;
}

function tas(cx, cy, r, p, o = {}) {
  const g = yeni();
  const halka = o.halka === undefined ? r * 0.13 : o.halka;
  return `
  <defs><radialGradient id="g${g}" cx="34%" cy="26%" r="78%">
    <stop offset="0" stop-color="${p[0]}"/><stop offset="0.48" stop-color="${p[1]}"/>
    <stop offset="1" stop-color="${p[2]}"/></radialGradient></defs>
  <circle cx="${cx}" cy="${cy}" r="${r}" fill="url(#g${g})"/>
  ${halka ? `<circle cx="${cx}" cy="${cy}" r="${r - halka / 2}" fill="none" stroke="${o.halkaRenk || '#0b1020'}" stroke-width="${halka}"/>` : ''}
  <ellipse cx="${cx - r * 0.3}" cy="${cy - r * 0.36}" rx="${r * 0.27}" ry="${r * 0.2}"
           fill="#ffffff" opacity="${o.isik === undefined ? 0.5 : o.isik}"
           transform="rotate(-28 ${cx - r * 0.3} ${cy - r * 0.36})"/>`;
}

function yuva(cx, cy, r, koyu) {
  const g = yeni();
  return `
  <defs><radialGradient id="y${g}" cx="38%" cy="32%" r="80%">
    <stop offset="0" stop-color="#000000" stop-opacity="0.62"/>
    <stop offset="1" stop-color="#000000" stop-opacity="0.22"/></radialGradient></defs>
  <circle cx="${cx}" cy="${cy}" r="${r}" fill="${koyu}"/>
  <circle cx="${cx}" cy="${cy}" r="${r}" fill="url(#y${g})"/>
  <path d="M ${cx - r} ${cy} A ${r} ${r} 0 0 1 ${cx + r} ${cy}" fill="none"
        stroke="#ffffff" stroke-opacity="0.11" stroke-width="${r * 0.17}"/>`;
}

/* mercan: kuyruk + (istenirse) tablayi fiziken gecerli kilan ek taslar */
const ciz = (l, fn) => l.map((h) => { const [x, y] = nk(h); return fn(x, y, h); }).join('');
const kurgu = (mercan, ekAltin = []) => {
  const m = [KUYRUK, ...mercan], a = [...ALTIN, ...ekAltin];
  return { m, a, bos: TUM.filter((h) => !var_(a, h) && !var_(m, h)) };
};

/* --------------------------------------------------------------- stiller */
const A = [];
const ekle = (kod, ad, not, govde) => A.push({ kod, ad, not, govde });
const K = kurgu([]);

/* 5a — DERIN */
ekle('5a-derin', 'Derin',
  'DERİN arenasının turkuazı; oyulmuş yuvalar, parlak altın taşlar.',
  `${plaka('#0e3a50', '#04121c', { isikRenk: '#22d3ee', isik: 0.26 })}
   ${tahta('#2189ad', '#093b52')}
   ${ciz(K.bos, (x, y) => yuva(x, y, R, '#05202c'))}
   ${ciz(K.m, (x, y) => tas(x, y, R, P.mercan))}
   ${ciz(K.a, (x, y) => tas(x, y, R, P.altin))}`);

/* 5b — LAV */
ekle('5b-lav', 'Lav',
  'LAV arenası: bakır tabla, kor ışığı. Mağaza görselinde en çok dikkat çeken.',
  `${plaka('#4a1607', '#0b0504', { isikRenk: '#ff8a1e', isik: 0.44, ix: '50%', iy: '62%', ir: '70%' })}
   ${tahta('#8c3a14', '#30100a')}
   ${ciz(K.bos, (x, y) => yuva(x, y, R, '#1a0804'))}
   ${ciz(K.m, (x, y) => tas(x, y, R, P.mercan))}
   ${ciz(K.a, (x, y) => tas(x, y, R, P.altin))}`);

/* 5c — DUZ */
ekle('5c-duz', 'Düz',
  'Gradyan ve parlama yok: düz renk taşlar, kıl çizgi çerçeve. Küçük boyda en net okunan stil.',
  `<rect width="512" height="512" rx="112" fill="#1b2550"/>
   <rect x="${TB.x}" y="${TB.x}" width="${TB.w}" height="${TB.w}" rx="42" fill="#121a3c"/>
   <rect x="${TB.x + 1.5}" y="${TB.x + 1.5}" width="${TB.w - 3}" height="${TB.w - 3}" rx="41"
         fill="none" stroke="#6f84c8" stroke-opacity="0.35" stroke-width="3"/>
   ${ciz(K.bos, (x, y) => `<circle cx="${x}" cy="${y}" r="${R}" fill="#0a1130"/>`)}
   ${ciz(K.m, (x, y) => `<circle cx="${x}" cy="${y}" r="${R}" fill="#ff4d6d"/>`)}
   ${ciz(K.a, (x, y) => `<circle cx="${x}" cy="${y}" r="${R}" fill="#ffc93c"/>`)}`);

/* 5d — ALTIN TUR */
ekle('5d-altin-tur', 'Altın Tur',
  'GOLD TUR dili: siyah tabla, altın kılçerçeve, tek ışık kaynağı. Premium duruş.',
  `${plaka('#191307', '#040404', { isikRenk: '#ffc93c', isik: 0.26, ix: '50%', iy: '30%', ir: '72%' })}
   <rect x="${TB.x}" y="${TB.x}" width="${TB.w}" height="${TB.w}" rx="42" fill="#0d0d0d"/>
   <rect x="${TB.x + 2}" y="${TB.x + 2}" width="${TB.w - 4}" height="${TB.w - 4}" rx="40"
         fill="none" stroke="#ffc93c" stroke-opacity="0.45" stroke-width="3"/>
   ${ciz(K.bos, (x, y) => `
     <circle cx="${x}" cy="${y}" r="${R}" fill="#000000"/>
     <circle cx="${x}" cy="${y}" r="${R - 1}" fill="none" stroke="#ffc93c" stroke-opacity="0.14" stroke-width="2"/>`)}
   ${ciz(K.m, (x, y) => tas(x, y, R, P.mercan, { halkaRenk: '#1a1203' }))}
   ${ciz(K.a, (x, y) => tas(x, y, R, P.altin, { halkaRenk: '#1a1203' }))}`);

/* 5e — GERCEK POZISYON: her sutun altindan dolu, fiziken oynanabilir */
{
  const G = kurgu([[3, 2], [2, 4], [1, 4]], [[3, 4]]);
  ekle('5e-gercek-pozisyon', 'Gerçek Pozisyon',
    'Boşluklar dolduruldu: her sütun alttan dolu, hiçbir taş havada değil. Gerçekten oynanmış bir tabla.',
    `${plaka('#15204a', '#070b1c', { isik: 0.14 })}
     ${tahta('#2b3b7a', '#101840')}
     ${ciz(G.bos, (x, y) => yuva(x, y, R, '#070c24'))}
     ${ciz(G.m, (x, y) => tas(x, y, R, P.mercan, { isik: 0.42 }))}
     ${ciz(G.a, (x, y) => tas(x, y, R, P.altin))}`);
}

/* 5f — KONTUR */
ekle('5f-kontur', 'Kontur',
  'Çizgi hâli: dolgu yok, yalnız kontur. Filigran, yükleme ekranı ve tek renk baskı için.',
  `${plaka('#121a3c', '#070b1c', { isik: 0.10 })}
   <rect x="${TB.x}" y="${TB.x}" width="${TB.w}" height="${TB.w}" rx="42" fill="none"
         stroke="#8fa6e8" stroke-opacity="0.42" stroke-width="4"/>
   ${ciz(K.bos, (x, y) => `<circle cx="${x}" cy="${y}" r="${R}" fill="none"
         stroke="#8fa6e8" stroke-opacity="0.30" stroke-width="4"/>`)}
   ${ciz(K.m, (x, y) => `<circle cx="${x}" cy="${y}" r="${R}" fill="#ff4d6d" fill-opacity="0.16"
         stroke="#ff4d6d" stroke-width="7"/>`)}
   ${ciz(K.a, (x, y) => `<circle cx="${x}" cy="${y}" r="${R}" fill="#ffc93c" fill-opacity="0.14"
         stroke="#ffc93c" stroke-width="7"/>`)}`);

/* --------------------------------------------------------------- render */
const html = `<!doctype html><meta charset="utf-8">
<style>body{margin:0;background:#1a1a1a;display:flex;flex-wrap:wrap;gap:24px;padding:24px}
.k{width:512px;height:512px}</style>
${A.map((a) => `<div class="k" data-ikon="${a.kod}">
  <svg viewBox="0 0 512 512" width="512" height="512" xmlns="http://www.w3.org/2000/svg">${a.govde}</svg>
</div>`).join('\n')}`;
fs.writeFileSync(path.join(KOK, '_adaylar.html'), html);

const browser = await chromium.launch({ executablePath: CHROME });
const page = await browser.newPage({ viewport: { width: 1200, height: 900 }, deviceScaleFactor: 2 });
await page.goto(pathToFileURL(path.join(KOK, '_adaylar.html')).href, { waitUntil: 'load' });
await page.waitForTimeout(400);
for (const a of A) {
  await (await page.$(`[data-ikon="${a.kod}"]`)).screenshot({ path: path.join(KOK, a.kod + '.png') });
  console.log('  ' + a.kod + '.png');
}

const tablo = `<!doctype html><meta charset="utf-8">
<style>
 body{margin:0;background:#0f1320;color:#e7edfb;font:14px/1.4 "Segoe UI",system-ui,sans-serif;padding:28px}
 table{border-collapse:collapse} td{padding:10px 14px;vertical-align:middle;border-bottom:1px solid #222a44}
 .ad{font-weight:700;font-size:17px;white-space:nowrap} .no{color:#8f9dc2;font-size:12px}
 .acik{background:#f2f4fa;border-radius:10px;padding:8px} img{display:block;border-radius:22%}
</style><table>
${A.map((a) => `<tr>
  <td class="no">${a.kod.slice(0, 2)}</td>
  <td><img src="${a.kod}.png" width="160" height="160"></td>
  <td><img src="${a.kod}.png" width="64" height="64"></td>
  <td><img src="${a.kod}.png" width="48" height="48"></td>
  <td><span class="acik"><img src="${a.kod}.png" width="48" height="48"></span></td>
  <td><div class="ad">${a.ad}</div><div class="no" style="max-width:380px">${a.not}</div></td>
</tr>`).join('')}</table>`;
fs.writeFileSync(path.join(KOK, '_tablo.html'), tablo);
await page.goto(pathToFileURL(path.join(KOK, '_tablo.html')).href, { waitUntil: 'load' });
await page.waitForTimeout(400);
await (await page.$('table')).screenshot({ path: path.join(KOK, '00-kiyas.png') });
await browser.close();
console.log(A.length + ' stil -> ' + KOK);
