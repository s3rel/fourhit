/* App Store Connect API - kucuk istemci
 *
 *   node tools/asc.mjs durum
 *   node tools/asc.mjs bundle-ac com.asmipos.fourhit FourHit
 *   node tools/asc.mjs uygulamalar
 *
 * NEDEN VAR: Apple tarafindaki islerin bir kismi API ile yapilabiliyor
 * (bundle id, sertifika listesi, derleme durumu), bir kismi YAPILAMIYOR
 * (uygulama kaydinin kendisi). Hangisinin hangisi oldugunu tahmin etmek
 * yerine olcup soyleyebilmek icin.
 *
 * KIMLIK: ES256 imzali JWT. Anahtar dosyasi (.p8) ve kimlikler ortam
 * degiskenlerinden okunur, koda YAZILMAZ:
 *   ASC_KEY_ID, ASC_ISSUER_ID, ASC_KEY_FILE
 */
import fs from 'node:fs';
import crypto from 'node:crypto';

const KEY_ID = process.env.ASC_KEY_ID;
const ISSUER = process.env.ASC_ISSUER_ID;
const KEY_FILE = process.env.ASC_KEY_FILE;
const TABAN = 'https://api.appstoreconnect.apple.com';

function jeton() {
  if (!KEY_ID || !ISSUER || !KEY_FILE) {
    console.error('!!! ASC_KEY_ID, ASC_ISSUER_ID ve ASC_KEY_FILE gerekli');
    process.exit(2);
  }
  const anahtar = fs.readFileSync(KEY_FILE, 'utf8');
  const simdi = Math.floor(Date.now() / 1000);
  const bas = { alg: 'ES256', kid: KEY_ID, typ: 'JWT' };
  // Apple en fazla 20 dakika kabul eder; 15 guvenli.
  const govde = { iss: ISSUER, iat: simdi, exp: simdi + 900, aud: 'appstoreconnect-v1' };

  const b64 = (o) => Buffer.from(JSON.stringify(o))
    .toString('base64').replace(/=/g, '').replace(/\+/g, '-').replace(/\//g, '_');
  const veri = b64(bas) + '.' + b64(govde);

  // ES256 imzasi ham (r||s) bicimde olmali; DER kabul edilmez.
  const imza = crypto.sign('sha256', Buffer.from(veri), {
    key: anahtar, dsaEncoding: 'ieee-p1363'
  }).toString('base64').replace(/=/g, '').replace(/\+/g, '-').replace(/\//g, '_');

  return veri + '.' + imza;
}

async function cagir(yol, secenek) {
  const o = secenek || {};
  const cevap = await fetch(TABAN + yol, {
    method: o.method || 'GET',
    headers: {
      authorization: 'Bearer ' + jeton(),
      'content-type': 'application/json'
    },
    body: o.body ? JSON.stringify(o.body) : undefined
  });
  const metin = await cevap.text();
  let govde = null;
  try { govde = metin ? JSON.parse(metin) : null; } catch (e) { govde = { ham: metin }; }
  return { durum: cevap.status, govde };
}

function hata(r) {
  if (!r.govde || !r.govde.errors) return '';
  return r.govde.errors.map(e => e.status + ' ' + e.code + ': ' + e.title +
    (e.detail ? ' - ' + e.detail : '')).join('\n  ');
}

/* ----------------------------------------------------------------- isler */

async function durum() {
  console.log('App Store Connect erisim denetimi\n');
  for (const [ad, yol] of [
    ['bundleIds', '/v1/bundleIds?limit=200'],
    ['apps', '/v1/apps?limit=200'],
    ['certificates', '/v1/certificates?limit=200'],
    ['profiles', '/v1/profiles?limit=200']
  ]) {
    const r = await cagir(yol);
    const adet = r.govde && r.govde.data ? r.govde.data.length : 0;
    console.log('  ' + ad.padEnd(14) + r.durum + (r.durum === 200 ? '  (' + adet + ' kayit)' : '  ' + hata(r)));
  }
}

async function bundleListele(suz) {
  const r = await cagir('/v1/bundleIds?limit=200');
  if (r.durum !== 200) { console.error(hata(r)); process.exit(1); }
  const liste = r.govde.data
    .map(d => ({ id: d.id, kimlik: d.attributes.identifier, ad: d.attributes.name,
                 platform: d.attributes.platform }))
    .filter(x => !suz || x.kimlik.includes(suz));
  return liste;
}

async function bundleAc(kimlik, ad) {
  const varOlan = await bundleListele(kimlik);
  const tam = varOlan.find(x => x.kimlik === kimlik);
  if (tam) {
    console.log('Bundle ID ZATEN VAR: ' + tam.kimlik + '  (' + tam.ad + ', ' + tam.platform + ')');
    return tam;
  }
  const r = await cagir('/v1/bundleIds', {
    method: 'POST',
    body: {
      data: {
        type: 'bundleIds',
        attributes: { identifier: kimlik, name: ad, platform: 'IOS' }
      }
    }
  });
  if (r.durum !== 201) {
    console.error('Bundle ID ACILAMADI (' + r.durum + ')\n  ' + hata(r));
    process.exit(1);
  }
  const d = r.govde.data;
  console.log('Bundle ID ACILDI: ' + d.attributes.identifier + '  (' + d.attributes.name + ')');
  return { id: d.id, kimlik: d.attributes.identifier, ad: d.attributes.name };
}

async function uygulamalar() {
  const r = await cagir('/v1/apps?limit=200');
  if (r.durum !== 200) { console.error(hata(r)); process.exit(1); }
  console.log('ASC uygulamalari (' + r.govde.data.length + '):');
  for (const d of r.govde.data) {
    console.log('  ' + (d.attributes.bundleId || '?').padEnd(36) + d.attributes.name);
  }
}

async function derlemeler(bundle) {
  const r = await cagir('/v1/apps?limit=200');
  const app = (r.govde.data || []).find(d => d.attributes.bundleId === bundle);
  if (!app) { console.log('ASC uygulama kaydi YOK: ' + bundle); return; }
  const b = await cagir('/v1/builds?filter[app]=' + app.id + '&limit=20&sort=-uploadedDate');
  const adet = b.govde && b.govde.data ? b.govde.data.length : 0;
  console.log(bundle + ' -> ' + app.attributes.name + ', ' + adet + ' derleme');
  for (const d of (b.govde.data || [])) {
    console.log('  ' + d.attributes.version + '  ' + d.attributes.processingState +
                '  ' + d.attributes.uploadedDate);
  }
}

const [, , komut, p1, p2] = process.argv;
if (komut === 'durum') await durum();
else if (komut === 'bundle-ac') await bundleAc(p1 || 'com.asmipos.fourhit', p2 || 'FourHit');
else if (komut === 'bundle-liste') console.log(await bundleListele(p1));
else if (komut === 'uygulamalar') await uygulamalar();
else if (komut === 'derlemeler') await derlemeler(p1 || 'com.asmipos.fourhit');
else console.log('kullanim: durum | bundle-ac <id> <ad> | bundle-liste [suz] | uygulamalar | derlemeler [id]');
