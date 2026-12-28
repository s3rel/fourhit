/* FourHit - 03 "Dort" adayinin gelistirilmis 6 varyanti.
 *
 *   node tools/logo-dort.mjs
 *
 * Rakam, oyunun kendi kazanma yonlerinden kurulur:
 *   KOSEGEN dort tas  -> 4'un egik kolu
 *   YATAY   dort tas  -> orta cizgi
 *   DIKEY   dort tas  -> govde
 * Kesisen taslar iki dizilime birden ait; tasarimda bu vurgulanir.
 *
 * Cikti: tasarim/logo/dort/
 */
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';

const req = createRequire('C:/Users/s3rel/asmipos/');
const { chromium } = req('playwright-core');
const CHROME = 'C:/Users/s3rel/AppData/Local/ms-playwright/chromium-1228/chrome-win64/chrome.exe';
const KOK = 'C:/Users/s3rel/fourhit/tasarim/logo/dort';
fs.mkdirSync(KOK, { recursive: true });

const P = {
  altin:  ['#ffeaa8', '#ffc93c', '#d2850a'],
  mercan: ['#ffb6c2', '#ff4d6d', '#b31639'],
  okyanus:['#aef4ff', '#22d3ee', '#07748f'],
  gumus:  ['#ffffff', '#e4ebf8', '#8c9bc0'],
};
const GECE = '#0b1020';
let sayac = 0; const yeni = () => 'd' + (++sayac);

/* ---------------------------------------------------------------- izgara
 * 4 sutun x 5 satir. Rakamin hucreleri:
 *   KOSEGEN (3,0) (2,1) (1,2) (0,3)
 *   YATAY   (0,3) (1,3) (2,3) (3,3)
 *   DIKEY   (3,1) (3,2) (3,3) (3,4)
 * (0,3) kosegen+yatay, (3,3) yatay+dikey kesisimi. (3,0) kosegenin tepesi. */
const KOSEGEN = [[3, 0], [2, 1], [1, 2], [0, 3]];
const YATAY   = [[0, 3], [1, 3], [2, 3], [3, 3]];
const DIKEY   = [[3, 0], [3, 1], [3, 2], [3, 3]];

function izgara(s, r, cx = 256, cy = 256, sy) {
  const sd = sy || s;
  const w = 3 * s, h = 3 * sd;
  const x0 = cx - w / 2, y0 = cy - h / 2;
  const nokta = ([c, sa]) => [x0 + c * s, y0 + sa * sd];
  const hepsi = [];
  for (const g of [KOSEGEN, YATAY, DIKEY])
    for (const h2 of g)
      if (!hepsi.some((k) => k[0] === h2[0] && k[1] === h2[1])) hepsi.push(h2);
  return { s, sd, r, nokta, hepsi, x0, y0, w, h };
}

function tas(cx, cy, r, p, o = {}) {
  const g = yeni();
  const halka = o.halka === undefined ? r * 0.13 : o.halka;
  return `
  <defs><radialGradient id="g${g}" cx="34%" cy="26%" r="78%">
    <stop offset="0" stop-color="${p[0]}"/><stop offset="0.48" stop-color="${p[1]}"/>
    <stop offset="1" stop-color="${p[2]}"/></radialGradient></defs>
  <circle cx="${cx}" cy="${cy}" r="${r}" fill="url(#g${g})"/>
  ${halka ? `<circle cx="${cx}" cy="${cy}" r="${r - halka / 2}" fill="none" stroke="${o.halkaRenk || GECE}" stroke-width="${halka}"/>` : ''}
  <ellipse cx="${cx - r * 0.3}" cy="${cy - r * 0.36}" rx="${r * 0.27}" ry="${r * 0.2}"
           fill="#ffffff" opacity="${o.isik === undefined ? 0.5 : o.isik}"
           transform="rotate(-28 ${cx - r * 0.3} ${cy - r * 0.36})"/>`;
}

function yuva(cx, cy, r, koyu) {
  const g = yeni();
  return `
  <defs><radialGradient id="y${g}" cx="38%" cy="32%" r="80%">
    <stop offset="0" stop-color="#000000" stop-opacity="0.6"/>
    <stop offset="1" stop-color="#000000" stop-opacity="0.2"/></radialGradient></defs>
  <circle cx="${cx}" cy="${cy}" r="${r}" fill="${koyu}"/>
  <circle cx="${cx}" cy="${cy}" r="${r}" fill="url(#y${g})"/>
  <path d="M ${cx - r} ${cy} A ${r} ${r} 0 0 1 ${cx + r} ${cy}" fill="none"
        stroke="#ffffff" stroke-opacity="0.11" stroke-width="${r * 0.17}"/>`;
}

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

/* Dizilim serid: grubun ilk ve son tasini birlestiren kapsul */
function serit(iz, grup, kalinlik, renk, opak) {
  const a = iz.nokta(grup[0]), b = iz.nokta(grup[grup.length - 1]);
  return `<line x1="${a[0]}" y1="${a[1]}" x2="${b[0]}" y2="${b[1]}"
            stroke="${renk}" stroke-opacity="${opak}" stroke-width="${kalinlik}"
            stroke-linecap="round"/>`;
}

const icinde = (g, c, s) => g.some(([a, b]) => a === c && b === s);

/* -------------------------------------------------------------- adaylar */
const A = [];
const ekle = (kod, ad, not, govde) => A.push({ kod, ad, not, govde });

/* 3a — SAF */
{
  const iz = izgara(80, 33, 246, 250, 88);
  ekle('3a-saf', 'Saf',
    'Sadece dokuz taş. Köşegen dört, yatay dört, dikey dört — üçü birleşince rakam çıkıyor.',
    `${plaka('#3663f5', '#0a1a66')}
     ${iz.hepsi.map((h) => { const [x, y] = iz.nokta(h); return tas(x, y, iz.r, P.altin); }).join('')}`);
}

/* 3b — KAZANAN CIZGILER */
{
  const iz = izgara(80, 33, 246, 250, 88);
  ekle('3b-kazanan-cizgiler', 'Kazanan Çizgiler',
    'Taşların altında üç kazanma yönü ışık şeridi olarak duruyor; rakamın nasıl kurulduğu okunuyor.',
    `${plaka('#2d57e0', '#081458')}
     <g>${serit(iz, KOSEGEN, iz.r * 2 + 20, '#ffffff', 0.16)}
        ${serit(iz, YATAY,   iz.r * 2 + 20, '#ffffff', 0.16)}
        ${serit(iz, DIKEY,   iz.r * 2 + 20, '#ffffff', 0.16)}</g>
     <g>${serit(iz, KOSEGEN, 8, '#ffffff', 0.34)}
        ${serit(iz, YATAY,   8, '#ffffff', 0.34)}
        ${serit(iz, DIKEY,   8, '#ffffff', 0.34)}</g>
     ${iz.hepsi.map((h) => { const [x, y] = iz.nokta(h); return tas(x, y, iz.r, P.altin); }).join('')}`);
}

/* 3c — UC RENK: her yon kendi rengi, kesisimler gumus */
{
  const iz = izgara(80, 33, 246, 250, 88);
  const renk = ([c, s]) => {
    const k = icinde(KOSEGEN, c, s), y = icinde(YATAY, c, s), d = icinde(DIKEY, c, s);
    if ([k, y, d].filter(Boolean).length > 1) return P.gumus;
    if (k) return P.altin;
    if (y) return P.okyanus;
    return P.mercan;
  };
  ekle('3c-uc-renk', 'Üç Renk',
    'Her yön kendi rengini taşır: köşegen altın, yatay okyanus, dikey mercan. Gümüş taşlar iki dizilimin kesiştiği yer.',
    `${plaka('#19224f', '#070b1c', { isik: 0.13 })}
     ${iz.hepsi.map((h) => { const [x, y] = iz.nokta(h); return tas(x, y, iz.r, renk(h)); }).join('')}`);
}

/* 3d — TABLA ICINDE: gercek bir kazanma pozisyonu */
{
  const iz = izgara(72, 29, 250, 252, 79);
  const pad = 22;
  const bx = iz.x0 - iz.r - pad, by = iz.y0 - iz.r - pad;
  const bw = iz.w + 2 * (iz.r + pad), bh = iz.h + 2 * (iz.r + pad);
  const tum = [];
  for (let c = 0; c < 4; c++) for (let s = 0; s < 4; s++) tum.push([c, s]);
  ekle('3d-tabla-icinde', 'Tabla İçinde',
    'Rakam gerçek bir tablanın içinde duruyor: dokuz taş dolu, yedi yuva boş. Oyunun kazanma anı.',
    `${plaka('#0e3a50', '#04121c', { isikRenk: '#22d3ee', isik: 0.24 })}
     <defs><linearGradient id="tb" x1="0" y1="0" x2="0.3" y2="1">
       <stop offset="0" stop-color="#2189ad"/><stop offset="1" stop-color="#093b52"/></linearGradient></defs>
     <rect x="${bx}" y="${by}" width="${bw}" height="${bh}" rx="44" fill="url(#tb)"/>
     ${tum.filter((h) => !iz.hepsi.some((k) => k[0] === h[0] && k[1] === h[1]))
          .map((h) => { const [x, y] = iz.nokta(h); return yuva(x, y, iz.r, '#05202c'); }).join('')}
     ${iz.hepsi.map((h) => { const [x, y] = iz.nokta(h); return tas(x, y, iz.r, P.altin); }).join('')}`);
}

/* 3e — OYULMUS: altin plaka, taslar negatif alan */
{
  const iz = izgara(80, 33, 246, 250, 88);
  ekle('3e-oyulmus', 'Oyulmuş',
    'Ters kurgu: plaka altın, taşlar plakadan oyulmuş. Siyah-altın GOLD TUR diliyle örtüşür.',
    `<defs><linearGradient id="oz" x1="0.1" y1="0" x2="0.8" y2="1">
       <stop offset="0" stop-color="#ffeaa8"/><stop offset="0.42" stop-color="#ffc327"/>
       <stop offset="1" stop-color="#b8740a"/></linearGradient></defs>
     <rect width="512" height="512" rx="112" fill="url(#oz)"/>
     ${iz.hepsi.map((h) => { const [x, y] = iz.nokta(h); return `
       <circle cx="${x}" cy="${y + 4}" r="${iz.r}" fill="#000000" opacity="0.22"/>
       <circle cx="${x}" cy="${y}" r="${iz.r}" fill="#121626"/>
       <path d="M ${x - iz.r} ${y} A ${iz.r} ${iz.r} 0 0 1 ${x + iz.r} ${y}" fill="none"
             stroke="#000000" stroke-opacity="0.30" stroke-width="${iz.r * 0.2}"/>`; }).join('')}`);
}

/* 3f — SAHNE: son tas yeni dusmus */
{
  const iz = izgara(80, 33, 246, 250, 88);
  const son = iz.nokta([0, 3]);
  ekle('3f-sahne', 'Sahne',
    'Son taş yeni düştü: LAV arenasının ışığı, gölgeler ve oturma anının halkası. Mağaza görseli için en gösterişli.',
    `${plaka('#4a1607', '#0b0504', { isikRenk: '#ff8a1e', isik: 0.40, ix: '58%', iy: '74%', ir: '66%' })}
     <circle cx="${son[0]}" cy="${son[1]}" r="${iz.r + 22}" fill="none" stroke="#ffffff" stroke-opacity="0.28" stroke-width="6"/>
     <circle cx="${son[0]}" cy="${son[1]}" r="${iz.r + 42}" fill="none" stroke="#ffc93c" stroke-opacity="0.16" stroke-width="5"/>
     ${iz.hepsi.map((h) => { const [x, y] = iz.nokta(h); return `
       <circle cx="${x}" cy="${y + 7}" r="${iz.r}" fill="#000000" opacity="0.34"/>` + tas(x, y, iz.r, P.altin); }).join('')}`);
}

/* ---------------------------------------------------------------- render */
const html = `<!doctype html><meta charset="utf-8">
<style>body{margin:0;background:#1a1a1a;display:flex;flex-wrap:wrap;gap:24px;padding:24px}
.k{width:512px;height:512px}</style>
${A.map((a) => `<div class="k" data-ikon="${a.kod}">
  <svg viewBox="0 0 512 512" width="512" height="512" xmlns="http://www.w3.org/2000/svg">${a.govde}</svg>
</div>`).join('\n')}`;
const sayfa = path.join(KOK, '_adaylar.html');
fs.writeFileSync(sayfa, html);

const browser = await chromium.launch({ executablePath: CHROME });
const page = await browser.newPage({ viewport: { width: 1200, height: 900 }, deviceScaleFactor: 2 });
await page.goto(pathToFileURL(sayfa).href, { waitUntil: 'load' });
await page.waitForTimeout(400);
for (const a of A) {
  const el = await page.$(`[data-ikon="${a.kod}"]`);
  await el.screenshot({ path: path.join(KOK, a.kod + '.png') });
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
  <td><img src="${a.kod}.png" width="150" height="150"></td>
  <td><img src="${a.kod}.png" width="64" height="64"></td>
  <td><img src="${a.kod}.png" width="48" height="48"></td>
  <td><img src="${a.kod}.png" width="32" height="32"></td>
  <td><span class="acik"><img src="${a.kod}.png" width="32" height="32"></span></td>
  <td><div class="ad">${a.ad}</div><div class="no" style="max-width:380px">${a.not}</div></td>
</tr>`).join('')}</table>`;
const tsayfa = path.join(KOK, '_tablo.html');
fs.writeFileSync(tsayfa, tablo);
await page.goto(pathToFileURL(tsayfa).href, { waitUntil: 'load' });
await page.waitForTimeout(400);
await (await page.$('table')).screenshot({ path: path.join(KOK, '00-kiyas.png') });
await browser.close();
console.log(A.length + ' varyant -> ' + KOK);
