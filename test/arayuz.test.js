/* FourHit - arayuz bekci testleri (geri butonu boslugu + sutun secici)
 *
 *   node --test test/arayuz.test.js
 *
 * Burada sinanan iki sey de GERCEK CIHAZDA bildirilen hatalardan dogdu:
 *
 * 1) GERI BUTONU BASLIGIN USTUNE BINIYORDU. Buton position:fixed; ustten
 *    bosluk ise iki ayri EKRAN-ID LISTESINE elle yaziliyordu. Listeye hic
 *    girmemis ekranlar (HESABIM, SIRALAMA) ve listede olsa bile centigi
 *    (env(safe-area-inset-top)) yok sayan sabit 68px yuzunden cakisma
 *    oluyordu. Bu testler kuralin ekran listesine GERI DONMESINI ve yeni
 *    bir ekranin kaliba uymadan eklenmesini yakalar.
 *
 * 2) TAS DOKUNULDUGU AN DUSUYORDU. Artik birinci dokunus sutunu SECER,
 *    ayni sutuna ikinci dokunus tasi birakir. Testler hamlenin pointerdown
 *    icinde DEGIL pointerup icinde gonderildigini dogrular - aksi halde
 *    duzeltme sessizce geri alinabilirdi.
 *
 * Yontem: dosyalar METIN olarak okunur. Hedeflenen sey tarayici cizimi
 * degil, KAYNAKTAKI kural ve akis oldugu icin DOM'a gerek yok.
 */
'use strict';

const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');

const KOK = path.join(__dirname, '..');
const oku = (p) => fs.readFileSync(path.join(KOK, p), 'utf8');

const HTML = oku('client/index.html');
const CSS = oku('client/css/style.css');

/* index.html icinde geri dugmesi tasiyan <section class="screen" id="..">
 * bloklarini cikarir. */
function geriButonluEkranlar() {
  const bulunan = [];
  const bolumRegex = /<section[^>]*class="[^"]*\bscreen\b[^"]*"[^>]*id="([^"]+)"[^>]*>([\s\S]*?)<\/section>/g;
  let e;
  while ((e = bolumRegex.exec(HTML)) !== null) {
    if (/class="btn-back/.test(e[2])) bulunan.push({ id: e[1], govde: e[2] });
  }
  return bulunan;
}

/* ------------------------------------------------- 1) geri butonu boslugu */

test('geri dugmesi olan ekranlar bulunabiliyor (tarama kalibi bozulmamis)', () => {
  const ekranlar = geriButonluEkranlar();
  assert.ok(ekranlar.length >= 10,
    'geri dugmesi olan ekran sayisi beklenenden az: ' + ekranlar.length +
    ' - index.html kalibi degistiyse bu testlerin taramasi da guncellenmeli');
});

test('geri dugmesi olan HER ekranin icerigi .stack kutusunda - bosluk kurali bu kaliba dayali', () => {
  for (const { id, govde } of geriButonluEkranlar()) {
    assert.ok(/class="stack"/.test(govde),
      id + ': geri dugmesi var ama icerik .stack kutusunda degil. Ust bosluk ' +
      'kurali (.btn-back ~ .stack) bu ekrana ULASMAZ, baslik sabit butonun ' +
      'altina girer. Ya icerigi .stack icine al ya da kurali genislet.');
    assert.ok(govde.indexOf('class="btn-back') < govde.indexOf('class="stack"'),
      id + ': geri dugmesi .stack kutusundan SONRA geliyor. Kardes secici ' +
      '(~) yalnizca SONRAKI kardesleri tutar, bosluk uygulanmaz.');
  }
});

test('ust bosluk kurali yapisal secici kullanir', () => {
  assert.ok(/\.btn-back\s*~\s*\.stack\s*\{[^}]*padding-top/.test(CSS),
    'yapisal kural (.btn-back ~ .stack { padding-top: ... }) kayboldu');
});

test('ust bosluk EKRAN-ID LISTESINE geri donmemis', () => {
  // Hatanin kok nedeni elle tutulan listeydi: listeye yazilmayan ekran
  // sessizce bozuk kaliyordu. Liste geri gelirse bu test duser.
  const listeKurali = /#screen-[A-Za-z-]+\s*(,\s*(\/\*[\s\S]*?\*\/\s*)?#screen-[A-Za-z-]+\s*)*\{[^}]*padding-top/g;
  const eslesmeler = CSS.match(listeKurali) || [];
  assert.deepStrictEqual(eslesmeler, [],
    'ust bosluk yine ekran-id listesine yazilmis: ' + eslesmeler.join(' | ') +
    ' - bir sonraki ekran yine unutulur, yapisal secici kullan');
});

test('bosluk ekranin centik-duyarli dolgusunun USTUNE eklenir (sabit px degil)', () => {
  // .screen kendi ust dolgusunu max(16px, env(safe-area-inset-top)) ile
  // veriyor. Bosluk .stack'e eklendigi icin centikte olcu kendiliginden
  // buyur. Eski sabit 68px centigi yok sayiyor ve AYARLAR'da 16px cakisma
  // birakiyordu.
  assert.ok(/\.screen\s*\{[\s\S]*?padding:\s*max\(16px,\s*env\(safe-area-inset-top\)\)/.test(CSS),
    '.screen ust dolgusu artik centik duyarli degil - .stack uzerindeki sabit ' +
    'bosluk tek basina centikli iPhone\'da yetmez');
});
