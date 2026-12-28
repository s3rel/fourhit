/* FourHit - 6f "Madalya" arka formu, 6x6 tablada. Onizleme + yuksek cozunurluk.
 *
 *   node tools/logo-madalya6.mjs
 *
 * Geometri tools/6g-govde.mjs icindedir (tek kaynak). Buradaki is yalnizca
 * rasterlemek ve boy kiyas tablosu uretmek.
 *
 * KOSE SAYDAMLIGI: plaka rx=112, yani kutucugun dort kosesi SAYDAM. Element
 * screenshot'i varsayilan olarak sayfa zeminini kosenin altina basiyordu
 * (#1a1a1a) -> PNG kosesi "siyah" cikiyordu. omitBackground:true ile artik
 * alfa korunuyor. Magaza ciktilari icin tools/ikon-magaza.mjs (TAM KARE).
 *
 * Cikti: tasarim/logo/madalya6/
 */
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import { govde, svg, SAYIM } from './6g-govde.mjs';

const req = createRequire('C:/Users/s3rel/asmipos/');
const { chromium } = req('playwright-core');
const CHROME = 'C:/Users/s3rel/AppData/Local/ms-playwright/chromium-1228/chrome-win64/chrome.exe';
const KOK = 'C:/Users/s3rel/fourhit/tasarim/logo/madalya6';
fs.mkdirSync(KOK, { recursive: true });

/* ---------------------------------------------------------------- render */
const html = `<!doctype html><meta charset="utf-8">
<style>html,body{margin:0;background:transparent}.k{width:512px;height:512px}</style>
<div class="k" data-ikon="6g">
  <svg viewBox="0 0 512 512" width="512" height="512" xmlns="http://www.w3.org/2000/svg">${govde()}</svg>
</div>`;
fs.writeFileSync(path.join(KOK, '_aday.html'), html);

/* VEKTOR: asil kaynak budur, sinirsiz buyutulur */
fs.writeFileSync(path.join(KOK, '6g-madalya-6x6.svg'), svg());
console.log('  6g-madalya-6x6.svg   (vektor)');

const browser = await chromium.launch({ executablePath: CHROME });

/* YUKSEK COZUNURLUK: her boy KENDI cozunurlugunde rasterlenir, buyutulerek
 * degil. deviceScaleFactor = boy / 512. omitBackground -> kose saydam. */
for (const boy of [512, 1024, 2048, 4096]) {
  const s = await browser.newPage({
    viewport: { width: 700, height: 700 }, deviceScaleFactor: boy / 512 });
  await s.goto(pathToFileURL(path.join(KOK, '_aday.html')).href, { waitUntil: 'load' });
  await s.waitForTimeout(300);
  const d = path.join(KOK, `6g-madalya-6x6-${boy}.png`);
  await (await s.$('[data-ikon="6g"]')).screenshot({ path: d, omitBackground: true });
  await s.close();
  console.log(`  6g-madalya-6x6-${boy}.png   ${(fs.statSync(d).size / 1024).toFixed(0)} KB  (kose saydam)`);
}
fs.copyFileSync(path.join(KOK, '6g-madalya-6x6-1024.png'), path.join(KOK, '6g-madalya-6x6.png'));
console.log('  6g-madalya-6x6.png   (' + SAYIM.yuva + ' yuva, ' + SAYIM.atilan + ' kose atildi)');

const page = await browser.newPage({ viewport: { width: 760, height: 760 }, deviceScaleFactor: 2 });
const tablo = `<!doctype html><meta charset="utf-8">
<style>body{margin:0;background:#0f1320;color:#e7edfb;
 font:13px/1.4 "Segoe UI",system-ui,sans-serif;padding:26px}
 td{padding:12px 16px;vertical-align:middle} .acik{background:#f2f4fa;border-radius:10px;padding:8px}
 img{display:block} .e{color:#8f9dc2;text-align:center;padding-top:6px}</style>
<table><tr>
 <td><img src="6g-madalya-6x6.png" width="220" height="220"><div class="e">220</div></td>
 <td><img src="6g-madalya-6x6.png" width="96" height="96"><div class="e">96</div></td>
 <td><img src="6g-madalya-6x6.png" width="64" height="64"><div class="e">64</div></td>
 <td><img src="6g-madalya-6x6.png" width="48" height="48"><div class="e">48</div></td>
 <td><img src="6g-madalya-6x6.png" width="32" height="32"><div class="e">32</div></td>
 <td><span class="acik"><img src="6g-madalya-6x6.png" width="48" height="48"></span><div class="e">acik</div></td>
</tr></table>`;
fs.writeFileSync(path.join(KOK, '_tablo.html'), tablo);
await page.goto(pathToFileURL(path.join(KOK, '_tablo.html')).href, { waitUntil: 'load' });
await page.waitForTimeout(300);
await (await page.$('table')).screenshot({ path: path.join(KOK, '00-boyutlar.png') });
await browser.close();
console.log('-> ' + KOK);
