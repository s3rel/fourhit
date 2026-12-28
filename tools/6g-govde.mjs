/* FourHit 6g "Madalya" marka isareti - TEK KAYNAK.
 *
 * logo-madalya6.mjs ve ikon-magaza.mjs bunu kullanir; geometri
 * iki yerde kopyalanmaz. 512x512 viewBox icin ic SVG uretir.
 *
 * GEOMETRI (6x6; degistirmeden once oku):
 *   Govde dort tas = 4 satir, kuyruk +1 satir -> glif TAM 5 SATIR kaplar.
 *   6 satirin biri bos kalmak zorunda; bos satir EN USTE alindi, boylece
 *   kuyruk tablanin en alt satirinda oturur ve altin sutun alttan doludur.
 *   Yatayda glif 4 sutun; iki yana BIRER sutun dusuyor -> tam ortali.
 *
 *     ALTIN dizilimler, her biri TAM DORT tas:
 *       DIKEY   (4,1) (4,2) (4,3) (4,4)
 *       KOSEGEN (4,1) (3,2) (2,3) (1,4)
 *       YATAY   (1,4) (2,4) (3,4) (4,4)
 *     Kuyruk (4,5) RAKIBIN mercan tasidir, altin dizilime dahil DEGILDIR.
 *
 * DAIRE ICINE 6x6: dort kose hucresi dairenin disina tasiyor; cizilmez.
 */
export const P = {
  altin:  ['#ffeaa8', '#ffc93c', '#d2850a'],
  mercan: ['#ffb6c2', '#ff4d6d', '#b31639'],
};

let sayac = 0;
const yeni = () => 'f' + (++sayac);

/* ------------------------------------------------------------- geometri */
const N = 6, S = 68, R = 31, RD = 240;
const nk = ([c, r]) => [256 + (c - (N - 1) / 2) * S, 256 + (r - (N - 1) / 2) * S];
const uzak = (h) => { const [x, y] = nk(h); return Math.hypot(x - 256, y - 256); };

const DIKEY   = [[4, 1], [4, 2], [4, 3], [4, 4]];
const KOSEGEN = [[4, 1], [3, 2], [2, 3], [1, 4]];
const YATAY   = [[1, 4], [2, 4], [3, 4], [4, 4]];
const KUYRUK  = [4, 5];

const ALTIN = [];
for (const g of [DIKEY, KOSEGEN, YATAY])
  for (const h of g) if (!ALTIN.some((k) => k[0] === h[0] && k[1] === h[1])) ALTIN.push(h);

const TUM = [];
for (let c = 0; c < N; c++) for (let r = 0; r < N; r++) TUM.push([c, r]);
const var_ = (l, h) => l.some((k) => k[0] === h[0] && k[1] === h[1]);

const ICERDE = (h) => uzak(h) + R + 6 <= RD;
const BOS = TUM.filter((h) => !var_(ALTIN, h) && !var_([KUYRUK], h) && ICERDE(h));

for (const h of [...ALTIN, KUYRUK])
  if (!ICERDE(h)) throw new Error('glif tasi daire disinda: ' + h);

export const SAYIM = { yuva: BOS.length + ALTIN.length + 1, atilan: 36 - BOS.length - ALTIN.length - 1 };

const ciz = (l, fn) => l.map((h) => { const [x, y] = nk(h); return fn(x, y, h); }).join('');

/* ------------------------------------------------------------- parcalar */
function plaka(ust, alt, rx, o = {}) {
  const g = yeni();
  return `
  <defs><linearGradient id="p${g}" x1="0.12" y1="0" x2="0.72" y2="1">
    <stop offset="0" stop-color="${ust}"/><stop offset="1" stop-color="${alt}"/></linearGradient>
    <radialGradient id="i${g}" cx="${o.ix || '28%'}" cy="${o.iy || '22%'}" r="${o.ir || '82%'}">
      <stop offset="0" stop-color="#22d3ee" stop-opacity="${o.isik === undefined ? 0.22 : o.isik}"/>
      <stop offset="1" stop-color="#22d3ee" stop-opacity="0"/></radialGradient></defs>
  <rect width="512" height="512" rx="${rx}" fill="url(#p${g})"/>
  <rect width="512" height="512" rx="${rx}" fill="url(#i${g})"/>`;
}

function tas(cx, cy, r, p, o = {}) {
  const g = yeni();
  const halka = o.halka === undefined ? r * 0.13 : o.halka;
  return `
  <defs><radialGradient id="g${g}" cx="34%" cy="26%" r="78%">
    <stop offset="0" stop-color="${p[0]}"/><stop offset="0.48" stop-color="${p[1]}"/>
    <stop offset="1" stop-color="${p[2]}"/></radialGradient></defs>
  <circle cx="${cx}" cy="${cy}" r="${r}" fill="url(#g${g})"/>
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

/* ---------------------------------------------------------------- madalya */
export function madalya() {
  const g = yeni();
  const cent = Array.from({ length: 36 }, (_, i) => {
    const a = (i * Math.PI) / 18, u = RD - 13, v = RD - 5;
    return `<line x1="${256 + Math.cos(a) * u}" y1="${256 + Math.sin(a) * u}"
                  x2="${256 + Math.cos(a) * v}" y2="${256 + Math.sin(a) * v}"
                  stroke="#bdf4ff" stroke-opacity="0.3" stroke-width="3"/>`;
  }).join('');
  return `
  <defs><radialGradient id="m${g}" cx="36%" cy="24%" r="80%">
    <stop offset="0" stop-color="#2a9cc4"/><stop offset="0.62" stop-color="#0d4a64"/>
    <stop offset="1" stop-color="#062634"/></radialGradient></defs>
  <circle cx="256" cy="256" r="${RD}" fill="url(#m${g})"/>
  <circle cx="256" cy="256" r="${RD - 2}" fill="none" stroke="#bdf4ff"
          stroke-opacity="0.3" stroke-width="4"/>
  ${cent}
  ${ciz(BOS, (x, y) => yuva(x, y, R, '#04222f'))}
  ${ciz([KUYRUK], (x, y) => tas(x, y, R, P.mercan))}
  ${ciz(ALTIN, (x, y) => tas(x, y, R, P.altin))}`;
}

/* govde(o)
 *   rx         : plaka kose yaricapi. 112 = yuvarlatilmis kutucuk,
 *                0 = TAM KARE (iOS/Play Store; sistem kendi yuvarlar).
 *   plakaVar   : false -> yalniz madalya (Android adaptive ON katman).
 *   madalyaVar : false -> yalniz plaka (Android adaptive ARKA katman).
 *
 * DIKKAT: adaptive arka katmana govde() vermek madalyayi da basar; on
 * katmandaki kucuk madalya ile ust uste binip kenarda "disli" bir halka
 * birakir. Arka katman HER ZAMAN madalyaVar:false ile uretilir.
 */
export function govde(o = {}) {
  const rx = o.rx === undefined ? 112 : o.rx;
  const plakaVar = o.plakaVar !== false;
  const madalyaVar = o.madalyaVar !== false;
  return (plakaVar ? plaka('#0b3246', '#02090f', rx) : '') + (madalyaVar ? madalya() : '');
}

export function svg(o = {}) {
  return `<svg viewBox="0 0 512 512" width="512" height="512"
     xmlns="http://www.w3.org/2000/svg">${govde(o)}\n</svg>\n`;
}
