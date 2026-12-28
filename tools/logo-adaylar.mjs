/* FourHit - 10 logo/ikon adayi uretir.
 *
 *   node tools/logo-adaylar.mjs
 *
 * Her aday 512x512 SVG olarak kurulur, Chromium ile 2x (1024) PNG'ye alinir.
 * Cikti: tasarim/logo/
 */
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';

const req = createRequire('C:/Users/s3rel/asmipos/');
const { chromium } = req('playwright-core');
const CHROME = 'C:/Users/s3rel/AppData/Local/ms-playwright/chromium-1228/chrome-win64/chrome.exe';
const KOK = 'C:/Users/s3rel/fourhit/tasarim/logo';
fs.mkdirSync(KOK, { recursive: true });

/* ---------------------------------------------------------------- palet */
const P = {
  altin:  ['#ffeaa8', '#ffc93c', '#d2850a'],
  mercan: ['#ffb6c2', '#ff4d6d', '#b31639'],
  okyanus:['#aef4ff', '#22d3ee', '#07748f'],
  mor:    ['#eecaff', '#c15cff', '#6b1cb5'],
  gumus:  ['#ffffff', '#dfe7f5', '#8f9dc2'],
  yosun:  ['#c9f9da', '#4ade80', '#13803c'],
};
const GECE = '#0b1020';

let sayac = 0;
const yeni = () => 'x' + (++sayac);

/* Tas: radyal gecisli disk + koyu halka + ust isik */
function tas(cx, cy, r, p, o = {}) {
  const g = yeni();
  const halka = o.halka === undefined ? r * 0.13 : o.halka;
  const hr = o.halkaRenk || GECE;
  return `
  <defs><radialGradient id="g${g}" cx="34%" cy="26%" r="78%">
    <stop offset="0" stop-color="${p[0]}"/>
    <stop offset="0.48" stop-color="${p[1]}"/>
    <stop offset="1" stop-color="${p[2]}"/></radialGradient></defs>
  <circle cx="${cx}" cy="${cy}" r="${r}" fill="url(#g${g})"/>
  ${halka ? `<circle cx="${cx}" cy="${cy}" r="${r - halka / 2}" fill="none" stroke="${hr}" stroke-width="${halka}"/>` : ''}
  <ellipse cx="${cx - r * 0.3}" cy="${cy - r * 0.36}" rx="${r * 0.27}" ry="${r * 0.2}"
           fill="#ffffff" opacity="${o.isik === undefined ? 0.5 : o.isik}"
           transform="rotate(-28 ${cx - r * 0.3} ${cy - r * 0.36})"/>`;
}

/* Bos yuva: oyulmus delik */
function yuva(cx, cy, r, koyu = '#07123f') {
  const g = yeni();
  return `
  <defs><radialGradient id="y${g}" cx="38%" cy="32%" r="80%">
    <stop offset="0" stop-color="#000000" stop-opacity="0.55"/>
    <stop offset="1" stop-color="#000000" stop-opacity="0.18"/></radialGradient></defs>
  <circle cx="${cx}" cy="${cy}" r="${r}" fill="${koyu}"/>
  <circle cx="${cx}" cy="${cy}" r="${r}" fill="url(#y${g})"/>
  <path d="M ${cx - r} ${cy} A ${r} ${r} 0 0 1 ${cx + r} ${cy}" fill="none"
        stroke="#ffffff" stroke-opacity="0.10" stroke-width="${r * 0.16}"/>`;
}

/* Zemin plakasi */
function plaka(ust, alt, o = {}) {
  const g = yeni();
  return `
  <defs><linearGradient id="p${g}" x1="0.12" y1="0" x2="0.72" y2="1">
    <stop offset="0" stop-color="${ust}"/><stop offset="1" stop-color="${alt}"/></linearGradient>
    <radialGradient id="i${g}" cx="${o.ix || '28%'}" cy="${o.iy || '16%'}" r="${o.ir || '82%'}">
      <stop offset="0" stop-color="${o.isikRenk || '#ffffff'}" stop-opacity="${o.isik || 0.16}"/>
      <stop offset="1" stop-color="${o.isikRenk || '#ffffff'}" stop-opacity="0"/></radialGradient></defs>
  <rect width="512" height="512" rx="112" fill="url(#p${g})"/>
  <rect width="512" height="512" rx="112" fill="url(#i${g})"/>`;
}

/* Isin: merkezden disa konik parlama */
function isin(cx, cy, ic, dis, aci, kalinlik, renk, opak) {
  const r = (a) => (a * Math.PI) / 180;
  const ux = Math.cos(r(aci)), uy = Math.sin(r(aci));
  const vx = -uy, vy = ux;
  const k = kalinlik / 2;
  const p1 = [cx + ux * ic + vx * k, cy + uy * ic + vy * k];
  const p2 = [cx + ux * ic - vx * k, cy + uy * ic - vy * k];
  const p3 = [cx + ux * dis - vx * k * 0.3, cy + uy * dis - vy * k * 0.3];
  const p4 = [cx + ux * dis + vx * k * 0.3, cy + uy * dis + vy * k * 0.3];
  return `<path d="M ${p1} L ${p2} L ${p3} L ${p4} Z" fill="${renk}" opacity="${opak}"
           stroke="${renk}" stroke-opacity="${opak}" stroke-width="6" stroke-linejoin="round"/>`;
}

/* ------------------------------------------------------------- adaylar */
const A = [];
const ekle = (kod, ad, not, govde) => A.push({ kod, ad, not, govde });

/* 01 — CAPRAZ VURUS: mevcut markanin olgunlasmis hali */
ekle('01-capraz-vurus', 'Çapraz Vuruş',
  'Mevcut ikonun olgun hâli: dört altın taş köşegeni kurar, sonuncusu yere oturma anında parlar.',
  `${plaka('#3f72ff', '#091d72')}
   ${[[136, 150], [216, 230], [296, 310]].map(([x, y]) => tas(x, y, 52, P.altin)).join('')}
   ${yuva(376, 150, 52)}${tas(376, 150, 52, P.mercan)}
   <circle cx="376" cy="390" r="78" fill="none" stroke="#ffffff" stroke-opacity="0.26" stroke-width="7"/>
   <circle cx="376" cy="390" r="96" fill="none" stroke="#ffc93c" stroke-opacity="0.18" stroke-width="5"/>
   ${tas(376, 390, 56, P.altin)}`);

/* 02 — DUSEN TAS: oyunun hareketi */
ekle('02-dusen-tas', 'Düşen Taş',
  'Oyunun hareketi: taş düşerken ardında üç halka bırakıyor — hem hareket hem dört.',
  `${plaka('#1b2757', '#060a1a', { isik: 0.14 })}
   <g fill="none" stroke="#ffc93c">
     <circle cx="256" cy="118" r="40" stroke-width="8" stroke-opacity="0.22"/>
     <circle cx="256" cy="198" r="52" stroke-width="10" stroke-opacity="0.38"/>
     <circle cx="256" cy="284" r="66" stroke-width="12" stroke-opacity="0.58"/>
   </g>
   <ellipse cx="256" cy="452" rx="134" ry="18" fill="#ffc93c" opacity="0.22"/>
   ${tas(256, 382, 88, P.altin)}`);

/* 03 — DORT: rakamin kendisi */
ekle('03-dort', 'Dört',
  'Rakamın kendisi. 16 pikselde bile ne oynadığını söyler; sayacın içindeki mercan taş oyunu hatırlatır.',
  `${plaka('#3663f5', '#0a1a66')}
   <g transform="translate(-6,0)">
     <path d="M 236 96 L 304 96 L 200 300 L 128 300 Z" fill="#ffd964" stroke="#ffd964"
           stroke-width="18" stroke-linejoin="round"/>
     <rect x="118" y="276" width="278" height="64" rx="18" fill="#ffd964"/>
     <rect x="292" y="96" width="68" height="326" rx="20" fill="#ffd964"/>
     <path d="M 236 96 L 304 96 L 200 300 L 128 300 Z" fill="none" stroke="#ffffff"
           stroke-opacity="0.22" stroke-width="4"/>
     ${tas(248, 232, 34, P.mercan, { isik: 0.4 })}
   </g>`);

/* 04 — VURUS: adin ikinci yarisi */
ekle('04-vurus', 'Vuruş',
  'Adın ikinci yarısı: taş yere çarpıyor. LAV arenasının bakır paleti, şok dalgası ve kıvılcımlar.',
  `${plaka('#4d1707', '#0b0504', { isikRenk: '#ff8a1e', isik: 0.46, ix: '50%', iy: '70%', ir: '62%' })}
   ${[[196, 176], [228, 150], [270, 148], [308, 172], [240, 128]]
      .map(([a, u], i) => isin(256, 306, 110, 110 + u, a, 30, '#ffb13c', 0.62)).join('')}
   <rect x="44" y="392" width="424" height="16" rx="8" fill="#ffb13c" opacity="0.30"/>
   <ellipse cx="256" cy="400" rx="196" ry="22" fill="none" stroke="#ff9a2b" stroke-opacity="0.32" stroke-width="7"/>
   <ellipse cx="256" cy="400" rx="124" ry="14" fill="none" stroke="#ffd36b" stroke-opacity="0.55" stroke-width="8"/>
   <g transform="translate(256,318) scale(1.06,0.94) translate(-256,-318)">${tas(256, 318, 94, P.altin)}</g>`);

/* 05 — SILUET: her oyunda degisen tabla */
ekle('05-tabla-silueti', 'Tabla Silueti',
  'Oyunun asıl farkı: tabla her oyunda şekil değiştirir. Piramit siluetinin orta sütununda dört taş.',
  `${plaka('#0e3a50', '#04121c', { isikRenk: '#22d3ee', isik: 0.24 })}
   <defs><linearGradient id="tb" x1="0" y1="0" x2="0.3" y2="1">
     <stop offset="0" stop-color="#2189ad"/><stop offset="1" stop-color="#093b52"/></linearGradient></defs>
   <path d="M 208 99 L 304 99 L 304 181 L 400 181 L 400 427 L 112 427 L 112 181 L 208 181 Z"
         fill="url(#tb)" stroke="url(#tb)" stroke-width="24" stroke-linejoin="round"/>
   ${[[160, 222], [352, 222], [160, 304], [352, 304], [160, 386], [352, 386]]
      .map(([x, y]) => yuva(x, y, 38, '#05202c')).join('')}
   ${[140, 222, 304, 386].map((y) => tas(256, y, 40, P.altin)).join('')}`);

/* 06 — KUPA: gunluk turnuva ve 30 kupalik koleksiyon */
ekle('06-kupa', 'Kupa',
  'Günlük turnuva ve 30 kupalık koleksiyon kimliği. Kâsenin üstündeki dört delik oyunu söyler.',
  `${plaka('#191307', '#040404', { isikRenk: '#ffc93c', isik: 0.30, ix: '50%', iy: '34%', ir: '70%' })}
   <defs><linearGradient id="ku" x1="0.1" y1="0" x2="0.8" y2="1">
     <stop offset="0" stop-color="#ffeaa8"/><stop offset="0.45" stop-color="#ffc327"/>
     <stop offset="1" stop-color="#b8740a"/></linearGradient></defs>
   <path d="M 142 126 C 96 126 92 232 152 248" fill="none" stroke="url(#ku)" stroke-width="26" stroke-linecap="round"/>
   <path d="M 370 126 C 416 126 420 232 360 248" fill="none" stroke="url(#ku)" stroke-width="26" stroke-linecap="round"/>
   <path d="M 146 112 L 366 112 L 348 256 Q 256 330 164 256 Z" fill="url(#ku)"/>
   <rect x="236" y="306" width="40" height="52" fill="url(#ku)"/>
   <path d="M 172 356 L 340 356 L 322 396 L 190 396 Z" fill="url(#ku)"/>
   <rect x="156" y="396" width="200" height="38" rx="14" fill="url(#ku)"/>
   ${[188, 232, 276, 320].map((x) => `<circle cx="${x}" cy="172" r="18" fill="#241603" opacity="0.82"/>`).join('')}
   <path d="M 160 118 L 180 118 L 172 244 Q 166 240 164 236 Z" fill="#ffffff" opacity="0.30"/>`);

/* 07 — DUELLO: iki renk karsi karsiya */
ekle('07-duello', 'Düello',
  'Online ve iki kişilik mod: iki renk karşı karşıya, aradaki kıvılcım çarpışma anı.',
  `${plaka('#1a2454', '#070b1c')}
   <path d="M 0 512 L 512 0 L 512 512 Z" fill="#000000" opacity="0.22"/>
   ${tas(160, 256, 92, P.altin)}
   ${tas(352, 256, 92, P.mercan)}
   <path d="M 256 150 L 274 238 L 352 256 L 274 274 L 256 362 L 238 274 L 160 256 L 238 238 Z"
         fill="#ffffff" opacity="0.92"/>
   <circle cx="256" cy="256" r="34" fill="#ffffff" opacity="0.5"/>`);

/* 08 — DORT KARE: en sade sistem */
ekle('08-dort-kare', 'Dört Kare',
  'En sade aday: dört kare, biri kazanan. Küçük boyda hiç dağılmaz, menüde ve avatarda temiz durur.',
  `${plaka('#223065', '#080c1e')}
   ${[[84, 84], [278, 84], [84, 278]].map(([x, y]) => `
     <rect x="${x}" y="${y}" width="150" height="150" rx="46" fill="#5a70c2"/>
     <rect x="${x + 10}" y="${y + 10}" width="130" height="64" rx="32" fill="#ffffff" opacity="0.10"/>`).join('')}
   <defs><linearGradient id="dk" x1="0.1" y1="0" x2="0.8" y2="1">
     <stop offset="0" stop-color="#ffe08a"/><stop offset="0.5" stop-color="#ffc93c"/>
     <stop offset="1" stop-color="#d2850a"/></linearGradient></defs>
   <rect x="278" y="278" width="150" height="150" rx="46" fill="url(#dk)"/>
   <path d="M 300 428 L 428 300 L 428 352 L 352 428 Z" fill="#ffffff" opacity="0.22"/>`);

/* 09 — F4: kisa monogram */
ekle('09-f4-monogram', 'F4 Monogramı',
  'Kısa isim: FourHit → F4. Avatar, profil rozeti ve favicon için; ad yazmadan da tanınır.',
  `${plaka('#3663f5', '#0a1a66')}
   <g transform="translate(-14,0)">
     <rect x="118" y="112" width="62" height="292" rx="18" fill="#e7edfb"/>
     <rect x="118" y="112" width="156" height="60" rx="18" fill="#e7edfb"/>
     <rect x="118" y="212" width="124" height="56" rx="16" fill="#e7edfb"/>
     <path d="M 340 112 L 400 112 L 306 290 L 246 290 Z" fill="#ffd964"
           stroke="#ffd964" stroke-width="14" stroke-linejoin="round"/>
     <rect x="246" y="272" width="196" height="56" rx="16" fill="#ffd964"/>
     <rect x="378" y="112" width="60" height="292" rx="18" fill="#ffd964"/>
   </g>`);

/* 10 — ALTIN SERIT: negatif alan */
ekle('10-altin-serit', 'Altın Şerit',
  'Kazanan dizilim tek bir şerit; dört taş şeridin içinden oyulmuş. Siyah-altın, 16 pikselde bile ayakta.',
  `${plaka('#1b1609', '#050505', { isikRenk: '#ffc93c', isik: 0.22 })}
   <defs>
     <linearGradient id="as" x1="0" y1="1" x2="1" y2="0">
       <stop offset="0" stop-color="#b8740a"/><stop offset="0.45" stop-color="#ffd257"/>
       <stop offset="1" stop-color="#ffeaa8"/></linearGradient>
     <mask id="asm">
       <rect x="68" y="214" width="376" height="84" rx="42" fill="#ffffff"
             transform="rotate(-38 256 256)"/>
       ${[[157, 334], [223, 282], [289, 230], [355, 178]]
         .map(([x, y]) => `<circle cx="${x}" cy="${y}" r="29" fill="#000000"/>`).join('')}
     </mask>
   </defs>
   <rect width="512" height="512" fill="url(#as)" mask="url(#asm)"/>
   <rect x="68" y="214" width="376" height="84" rx="42" fill="none" stroke="#ffc93c"
         stroke-opacity="0.22" stroke-width="10" transform="rotate(-38 256 256)"/>`);

/* ---------------------------------------------------------------- HTML */
const html = `<!doctype html><meta charset="utf-8">
<style>body{margin:0;background:#1a1a1a;display:flex;flex-wrap:wrap;gap:24px;padding:24px}
.k{width:512px;height:512px}</style>
${A.map((a) => `<div class="k" data-ikon="${a.kod}">
  <svg viewBox="0 0 512 512" width="512" height="512" xmlns="http://www.w3.org/2000/svg">${a.govde}</svg>
</div>`).join('\n')}`;
const sayfa = path.join(KOK, '_adaylar.html');
fs.writeFileSync(sayfa, html);

/* -------------------------------------------------------------- render */
const browser = await chromium.launch({ executablePath: CHROME });
const page = await browser.newPage({ viewport: { width: 1200, height: 900 }, deviceScaleFactor: 2 });
await page.goto(pathToFileURL(sayfa).href, { waitUntil: 'load' });
await page.waitForTimeout(400);

for (const a of A) {
  const el = await page.$(`[data-ikon="${a.kod}"]`);
  const dosya = path.join(KOK, a.kod + '.png');
  await el.screenshot({ path: dosya });
  console.log('  ' + a.kod + '.png  ' + Math.round(fs.statSync(dosya).size / 1024) + ' KB');
}

/* kiyas tablosu: 160 / 48 / 32 px, acik ve koyu zeminde */
const tablo = `<!doctype html><meta charset="utf-8">
<style>
 body{margin:0;background:#0f1320;color:#e7edfb;font:14px/1.4 "Segoe UI",system-ui,sans-serif;padding:28px}
 table{border-collapse:collapse}
 td{padding:10px 14px;vertical-align:middle;border-bottom:1px solid #222a44}
 .ad{font-weight:700;font-size:17px;white-space:nowrap}
 .no{color:#8f9dc2;font-size:12px}
 .acik{background:#f2f4fa;border-radius:10px;padding:8px}
 img{display:block;border-radius:22%}
 img.s48{border-radius:22%}
</style>
<table>
${A.map((a, i) => `<tr>
  <td class="no">${String(i + 1).padStart(2, '0')}</td>
  <td><img src="${a.kod}.png" width="150" height="150"></td>
  <td><img src="${a.kod}.png" width="48" height="48" class="s48"></td>
  <td><img src="${a.kod}.png" width="32" height="32" class="s48"></td>
  <td><span class="acik"><img src="${a.kod}.png" width="32" height="32" class="s48"></span></td>
  <td><div class="ad">${a.ad}</div><div class="no" style="max-width:360px">${a.not}</div></td>
</tr>`).join('')}
</table>`;
const tsayfa = path.join(KOK, '_tablo.html');
fs.writeFileSync(tsayfa, tablo);
await page.goto(pathToFileURL(tsayfa).href, { waitUntil: 'load' });
await page.waitForTimeout(400);
const t = await page.$('table');
await t.screenshot({ path: path.join(KOK, '00-kiyas-tablosu.png') });
console.log('  00-kiyas-tablosu.png');

await browser.close();
console.log(A.length + ' aday uretildi -> ' + KOK);
