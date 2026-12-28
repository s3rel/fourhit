/* FourHit - magaza ikonlari + ana ekran / magaza listesi onizlemesi.
 *
 *   node tools/ikon-magaza.mjs
 *
 * NEDEN AYRI DOSYA: tasarim/logo/madalya6/ ciktilarinin kosesi SAYDAM
 * (rx=112). Magazalar bunu istemez:
 *   - App Store: 1024x1024, TAM KARE, yuvarlak kose YOK, ALFA KANALI YOK.
 *     Pikseller opak olsa bile kanalin varligi "Invalid large app icon"
 *     hatasi verir -> tools/ikon.js icindeki png(t,{alfasiz:true}) ile
 *     renk turu 2 (RGB) olarak yeniden kodlaniyor.
 *   - Play Store: 512x512, tam kare, 32 bit PNG. Yuvarlamayi Play yapar.
 *   - Android adaptive: 432x432 iki katman. Maske tuvalin ORTA 72/108'ine
 *     uygulanir -> daire maskenin capi 432*72/108 = 288 px. On katmandaki
 *     madalya tam 288 px cizilir (512'lik tuval x0.6), boylece daire
 *     maskede kenardan kenara oturur, squircle maskede plaka kosesi gorunur.
 *
 * Cikti: tasarim/logo/magaza/
 */
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import { govde } from './6g-govde.mjs';

const req = createRequire('C:/Users/s3rel/fourhit/tools/');
const { chromium } = req('playwright-core');
const { png } = req('./ikon.js');
const CHROME = 'C:/Users/s3rel/AppData/Local/ms-playwright/chromium-1228/chrome-win64/chrome.exe';
const KOK = 'C:/Users/s3rel/fourhit/tasarim/logo/magaza';
fs.mkdirSync(KOK, { recursive: true });

const sayfa = (ic, zemin = 'transparent') => `<!doctype html><meta charset="utf-8">
<style>html,body{margin:0;background:${zemin};
 font-family:"Segoe UI",system-ui,-apple-system,sans-serif}</style>${ic}`;

/* kutu(rx, olcek, o)
 * DIKKAT: olcek YALNIZ madalyaya uygulanir. Plakayi da olcekleyince
 * 512'lik tuvalin kenarinda saydam serit kaliyor ve element screenshot'i
 * oraya sayfa zeminini basiyor -> ikonun etrafinda BEYAZ CERCEVE. */
const kutu = (rx, olcek = 1, o = {}) => {
  const plakaVar = o.plakaVar !== false;
  const madalyaVar = o.madalyaVar !== false;
  const d = 256 * (1 - olcek);
  return `
<svg viewBox="0 0 512 512" width="512" height="512" xmlns="http://www.w3.org/2000/svg">
  ${plakaVar ? govde({ rx, madalyaVar: false }) : ''}
  ${madalyaVar ? `<g transform="translate(${d},${d}) scale(${olcek})">
    ${govde({ plakaVar: false })}</g>` : ''}
</svg>`;
};

/* ON KATMAN OLCEGI: 512'lik tuval 432'ye rasterleniyor; daire maskenin capi
 * 432*72/108 = 288 px. Madalya capi 480 -> 480*olcek*(432/512) = 288
 * olmasi icin olcek = 288*512/(432*480) = 0.7111. */
const ON_OLCEK = (288 * 512) / (432 * 480);

const browser = await chromium.launch({
  executablePath: CHROME, args: ['--allow-file-access-from-files'] });

async function cek(ad, ic, sec, boy, o = {}) {
  const dosya = path.join(KOK, '_' + ad + '.html');
  fs.writeFileSync(dosya, sayfa(ic, o.zemin));
  const s = await browser.newPage({
    viewport: { width: o.vw || 760, height: o.vh || 900 },
    deviceScaleFactor: o.dsf === undefined ? boy / 512 : o.dsf });
  await s.goto(pathToFileURL(dosya).href, { waitUntil: 'load' });
  await s.waitForTimeout(280);
  const hedef = path.join(KOK, ad + '.png');
  await (await s.$(sec)).screenshot({ path: hedef, omitBackground: !!o.saydam });
  await s.close();
  console.log(`  ${ad}.png   ${(fs.statSync(hedef).size / 1024).toFixed(0)} KB`);
  return hedef;
}

/* ------------------------------------------------- 1) magaza ikonlari */
/* MAGAZA KARESI: madalya capi 480/512 = %94 idi; iOS squircle maskesi
 * kenarlarda diski kirpiyordu. 0.90 ile cap 432/512 = %84 -> maskeye
 * degmiyor, kenarda nefes payi kaliyor. */
const kare = `<div id="i" style="width:512px;height:512px">${kutu(0, 0.90)}</div>`;
await cek('play-store-512', kare, '#i', 512);
const iosGecici = await cek('_ios-ham', kare, '#i', 1024);

/* App Store: alfa kanalini tumden cikar (projenin kendi kodlayicisi) */
{
  const p = await browser.newPage();
  await p.goto(pathToFileURL(path.join(KOK, '__ios-ham.html')).href);
  const b64 = await p.evaluate(async (url) => {
    const img = new Image(); img.src = url; await img.decode();
    const c = document.createElement('canvas');
    c.width = img.naturalWidth; c.height = img.naturalHeight;
    const x = c.getContext('2d');
    x.fillStyle = '#02090f'; x.fillRect(0, 0, c.width, c.height);  /* alfa kalmasin */
    x.drawImage(img, 0, 0);
    const d = x.getImageData(0, 0, c.width, c.height).data;
    let s = ''; const parcali = 32768;
    for (let i = 0; i < d.length; i += parcali)
      s += String.fromCharCode.apply(null, d.subarray(i, i + parcali));
    return { w: c.width, h: c.height, veri: btoa(s) };
  }, pathToFileURL(iosGecici).href);
  await p.close();
  const px = new Uint8Array(Buffer.from(b64.veri, 'base64'));
  const hedef = path.join(KOK, 'app-store-1024.png');
  fs.writeFileSync(hedef, png({ w: b64.w, h: b64.h, px }, { alfasiz: true }));
  fs.unlinkSync(iosGecici);
  console.log(`  app-store-1024.png   ${(fs.statSync(hedef).size / 1024).toFixed(0)} KB  (ALFA KANALI YOK, RGB)`);
}

/* Android adaptive iki katman */
await cek('android-adaptive-arka-432',
  `<div id="i" style="width:512px;height:512px">${kutu(0, 1, { madalyaVar: false })}</div>`,
  '#i', 432);
await cek('android-adaptive-on-432',
  `<div id="i" style="width:512px;height:512px">${kutu(0, ON_OLCEK, { plakaVar: false })}</div>`,
  '#i', 432, { saydam: true });

/* ---------------------------------------------- 2) komsu uygulama ikonlari */
const KOMSU = [
  ['Takvim', '#ff6b6b,#c92a4a', 'M5 7h14v12H5z|M5 11h14|M9 4v4|M15 4v4'],
  ['Notlar', '#ffd166,#e08b1a', 'M6 4h12v16H6z|M9 9h6|M9 13h6|M9 17h3'],
  ['Müzik', '#a78bfa,#5b3bbf', 'M9 18V6l9-2v12|M9 18a2.5 2.5 0 1 1-2.5-2.5H9|M18 16a2.5 2.5 0 1 1-2.5-2.5H18'],
  ['Hava', '#4cc9f0,#1b6ea8', 'M7 17a4 4 0 0 1 .6-7.96A5 5 0 0 1 17 10a3.5 3.5 0 0 1 0 7z'],
  ['Kamera', '#64748b,#263142', 'M4 8h4l1.5-2h5L16 8h4v11H4z|M12 13.5m-3 0a3 3 0 1 0 6 0a3 3 0 1 0 -6 0'],
  ['Mesaj', '#34d399,#0b7a53', 'M4 5h16v11H9l-5 4z|M8 10h2|M12 10h4'],
  ['Harita', '#f472b6,#a01f63', 'M4 6l5-2 6 2 5-2v14l-5 2-6-2-5 2z|M9 4v14|M15 6v14'],
  ['Saat', '#fbbf24,#9a5b06', 'M12 12m-8 0a8 8 0 1 0 16 0a8 8 0 1 0 -16 0|M12 7v5l3 2'],
  ['Galeri', '#22d3ee,#0b6f84', 'M4 5h16v14H4z|M4 16l5-5 4 4 3-3 4 4|M9 9m-1.3 0a1.3 1.3 0 1 0 2.6 0a1.3 1.3 0 1 0 -2.6 0'],
  ['Market', '#fb923c,#a1420a', 'M5 7h14l-1.2 12H6.2z|M9 7a3 3 0 0 1 6 0'],
  ['Sağlık', '#f87171,#8f1d1d', 'M12 20s-7-4.4-7-9a4 4 0 0 1 7-2.6A4 4 0 0 1 19 11c0 4.6-7 9-7 9z'],
  ['Ayarlar', '#94a3b8,#394458', 'M12 12m-3 0a3 3 0 1 0 6 0a3 3 0 1 0 -6 0|M12 4v2|M12 18v2|M4 12h2|M18 12h2|M6.3 6.3l1.4 1.4|M16.3 16.3l1.4 1.4|M17.7 6.3l-1.4 1.4|M7.7 16.3l-1.4 1.4'],
];
const komsuIkon = (i, boy, radius) => {
  const [ad, renk, yol] = KOMSU[i % KOMSU.length];
  const [a, b] = renk.split(',');
  return `<div style="width:${boy}px;height:${boy}px;border-radius:${radius};
    background:linear-gradient(150deg,${a},${b});display:flex;align-items:center;
    justify-content:center;box-shadow:0 6px 16px rgba(0,0,0,.35)">
    <svg width="${boy * 0.56}" height="${boy * 0.56}" viewBox="0 0 24 24" fill="none"
      stroke="#fff" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"
      opacity=".95">${yol.split('|').map((d) => `<path d="${d}"/>`).join('')}</svg></div>`;
};
const komsuAd = (i) => KOMSU[i % KOMSU.length][0];

const IOS_IKON = pathToFileURL(path.join(KOK, 'play-store-512.png')).href;
const AD_ARKA  = pathToFileURL(path.join(KOK, 'android-adaptive-arka-432.png')).href;
const AD_ON    = pathToFileURL(path.join(KOK, 'android-adaptive-on-432.png')).href;

/* adaptive ikonun GERCEK maskelenmesi: 432'lik tuvalin orta 72/108'i gorunur,
 * yani gosterilen capin 1.5 kati kadar cizip -%25 kaydiriyoruz. */
const adaptif = (boy, maske) => `
<div style="width:${boy}px;height:${boy}px;border-radius:${maske};overflow:hidden;
     position:relative;box-shadow:0 6px 16px rgba(0,0,0,.4)">
  <img src="${AD_ARKA}" style="position:absolute;left:${-boy * 0.25}px;top:${-boy * 0.25}px;
       width:${boy * 1.5}px;height:${boy * 1.5}px">
  <img src="${AD_ON}" style="position:absolute;left:${-boy * 0.25}px;top:${-boy * 0.25}px;
       width:${boy * 1.5}px;height:${boy * 1.5}px"></div>`;

/* ------------------------------------------------------ 3) iOS ana ekran */
{
  const B = 60, ETK = `color:#fff;font-size:11px;text-align:center;margin-top:6px;
    text-shadow:0 1px 3px rgba(0,0,0,.6);white-space:nowrap;overflow:hidden`;
  const hucre = (ic, ad) => `<div style="display:flex;flex-direction:column;align-items:center">
    ${ic}<div style="${ETK};width:72px">${ad}</div></div>`;
  const izgara = [];
  let k = 0;
  for (let i = 0; i < 20; i++) {
    if (i === 5) izgara.push(hucre(`<img src="${IOS_IKON}" style="width:${B}px;height:${B}px;
      border-radius:23%;box-shadow:0 6px 16px rgba(0,0,0,.45)">`, 'FourHit'));
    else izgara.push(hucre(komsuIkon(k++, B, '23%'), komsuAd(k - 1)));
  }
  const dock = [0, 5, 2, 3].map((i) => komsuIkon(i + 6, B, '23%')).join('');
  const ic = `<div id="e" style="width:390px;height:844px;position:relative;overflow:hidden;
    background:radial-gradient(120% 90% at 20% 0%,#2b2f6b,#141735 45%,#07080f 100%)">
   <div style="position:absolute;inset:0;background:
     radial-gradient(40% 24% at 78% 22%,rgba(255,140,90,.35),transparent 70%),
     radial-gradient(44% 26% at 16% 62%,rgba(60,200,255,.22),transparent 70%)"></div>
   <div style="position:relative;display:flex;justify-content:space-between;
     padding:16px 28px 0;color:#fff;font-size:14px;font-weight:600">
     <span>9:41</span><span style="letter-spacing:3px;opacity:.9">▮▮▮ ▲ ▰</span></div>
   <div style="position:relative;display:grid;grid-template-columns:repeat(4,1fr);
     gap:22px 0;padding:34px 20px 0">${izgara.join('')}</div>
   <div style="position:absolute;left:16px;right:16px;bottom:26px;height:92px;border-radius:30px;
     background:rgba(255,255,255,.14);backdrop-filter:blur(18px);display:flex;
     align-items:center;justify-content:space-around;padding:0 14px">${dock}</div>
   <div style="position:absolute;left:50%;transform:translateX(-50%);bottom:9px;width:132px;
     height:5px;border-radius:3px;background:rgba(255,255,255,.75)"></div></div>`;
  await cek('onizleme-ios-anaekran', ic, '#e', 0,
    { dsf: 3, vw: 460, vh: 900, zemin: '#000' });
}

/* -------------------------------------------------- 4) Android ana ekran */
{
  const B = 58, ETK = `color:#fff;font-size:11px;text-align:center;margin-top:7px;
    text-shadow:0 1px 3px rgba(0,0,0,.7);white-space:nowrap;overflow:hidden`;
  const hucre = (ic, ad) => `<div style="display:flex;flex-direction:column;align-items:center">
    ${ic}<div style="${ETK};width:70px">${ad}</div></div>`;
  const izgara = [];
  let k = 3;
  for (let i = 0; i < 20; i++) {
    if (i === 9) izgara.push(hucre(adaptif(B, '50%'), 'FourHit'));
    else izgara.push(hucre(komsuIkon(k++, B, '50%'), komsuAd(k - 1)));
  }
  const dock = [1, 4, 7, 10].map((i) => komsuIkon(i, B, '50%')).join('');
  const ic = `<div id="e" style="width:360px;height:800px;position:relative;overflow:hidden;
    background:radial-gradient(110% 80% at 80% 6%,#17464a,#0d2230 45%,#06090d 100%)">
   <div style="position:absolute;inset:0;background:
     radial-gradient(38% 22% at 18% 26%,rgba(255,200,90,.22),transparent 72%),
     radial-gradient(42% 26% at 72% 68%,rgba(120,90,255,.2),transparent 72%)"></div>
   <div style="position:relative;display:flex;justify-content:space-between;
     padding:12px 20px 0;color:#fff;font-size:13px;font-weight:500">
     <span>9:41</span><span style="letter-spacing:3px;opacity:.9">▲ ▮▮ ▰</span></div>
   <div style="position:relative;color:#fff;text-align:center;margin-top:16px">
     <div style="font-size:40px;font-weight:300;line-height:1">9:41</div>
     <div style="font-size:12px;opacity:.75;margin-top:2px">Cuma, 26 Aralık</div></div>
   <div style="position:relative;display:grid;grid-template-columns:repeat(4,1fr);
     gap:20px 0;padding:26px 16px 0">${izgara.join('')}</div>
   <div style="position:absolute;left:14px;right:14px;bottom:78px;display:flex;
     justify-content:space-around">${dock}</div>
   <div style="position:absolute;left:22px;right:22px;bottom:22px;height:44px;border-radius:24px;
     background:rgba(255,255,255,.16);backdrop-filter:blur(14px);display:flex;align-items:center;
     padding:0 18px;color:rgba(255,255,255,.72);font-size:13px">Uygulama ara</div></div>`;
  await cek('onizleme-android-anaekran', ic, '#e', 0,
    { dsf: 3, vw: 430, vh: 850, zemin: '#000' });
}

/* -------------------------------------------- 5) maske karsilastirmasi */
{
  const etk = (t) => `<div style="color:#8f9dc2;font-size:12px;text-align:center;margin-top:10px">${t}</div>`;
  const s = (ic, t) => `<td style="padding:18px 22px"><div>${ic}</div>${etk(t)}</td>`;
  const ic = `<table id="e" style="background:#0f1320;border-collapse:collapse"><tr>
   ${s(adaptif(104, '50%'), 'daire (Pixel)')}
   ${s(adaptif(104, '28%'), 'squircle (Samsung)')}
   ${s(adaptif(104, '20%'), 'yuvarlak kare')}
   ${s(`<img src="${IOS_IKON}" style="width:104px;height:104px;border-radius:23%">`, 'iOS maskesi')}
   ${s(`<img src="${IOS_IKON}" style="width:104px;height:104px">`, 'maskesiz (magaza)')}
  </tr></table>`;
  await cek('onizleme-maskeler', ic, '#e', 0, { dsf: 2, vw: 900, vh: 320 });
}

/* --------------------------------------------- 6) magaza listesi satirlari */
{
  const satirIOS = (ikonHtml, ad, alt) => `<div style="display:flex;align-items:center;
    gap:14px;padding:12px 18px">${ikonHtml}
    <div style="flex:1;min-width:0">
      <div style="font-size:16px;font-weight:600;color:#111">${ad}</div>
      <div style="font-size:13px;color:#6b7280;margin-top:2px">${alt}</div></div>
    <div style="background:#e8e9ed;color:#0a7cff;font-weight:700;font-size:14px;
      padding:7px 20px;border-radius:999px">YÜKLE</div></div>`;
  const iosIk = (i) => komsuIkon(i, 62, '23%');
  const ic = `<div id="e" style="width:420px;background:#fff;padding:14px 0">
   <div style="font-size:13px;font-weight:600;color:#6b7280;padding:4px 18px 10px">
     App&nbsp;Store · Arama sonuçları</div>
   ${satirIOS(iosIk(3), komsuAd(3), 'Oyunlar · 4,6 ★')}
   ${satirIOS(`<img src="${IOS_IKON}" style="width:62px;height:62px;border-radius:23%">`,
     'FourHit', 'Dört taşı sırala, turu kazan · 4,8 ★')}
   ${satirIOS(iosIk(8), komsuAd(8), 'Oyunlar · 4,3 ★')}
   <div style="height:14px"></div>
   <div style="font-size:13px;font-weight:600;color:#6b7280;padding:4px 18px 10px;
     border-top:1px solid #eceef2">Google&nbsp;Play · Oyunlar</div>
   ${[[2, null], [null, 1], [11, null]].map(([k]) => k === null
     ? `<div style="display:flex;align-items:center;gap:14px;padding:12px 18px">
        <img src="${IOS_IKON}" style="width:62px;height:62px;border-radius:22%">
        <div style="flex:1"><div style="font-size:16px;font-weight:600;color:#111">FourHit</div>
        <div style="font-size:13px;color:#6b7280;margin-top:2px">Asmisoft · Strateji</div>
        <div style="font-size:12px;color:#6b7280;margin-top:3px">4,8 ★ · 18 MB</div></div></div>`
     : `<div style="display:flex;align-items:center;gap:14px;padding:12px 18px">
        ${komsuIkon(k, 62, '22%')}
        <div style="flex:1"><div style="font-size:16px;font-weight:600;color:#111">${komsuAd(k)}</div>
        <div style="font-size:13px;color:#6b7280;margin-top:2px">Strateji</div>
        <div style="font-size:12px;color:#6b7280;margin-top:3px">4,4 ★ · 42 MB</div></div></div>`)
     .join('')}</div>`;
  await cek('onizleme-magaza-listesi', ic, '#e', 0, { dsf: 2.5, vw: 520, vh: 900 });
}

await browser.close();
for (const f of fs.readdirSync(KOK)) if (f.startsWith('_')) fs.unlinkSync(path.join(KOK, f));
console.log('-> ' + KOK);
