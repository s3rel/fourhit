/* FourHit - 5a "Derin" dilinin ALTI FARKLI KOMPOZISYONU.
 *
 *   node tools/logo-derin.mjs
 *
 * Sabit kalan: rakam geometrisi (asagi) + DERIN arenasinin turkuazi.
 * Degisen: tablanin var olup olmadigi, silueti, kadraj doluluk orani,
 * isik kurgusu, hareket. Hicbiri digerinin renk varyanti DEGIL.
 *
 * GEOMETRI (degistirmeden once oku):
 *   ALTIN dizilimler, her biri TAM DORT tas:
 *     DIKEY   (4,0) (4,1) (4,2) (4,3)
 *     KOSEGEN (4,0) (3,1) (2,2) (1,3)
 *     YATAY   (1,3) (2,3) (3,3) (4,3)
 *   Kuyruk (4,4) RAKIBIN mercan tasidir, altin dizilime dahil DEGILDIR.
 *   45 derecelik kol dort tasla tam uc satir iner; govdenin tepesi kolun
 *   tepesiyle ayni tas olmak zorunda, dolayisiyla kuyruk olmadan sekil
 *   UCGENE doner. Mercan tas sutunun en altinda, yani once oynanmis.
 *
 * Cikti: tasarim/logo/derin/
 */
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';

const req = createRequire('C:/Users/s3rel/asmipos/');
const { chromium } = req('playwright-core');
const CHROME = 'C:/Users/s3rel/AppData/Local/ms-playwright/chromium-1228/chrome-win64/chrome.exe';
const KOK = 'C:/Users/s3rel/fourhit/tasarim/logo/derin';
fs.mkdirSync(KOK, { recursive: true });

const P = {
  altin:  ['#ffeaa8', '#ffc93c', '#d2850a'],
  mercan: ['#ffb6c2', '#ff4d6d', '#b31639'],
};
let sayac = 0; const yeni = () => 'f' + (++sayac);

/* ------------------------------------------------------------- geometri */
const DIKEY   = [[4, 0], [4, 1], [4, 2], [4, 3]];
const KOSEGEN = [[4, 0], [3, 1], [2, 2], [1, 3]];
const YATAY   = [[1, 3], [2, 3], [3, 3], [4, 3]];
const KUYRUK  = [4, 4];
const N = 5;

const ALTIN = [];
for (const g of [DIKEY, KOSEGEN, YATAY])
  for (const h of g) if (!ALTIN.some((k) => k[0] === h[0] && k[1] === h[1])) ALTIN.push(h);

const TUM = [];
for (let c = 0; c < N; c++) for (let r = 0; r < N; r++) TUM.push([c, r]);
const var_ = (l, h) => l.some((k) => k[0] === h[0] && k[1] === h[1]);
const BOS = TUM.filter((h) => !var_(ALTIN, h) && !var_([KUYRUK], h));

/* kafes: hucre adimi S, tas yaricapi R -> konum fonksiyonu */
const kafes = (S) => ([c, r]) => [256 - 2 * S + c * S, 256 - 2 * S + r * S];
const ciz = (l, nk, fn) => l.map((h) => { const [x, y] = nk(h); return fn(x, y, h); }).join('');

/* ------------------------------------------------------------- parcalar */
function plaka(ust, alt, o = {}) {
  const g = yeni();
  return `
  <defs><linearGradient id="p${g}" x1="0.12" y1="0" x2="0.72" y2="1">
    <stop offset="0" stop-color="${ust}"/><stop offset="1" stop-color="${alt}"/></linearGradient>
    <radialGradient id="i${g}" cx="${o.ix || '28%'}" cy="${o.iy || '16%'}" r="${o.ir || '82%'}">
      <stop offset="0" stop-color="${o.isikRenk || '#22d3ee'}" stop-opacity="${o.isik === undefined ? 0.26 : o.isik}"/>
      <stop offset="1" stop-color="${o.isikRenk || '#22d3ee'}" stop-opacity="0"/></radialGradient></defs>
  <rect width="512" height="512" rx="112" fill="url(#p${g})"/>
  <rect width="512" height="512" rx="112" fill="url(#i${g})"/>`;
}

function tas(cx, cy, r, p, o = {}) {
  const g = yeni();
  const halka = o.halka === undefined ? r * 0.13 : o.halka;
  return `
  <defs><radialGradient id="g${g}" cx="34%" cy="26%" r="78%">
    <stop offset="0" stop-color="${p[0]}"/><stop offset="0.48" stop-color="${p[1]}"/>
    <stop offset="1" stop-color="${p[2]}"/></radialGradient></defs>
  <circle cx="${cx}" cy="${cy}" r="${r}" fill="url(#g${g})"${o.ek || ''}/>
  ${halka ? `<circle cx="${cx}" cy="${cy}" r="${r - halka / 2}" fill="none" stroke="${o.halkaRenk || '#04121c'}" stroke-width="${halka}"/>` : ''}
  <ellipse cx="${cx - r * 0.3}" cy="${cy - r * 0.36}" rx="${r * 0.27}" ry="${r * 0.2}"
           fill="#ffffff" opacity="${o.isik === undefined ? 0.5 : o.isik}"
           transform="rotate(-28 ${cx - r * 0.3} ${cy - r * 0.36})"/>`;
}

function yuva(cx, cy, r, koyu) {
  const g = yeni();
  return `
  <defs><radialGradient id="y${g}" cx="38%" cy="32%" r="80%">
    <stop offset="0" stop-color="#000000" stop-opacity="0.46"/>
    <stop offset="1" stop-color="#000000" stop-opacity="0.10"/></radialGradient></defs>
  <circle cx="${cx}" cy="${cy}" r="${r}" fill="${koyu}"/>
  <circle cx="${cx}" cy="${cy}" r="${r}" fill="url(#y${g})"/>
  <path d="M ${cx - r} ${cy} A ${r} ${r} 0 0 1 ${cx + r} ${cy}" fill="none"
        stroke="#ffffff" stroke-opacity="0.11" stroke-width="${r * 0.17}"/>`;
}

const A = [];
const ekle = (kod, ad, not, govde) => A.push({ kod, ad, not, govde });

/* ================================================================ 6a
 * KLASIK DERIN - kare tabla, ortalanmis, derinlemesine oyulmus yuvalar.
 * 5a'nin rotusu: tabla ici golge + ust kenardan gelen su isigi. */
{
  const S = 82, R = 34, PAD = 13, nk = kafes(S);
  const x = 256 - 2 * S - R - PAD, w = 4 * S + 2 * (R + PAD), g = yeni();
  ekle('6a-klasik', 'Klasik Derin',
    'Kare tabla ortada; yuvalar derinlemesine oyulmus, ust kenardan su isigi vuruyor.',
    `${plaka('#0e3a50', '#04121c', { isik: 0.26 })}
     <defs>
       <linearGradient id="t${g}" x1="0.1" y1="0" x2="0.45" y2="1">
         <stop offset="0" stop-color="#2189ad"/><stop offset="1" stop-color="#072f42"/></linearGradient>
       <linearGradient id="s${g}" x1="0" y1="0" x2="0" y2="1">
         <stop offset="0" stop-color="#8ef0ff" stop-opacity="0.34"/>
         <stop offset="0.35" stop-color="#8ef0ff" stop-opacity="0"/></linearGradient>
     </defs>
     <rect x="${x}" y="${x}" width="${w}" height="${w}" rx="42" fill="url(#t${g})"/>
     <rect x="${x}" y="${x}" width="${w}" height="${w}" rx="42" fill="url(#s${g})"/>
     <rect x="${x + 1.5}" y="${x + 1.5}" width="${w - 3}" height="${w - 3}" rx="41"
           fill="none" stroke="#bdf4ff" stroke-opacity="0.26" stroke-width="3"/>
     ${ciz(BOS, nk, (px, py) => yuva(px, py, R, '#05202c'))}
     ${ciz([KUYRUK], nk, (px, py) => tas(px, py, R, P.mercan))}
     ${ciz(ALTIN, nk, (px, py) => tas(px, py, R, P.altin))}`);
}

/* ================================================================ 6b
 * DUSUS - tabla asagi kaymis, ustte bos dusurme serid. Rakibin mercan
 * tasi sol sutundan asagi dusuyor; inecegi yuvada hedef halkasi var. */
{
  const S = 70, R = 29, PAD = 10, nk = kafes(S);
  const KAY = 34;                               /* tablayi asagi kaydir */
  const nkk = (h) => { const [a, b] = nk(h); return [a, b + KAY]; };
  const x = 256 - 2 * S - R - PAD, w = 4 * S + 2 * (R + PAD), g = yeni();
  const [dx] = nkk([0, 0]);                     /* bos sol sutun */
  const [, hy] = nkk([0, 4]);                   /* inecegi yuva */
  const dy = 78, DR = 33;
  ekle('6b-dusus', 'Düşüş',
    'Tabla asagi alindi, ustte dusurme seridi acildi. Rakibin tasi sol sutundan iniyor, inecegi yuva isaretli.',
    `${plaka('#0e3a50', '#04121c', { isik: 0.24, iy: '8%' })}
     <defs>
       <linearGradient id="t${g}" x1="0.1" y1="0" x2="0.45" y2="1">
         <stop offset="0" stop-color="#2189ad"/><stop offset="1" stop-color="#072f42"/></linearGradient>
       <linearGradient id="iz${g}" x1="0" y1="0" x2="0" y2="1">
         <stop offset="0" stop-color="#ff4d6d" stop-opacity="0"/>
         <stop offset="1" stop-color="#ff4d6d" stop-opacity="0.6"/></linearGradient>
     </defs>
     <path d="M ${dx - DR * 0.30} 12 L ${dx + DR * 0.30} 12
              L ${dx + DR * 0.93} ${dy + 4} L ${dx - DR * 0.93} ${dy + 4} Z"
           fill="url(#iz${g})"/>
     ${tas(dx, dy, DR, P.mercan)}
     <rect x="${x}" y="${x + KAY}" width="${w}" height="${w}" rx="38" fill="url(#t${g})"/>
     <rect x="${x + 1.5}" y="${x + KAY + 1.5}" width="${w - 3}" height="${w - 3}" rx="37"
           fill="none" stroke="#bdf4ff" stroke-opacity="0.24" stroke-width="3"/>
     ${ciz(BOS, nkk, (px, py) => yuva(px, py, R, '#05202c'))}
     <circle cx="${dx}" cy="${hy}" r="${R - 4}" fill="none" stroke="#ff4d6d"
             stroke-opacity="0.55" stroke-width="3.5" stroke-dasharray="7 7"/>
     ${ciz([KUYRUK], nkk, (px, py) => tas(px, py, R, P.mercan))}
     ${ciz(ALTIN, nkk, (px, py) => tas(px, py, R, P.altin))}`);
}

/* ================================================================ 6c
 * KAZANAN HAT - tabla neredeyse karanlik, uc altin dizilim isiyan
 * kapsul seritler halinde; bos yuvalar silinmis gibi. Kazanma ani. */
{
  const S = 82, R = 34, nk = kafes(S), g = yeni();
  const hat = (l, o) => {
    const [a, b] = nk(l[0]), [c, d] = nk(l[l.length - 1]);
    return `<line x1="${a}" y1="${b}" x2="${c}" y2="${d}" stroke="#ffc93c"
             stroke-opacity="${o}" stroke-width="${R * 2.05}" stroke-linecap="round"/>`;
  };
  ekle('6c-kazanan', 'Kazanan Hat',
    'Tabla karanliga cekildi, uc altin dizilim isiyan kapsul serit olarak one cikti. Kazanma ani.',
    `${plaka('#072b3c', '#02080f', { isik: 0.2, iy: '46%', ir: '66%' })}
     <defs><filter id="b${g}" x="-45%" y="-45%" width="190%" height="190%">
       <feGaussianBlur stdDeviation="17"/></filter></defs>
     <g filter="url(#b${g})">${hat(DIKEY, 0.5)}${hat(KOSEGEN, 0.5)}${hat(YATAY, 0.5)}</g>
     ${hat(DIKEY, 0.16)}${hat(KOSEGEN, 0.16)}${hat(YATAY, 0.16)}
     ${ciz(BOS, nk, (px, py) => `
       <circle cx="${px}" cy="${py}" r="${R}" fill="#061b26" fill-opacity="0.82"/>
       <circle cx="${px}" cy="${py}" r="${R - 1.5}" fill="none"
               stroke="#22d3ee" stroke-opacity="0.13" stroke-width="3"/>`)}
     ${ciz([KUYRUK], nk, (px, py) => tas(px, py, R, P.mercan, { isik: 0.34, halkaRenk: '#02080f' }))}
     ${ciz(ALTIN, nk, (px, py) => tas(px, py, R, P.altin, { halkaRenk: '#02080f' }))}`);
}

/* ================================================================ 6d
 * TAM KADRAJ - ayri tabla yok; kafes dogrudan karonun kendisine oyuldu.
 * Taslar en buyuk hali, kenara dayali. Kucuk boyda en net okunan. */
{
  const S = 92, R = 38, nk = kafes(S);
  ekle('6d-tam-kadraj', 'Tam Kadraj',
    'Ayri tabla yok: kafes dogrudan karonun kendisine oyuldu. Taslar en buyuk hali, 32 pikselde en net okunan stil.',
    `${plaka('#15607e', '#04121c', { isik: 0.3, ix: '24%', iy: '12%' })}
     ${ciz(BOS, nk, (px, py) => yuva(px, py, R, '#04161f'))}
     ${ciz([KUYRUK], nk, (px, py) => tas(px, py, R, P.mercan))}
     ${ciz(ALTIN, nk, (px, py) => tas(px, py, R, P.altin))}
     <rect x="2" y="2" width="508" height="508" rx="110" fill="none"
           stroke="#9fe9ff" stroke-opacity="0.22" stroke-width="4"/>`);
}

/* ================================================================ 6e
 * SU - kafes yok. Rakam derin suda asili; isik huzmeleri ve kabarciklar.
 * En sade siluet, en "arena" duran kurgu. */
{
  const S = 86, R = 36, nk = kafes(S), g = yeni();
  const huzme = (hx, w1, w2, o) => `
    <path d="M ${hx} -20 L ${hx + w1} -20 L ${hx + w2 + 150} 560 L ${hx + 130} 560 Z"
          fill="#9fe9ff" opacity="${o}"/>`;
  const kabarcik = (cx, cy, r, o) => `
    <circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="#bdf4ff"
            stroke-opacity="${o}" stroke-width="${Math.max(1.6, r * 0.3)}"/>`;
  ekle('6e-su', 'Su',
    'Kafes tamamen kaldirildi: rakam derin suda asili. Isik huzmeleri ve kabarciklar DERIN arenasini anlatiyor.',
    `<defs><linearGradient id="d${g}" x1="0.2" y1="0" x2="0.6" y2="1">
       <stop offset="0" stop-color="#1b7ea0"/><stop offset="0.52" stop-color="#07344a"/>
       <stop offset="1" stop-color="#020a12"/></linearGradient>
       <clipPath id="c${g}"><rect width="512" height="512" rx="112"/></clipPath></defs>
     <rect width="512" height="512" rx="112" fill="url(#d${g})"/>
     <g clip-path="url(#c${g})">
       ${huzme(54, 52, -34, 0.085)}${huzme(196, 30, -60, 0.065)}${huzme(330, 64, -40, 0.05)}
       ${kabarcik(96, 404, 9, 0.3)}${kabarcik(130, 448, 5, 0.26)}${kabarcik(72, 336, 4, 0.22)}
       ${kabarcik(424, 120, 7, 0.24)}${kabarcik(392, 76, 4, 0.2)}
     </g>
     ${ciz([KUYRUK], nk, (px, py) => tas(px, py, R, P.mercan, { halka: R * 0.1, halkaRenk: '#041620' }))}
     ${ciz(ALTIN, nk, (px, py) => tas(px, py, R, P.altin, { halka: R * 0.1, halkaRenk: '#041620' }))}`);
}

/* ================================================================ 6f
 * MADALYA - tabla daire. Kare karonun icinde yuvarlak siluet, disinda
 * cizik halka. Turnuva/sira rozeti diline en yakin kurgu. */
{
  const S = 68, R = 28, nk = kafes(S), g = yeni();
  const RD = 240;
  const cent = Array.from({ length: 36 }, (_, i) => {
    const a = (i * Math.PI) / 18, u = RD - 13, v = RD - 5;
    return `<line x1="${256 + Math.cos(a) * u}" y1="${256 + Math.sin(a) * u}"
                  x2="${256 + Math.cos(a) * v}" y2="${256 + Math.sin(a) * v}"
                  stroke="#bdf4ff" stroke-opacity="0.3" stroke-width="3"/>`;
  }).join('');
  ekle('6f-madalya', 'Madalya',
    'Tabla daireye dondu: kare karonun icinde yuvarlak siluet, cevresinde centikli halka. Turnuva rozeti dili.',
    `${plaka('#0b3246', '#02090f', { isik: 0.22, iy: '22%' })}
     <defs><radialGradient id="m${g}" cx="36%" cy="24%" r="80%">
       <stop offset="0" stop-color="#2a9cc4"/><stop offset="0.62" stop-color="#0d4a64"/>
       <stop offset="1" stop-color="#062634"/></radialGradient></defs>
     <circle cx="256" cy="256" r="${RD}" fill="url(#m${g})"/>
     <circle cx="256" cy="256" r="${RD - 2}" fill="none" stroke="#bdf4ff"
             stroke-opacity="0.3" stroke-width="4"/>
     ${cent}
     ${ciz(BOS, nk, (px, py) => yuva(px, py, R, '#04222f'))}
     ${ciz([KUYRUK], nk, (px, py) => tas(px, py, R, P.mercan))}
     ${ciz(ALTIN, nk, (px, py) => tas(px, py, R, P.altin))}`);
}

/* ---------------------------------------------------------------- render */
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
  <td><img src="${a.kod}.png" width="32" height="32"></td>
  <td><span class="acik"><img src="${a.kod}.png" width="40" height="40"></span></td>
  <td><div class="ad">${a.ad}</div><div class="no" style="max-width:360px">${a.not}</div></td>
</tr>`).join('')}</table>`;
fs.writeFileSync(path.join(KOK, '_tablo.html'), tablo);
await page.goto(pathToFileURL(path.join(KOK, '_tablo.html')).href, { waitUntil: 'load' });
await page.waitForTimeout(400);
await (await page.$('table')).screenshot({ path: path.join(KOK, '00-kiyas.png') });
await browser.close();
console.log(A.length + ' kompozisyon -> ' + KOK);
