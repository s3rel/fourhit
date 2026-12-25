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

/* ------------------------------------------------- 2) sutun secici akisi */

const MAIN = oku('client/js/main.js');
const RENDER = oku('client/js/render.js');
const I18N = oku('client/js/i18n.js');

/* canvas.addEventListener('<olay>', ...) geri cagriminin govdesini cikarir.
 * Suslu parantez sayarak sonu bulur; metin icindeki suslu parantezler bu
 * dosyada yok, bu yuzden sayma yeterli. */
function dinleyiciGovdesi(olay) {
  const bas = MAIN.indexOf("canvas.addEventListener('" + olay + "'");
  assert.ok(bas >= 0, olay + ' dinleyicisi main.js icinde bulunamadi');
  const ilk = MAIN.indexOf('{', bas);
  let derinlik = 0;
  for (let i = ilk; i < MAIN.length; i++) {
    if (MAIN[i] === '{') derinlik++;
    else if (MAIN[i] === '}') { derinlik--; if (derinlik === 0) return MAIN.slice(ilk, i + 1); }
  }
  assert.fail(olay + ' dinleyicisinin sonu bulunamadi');
}

test('DOKUNULDUGU AN tas dusmez: pointerdown hamle gondermez', () => {
  // Kullanicinin sikayet ettigi davranis tam olarak buydu. Hamle gonderimi
  // pointerdown'a geri sizarsa bu test duser.
  const govde = dinleyiciGovdesi('pointerdown');
  assert.ok(!/doLocalMove\s*\(/.test(govde),
    "pointerdown yine doLocalMove cagiriyor - tek dokunusla tas dusuyor demektir");
  assert.ok(!/t:\s*'move'/.test(govde),
    "pointerdown yine sunucuya 'move' gonderiyor - tek dokunusla tas dusuyor demektir");
  assert.ok(/tasiBirak/.test(govde) === false,
    'pointerdown dogrudan birakma yapmamali; onay pointerup icinde verilir');
});

test('pointerdown yalnizca SECER ve mevcut korumalari surdurur', () => {
  const govde = dinleyiciGovdesi('pointerdown');
  assert.ok(/isHumanTurn\(\)/.test(govde) && /app\.busy/.test(govde),
    'sira/busy korumasi pointerdown icinde kalmali');
  assert.ok(/landingRow/.test(govde) && /oyun\.sutunDolu/.test(govde),
    'dolu sutun korumasi (ve uyari balonu) pointerdown icinde kalmali');
  assert.ok(/sutunSec\s*\(/.test(govde), 'pointerdown sutunu secmeli');
});

test('tas parmak KALKINCA birakilir (pointerup) ve orada da korumalar var', () => {
  const govde = dinleyiciGovdesi('pointerup');
  assert.ok(/tasiBirak\s*\(/.test(govde), 'pointerup birakmayi tetiklemeli');
  assert.ok(/birakmaOnayi/.test(govde),
    'pointerup yalnizca ONAY veren basista birakmali; onay bayragi kayboldu');
});

test('birakma HER IKI MODDA da calisir (online + yerel) ve korumalar bozulmaz', () => {
  const bas = MAIN.indexOf('function tasiBirak(');
  assert.ok(bas >= 0, 'tasiBirak bulunamadi');
  const govde = MAIN.slice(bas, MAIN.indexOf('\n  }', bas));
  assert.ok(/isHumanTurn\(\)/.test(govde) && /app\.busy/.test(govde),
    'tasiBirak sira/busy korumasini yapmali');
  assert.ok(/landingRow\s*\(\s*app\.game\s*,\s*col\s*\)\s*<\s*0/.test(govde),
    'tasiBirak onay aninda sutunun hala bos oldugunu dogrulamali ' +
    '(online"da rakip araya girip sutunu doldurabilir)');
  assert.ok(/app\.mode\s*===\s*'online'/.test(govde) && /t:\s*'move'/.test(govde),
    'online dali kaybolmus');
  assert.ok(/doLocalMove\s*\(\s*col\s*\)/.test(govde),
    'tek kisilik / yerel dal kaybolmus');
});

test('dokunmatikte parmak kalkinca secim SILINMEZ (pointerleave yalnizca farede temizler)', () => {
  // Dokunmatikte pointerup"tan sonra pointerleave de gelir. Burada secim
  // silinirse ikinci dokunus asla "ayni sutun" olamaz ve tas HIC birakilamaz.
  const govde = dinleyiciGovdesi('pointerleave');
  assert.ok(/pointerType\s*===\s*'mouse'/.test(govde),
    'pointerleave fare ile dokunusu ayirmiyor - dokunmatikte secim silinir ' +
    've tas hicbir zaman birakilamaz');
});

test('masaustu bozulmadi: fare gezinmesi sutunu secili yapar, tek tik birakir', () => {
  const govde = dinleyiciGovdesi('pointermove');
  assert.ok(/pointerType\s*===\s*'mouse'/.test(govde) && /view\.setHover\(col\)/.test(govde),
    'fare gezinme onizlemesi kayboldu - masaustunde tek tik yerine iki tik ' +
    'gerekirdi');
  assert.ok(/basiliId/.test(govde), 'basili surukleme dali kayboldu');
});

test('klavye kisayolu dogrudan oynamayi surdurur', () => {
  const bas = MAIN.indexOf("window.addEventListener('keydown'");
  assert.ok(bas >= 0, 'keydown dinleyicisi bulunamadi');
  const govde = MAIN.slice(bas, bas + 600);
  assert.ok(/doLocalMove\(col\)/.test(govde) && /t:\s*'move'/.test(govde),
    'klavye ile oynama akisi bozulmus');
});

test('secili sutun cizici tarafindan AYRI gosterilir', () => {
  assert.ok(/secili:\s*false/.test(RENDER), 'view.secili durumu kayboldu');
  assert.ok(/view\.setHover\s*=\s*function\s*\(\s*c\s*,\s*secili\s*\)/.test(RENDER),
    'setHover ikinci (secili) parametresini kaybetmis - secim ile fare ' +
    'onizlemesi ayirt edilemez');
  assert.ok(/view\.enabled\s*=\s*b;\s*if\s*\(!b\)\s*\{[^}]*view\.secili\s*=\s*false/.test(RENDER),
    'setEnabled(false) secimi de temizlemeli, yoksa secim ekranda takili kalir');
  assert.ok(/const sec = !!view\.secili/.test(RENDER), 'cizimde secili dali yok');
});

test('yeni ekran metni DORT DILDE var', () => {
  const bas = I18N.indexOf("'oyun.sutunSecildi'");
  assert.ok(bas >= 0, 'oyun.sutunSecildi anahtari i18n.js icinde yok');
  const govde = I18N.slice(bas, I18N.indexOf('},', bas));
  for (const dil of ['en', 'tr', 'de', 'es']) {
    assert.ok(govde.includes(dil + ": '"), 'oyun.sutunSecildi: ' + dil + ' karsiligi yok');
  }
});
