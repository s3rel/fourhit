/* FourHit - beraberlik kurali
 *
 *   node --test test/beraberlik.test.js
 *
 * Kullanicinin degismez kurali: BERABERLIK ISTENMIYOR. Bu dosya o kuralin
 * uc kemerini sinar:
 *
 *   1. Kilitlenme AYARI yoktur. Eskiden varsayilan 'replay' idi ve kilitlenen
 *      turu beraberlige birakiyordu; artik kural sabittir ve eski kayitli
 *      ayar bile beraberlik getiremez.
 *   2. Beraberlik ihtimalinin oldugu her tur (karar oyunu ve bir onceki tur
 *      berabere bittiyse) yalnizca OLCULMUS guvenli havuzdan tabla alir;
 *      havuz mac boyunca tuketilir.
 *   3. KARAR OYUNUNDA (GOLD TUR) kilitlenme tam esitlikle bile bitse karar
 *      verilir: turu ilk OYNAMAYAN taraf alir. Deterministiktir.
 *
 * Son test gercek sunucuyu ayri bir surecte baslatir ve iki gercek WebSocket
 * istemcisiyle skoru 2-2'ye tasiyip karar oyununun tablasini okur: online
 * tarafta da ayni kuralin islediginin kanitidir.
 */
'use strict';

const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');

const KOK = path.resolve(__dirname, '..');
const C = require(path.join(KOK, 'client/js/config.js'));
const Boards = require(path.join(KOK, 'client/js/boards.js'));
const Engine = require(path.join(KOK, 'client/js/engine.js'));

const anahtar = (e) => e.shape + ':' + e.cols + 'x' + e.rows;
const specAnahtar = (s) => s.id + ':' + s.cols + 'x' + s.rows;

/* Tekrarlanabilir rastgelelik: secim testleri zar atmaya birakilmaz. */
function tohum(n) {
  let x = n >>> 0;
  return function () {
    x ^= x << 13; x >>>= 0;
    x ^= x >> 17;
    x ^= x << 5; x >>>= 0;
    return x / 4294967296;
  };
}

/* ------------------------------------------------- 1. kilitlenme ayari yok */

test('kilitlenme ayari YOK: ayarlarda boyle bir alan kalmadi', () => {
  assert.equal('lock' in C.DEFAULTS, false,
    "DEFAULTS'ta 'lock' alani kalmamali: beraberlik birakan secenek kaldirildi");
});

test('eski kayitli lock degeri YUKLENIRKEN ATILIR', () => {
  const onceki = global.localStorage;
  global.localStorage = {
    getItem: () => '{"lock":"replay","connect":6,"color":"mor"}',
    setItem: () => {}
  };
  try {
    const s = C.load();
    assert.equal(s.connect, 6, 'diger kayitli ayarlar korunmali');
    assert.equal(s.color, 'mor', 'diger kayitli ayarlar korunmali');
    assert.equal('lock' in s, false,
      "kayitli 'lock' degeri yuklenen ayara TASINMAMALI");
  } finally {
    if (onceki === undefined) delete global.localStorage;
    else global.localStorage = onceki;
  }
});

test('ayarlar ekraninda kilitlenme secenegi kalmadi', () => {
  const html = fs.readFileSync(path.join(KOK, 'client/index.html'), 'utf8');
  assert.equal(/data-set="lock"/.test(html), false,
    'index.html hala kilitlenme ayari dugmesi tasiyor');
  const i18n = fs.readFileSync(path.join(KOK, 'client/js/i18n.js'), 'utf8');
  for (const k of ['ayar.kilit', 'ayar.kilitNot', 'ayar.beraberlik',
                   'ayar.enUzun', 'menu.kilitBerabere', 'menu.kilitUzun']) {
    assert.equal(i18n.includes("'" + k + "'"), false,
      'artik yanlis bilgi veren anahtar sozlukte duruyor: ' + k);
  }
});

test('yeni kural metinleri DORT dilde de var', () => {
  const kaynak = fs.readFileSync(path.join(KOK, 'client/js/i18n.js'), 'utf8');
  for (const k of ['kilit.sira', 'oyun.goldKural']) {
    const i = kaynak.indexOf("'" + k + "'");
    assert.ok(i > 0, 'anahtar eksik: ' + k);
    const blok = kaynak.slice(i, kaynak.indexOf('},', i));
    for (const d of ['en', 'tr', 'de', 'es']) {
      assert.ok(new RegExp('\\b' + d + ':').test(blok), k + ' icin ' + d + ' cevirisi yok');
    }
  }
});

/* ----------------------------------------------------- 2. guvenli havuz */

test('guvenli havuz: benzersiz birlesimler, hepsi gercek bir OLCUYE oturuyor', () => {
  assert.ok(C.SAFE_POOL.length >= 10,
    'havuz bir maci tasiyamayacak kadar kucuk: ' + C.SAFE_POOL.length);
  const kumes = new Set(C.SAFE_POOL.map(anahtar));
  assert.equal(kumes.size, C.SAFE_POOL.length, 'havuzda tekrar eden birlesim var');
  /* OLCU YONELIMI. cols/rows yer degistirirse BASKA bir tabla olculur
   * (yalnizca klasik simetrik oldugu icin fark edilmeyebilir). Havuzdaki
   * her olcu BOARDS'ta gercekten bulunmalidir. */
  const olculer = new Set(C.modeFor(4).rounds.map(b => b.cols + 'x' + b.rows));
  for (const e of C.SAFE_POOL) {
    assert.ok(olculer.has(e.cols + 'x' + e.rows),
      anahtar(e) + ': boyle bir olcu BOARDS listesinde yok (cols/rows ters mi?)');
  }
});

test('havuz ARENA+OLCU ciftidir: piramit 7x10 var, piramit 8x8 YOK', () => {
  const kumes = new Set(C.SAFE_POOL.map(anahtar));
  assert.ok(kumes.has('piramit:7x10'),
    'piramit 7x10 olculen veride hic kilitlenmedi, havuzda olmali');
  /* Olculen RISKLI birlesimler (rastgele oyunda kilit gorenler). Ayni
   * siluet baska olcude guvenli olabilir - havuz cift uzerinden
   * tutulmazsa bu liste havuza sizar. */
  for (const k of ['piramit:8x8', 'kadeh:8x8', 'vadi:7x8', 'kadeh:7x8',
                   'elmas:8x8', 'merdiven:7x9', 'merdiven:7x10']) {
    assert.equal(kumes.has(k), false, 'riskli birlesim havuza girmis: ' + k);
  }
  /* MERDIVEN olculen alti olcunun HEPSINDE kilit gordu: hangi olcuyle
   * denenirse denensin havuzda olmamali. */
  for (const e of C.SAFE_POOL) {
    assert.notEqual(e.shape, 'merdiven',
      'merdiven her olcude kilit goruyor, havuzda olamaz: ' + anahtar(e));
  }
});

test('havuzdaki her birlesim HEM 4 HEM 6 diziliminde gercekten kurulabiliyor', () => {
  for (const e of C.SAFE_POOL) {
    for (const n of [4, 6]) {
      const spec = Boards.fromEntry(e, n);
      assert.equal(spec.id, e.shape,
        anahtar(e) + ' (' + n + "'lu) dogrulanamadi, duz tablaya dusuldu");
      assert.equal(spec.cols, e.cols);
      assert.equal(spec.rows, e.rows);
      assert.equal(spec.need, n);
      assert.ok(spec.stats.ok, anahtar(e) + ' gecersiz tabla uretiyor');
    }
  }
});

test('tanimsiz siluet istenirse duz tablaya dusulur (cokmez)', () => {
  const spec = Boards.fromEntry({ shape: 'yokboyle', cols: 8, rows: 10 }, 4);
  assert.equal(spec.id, 'klasik');
  assert.equal(spec.cols, 8);
  assert.equal(spec.rows, 10);
});

test('KARAR OYUNU tablasi her zaman havuzdan gelir', () => {
  const izin = new Set(C.SAFE_POOL.map(anahtar));
  const gorulen = new Set();
  const rnd = tohum(20261222);
  for (let i = 1; i <= 600; i++) {
    for (const connect of [4, 6]) {
      const durum = {
        connect, roundIndex: i % 6, gold: true, lastDraw: false,
        safePool: C.freshSafePool(), safeEntry: null, lastShapeId: null
      };
      const spec = C.roundSpec(Boards, durum, rnd);
      const k = specAnahtar(spec);
      assert.ok(izin.has(k), 'karar oyununa havuz DISI tabla secildi: ' + k);
      assert.ok(durum.safeEntry, 'havuzdan secilen tabla kaydedilmeli');
      gorulen.add(k);
    }
  }
  assert.ok(gorulen.size >= C.SAFE_POOL.length - 2,
    'secim tek bir tablaya saplanmis: ' + gorulen.size + ' farkli tabla');
});

test('ONCEKI TUR BERABERE bittiyse siradaki tabla da havuzdan gelir', () => {
  const izin = new Set(C.SAFE_POOL.map(anahtar));
  const rnd = tohum(4242);
  for (let i = 1; i <= 200; i++) {
    const durum = {
      connect: 4, roundIndex: i % 6, gold: false, lastDraw: true,
      safePool: C.freshSafePool(), safeEntry: null, lastShapeId: null
    };
    const spec = C.roundSpec(Boards, durum, rnd);
    assert.ok(izin.has(specAnahtar(spec)),
      'beraberlik sonrasi havuz DISI tabla secildi: ' + specAnahtar(spec));
  }
});

test('NORMAL tur havuzdan DEGIL, sirali olcuden secilir (cesitlilik korunur)', () => {
  const olculer = new Set();
  const rnd = tohum(777);
  for (let i = 0; i < 300; i++) {
    const roundIndex = i % 6;
    const durum = {
      connect: 4, roundIndex, gold: false, lastDraw: false,
      safePool: C.freshSafePool(), safeEntry: null, lastShapeId: null
    };
    const spec = C.roundSpec(Boards, durum, rnd);
    const r = C.boardFor(4, roundIndex);
    assert.equal(spec.cols, r.cols, 'normal tur sirali olcuyu kullanmali');
    assert.equal(spec.rows, r.rows, 'normal tur sirali olcuyu kullanmali');
    assert.equal(durum.safeEntry, null, 'normal turda havuzdan tabla atanmamali');
    olculer.add(specAnahtar(spec));
  }
  const havuz = new Set(C.SAFE_POOL.map(anahtar));
  assert.ok([...olculer].some(k => !havuz.has(k)),
    'normal turlar da havuzla sinirlanmis: cesitlilik kaybolmus');
});

/* ------------------------------------------------- havuzun TUKETILMESI */

test('beraberlikle biten tabla macin geri kalaninda BIR DAHA atanmaz', () => {
  const kalan = C.freshSafePool();
  const tam = C.SAFE_POOL.length;
  const rnd = tohum(99);
  const elenen = [];
  for (let tur = 0; tur < 5; tur++) {
    const e = C.pickSafe(kalan, rnd);
    for (const d of elenen) {
      assert.notEqual(anahtar(e), anahtar(d),
        'elenen tabla yeniden atandi: ' + anahtar(e));
    }
    // bu tur de berabere bitti -> tabla elenir
    C.dropSafe(kalan, e);
    elenen.push(e);
    assert.equal(kalan.length, tam - elenen.length, 'havuz kuculmedi');
    assert.equal(kalan.includes(anahtar(e)), false, 'elenen anahtar havuzda kaldi');
  }
  // elenenler bundan sonra 500 cekiste de cikmamali
  const cek = tohum(31337);
  for (let i = 0; i < 500; i++) {
    const e = C.pickSafe(kalan, cek);
    for (const d of elenen) {
      assert.notEqual(anahtar(e), anahtar(d), 'elenen tabla geri geldi: ' + anahtar(e));
    }
  }
});

test('tur KAZANANLA biterse tabla havuzda kalir (yalnizca beraberlik eler)', () => {
  const tam = C.SAFE_POOL.length;
  const kalan = C.freshSafePool();
  const e = C.pickSafe(kalan, tohum(5));
  assert.equal(kalan.length, tam, 'secim tek basina havuzu kuculmemeli');
  C.dropSafe(kalan, null);
  assert.equal(kalan.length, tam, 'havuza atanmamis tur havuzu kuculmemeli');
  C.dropSafe(kalan, e);
  assert.equal(kalan.length, tam - 1);
});

test('YENI MAC havuzu sifirlar', () => {
  const tam = C.SAFE_POOL.length;
  const birinci = C.freshSafePool();
  const zar = tohum(2024);
  for (let i = 0; i < 10; i++) C.dropSafe(birinci, C.pickSafe(birinci, zar));
  assert.equal(birinci.length, tam - 10);
  const ikinci = C.freshSafePool();
  assert.equal(ikinci.length, tam, 'yeni mac havuzu tam acilmali');
  assert.notEqual(ikinci, birinci, 'her mac KENDI kopyasini tutmali');
  assert.equal(birinci.length, tam - 10, 'yeni havuz eskisini etkilememeli');
});

test('havuz TUKENIRSE cokmez: havuz yenilenir ve en yuksek gozlu tabla atanir', () => {
  const kalan = [];
  const e = C.pickSafe(kalan, tohum(7));
  assert.equal(anahtar(e), anahtar(C.SAFE_POOL[0]),
    'tukenmis havuzda goz sayisi en yuksek birlesim atanmali');
  assert.equal(kalan.length, C.SAFE_POOL.length, 'tukenen havuz yenilenmeli');
  // havuzun tamamini ustuste beraberlikle tuketmek bile cokme uretmemeli
  const bos = [];
  const zar = tohum(555);
  for (let i = 0; i < 100; i++) {
    const s = C.pickSafe(bos, zar);
    assert.ok(s && s.shape, 'her kosulda oynanabilir bir tabla donmeli');
    C.dropSafe(bos, s);
  }
});

/* ------------------------------------------------------- 3. ayirici */

/* Iki tarafi da tam esit birakan konum: her biri kendi sutununda iki tas.
 * Gercek bir kilit kurmaya gerek yoktur; decideLocked yalnizca TAHTAYI okur. */
function esitKonum(ilkOynayan) {
  const spec = Boards.fromEntry({ shape: 'klasik', cols: 8, rows: 10 }, 4);
  const g = Engine.create(spec, 4);
  g.turn = ilkOynayan;
  const benim = ilkOynayan === 1 ? [0, 0] : [5, 5];
  const digeri = ilkOynayan === 1 ? [5, 5] : [0, 0];
  Engine.play(g, benim[0]); Engine.play(g, digeri[0]);
  Engine.play(g, benim[1]); Engine.play(g, digeri[1]);
  return g;
}

test('tam esitlikte NORMAL tur karara baglanmaz (tur tekrarlanir)', () => {
  const g = esitKonum(1);
  const d = Engine.decideLocked(g, false);
  assert.equal(d.p1.max, d.p2.max, 'konum gercekten esit olmali');
  assert.equal(d.p1.count, d.p2.count, 'konum gercekten esit olmali');
  assert.equal(d.winner, 0, 'normal turda tam esitlik karara baglanmamali');
  assert.equal(d.reason, 'esit');
});

test('KARAR OYUNUNDA tam esitlikte bile KAZANAN cikar', () => {
  for (const ilk of [1, 2]) {
    const g = esitKonum(ilk);
    const d = Engine.decideLocked(g, true);
    assert.notEqual(d.winner, 0, 'karar oyunu beraberlige birakilamaz');
    assert.equal(d.reason, 'sira');
    assert.equal(d.winner, ilk === 1 ? 2 : 1,
      'tam esitlikte turu ILK OYNAMAYAN taraf almali');
  }
});

test('ayirici DETERMINISTIK: ayni konum hep ayni kazanani verir', () => {
  const g = esitKonum(1);
  const ilk = Engine.decideLocked(g, true).winner;
  for (let i = 0; i < 50; i++) {
    assert.equal(Engine.decideLocked(g, true).winner, ilk);
  }
  // ayni hamlelerden yeniden kurulan tahta da ayni kazanani vermeli
  const tekrar = Engine.fromMoves(g.spec, g.moves.map(m => m.col), 1, 4);
  assert.equal(Engine.decideLocked(tekrar, true).winner, ilk);
  // ve karar sabit degil, konumdan geliyor: baslayan degisince kazanan doner
  const ters = esitKonum(2);
  assert.notEqual(Engine.decideLocked(ters, true).winner, ilk,
    'kazanan konumdan degil sabitten geliyor olabilir');
});

test('hic hamle yapilmamis tahtada da karar verilebilir', () => {
  const spec = Boards.fromEntry({ shape: 'klasik', cols: 8, rows: 10 }, 4);
  const g = Engine.create(spec, 4);
  g.turn = 2;
  assert.equal(Engine.secondPlayer(g), 1, 'sira 2. oyuncudaysa ikinci oynayan 1 olur');
  assert.equal(Engine.decideLocked(g, true).winner, 1);
});

test('ayirici SON basamaktir: once uzunluk, sonra adet', () => {
  const spec = Boards.fromEntry({ shape: 'klasik', cols: 8, rows: 10 }, 4);

  // 1. oyuncu daha uzun dizi kurar -> 'uzun'
  const uzun = Engine.create(spec, 4);
  uzun.turn = 1;
  for (const c of [0, 5, 0, 5, 0, 6]) Engine.play(uzun, c);   // p1: 3'lu, p2: 2'li
  const a = Engine.decideLocked(uzun, true);
  assert.equal(a.reason, 'uzun');
  assert.equal(a.winner, 1, 'en uzun diziyi kuran almali');
  assert.equal(Engine.decideLocked(uzun, false).winner, 1,
    'uzunluk farki karar oyunu olmadan da yeter');

  // esit uzunlukta ama 1. oyuncunun o uzunluktan daha cogu var -> 'adet'
  const adet = Engine.create(spec, 4);
  adet.turn = 1;
  for (const c of [0, 5, 0, 5, 2, 7, 2, 1]) Engine.play(adet, c);
  const b = Engine.decideLocked(adet, true);
  assert.equal(b.p1.max, b.p2.max, 'konumda en uzun diziler esit olmali');
  assert.equal(b.reason, 'adet');
  assert.equal(b.winner, 1, 'ayni uzunluktan daha cok kuran almali');
});

test('karar oyunu bayragi decideLocked cagrilarinda HER IKI tarafta da veriliyor', () => {
  /* Ayirici yalnizca karar oyununda devreye girer; bayragi gecirmeyen bir
   * cagri yeri kurali sessizce delerdi (tur yine beraberlige giderdi). */
  const yerel = fs.readFileSync(path.join(KOK, 'client/js/main.js'), 'utf8');
  assert.ok(/Engine\.decideLocked\(app\.game,\s*app\.gold\)/.test(yerel),
    'yerel oyun decideLocked cagrisina app.gold vermiyor');
  const online = fs.readFileSync(path.join(KOK, 'server/server.js'), 'utf8');
  assert.ok(/Engine\.decideLocked\(g,\s*room\.gold\)/.test(online),
    'sunucu decideLocked cagrisina room.gold vermiyor');
  const toplam = (yerel + online).match(/decideLocked\(/g) || [];
  assert.equal(toplam.length, 2,
    'beklenmeyen decideLocked cagri yeri var: ' + toplam.length);
});

test('yerel oyun karar oyunu bayragini tabla SECIMINDEN ONCE kuruyor', () => {
  /* Sunucudaki ile AYNI tuzak istemcide de var: app.gold, app.spec
   * secilmeden once kurulmali. Sirayi ters cevirmek yerel GOLD TUR'un
   * guvenli havuz kemerini sessizce dusurur - decideLocked bayragi yine
   * dogru gider, bozulan tek sey TABLA olur. */
  const kaynak = fs.readFileSync(path.join(KOK, 'client/js/main.js'), 'utf8');
  const bayrak = kaynak.indexOf('app.gold = app.mode !== ');
  const secim = kaynak.indexOf('app.spec = C.roundSpec(');
  assert.ok(bayrak > 0, 'yerel oyunda karar oyunu bayragi kurulmuyor');
  assert.ok(secim > 0, 'yerel oyunda tur tablasi secilmiyor');
  assert.ok(bayrak < secim,
    'app.gold tabla seciminden SONRA kuruluyor: karar oyunu guvenli havuzu kacirir');
});

test('sunucu karar oyunu bayragini tabla SECIMINDEN ONCE kuruyor', () => {
  /* Bu sira bir kez yanlisti: room.gold tabla secildikten SONRA
   * hesaplaniyordu, yani secim aninda "bu bir karar oyunu" bilgisi yoktu ve
   * guvenli havuz hic devreye girmiyordu. Mesajdaki gold bayragi yine dogru
   * gidiyor, bozulan tek sey TABLA oluyor - bu yuzden davranistan degil
   * siradan yakalanir. */
  const kaynak = fs.readFileSync(path.join(KOK, 'server/server.js'), 'utf8');
  const bayrak = kaynak.indexOf('room.gold = CONFIG.isDecider(');
  const secim = kaynak.indexOf('room.spec = roundSpecFor(room)');
  assert.ok(bayrak > 0, 'sunucuda karar oyunu bayragi kurulmuyor');
  assert.ok(secim > 0, 'sunucuda tur tablasi secilmiyor');
  assert.ok(bayrak < secim,
    'room.gold tabla seciminden SONRA kuruluyor: karar oyunu guvenli havuzu kacirir');
});

test('her YENI MAC havuzu sifirdan aciyor (yerel ve online)', () => {
  /* Havuz MAC kapsamlidir: bir macta elenen tablalar bir sonraki maca
   * tasinirsa havuz yavas yavas erir ve sonunda hep ayni birkac tabla
   * kalir. Her oda kurulusunda ve her rovansta bastan dolmali. */
  const yerel = fs.readFileSync(path.join(KOK, 'client/js/main.js'), 'utf8');
  assert.ok(/app\.safePool = C\.freshSafePool\(\)/.test(yerel),
    'yerel mac baslarken havuz sifirlanmiyor');

  const online = fs.readFileSync(path.join(KOK, 'server/server.js'), 'utf8');
  const kurulus = (online.match(/safePool: CONFIG\.freshSafePool\(\)/g) || []).length;
  assert.equal(kurulus, 2,
    'her oda turu (normal ve turnuva) kurulurken havuzu tam acmali');
  assert.ok(/room\.safePool = CONFIG\.freshSafePool\(\)/.test(online),
    'rovansta (yeni mac) havuz sifirlanmiyor');
});

/* --------------------------------------------------------------- online */

const PORT = 18911 + (process.pid % 150);
const URL = 'ws://127.0.0.1:' + PORT + '/ws';
const VERI = fs.mkdtempSync(path.join(os.tmpdir(), 'fourhit-berabere-'));
const WebSocket = require(path.join(KOK, 'server/node_modules/ws'));

let sunucu = null;
function bekle(ms) { return new Promise(r => setTimeout(r, ms)); }

async function sunucuBaslat() {
  sunucu = spawn(process.execPath, [path.join(KOK, 'server', 'server.js')], {
    env: Object.assign({}, process.env, { PORT: String(PORT), FOURHIT_DATA: VERI }),
    stdio: ['ignore', 'pipe', 'pipe']
  });
  sunucu.stderr.on('data', d => { if (process.env.GURULTU) process.stderr.write(d); });
  sunucu.stdout.on('data', d => { if (process.env.GURULTU) process.stdout.write(d); });
  for (let i = 0; i < 100; i++) {
    try {
      const r = await fetch('http://127.0.0.1:' + PORT + '/health');
      if (r.ok) return;
    } catch (e) { /* henuz acilmadi */ }
    await bekle(100);
  }
  throw new Error('sunucu acilmadi');
}

function istemci(ad) {
  const c = { ws: new WebSocket(URL), ad, gelen: [], acik: false };
  c.ws.on('open', () => { c.acik = true; });
  c.ws.on('message', (raw) => {
    let m; try { m = JSON.parse(raw); } catch (e) { return; }
    c.gelen.push(m);
  });
  c.gonder = (o) => c.ws.send(JSON.stringify(o));
  c.al = async (tur, ms) => {
    const son = Date.now() + (ms || 8000);
    while (Date.now() < son) {
      const i = c.gelen.findIndex(m => m.t === tur);
      if (i >= 0) return c.gelen.splice(i, 1)[0];
      await bekle(10);
    }
    throw new Error(ad + ': "' + tur + '" gelmedi. Gelenler: ' +
                    c.gelen.map(m => m.t).join(', '));
  };
  c.bak = (tur) => c.gelen.find(m => m.t === tur) || null;
  c.kapat = () => { try { c.ws.close(); } catch (e) {} };
  return c;
}

async function baglan(ad) {
  const c = istemci(ad);
  for (let i = 0; i < 300 && !c.acik; i++) await bekle(10);
  assert.ok(c.acik, ad + ': baglanti acilmadi');
  c.gonder({ t: 'hello', name: ad, device: 'cihaz-' + ad });
  await c.al('welcome');
  await c.al('account');
  return c;
}

/* Tabladaki sutunlari secer: kazanan tek sutunda dikey dorde gider,
 * kaybeden birbirinden uzak IKI sutun arasinda gidip gelir (hic dizi
 * tutturamaz). Boylece maclar bir kac saniyede ve ISTENEN sonucla biter. */
function sutunSec(spec) {
  const dolu = [];
  for (let c = 0; c < spec.cols; c++) {
    let n = 0;
    for (let r = 0; r < spec.rows; r++) if (spec.mask[r * spec.cols + c]) n++;
    dolu.push({ c, n });
  }
  const uygun = dolu.filter(x => x.n >= 4).sort((a, b) => b.n - a.n);
  assert.ok(uygun.length >= 3, 'tabla bu testin hamle kurgusuna uygun degil');
  const kazanan = uygun[0].c;
  const digerleri = uygun.slice(1).map(x => x.c).sort((a, b) => a - b);
  return { kazanan, kaybeden: [digerleri[0], digerleri[digerleri.length - 1]] };
}

/* Bir turu sonuna kadar oynar; `kazananSeat` dikey dortluyu kuran taraftir. */
async function turOyna(A, B, kazananSeat) {
  const sa = await A.al('start', 12000);
  await B.al('start', 12000);
  const spec = Boards.decode(sa.board);
  const { kazanan, kaybeden } = sutunSec(spec);
  let sira = sa.starter;
  let k = 0;
  for (let ply = 0; ply < 40; ply++) {
    const son = A.bak('roundEnd') || A.bak('matchEnd');
    if (son) break;
    const cl = sira === (A.seat) ? A : B;
    const col = sira === kazananSeat ? kazanan : kaybeden[(k++) % 2];
    cl.gonder({ t: 'move', col });
    await A.al('move', 8000);
    sira = sira === 1 ? 2 : 1;
  }
  const bitti = await A.al('roundEnd', 8000);
  return { start: sa, spec, roundEnd: bitti };
}

test('ONLINE: skor 2-2 olunca karar oyununun tablasi GUVENLI HAVUZDAN gelir',
  async (t) => {
    await sunucuBaslat();
    t.after(() => {
      if (sunucu) sunucu.kill();
      try { fs.rmSync(VERI, { recursive: true, force: true }); } catch (e) {}
    });

    const A = await baglan('ALI');
    const B = await baglan('BORA');
    A.gonder({ t: 'createRoom', connect: 4, color: 'altin' });
    const oda = await A.al('room');
    A.seat = 1;
    B.gonder({ t: 'joinRoom', code: oda.code, color: 'mor' });
    B.seat = 2;

    // 2-2'ye kadar sirayla kazandirilir
    const sira = [1, 2, 1, 2];
    for (let i = 0; i < sira.length; i++) {
      const r = await turOyna(A, B, sira[i]);
      assert.equal(r.roundEnd.winner, sira[i],
        (i + 1) + '. oyunu istenen taraf kazanmali');
      assert.equal(r.start.gold, false,
        (i + 1) + '. oyun karar oyunu OLMAMALI');
    }

    const karar = await A.al('start', 12000);
    assert.equal(karar.gold, true, '2-2 sonrasi oyun GOLD TUR olmali');
    assert.deepEqual(karar.score, [2, 2]);
    const spec = Boards.decode(karar.board);
    const izin = new Set(C.SAFE_POOL.map(anahtar));
    assert.ok(izin.has(specAnahtar(spec)),
      'karar oyununa havuz DISI tabla gonderildi: ' + specAnahtar(spec));

    A.kapat(); B.kapat();
  });
