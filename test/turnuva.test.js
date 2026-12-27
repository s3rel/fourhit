/* FourHit - turnuvadan elenen oyuncunun akisi
 *
 *   node test/turnuva.test.js
 *
 * Sinanan sey: ELENEN OYUNCU TABLODA KILITLI KALMIYOR.
 *
 * Eskiden uc ayri sebepten kaliyordu:
 *   1. sunucu elenen oyuncunun p.tour'unu siliyordu, izleme istegi
 *      "turnuvan yok" diye geri ceviriliyordu,
 *   2. tabloda yarisan insan kalmayinca turnuva aninda sonuclaniyordu,
 *   3. geri kalan maclar benzetiliyordu, yani ortada izlenecek bir oda
 *      bile olmuyordu.
 *
 * Bu test gercek sunucuyla, gercek bir turnuvayla ve gercek hamlelerle
 * oynanir: oyuncu bilerek kaybeder, sonra kalan bir maci canli izler ve
 * turnuvanin sampiyonunu gorur.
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

const PORT = 18711 + (process.pid % 200);
const URL = 'ws://127.0.0.1:' + PORT + '/ws';
const VERI = fs.mkdtempSync(path.join(os.tmpdir(), 'fourhit-tur-'));

let sunucu = null;

function bekle(ms) { return new Promise(r => setTimeout(r, ms)); }

async function sunucuBaslat() {
  sunucu = spawn(process.execPath, [path.resolve(__dirname, '..', 'server', 'server.js')], {
    env: Object.assign({}, process.env, { PORT: String(PORT), FOURHIT_DATA: VERI }),
    stdio: ['ignore', 'pipe', 'pipe']
  });
  sunucu.stdout.on('data', d => { if (process.env.GURULTU) process.stdout.write(d); });
  sunucu.stderr.on('data', d => { if (process.env.GURULTU) process.stderr.write(d); });

  for (let i = 0; i < 100; i++) {
    try {
      const r = await fetch('http://127.0.0.1:' + PORT + '/health');
      if (r.ok) return;
    } catch (e) { /* henuz acilmadi */ }
    await bekle(100);
  }
  throw new Error('sunucu acilmadi');
}

/* Test istemcisi.
 *
 * Tahtayi gercek oyun motoruyla takip eder: sirasi gelince EN KOTU makul
 * hamleyi oynar (ilk acik sutun). Amac kazanmak degil, hizlica kaybedip
 * eleme sonrasi akisi gorebilmek. */
function istemci(ad) {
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
    } else if (m.t === 'start' && m.watch) {
      c.izleniyor = true;
    } else if (m.t === 'move' && c.oyun) {
      Engine.play(c.oyun, m.col);
      c.oyna();
    } else if (m.t === 'roundEnd') {
      c.oyun = null;
    }
  });

  c.gonder = (o) => { try { c.ws.send(JSON.stringify(o)); } catch (e) {} };

  /* Sirasi geldiyse BILEREK KAYBEDEN hamleyi oynar.
   *
   * Eskiden hep ilk acik sutun oynaniyordu. Bu yeterince guvenilir degildi:
   * ceyrek final botunun "seviye hatasi" dali (client/js/ai.js, randomness
   * 0.08) savunmayi ara sira kaciriyor, test istemcisi maci kazanip yari
   * finale cikiyordu - ve "ceyrek finalde elenmeliydik" dogrulamasi sahte
   * bir hata veriyordu. Kosularin yuzde birkaci bu yuzden kiriliyordu.
   *
   * Simdi rakibe ANLIK kazanma firsati veren bir sutun secilir. Bot her
   * seviyede once KENDI kazanma hamlesini oynar (ai.js'teki 1. adim,
   * rastgelelik dalindan ONCE gelir), yani bu firsati asla kacirmaz.
   * Boylece eleme KESINLESIR - hizlandirmak amac degil. */
  c.kaybedenHamle = (g) => {
    const acik = Engine.legal(g);
    const rakip = c.koltuk === 1 ? 2 : 1;
    let yedek = -1;
    for (const col of acik) {
      Engine.play(g, col);
      const kendimKazandim = g.winner === c.koltuk;
      let rakipKazanir = false;
      if (!kendimKazandim && g.winner === 0) {
        for (const d of Engine.legal(g)) {
          Engine.play(g, d);
          if (g.winner === rakip) rakipKazanir = true;
          Engine.undo(g);
          if (rakipKazanir) break;
        }
      }
      const beraberlik = g.winner === 3;
      Engine.undo(g);
      if (kendimKazandim) continue;      // kazanmak istemiyoruz
      if (beraberlik) continue;          // beraberlik bu oyunda istenmiyor
      if (rakipKazanir) return col;      // en iyisi: rakibe mac topu
      if (yedek < 0) yedek = col;        // hic firsat yoksa kazanmayan hamle
    }
    return yedek >= 0 ? yedek : acik[0];
  };

  c.oyna = () => {
    const g = c.oyun;
    if (!g || g.winner !== 0) return;
    if (g.turn !== c.koltuk) return;
    const acik = Engine.legal(g);
    if (!acik.length) return;
    const sutun = c.kaybedenHamle(g);
    setTimeout(() => {
      if (c.oyun === g && g.turn === c.koltuk && g.winner === 0) {
        c.gonder({ t: 'move', col: sutun });
      }
    }, 40);
  };

  c.al = async (tur, ms) => {
    const son = Date.now() + (ms || 8000);
    while (Date.now() < son) {
      const i = c.gelen.findIndex(m => m.t === tur);
      if (i >= 0) return c.gelen.splice(i, 1)[0];
      await bekle(20);
    }
    throw new Error(ad + ': "' + tur + '" gelmedi. Gelenler: ' +
                    c.gelen.map(m => m.t).join(', '));
  };

  c.acikBekle = async () => {
    for (let i = 0; i < 300 && !c.acik; i++) await bekle(10);
    if (!c.acik) throw new Error(ad + ': baglanti acilmadi');
    return c;
  };

  /* Tampondaki eski mesajlari atar. Kendi macimizdan kalan 'start'
   * mesaji, sonradan bekledigimiz IZLEME yayiniyla karisabilir. */
  c.temizle = (tur) => { c.gelen = c.gelen.filter(m => m.t !== tur); };

  c.kapat = () => { try { c.ws.close(); } catch (e) {} };
  return c;
}

async function baglan(ad) {
  const c = istemci(ad);
  await c.acikBekle();
  c.gonder({ t: 'hello', name: ad, device: 'cihaz-' + ad + '-' + Math.random() });
  await c.al('welcome');
  await c.al('account');
  return c;
}

test.before(async () => { await sunucuBaslat(); });
test.after(() => {
  if (sunucu) sunucu.kill();
  try { fs.rmSync(VERI, { recursive: true, force: true }); } catch (e) {}
});

/* ------------------------------------------------------------------------ */

/* SURE: bu test 25 dakikaya kadar surebilir ve bu BILEREKTIR.
 *
 * Kadro maclari artik insan temposunda oynaniyor (CONFIG.WATCH_DELAY_MS;
 * hamle basina ortalama ~2 sn, eskiden ~0,5 sn) ve tablonun TAMAMI sahada
 * oynaniyor, benzetilmiyor. Olculen deger: elenme 36. saniyede, tablonun
 * sonu 990. saniyede (ceyrek + yari + final, hepsi gercek mac).
 *
 * Tavan 990 sn'nin ~%40 ustune konuldu: yavas bir makinede kirmizi
 * vermesin ama GERCEK bir takilma (oda kapanmiyor, arama donmuyor) hala
 * yakalansin. Bu dosya CI'da degil, test:tam ile elle kosar. */
test('elenen oyuncu tabloda kalir, kalan maclari izler ve sampiyonu gorur',
  { timeout: 1500000 }, async () => {

  const t0 = Date.now();
  const sure = (ad) => console.log('  [sure] ' + ad + ': ' + ((Date.now() - t0) / 1000).toFixed(1) + ' sn');
  const c = await baglan('ELENEN');
  c.gonder({ t: 'tourJoin' });

  // Lobi en gec 12 saniyede kapanir (CONFIG.TOURNEY.FILL_MAX_MS).
  const basladi = await c.al('tourStart', 16000);
  assert.equal(basladi.bracket.entrants.length, 8, 'tabloda sekiz katilimci olmali');
  assert.ok(basladi.bracket.you >= 0, 'oyuncu tabloda yer almali');

  // --- bilerek kaybet: ceyrek finalde elenmeliyiz ------------------------
  const elendi = await c.al('tourOut', 150000);
  sure('elendim');
  assert.equal(elendi.stage, 0, 'ceyrek finalde elenmeliydik');
  assert.equal(elendi.izlenebilir, true,
               'sunucu elenen oyuncuya izlemenin acik oldugunu bildirmeli');

  // --- GERILEME TESTI: tablo elenmeyle birlikte kapanmamali --------------
  // Eskiden son insan elenince sunucu tabloyu aninda sonuclandiriyordu.
  // Simdi bakan bir insan oldugu surece maclar gercekten oynanir.
  assert.equal(elendi.bracket.done, false,
               'oyuncu elendi diye turnuva bitmemeli');

  // --- canli bir mac bulunana kadar tabloyu izle -------------------------
  let canli = null;
  const sonTarama = Date.now() + 30000;
  let tablo = elendi.bracket;
  while (Date.now() < sonTarama) {
    const ms = tablo.rounds[tablo.stage] || [];
    const i = ms.findIndex(m => m.live && !m.done);
    if (i >= 0) { canli = { stage: tablo.stage, i }; break; }
    const g = await c.al('tourBracket', 30000);
    tablo = g.bracket;
    if (tablo.done) break;
  }
  assert.ok(canli, 'elenen oyuncunun izleyebilecegi CANLI bir mac olmali');

  // --- izlemeye gec -------------------------------------------------------
  // Kendi macimizin 'start' mesaji hala tamponda; yayini onunla karistirmayalim.
  c.temizle('start');
  c.gonder({ t: 'tourWatch', stage: canli.stage, i: canli.i });
  const yayin = await c.al('start', 15000);
  assert.equal(yayin.watch, true, 'izleme yayini gelmeli');
  assert.equal(yayin.you, 0, 'izleyici koltukta olmamali (salt okunur tahta)');
  assert.equal(yayin.names.length, 2, 'yayinda iki taraf olmali');

  // --- turnuva sonuna kadar oynanmali -------------------------------------
  sure('izleme basladi');
  const bitti = await c.al('tourEnd', 1400000);
  sure('turnuva bitti');
  assert.ok(bitti.champion, 'bir sampiyon belli olmali');
  assert.equal(bitti.won, false, 'elenen oyuncu sampiyon olamaz');
  assert.equal(bitti.bracket.done, true, 'tablo tamamlanmis olmali');

  /* ---- SUNUCU BOSA DUSTU MU? ----
   *
   * Turnuvada ayni anda uc yapay zeka odasi acilabiliyor. Biri kapanmaz ya
   * da bir arama donmeye devam ederse sunucu bostayken de CPU yakar -
   * gelistirme makinesinde bir is parcaciginin saatlerce %100'de kaldigi
   * gorulmustu. Burada olculen sey sayfanin acilip acilmadigi degil,
   * tablonun ARDINDAN geriye is kalip kalmadigi. */
  const sonDurum = await fetch('http://127.0.0.1:' + PORT + '/health').then(r => r.json());
  assert.equal(sonDurum.brackets, 0, 'tablo kapanmis olmali');
  assert.equal(sonDurum.liveRooms, 0, 'canli oda kalmamali');
  assert.equal(sonDurum.botRooms, 0, 'yapay zeka odasi kalmamali');
  assert.equal(sonDurum.rooms, 0, 'hic oda kalmamali');

  c.kapat();
});

/* Izleme izni YALNIZCA bos oyuncuya verilir: kendi maci surerken izlemeye
 * gecen oyuncu kendi sayacini kaybeder ve hukmen hamle yer. */
test('kendi maci surerken izlemeye gecilemez', { timeout: 90000 }, async () => {
  const c = await baglan('MESGUL');
  c.gonder({ t: 'tourJoin' });
  const basladi = await c.al('tourStart', 16000);

  // kendi macimiz acilsin
  await c.al('start', 20000);

  // tablodaki herhangi bir baska maci izlemeye calis
  const ms = basladi.bracket.rounds[0] || [];
  const benim = ms.findIndex(m => m.a === basladi.bracket.you || m.b === basladi.bracket.you);
  const baska = ms.findIndex((m, i) => i !== benim);
  c.gonder({ t: 'tourWatch', stage: 0, i: baska });

  const red = await c.al('watchEnd', 10000);
  assert.ok(red.reason === 'macinSuruyor' || red.reason === 'bitti',
            'kendi maci surerken izleme reddedilmeli (sebep: ' + red.reason + ')');

  c.gonder({ t: 'tourLeave' });
  c.kapat();
});
