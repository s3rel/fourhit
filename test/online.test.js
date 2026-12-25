/* FourHit - uctan uca online akis testi
 *
 *   node --test test/online.test.js
 *
 * Gercek sunucuyu ayri bir surecte baslatir ve GERCEK WebSocket istemcileriyle
 * baglanir. Burada sinanan sey tek tek fonksiyonlar degil, OYUNCUNUN YASADIGI
 * AKIS: baglan, hesabin acilsin, mac bul, oyna, puanin hesabina islensin,
 * uygulamayi kapat, geri gel - her sey yerinde olsun.
 */
'use strict';

const test = require('node:test');
const assert = require('node:assert');
const { spawn } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');
const WebSocket = require('../server/node_modules/ws');
const Boards = require('../client/js/boards.js');
const Engine = require('../client/js/engine.js');

const PORT = 18411 + (process.pid % 200);
const URL = 'ws://127.0.0.1:' + PORT + '/ws';
const VERI = fs.mkdtempSync(path.join(os.tmpdir(), 'fourhit-e2e-'));

let sunucu = null;

function bekle(ms) { return new Promise(r => setTimeout(r, ms)); }

/* Sunucuyu baslatir ve saglik ucu cevap verene kadar bekler. */
async function sunucuBaslat() {
  sunucu = spawn(process.execPath, [path.resolve(__dirname, '..', 'server', 'server.js')], {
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

/* Test istemcisi: gelen mesajlari biriktirir, beklemeyi kolaylastirir. */
function istemci(ad) {
  const c = {
    ws: new WebSocket(URL),
    ad: ad,
    gelen: [],
    acik: false,
    kapandi: false
  };
  c.ws.on('open', () => { c.acik = true; });
  c.ws.on('close', () => { c.kapandi = true; });
  c.ws.on('message', (raw) => {
    let m; try { m = JSON.parse(raw); } catch (e) { return; }
    c.gelen.push(m);
  });

  c.gonder = (o) => c.ws.send(JSON.stringify(o));

  /* Belirli bir mesaj turu gelene kadar bekler. */
  c.al = async (tur, ms) => {
    const son = Date.now() + (ms || 6000);
    while (Date.now() < son) {
      const i = c.gelen.findIndex(m => m.t === tur);
      if (i >= 0) return c.gelen.splice(i, 1)[0];
      await bekle(15);
    }
    throw new Error(ad + ': "' + tur + '" mesaji gelmedi. Gelenler: ' +
                    c.gelen.map(m => m.t).join(', '));
  };

  c.acikBekle = async () => {
    for (let i = 0; i < 200 && !c.acik; i++) await bekle(10);
    if (!c.acik) throw new Error(ad + ': baglanti acilmadi');
    return c;
  };

  c.kapat = () => { try { c.ws.close(); } catch (e) {} };
  return c;
}

/* Baglanir, 'hello' yollar, hesabini alir. */
async function baglan(ad, auth, ekstra) {
  const c = istemci(ad);
  await c.acikBekle();
  c.gonder(Object.assign({ t: 'hello', name: ad, auth: auth, device: 'cihaz-' + ad }, ekstra || {}));
  c.welcome = await c.al('welcome');
  c.account = await c.al('account');
  return c;
}

test.before(async () => { await sunucuBaslat(); });
test.after(() => {
  if (sunucu) sunucu.kill();
  try { fs.rmSync(VERI, { recursive: true, force: true }); } catch (e) {}
});

/* ------------------------------------------------------------------ hesap */

test('ilk baglantida konuk hesap acilir ve anahtar verilir', async () => {
  const c = await baglan('AYSE');
  assert.ok(c.account.key, 'yeni hesabin anahtari gonderilmeli');
  assert.ok(c.account.profile.id, 'hesap kimligi gelmeli');
  assert.equal(c.account.profile.korumali, false, 'yeni hesap konuk olmali');
  assert.equal(c.account.profile.xp, 0);
  assert.equal(c.account.profile.name, 'AYSE');
  c.kapat();
});

test('anahtarla geri donen oyuncu AYNI hesaba baglanir', async () => {
  const birinci = await baglan('MERT');
  const auth = { id: birinci.account.profile.id, key: birinci.account.key };

  // cevrimdisi kazanilmis bir CPU maci bildirilir
  birinci.gonder({ t: 'xp', reason: 'cpu', level: 'hard' });
  const kazanc = await birinci.al('xp');
  assert.equal(kazanc.gain, 280, 'zor seviye CPU galibiyeti 280 puan');
  birinci.kapat();
  await bekle(120);

  // uygulama kapandi, yeniden acildi
  const ikinci = await baglan('MERT', auth);
  assert.equal(ikinci.account.profile.id, auth.id, 'ayni hesap donmeli');
  assert.equal(ikinci.account.profile.xp, 280, 'puan hesapta kalmali');
  assert.equal(ikinci.account.key, undefined, 'var olan hesaba yeni anahtar verilmez');
  ikinci.kapat();
});

test('istemci kendi puanini uyduramaz', async () => {
  const c = await baglan('HILECI');
  const auth = { id: c.account.profile.id, key: c.account.key };

  // 1. uydurma sebep
  c.gonder({ t: 'xp', reason: 'uydurma', level: 'hard' });
  // 2. sunucunun verdigi sebep ama devasa miktar iddiasiyla
  c.gonder({ t: 'xp', reason: 'onlineKazan', gain: 999999 });
  // 3. gecerli yerel olay - yalnizca bu gecmeli
  c.gonder({ t: 'xp', reason: 'cpu', level: 'easy' });

  const r = await c.al('xp');
  assert.equal(r.gain, 50, 'yalnizca gecerli yerel olay puan vermeli');
  assert.equal(r.xp, 50, 'online puani istemci isteyerek alamaz');
  c.kapat();

  const geri = await baglan('HILECI', auth);
  assert.equal(geri.account.profile.xp, 50);
  geri.kapat();
});

test('hesap korunur ve baska cihazdan girilebilir', async () => {
  const telefon = await baglan('ELIF');
  telefon.gonder({ t: 'xp', reason: 'cpu', level: 'medium' });
  await telefon.al('xp');

  telefon.gonder({ t: 'accountClaim', user: 'elif', pass: 'parola1' });
  const korunan = await telefon.al('account');
  assert.equal(korunan.ok, 'claim');
  assert.equal(korunan.profile.korumali, true);
  assert.equal(korunan.profile.user, 'elif');
  assert.equal(korunan.profile.xp, 140, 'koruma ilerlemeyi silmemeli');

  // ayni kullanici adi ikinci kez alinamaz
  const baskasi = await baglan('TAKLIT');
  baskasi.gonder({ t: 'accountClaim', user: 'ELIF', pass: 'baska' });
  const hata = await baskasi.al('accountErr');
  assert.equal(hata.err, 'dolu');
  baskasi.kapat();

  // tablet: hicbir anahtari yok, kullanici adi + sifre ile giriyor
  const tablet = await baglan('TABLET');
  assert.notEqual(tablet.account.profile.id, korunan.profile.id);
  tablet.gonder({ t: 'accountLogin', user: 'elif', pass: 'parola1' });
  const giris = await tablet.al('account');
  assert.equal(giris.ok, 'login');
  assert.equal(giris.profile.id, korunan.profile.id, 'ayni hesaba girilmeli');
  assert.equal(giris.profile.xp, 140, 'ilerleme tablette de gorunmeli');
  assert.ok(giris.key, 'tablete kendi anahtari verilmeli');

  // yanlis sifre gecmez
  const sahte = await baglan('SAHTE');
  sahte.gonder({ t: 'accountLogin', user: 'elif', pass: 'yanlis' });
  const red = await sahte.al('accountErr');
  assert.equal(red.err, 'hatali');
  sahte.kapat();

  telefon.kapat();
  tablet.kapat();
});

test('hesap sistemi oncesi cihaz ilerlemesi bir kez aktarilir', async () => {
  const c = await baglan('ESKIOYUNCU', null, {
    snapshot: { xp: 7400, cups: { k05: 1 }, stats: { mac: 20, galip: 12 } }
  });
  assert.equal(c.account.profile.xp, 7400, 'eski ilerleme aktarilmali');
  assert.equal(c.account.profile.cups.k05, 1);
  const auth = { id: c.account.profile.id, key: c.account.key };
  c.kapat();
  await bekle(100);

  // ikinci kez gonderilirse yok sayilmali (hesap artik bos degil)
  const geri = await baglan('ESKIOYUNCU', auth, { snapshot: { xp: 9999999 } });
  assert.equal(geri.account.profile.xp, 7400);
  geri.kapat();
});

/* ------------------------------------------------------------------- mac */

test('iki oyuncu eslesir, mac oynanir, puan hesaplara islenir', async () => {
  const a = await baglan('OYUNCU-A');
  const b = await baglan('OYUNCU-B');
  const authA = { id: a.account.profile.id, key: a.account.key };

  a.gonder({ t: 'quickmatch', connect: 4 });
  b.gonder({ t: 'quickmatch', connect: 4 });

  const startA = await a.al('start', 9000);
  const startB = await b.al('start', 9000);
  assert.ok(startA.board, 'tabla gelmeli');
  assert.equal(startA.you + startB.you, 3, 'ikisi ayri koltukta olmali');

  // Macin sonuna kadar oynatmak yerine ayrilmayi kullaniriz: hukmen sonuc da
  // ayni puan yolundan gecer ve testi hizli tutar.
  b.gonder({ t: 'leave' });

  const son = await a.al('matchEnd', 9000);
  assert.equal(son.winner, startA.you, 'kalan taraf maci almali');
  assert.equal(son.forfeit, true);

  const puan = await a.al('xp', 9000);
  assert.equal(puan.reason, 'onlineKazan');
  assert.equal(puan.gain, 500);

  const hesap = await a.al('account', 9000);
  assert.equal(hesap.profile.xp, 500);
  assert.equal(hesap.profile.stats.mac, 1);
  assert.equal(hesap.profile.stats.galip, 1);

  a.kapat(); b.kapat();
  await bekle(150);

  const geri = await baglan('OYUNCU-A', authA);
  assert.equal(geri.account.profile.xp, 500, 'online puan hesapta kalmali');
  geri.kapat();
});

/* --------------------------------------------------- sessiz yutma / bayat oda
 *
 * Kok neden: oyuncunun uzerinde bir oda varsa (canli ya da bitmis ama
 * henuz kapatilmamis) sunucu quickmatch/createRoom/joinRoom isteklerini
 * SESSIZCE yutuyordu (`if (player.room) return;`) - ne queued ne matched
 * ne hata geliyordu, istemcideki sayac sonsuza kadar sayiyordu. Canli
 * sunucuda olculmustu: oda uzerindeyken tekrar quickmatch -> 12 saniye
 * tam sessizlik. Bu iki test o bosluga bakar.
 */

/* turnuva.test.js'teki ile ayni fikirde: tahtayi gercek motorla takip eder,
 * ama burada amac kaybetmek degil GERCEKTEN KAZANMAK - mac dogal yoldan
 * (hic kimse 'leave' gondermeden) bitsin diye. Kazanma firsati varsa once
 * o oynanir, yoksa ilk acik sutun. */
function oyuncuBaglat(ad) {
  const c = { ws: new WebSocket(URL), ad, gelen: [], acik: false, oyun: null, koltuk: 0 };
  c.ws.on('open', () => { c.acik = true; });
  c.ws.on('message', (raw) => {
    let m; try { m = JSON.parse(raw); } catch (e) { return; }
    c.gelen.push(m);
    if (m.t === 'start' && !m.watch) {
      c.koltuk = m.you;
      const spec = Boards.decode(m.board);
      c.oyun = Engine.fromMoves(spec, m.moves || [], m.starter, m.connect);
      c.oyna();
    } else if (m.t === 'move' && c.oyun) {
      Engine.play(c.oyun, m.col);
      c.oyna();
    } else if (m.t === 'roundEnd') {
      c.oyun = null;
    }
  });
  c.oyna = () => {
    const g = c.oyun;
    if (!g || g.winner || g.turn !== c.koltuk) return;
    const acik = Engine.legal(g);
    if (!acik.length) return;
    let sutun = acik[0];
    for (const col of acik) {
      Engine.play(g, col);
      const kazandi = g.winner === c.koltuk;
      Engine.undo(g);
      if (kazandi) { sutun = col; break; }
    }
    setTimeout(() => {
      if (c.oyun === g && g.turn === c.koltuk && !g.winner) c.gonder({ t: 'move', col: sutun });
    }, 30);
  };
  c.gonder = (o) => { try { c.ws.send(JSON.stringify(o)); } catch (e) {} };
  c.al = async (tur, ms) => {
    const son = Date.now() + (ms || 8000);
    while (Date.now() < son) {
      const i = c.gelen.findIndex(m => m.t === tur);
      if (i >= 0) return c.gelen.splice(i, 1)[0];
      await bekle(15);
    }
    throw new Error(ad + ': "' + tur + '" gelmedi. Gelenler: ' + c.gelen.map(m => m.t).join(', '));
  };
  c.acikBekle = async () => {
    for (let i = 0; i < 200 && !c.acik; i++) await bekle(10);
    if (!c.acik) throw new Error(ad + ': baglanti acilmadi');
    return c;
  };
  c.kapat = () => { try { c.ws.close(); } catch (e) {} };
  return c;
}

test('oda uzerindeyken (mac canli) tekrar quickmatch sessizce yutulmaz', async () => {
  const a = await baglan('CANLI-A');
  const b = await baglan('CANLI-B');

  a.gonder({ t: 'quickmatch', connect: 4 });
  b.gonder({ t: 'quickmatch', connect: 4 });
  await a.al('matched');
  await b.al('matched');
  await a.al('start', 9000);
  await b.al('start', 9000);

  // mac hala devam ederken (move mesajlari akarken) ayni oyuncu tekrar arar
  a.gonder({ t: 'quickmatch', connect: 4 });
  const cevap = await a.al('error', 3000);
  assert.equal(cevap.code, 'macta', 'canli odadayken acik bir hata gelmeli, sessiz kalinmamali');

  a.kapat(); b.kapat();
});

test('mac dogal yoldan bitip kimse leave gondermeyince bayat oda temizlenir', async () => {
  const a = oyuncuBaglat('BAYAT-A');
  const b = oyuncuBaglat('BAYAT-B');
  await a.acikBekle(); await b.acikBekle();
  a.gonder({ t: 'hello', name: 'BAYAT-A' });
  b.gonder({ t: 'hello', name: 'BAYAT-B' });
  await a.al('welcome'); await b.al('welcome');

  a.gonder({ t: 'quickmatch', connect: 4 });
  b.gonder({ t: 'quickmatch', connect: 4 });
  await a.al('matched'); await b.al('matched');

  // mac GERCEK hamlelerle dogal yoldan biter, kimse 'leave' gondermez;
  // boylece oda bitmis (over:true) ama HALA 'rooms' haritasinda kalir -
  // tam da bayat referansi doguran durum.
  await a.al('matchEnd', 25000);
  await b.al('matchEnd', 25000);

  // A hala o (bitmis) odayi gosteren bir player.room'a sahip; tekrar arar -
  // sessiz kalinmamali, hizlica queued/matched/error gelmeli.
  const basla = Date.now();
  a.gonder({ t: 'quickmatch', connect: 4 });
  let cevap = null;
  for (let i = 0; i < 200 && !cevap; i++) {
    const idx = a.gelen.findIndex(m => m.t === 'queued' || m.t === 'matched' || m.t === 'error');
    if (idx >= 0) cevap = a.gelen[idx];
    else await bekle(15);
  }
  assert.ok(cevap, 'bayat oda referansindan sonra sessiz kalinmamali (queued/matched/error gelmeli)');
  assert.ok(Date.now() - basla < 3000,
    'cevap hizli gelmeli - eski sessizlik 12 saniyeye kadar surebiliyordu');

  a.kapat(); b.kapat();
});

/* Istemci (client/js/main.js, startQueueTicker) geri sayimi 'queued'
 * mesajinin waitMs alanindan kurar ve bunu BIR KEZ kilitler; sonraki
 * 'queued' mesajlari waitMs tasimasa da geri sayimi SIFIRLAMAZ. Bu testte
 * tarayici yok, dogrudan istemci kodu calistirilamiyor - ama istemcinin
 * dayandigi SOZLESME burada: kuyruga YALNIZ giren bir oyuncu ayni istekte
 * once waitMs'li, hemen ardindan waitMs'siz bir 'queued' alir (quickmatch
 * isleyicisindeki dogrudan send + tryQuickMatch'in kuyruk-boyu bildirimi).
 * Bu sozlesme degisirse istemcinin "ikincisi sifirlamasin" varsayimi da
 * gecersiz kalir - bu test o degisimi yakalar. */
test('kuyruktaki oyuncu once waitMsli sonra waitMssiz queued alir', async () => {
  const a = await baglan('TEK-KUYRUK');
  a.gonder({ t: 'quickmatch', connect: 4 });

  const ilk = await a.al('queued', 3000);
  assert.ok(typeof ilk.waitMs === 'number' && ilk.waitMs > 0,
    'ilk queued waitMs tasimali - istemcinin geri sayimi bundan kurulur');

  const ikinci = await a.al('queued', 3000);
  assert.equal(ikinci.waitMs, undefined,
    'ikinci queued waitMs TASIMAMALI - istemci bunu sayaci sifirlama sinyali saymamali');

  a.kapat();
});

/* -------------------------------------------------------------- turnuva */

test('gunluk turnuva hakki hesaba yazilir: ayni gun ikinci kez girilemez', async () => {
  const c = await baglan('TURNUVACI');
  const auth = { id: c.account.profile.id, key: c.account.key };

  c.gonder({ t: 'tourJoin' });
  await c.al('tourQueued');
  const basladi = await c.al('tourStart', 12000);
  assert.equal(basladi.bracket.entrants.length, 8, 'tablo 8 kisilik olmali');

  const katilim = await c.al('xp', 9000);
  assert.equal(katilim.reason, 'turnuvaKatil');
  assert.equal(katilim.gain, 250);

  // ayni oturumdan tekrar katilmak: reddedilmeli
  c.gonder({ t: 'tourLeave' });
  await bekle(300);
  c.gonder({ t: 'tourJoin' });
  const red = await c.al('tourDenied', 6000);
  assert.equal(red.reason, 'bugun');

  // uygulamayi silip yeniden kurmus gibi: anahtarla geri gelince yine hak yok
  c.kapat();
  await bekle(200);
  const geri = await baglan('TURNUVACI', auth);
  assert.equal(geri.account.profile.days[red.dayKey].girdi, true,
    'gunluk hak hesabin kaydinda olmali');
  geri.gonder({ t: 'tourJoin' });
  const red2 = await geri.al('tourDenied', 6000);
  assert.equal(red2.reason, 'bugun');
  geri.kapat();
});

/* ------------------------------------------------------------- siralama */

test('siralama listesi puana gore gelir', async () => {
  const c = await baglan('SIRALAMACI');
  c.gonder({ t: 'board' });
  const b = await c.al('board');
  assert.ok(Array.isArray(b.list));
  assert.ok(b.list.length > 0, 'onceki testlerden puanli oyuncular olmali');
  for (let i = 1; i < b.list.length; i++) {
    assert.ok(b.list[i - 1].xp >= b.list[i].xp, 'liste puana gore azalan olmali');
  }
  c.kapat();
});

test('HTTP siralama ucu da ayni listeyi verir', async () => {
  const r = await fetch('http://127.0.0.1:' + PORT + '/api/board');
  assert.equal(r.status, 200);
  const o = await r.json();
  assert.equal(o.ok, true);
  assert.ok(o.list.length > 0);
  assert.ok(o.dayKey);
  // hesap kimliginden baska gizli alan sizmamali
  for (const satir of o.list) {
    assert.equal(satir.pass, undefined);
    assert.equal(satir.keys, undefined);
  }
});

/* --------------------------------------------------------------- saglik */

test('saglik ucu hesap sayilarini bildirir', async () => {
  const r = await fetch('http://127.0.0.1:' + PORT + '/health');
  const o = await r.json();
  assert.equal(o.ok, true);
  assert.ok(o.accounts.toplam > 0, 'acilan hesaplar sayilmali');
  assert.ok(o.accounts.korumali >= 1, 'sifre belirlenen hesap sayilmali');
});

test('devasa mesaj baglantiyi dusurur, sunucu ayakta kalir', async () => {
  const c = istemci('KOTUNIYET');
  await c.acikBekle();
  c.gonder({ t: 'hello', name: 'KOTUNIYET' });
  await c.al('welcome');
  c.ws.send(JSON.stringify({ t: 'hello', name: 'x'.repeat(40000) }));

  for (let i = 0; i < 100 && !c.kapandi; i++) await bekle(20);
  assert.equal(c.kapandi, true, 'asiri buyuk mesaj baglantiyi kapatmali');

  const r = await fetch('http://127.0.0.1:' + PORT + '/health');
  assert.equal(r.status, 200, 'sunucu ayakta kalmali');
});

test('depolamasi kapali istemci her baglantida yeni hesap acmaz', async () => {
  // Gizli sekmede localStorage calismaz: istemci anahtari saklayamaz ve
  // 'hello' icinde auth gonderemez. Oturum ayakta oldugu surece ayni hesap
  // kullanilmali, yoksa oyuncunun o oturumdaki ilerlemesi her kopusta silinir.
  const c = istemci('GIZLI');
  await c.acikBekle();
  c.gonder({ t: 'hello', name: 'GIZLI' });
  const hosgeldin = await c.al('welcome');
  const oturum = hosgeldin.token;
  const ilk = await c.al('account');

  c.gonder({ t: 'xp', reason: 'cpu', level: 'hard' });
  await c.al('xp');

  // Yeniden baglanma: oturum anahtari var, HESAP anahtari yok.
  c.gonder({ t: 'hello', name: 'GIZLI', token: oturum });
  await c.al('welcome');
  const ikinci = await c.al('account');

  assert.equal(ikinci.profile.id, ilk.profile.id, 'ayni hesap korunmali');
  assert.equal(ikinci.profile.xp, 280, 'oturum icindeki ilerleme silinmemeli');
  c.kapat();
});

/* ------------------------------------------------- adres basina sinirlar
 *
 * Sunucu ters vekil olmadan dogrudan internete bakabiliyor. Bu testler,
 * tek bir adresin sunucuyu yoramadigini dogrular.
 */

test('ayni adresten sinirsiz soket acilamaz', async () => {
  // Varsayilan sinir 12; ustune cikildiginda fazla baglantilar kapatilir.
  const soketler = [];
  for (let i = 0; i < 16; i++) {
    const c = istemci('SEL' + i);
    soketler.push(c);
  }
  // acilmalarini bekle
  await bekle(900);
  const kapali = soketler.filter(c => c.kapandi).length;
  assert.ok(kapali >= 3,
    'sinirin ustundeki baglantilar kapatilmali (kapanan: ' + kapali + ')');

  // sinir icindekiler calismaya devam etmeli
  const ayakta = soketler.filter(c => !c.kapandi);
  assert.ok(ayakta.length >= 10, 'sinir icindekiler ayakta kalmali');
  const ilk = ayakta[0];
  ilk.gonder({ t: 'hello', name: 'SELTEST' });
  const w = await ilk.al('welcome');
  assert.ok(w.token, 'sinir icindeki baglanti normal calismali');

  for (const c of soketler) c.kapat();
  await bekle(400);
});

test('HTTP istek siniri asilinca 429 doner', async () => {
  // Varsayilan dakikada 240; hizlica asip 429 bekliyoruz.
  let sonDurum = 200, kacinci = 0;
  for (let i = 0; i < 300; i++) {
    const r = await fetch('http://127.0.0.1:' + PORT + '/health');
    sonDurum = r.status;
    if (r.status === 429) { kacinci = i; break; }
  }
  assert.equal(sonDurum, 429, 'sinir asilinca 429 donmeli');
  assert.ok(kacinci > 100, 'sinir cok erken devreye girmemeli (girdigi istek: ' + kacinci + ')');

  // Saglik ucu yine de calisiyor olmali (sayac pencereyle sifirlanir)
  assert.ok(kacinci < 300);
});
