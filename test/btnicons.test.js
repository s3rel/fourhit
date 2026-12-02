/* FourHit - dugme ikonlari
 *
 *   node --test test/btnicons.test.js
 *
 * BURADAKI ASIL SINAMA: ikon DOM'a girdi mi degil, DOGRU AD ALANINDA mi.
 * Ilk surumde <svg> uzerinde xmlns yoktu; DOMParser icerigi XML olarak
 * ayristirip ogeleri HICBIR ad alanina koydu. Belge gecerli gorundu,
 * querySelector ikonu buldu, konsolda hata yoktu - ama ekranda hicbir sey
 * cizilmedi. Bu test o sessiz hatayi yakalar.
 */
'use strict';

const test = require('node:test');
const assert = require('node:assert');

const SVG_AD_ALANI = 'http://www.w3.org/2000/svg';

/* Modul kendini `root`a yazar; Node'da `self` olmadigi icin root, modulun
 * kendi disa acilimidir. Yani dogrudan require etmek yeterli - sinanan sey
 * URETILEN METIN oldugu icin DOMParser'a (tarayiciya) gerek yok. */
const BtnIcons = require('../client/js/btnicons.js').BtnIcons;
function modul() { return BtnIcons; }

test('uretilen svg SVG ad alanini bildirir', () => {
  const B = modul();
  const kod = B.svg('kariyer');
  assert.ok(kod.includes('xmlns="' + SVG_AD_ALANI + '"'),
    'xmlns olmadan DOMParser ikonu gorunmez bir ad alanina koyar:\n' + kod.slice(0, 160));
});

test('her ikon uretilebilir ve bos degildir', () => {
  const B = modul();
  const adlar = Object.keys(B.IKONLAR);
  assert.ok(adlar.length >= 10, 'ikon seti beklenenden kucuk: ' + adlar.length);
  for (const ad of adlar) {
    const kod = B.svg(ad);
    assert.ok(kod.startsWith('<svg'), ad + ': svg uretilmedi');
    assert.ok(kod.includes('viewBox="0 0 24 24"'), ad + ': viewBox eksik');
    assert.ok(/<(path|circle|rect)/.test(kod), ad + ': icinde cizim yok');
    assert.ok(kod.includes('currentColor'),
      ad + ': renk CSS\'ten gelmeli (currentColor), sabit renk olmamali');
  }
});

test('bilinmeyen ikon adi sessizce bos doner', () => {
  const B = modul();
  assert.equal(B.svg('boyle-bir-ikon-yok'), '');
});

test('ikon metninde betik ya da olay baglantisi bulunmaz', () => {
  // Ikonlar DOM'a ayristirilarak giriyor; iceride betik olmadigini
  // dogrulamak bu yolu kalici olarak zararsiz tutar.
  const B = modul();
  for (const ad of Object.keys(B.IKONLAR)) {
    const kod = B.svg(ad);
    assert.ok(!/<script/i.test(kod), ad + ': ikon icinde script olmamali');
    assert.ok(!/\son\w+=/i.test(kod), ad + ': ikon icinde olay niteligi olmamali');
  }
});
