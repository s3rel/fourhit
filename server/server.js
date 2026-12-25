/* FourHit - online sunucu (VPS)
 *
 * Sunucu HAKEMDIR: tabla, sira ve sure burada tutulur. Istemciden gelen her
 * hamle dogrulanir; gecersizse yok sayilir. Boylece istemci tarafli hile
 * (baskasinin sirasinda oynama, dolu sutuna atma, sureyi uzatma) mumkun degildir.
 *
 * Calistirma:  node server.js            (varsayilan port 8080)
 *              PORT=3000 node server.js
 */
'use strict';

const http = require('http');
const fs = require('fs');
const path = require('path');
const { WebSocketServer } = require('ws');

const CONFIG = require('../client/js/config.js');
const Boards = require('../client/js/boards.js');
const Engine = require('../client/js/engine.js');
const Bot = require('./bot.js');
const Roster = require('./roster.js');
const Tour = require('./tournament.js');
const Reactions = require('../client/js/reactions.js');
const Career = require('../client/js/career.js');
const Accounts = require('./accounts.js');

const PORT = Number(process.env.PORT || 8080);
const CLIENT_DIR = path.resolve(__dirname, '..', 'client');
const TURN_MS = CONFIG.TURN_SECONDS * 1000;
const GRACE_MS = CONFIG.RECONNECT_GRACE_MS;
const ROUND_BREAK_MS = 2600;

/* Oyuncu hesaplari. Veri dizini disaridan verilebilir (FOURHIT_DATA), cunku
 * yayinda kod dizini guncellemeyle degisirken hesap dosyasi KALMALIDIR. */
const accounts = Accounts.open({
  file: process.env.FOURHIT_DATA
    ? path.resolve(process.env.FOURHIT_DATA, 'accounts.json')
    : undefined,
  log: (...a) => log(...a)
});

/* ---------------------------------------------------------------- statik */

const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8',
  '.png': 'image/png', '.svg': 'image/svg+xml', '.ico': 'image/x-icon',
  '.webmanifest': 'application/manifest+json'
};

/* ------------------------------------------------- adres basina sinirlar
 *
 * Sunucu su an DOGRUDAN internete bakiyor: onunde ters vekil (Caddy/nginx)
 * yok, yani hiz siniri ve istek suzgeci de yok. Ters vekil arkasina
 * alinana kadar en temel iki kalkan burada duruyor:
 *
 *   1. ayni adresten acilabilecek es zamanli baglanti sayisi
 *   2. ayni adresten dakikada yapilabilecek HTTP istegi sayisi
 *
 * Amac saldiriyi durdurmak degil - onu ters vekil yapar - tek bir adresin
 * sunucuyu kazara ya da kabaca yormasini engellemek.
 *
 * FOURHIT_TRUST_PROXY=1 verildiginde adres X-Forwarded-For'dan okunur.
 * Vekil YOKKEN bu asla acilmamali: istemci basligi uydurup siniri atlar. */
const TRUST_PROXY = process.env.FOURHIT_TRUST_PROXY === '1';
const IP_SOKET_SINIRI = Number(process.env.FOURHIT_IP_SOCKETS || 12);
const IP_ISTEK_SINIRI = Number(process.env.FOURHIT_IP_REQS || 240);

const ipSoket = new Map();     // adres -> acik soket sayisi
const ipIstek = new Map();     // adres -> { n, at }

function adresOf(req) {
  if (TRUST_PROXY) {
    const xff = req.headers['x-forwarded-for'];
    if (xff) return String(xff).split(',')[0].trim().slice(0, 45);
  }
  const s = req.socket;
  return (s && (s.remoteAddress || '')).replace(/^::ffff:/, '') || '?';
}

function istekHakki(adres) {
  const now = Date.now();
  const k = ipIstek.get(adres);
  if (!k || now - k.at > 60000) { ipIstek.set(adres, { n: 1, at: now }); return true; }
  if (k.n >= IP_ISTEK_SINIRI) return false;
  k.n++;
  return true;
}

/* Sayaclar sonsuza kadar birikmesin. */
setInterval(() => {
  const now = Date.now();
  for (const [a, k] of ipIstek) if (now - k.at > 120000) ipIstek.delete(a);
  for (const [a, n] of ipSoket) if (n <= 0) ipSoket.delete(a);
}, 120000).unref();

const server = http.createServer((req, res) => {
  const adres = adresOf(req);
  if (!istekHakki(adres)) {
    res.writeHead(429, { 'content-type': 'text/plain; charset=utf-8', 'retry-after': '60' });
    return res.end('cok fazla istek');
  }
  if (req.url === '/health') {
    const mem = process.memoryUsage();
    let botRooms = 0, liveRooms = 0;
    for (const [, r] of rooms) { if (r.hasBot) botRooms++; if (!r.over) liveRooms++; }
    res.writeHead(200, { 'content-type': 'application/json' });
    return res.end(JSON.stringify({
      ok: true,
      rooms: rooms.size, liveRooms, botRooms,
      players: players.size, sockets: wss.clients.size,
      queue: queue.length, rematches: rematches.size,
      brackets: brackets.size, tourLobby: lobby ? lobby.tokens.length : 0,
      accounts: accounts.stats(),
      rssMB: +(mem.rss / 1048576).toFixed(1),
      heapMB: +(mem.heapUsed / 1048576).toFixed(1),
      uptime: process.uptime() | 0
    }));
  }
  // Siralama tablosu HTTP'den de okunabilir: vitrin sayfasi ve disaridan
  // bakmak isteyen (oyun acmadan) icin. Salt okunur, kimlik istemez.
  if (req.url === '/api/board' || req.url.startsWith('/api/board?')) {
    res.writeHead(200, {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'public, max-age=30'
    });
    return res.end(JSON.stringify({
      ok: true,
      dayKey: Tour.cupForNow().dayKey,
      list: accounts.top(50, Tour.cupForNow().dayKey)
    }));
  }

  let rel = decodeURIComponent((req.url || '/').split('?')[0]);
  if (rel === '/') rel = '/index.html';
  const file = path.join(CLIENT_DIR, path.normalize(rel).replace(/^([/\\])+/, ''));
  if (!file.startsWith(CLIENT_DIR)) { res.writeHead(403); return res.end('yasak'); }
  fs.readFile(file, (err, buf) => {
    if (err) { res.writeHead(404); return res.end('bulunamadi'); }
    res.writeHead(200, { 'content-type': MIME[path.extname(file)] || 'application/octet-stream' });
    res.end(buf);
  });
});

/* ---------------------------------------------------------------- durum */

const wss = new WebSocketServer({ server, path: CONFIG.WS_PATH });
const players = new Map();   // token -> player
const rooms = new Map();     // code -> room
let queue = [];              // hizli eslesme bekleyen tokenlar

function uid(n) {
  const abc = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let s = '';
  for (let i = 0; i < n; i++) s += abc[(Math.random() * abc.length) | 0];
  return s;
}
function newToken() { return uid(8) + '-' + Date.now().toString(36) + '-' + uid(6); }
function log(...a) { console.log(new Date().toISOString().slice(11, 19), ...a); }

function send(p, obj) {
  if (p && p.ws && p.ws.readyState === 1) {
    try { p.ws.send(JSON.stringify(obj)); } catch (e) { /* yoksay */ }
  }
}
function broadcast(room, obj) {
  for (const p of room.players) send(p, obj);
  for (const tok of room.watchers || []) {
    const w = players.get(tok);
    if (w) send(w, obj);
  }
}

/* ---------------------------------------------------------------- hesap
 *
 * Her oyuncunun bir hesabi vardir; konuk hesap bile olsa kayit SUNUCUDADIR
 * (bkz. server/accounts.js). Oturum anahtari (player.token) baglanti omurlu,
 * hesap anahtari (acc) kalicidir.
 *
 * PUANI SUNUCU VERIR. Istemci "su kadar puan ekle" diyemez, yalnizca olayin
 * adini soyleyebilir; miktari Career.xpFor belirler.
 */

/* Hesabin istemciye gonderilen hali. Yeni anahtar uretildiyse (ilk hesap ya
 * da baska cihazdan giris) yalnizca O ANDA bir kez gonderilir. */
function sendAccount(p, key, extra) {
  if (!p || !p.acc) return;
  send(p, Object.assign({
    t: 'account',
    key: key || undefined,
    profile: Accounts.gorunum(p.acc),
    rank: accounts.rankOf(p.acc),
    dayKey: Tour.cupForNow().dayKey
  }, extra || {}));
}

/* Baglanan oyuncuyu hesabina baglar. Hicbir kosulda kapida birakmaz:
 * anahtar yoksa ya da tutmuyorsa yeni bir konuk hesap acilir.
 * Yeni anahtar uretildiyse onu dondurur (istemci saklayacak). */
function attachAccount(p, m) {
  const kimlik = m.auth && m.auth.id, anahtar = m.auth && m.auth.key;
  let yeni = null;
  let acc = (kimlik && anahtar) ? accounts.auth(String(kimlik), String(anahtar)) : null;

  /* Anahtar gelmediyse ve bu oturumun zaten bir hesabi varsa onu KORU.
   * Tarayici depolamasi kapaliysa (gizli sekme, izin reddi) istemci anahtari
   * saklayamaz; her yeniden baglanmada yeni hesap acmak hem oyuncunun o
   * oturumdaki ilerlemesini silerdi hem de bos hesap yigardi. */
  if (!acc && p.acc && !kimlik) {
    p.name = m.name ? (accounts.rename(p.acc, m.name), p.acc.name) : p.acc.name;
    applyPending(p, m.pending);
    refreshRank(p);
    return null;
  }

  if (!acc) {
    const r = accounts.create(p.name, p.color);
    acc = r.acc;
    yeni = r.key;
    // Hesap sistemi gelmeden once cihazda biriken ilerleme bir kez aktarilir
    if (m.snapshot) accounts.migrate(acc, m.snapshot);
    log('yeni hesap', acc.id, acc.name);
  }

  p.acc = acc;
  p.anahtar = anahtar && !yeni ? String(anahtar) : yeni;   // CIKIS icin gerekli
  if (m.name) accounts.rename(acc, m.name);
  if (m.color) accounts.setColor(acc, p.color);
  p.name = acc.name;
  applyPending(p, m.pending);
  refreshRank(p);
  return yeni;
}

/* Basit kova sayaci. Hesap mesajlari (sifre denemesi, siralama istegi) ve
 * yerel puan bildirimleri dakikada bir ust sinirla sinirlanir: tek bir
 * istemci sunucuyu yormasin, sifre de kaba kuvvetle denenmesin. */
function tokenAl(p, ad, dakikada) {
  if (!p) return false;
  const now = Date.now();
  p.limits = p.limits || {};
  const k = p.limits[ad];
  if (!k || now - k.at > 60000) { p.limits[ad] = { n: 1, at: now }; return true; }
  if (k.n >= dakikada) return false;
  k.n++;
  return true;
}

function grantXp(p, reason, level) {
  if (!p || !p.acc) return null;
  const r = accounts.addXp(p.acc, reason, level);
  if (r) send(p, Object.assign({ t: 'xp' }, r));
  return r;
}

/* Tabloda gosterilen seviye/kupa artik istemcinin bildirdigi sayi degil,
 * hesabin kendi kaydidir. */
function refreshRank(p) {
  if (!p || !p.acc) return;
  p.level = Career.levelFromXp(p.acc.xp).level;
  p.cups = Object.keys(p.acc.cups).length;
}

/* Cevrimdisiyken (ya da sunucuya ulasilamazken) oynanan tek kisilik oyunlarin
 * puani baglanti kurulunca toplu gonderilir. Sinirlidir: hesap sistemi hile
 * kalkani degil, kayit yeridir - ama acik ucu da birakmayiz. */
const YEREL_OLAY_SINIRI = 60;

function applyPending(p, list) {
  if (!p || !p.acc || !Array.isArray(list) || !list.length) return 0;
  let n = 0;
  for (const olay of list.slice(0, YEREL_OLAY_SINIRI)) {
    const reason = olay && olay.r;
    if (!Career.YEREL_SEBEPLER.includes(reason)) continue;   // online/turnuva buradan gecemez
    if (accounts.addXp(p.acc, reason, olay.lv)) n++;
  }
  return n;
}

/* ---------------------------------------------------------------- odalar */

function freeCode() {
  let c;
  do { c = uid(6); } while (rooms.has(c));
  return c;
}

function createRoom(owner, isPublic, opts) {
  const code = freeCode();
  const o = opts || {};
  const room = {
    code, isPublic: !!isPublic, players: [owner],
    connect: o.connect === 6 ? 6 : 4,
    roundIndex: 0, score: [0, 0], draws: 0,
    // Beraberlik ihtimalinin oldugu turlarda tabla GUVENLI HAVUZDAN secilir
    // (bkz. CONFIG.SAFE_POOL). Havuz MAC boyunca tuketilir, bu yuzden her
    // oda kendi kopyasini tutar.
    lastDraw: false, safePool: CONFIG.freshSafePool(), safeEntry: null,
    game: null, spec: null, starter: 1,
    turnTimer: null, turnEndsAt: 0, breakTimer: null,
    lastShapeId: null, over: false,
    // Mac kac galibiyete biter? Normal maclarda 3; turnuvada tur tur degisir
    // (ceyrek/yari 2, final 3). Bot gucu de oda basina ayarlanir.
    winsToWin: o.winsToWin || CONFIG.WINS_TO_WIN,
    // Turnuvada kendi macini bitiren oyuncu, siradaki rakibini belirleyecek
    // maci CANLI izleyebilir. Izleyiciler odanin mesajlarini alir ama
    // hicbirini gonderemez - hamle yalnizca koltuktaki iki oyuncudan gelir.
    watchers: [],
    botOpts: o.botOpts || null,
    tour: o.tour || null          // { id, stage, matchIndex } - turnuva maci ise
  };
  owner.seat = 1;
  owner.room = code;
  rooms.set(code, room);
  return room;
}

function closeRoom(room, reason) {
  if (!room) return;
  clearTimeout(room.turnTimer);
  clearTimeout(room.breakTimer);
  for (const p of room.players) {
    if (p.room === room.code) p.room = null;
    clearTimeout(p.graceTimer);
    p.graceTimer = null;
  }
  for (const tok of room.watchers || []) {
    const w = players.get(tok);
    if (w && w.watching === room.code) {
      w.watching = null;
      send(w, { t: 'watchEnd', reason: 'bitti' });
    }
  }
  room.watchers = [];
  rooms.delete(room.code);
  log('oda kapandi', room.code, reason || '');
}

function opponentOf(room, p) { return room.players.find(x => x !== p) || null; }

/* player.room DOLU olabilir ama bu GERCEKTEN mesgul oldugu anlamina gelmez.
 * Oda artik rooms haritasinda yoksa ya da mac zaten bitmisse (room.over)
 * bu BAYAT bir referanstir: oyuncunun sucu yok, sunucu temizligi atlamis
 * (ornegin oyuncu 'leave' gondermeden yeni bir aramaya basladi). Boyle
 * durumlarda sessizce TEMIZLENIR (bitmis odaysa closeRoom ile duzgunce
 * kapatilir) ve cagiran normal akisina devam edebilir.
 *
 * Oda hala CANLIYSA (var ve bitmemisse) true doner; cagiran bunu ACIK bir
 * hata ile oyuncuya bildirmeli - sessiz cikis YASAK (bkz. quickmatch). */
function odaMesgulMu(player) {
  if (!player.room) return false;
  const r = rooms.get(player.room);
  if (!r) { player.room = null; return false; }
  if (r.over) { closeRoom(r, 'bayat oda'); return false; }
  return true;
}

/* Iki oyuncu ayni rengi secmis olabilir. 1. koltuk secimini korur,
 * 2. koltuga onun tam karsiti verilir; boylece taslar hicbir zaman
 * karistirilamaz. Koltuk sirasiyla doner. */
function seatColors(room) {
  const a = room.players[0], b = room.players[1];
  const c1 = CONFIG.colorById(a ? a.color : null).id;
  let c2 = CONFIG.colorById(b ? b.color : null).id;
  if (!b || c2 === c1) c2 = CONFIG.opponentOf(c1).id;
  return [c1, c2];
}

/* ---------------------------------------------------------------- oyun */

function roundsOf(room) { return CONFIG.modeFor(room.connect).rounds; }

/* Tur tablasi. Kural istemciyle ORTAKTIR (bkz. CONFIG.roundSpec):
 * beraberlik ihtimalinin oldugu turlarda - karar oyununda (GOLD TUR) ve bir
 * onceki tur berabere bittiginde - tabla GUVENLI HAVUZDAN gelir; normal
 * turlarda sirali olcu ve tam siluet havuzu kullanilir. */
function roundSpecFor(room) {
  return CONFIG.roundSpec(Boards, room, Math.random);
}

function startRound(room, keepStarter) {
  /* Oda kapanmis olabilir. Bu islev cogu cagri yerinde 900 ms'lik bir
   * setTimeout icinden calisiyor ve o zamanlayicilar odaya kaydedilmedigi
   * icin closeRoom onlari iptal EDEMIYOR. Koruma olmazsa kapanmis oda
   * yeniden canlanir: sira zamanlayicisi kurulur, bot aramasi baslar ve
   * kimse izlemiyorken CPU yanmaya devam eder. Yalnizca bir cagri yerinde
   * (openBotRoom) bu kontrol vardi; kokte yapilinca hepsi kapanir.
   * Kod degil KIMLIK karsilastirilir: kapanan odanin kodu serbest kalir ve
   * yeni bir odaya verilebilir; o zaman "kod duruyor" demek yanlis olur. */
  if (rooms.get(room.code) !== room) return;
  clearTimeout(room.breakTimer);
  /* Bu bayrak tabla SECIMINDEN ONCE kurulmalidir: karar oyununun tablasi
   * guvenli havuzdan secilir, yani secim ani "bu bir karar oyunu mu"
   * bilgisine muhtactir. */
  room.gold = CONFIG.isDecider(room.score, room.winsToWin);
  room.spec = roundSpecFor(room);
  room.game = Engine.create(room.spec, room.connect);
  if (!keepStarter) {
    // ilk turda rastgele, sonrasinda bir onceki turu KAYBEDEN baslar
    room.starter = room.roundIndex === 0
      ? (Math.random() < 0.5 ? 1 : 2)
      : (room.lastWinner === 1 ? 2 : room.lastWinner === 2 ? 1 : (room.starter === 1 ? 2 : 1));
  }
  room.game.turn = room.starter;

  for (const p of room.players) {
    send(p, {
      t: 'start',
      roundIndex: room.roundIndex,
      // etiket istemcide uretilir (OYUN n / GOLD TUR)
      board: Boards.encode(room.spec),
      boardName: room.spec.name,
      you: p.seat,
      starter: room.starter,
      turnMs: TURN_MS,
      score: room.score,
      draws: room.draws,
      connect: room.connect,
      colors: seatColors(room),
      gold: room.gold,
      winsToWin: room.winsToWin,
      // Turnuva maciysa tur bilgisi burada da gider: oyuncu sayfayi
      // yenilerse 'matched' mesajini kaciriyor ve HUD'daki tur etiketi
      // kayboluyordu.
      tour: room.tour ? {
        stage: room.tour.stage,
        name: Tour.stageInfo(room.tour.stage).name,
        wins: room.winsToWin
      } : null,
      names: room.players.map(x => x.name)
    });
  }
  // tepki frenleri oyun basina sifirlanir (bkz. client/js/reactions.js)
  for (const p of room.players) { p.reactAt = 0; p.reactCount = 0; }

  for (const tok of room.watchers || []) {
    const w = players.get(tok);
    if (w) watchTo(w, room);
  }

  armTurn(room);
  maybeBotMove(room);
  log('oyun basladi', room.code, 'oyun', room.roundIndex + 1, room.spec.id,
      room.spec.cols + 'x' + room.spec.rows, room.connect + 'lu',
      room.gold ? 'GOLD' : '', 'baslayan', room.starter);
}

function armTurn(room, ms) {
  clearTimeout(room.turnTimer);
  if (!room.game || room.game.winner) return;
  const d = ms || TURN_MS;
  room.turnEndsAt = Date.now() + d;
  room.turnTimer = setTimeout(() => onTimeout(room), d + 60);
}

/* Rakip koptugunda sure durur, dondugunde kaldigi yerden devam eder. */
function pauseTurn(room) {
  if (!room.game || room.game.winner) return;
  room.pausedMsLeft = Math.max(1500, room.turnEndsAt - Date.now());
  clearTimeout(room.turnTimer);
  room.turnTimer = null;
}
function resumeTurn(room) {
  if (!room.game || room.game.winner) return;
  armTurn(room, room.pausedMsLeft || TURN_MS);
  room.pausedMsLeft = 0;
}

function onTimeout(room) {
  if (!room.game || room.game.winner) return;
  const legal = Engine.legal(room.game);
  if (!legal.length) return;
  // merkeze yakin agirlikli rastgele hamle
  const mid = (room.game.cols - 1) / 2;
  const w = legal.map(c => 1 + (mid - Math.abs(c - mid)));
  let total = w.reduce((a, b) => a + b, 0), v = Math.random() * total, col = legal[0];
  for (let i = 0; i < legal.length; i++) { v -= w[i]; if (v <= 0) { col = legal[i]; break; } }
  applyMove(room, room.game.turn, col, true);
}

function applyMove(room, seat, col, byTimeout) {
  const g = room.game;
  if (!g || g.winner) return;
  if (g.turn !== seat) return;
  const res = Engine.play(g, col);
  if (!res) return;

  broadcast(room, { t: 'move', col, row: res.row, by: seat, timeout: !!byTimeout, turnMs: TURN_MS });

  const st = Engine.status(g);
  if (st === 'playing') { armTurn(room); maybeBotMove(room); return; }

  clearTimeout(room.turnTimer);

  if (st === 'win') {
    const w = g.winner;
    room.lastWinner = w;
    room.lastDraw = false;
    room.score[w - 1]++;
    broadcast(room, { t: 'roundEnd', result: 'win', winner: w, line: g.winLine, score: room.score });
    botReact(room, w === botSeat(room) ? 'oyunKazandi' : 'oyunKaybetti');
    if (room.score[w - 1] >= room.winsToWin) return endMatch(room);
    room.roundIndex++;
    room.breakTimer = setTimeout(() => startRound(room), ROUND_BREAK_MS);
  } else {
    /* Olu konum: kimse artik hedefe ulasamaz. Tur beraberlige birakilmaz,
     * en uzun diziyi kuran alir. KARAR OYUNUNDA (GOLD TUR) tam esitlik bile
     * karara baglanir - orada beraberlik maci sonucsuz birakirdi. */
    const d = Engine.decideLocked(g, room.gold);
    if (d.winner) {
      room.lastWinner = d.winner;
      room.lastDraw = false;
      room.score[d.winner - 1]++;
      broadcast(room, { t: 'roundEnd', result: 'longest', winner: d.winner,
                        reason: d.reason,
                        runs: [d.p1.max, d.p2.max],
                        counts: [d.p1.count, d.p2.count], score: room.score });
      botReact(room, d.winner === botSeat(room) ? 'oyunKazandi' : 'oyunKaybetti');
      if (room.score[d.winner - 1] >= room.winsToWin) return endMatch(room);
      room.roundIndex++;
      room.breakTimer = setTimeout(() => startRound(room), ROUND_BREAK_MS);
      return;
    }
    // Gercek beraberlik: skor DEGISMEZ, siradaki tabla GUVENLI HAVUZDAN gelir
    // ve bu tabla macin geri kalaninda bir daha atanmaz.
    CONFIG.dropSafe(room.safePool, room.safeEntry);
    room.lastDraw = true;
    room.draws++;
    broadcast(room, { t: 'roundEnd', result: 'dead', winner: 0, score: room.score, draws: room.draws });
    botReact(room, 'beraberlik');
    room.lastWinner = 0;          // kaybeden yok -> baslayan taraf degisir
    room.roundIndex++;
    room.breakTimer = setTimeout(() => {
      startRound(room);
    }, ROUND_BREAK_MS);
  }
}

function endMatch(room, forfeitWinner) {
  clearTimeout(room.turnTimer);
  clearTimeout(room.breakTimer);
  room.over = true;
  const winner = forfeitWinner || (room.score[0] > room.score[1] ? 1 : room.score[1] > room.score[0] ? 2 : 0);

  // HUKMEN: oyundan ayrilan tarafin skoru ne olursa olsun mac 3-0 yazilir.
  // Aksi halde "maci kazandin / 0-0" gibi anlamsiz bir sonuc cikiyordu.
  if (forfeitWinner) {
    const w = room.winsToWin;
    room.score = forfeitWinner === 1 ? [w, 0] : [0, w];
  }

  broadcast(room, { t: 'matchEnd', winner, score: room.score,
                    forfeit: !!forfeitWinner, winsToWin: room.winsToWin });
  log('mac bitti', room.code, 'kazanan', winner, room.score.join('-'), forfeitWinner ? '(hukmen)' : '');

  // izleyiciler: mac bitti, tabloya donsunler
  for (const tok of room.watchers || []) {
    const w = players.get(tok);
    if (w) { w.watching = null; send(w, { t: 'watchEnd', reason: 'bitti' }); }
  }
  room.watchers = [];

  // Puan ve istatistik SUNUCUDA islenir: istemciye yalnizca sonucu bildiririz.
  // Turnuva maclarinin puani tur bazlidir, onu onTourMatchEnd verir.
  for (const p of room.players) {
    if (p.isBot || !p.acc) continue;
    const kazandi = p.seat === winner;
    accounts.recordMatch(p.acc, kazandi);
    if (!room.tour) grantXp(p, kazandi ? 'onlineKazan' : 'onlineKayip');
    refreshRank(p);
    sendAccount(p);
  }

  // turnuva maciysa tabloyu ilerlet
  if (room.tour) onTourMatchEnd(room, winner);

  // mac bitti -> taraflar artik bos; bekleyen rovans varsa simdi sorulur
  for (const p of room.players.slice()) {
    if (!p.isBot && !p.tour) setTimeout(() => onRoomFree(p), 300);
  }
}

function syncTo(p, room) {
  const g = room.game;
  if (!g) return;
  send(p, {
    t: 'sync',
    roundIndex: room.roundIndex,
    // etiket istemcide uretilir
    board: Boards.encode(room.spec),
    boardName: room.spec.name,
    you: p.seat,
    starter: room.starter,
    moves: g.moves.map(m => m.col),
    turn: g.turn,
    winner: g.winner,
    line: g.winLine,
    score: room.score,
    msLeft: Math.max(0, room.turnEndsAt - Date.now()),
    turnMs: TURN_MS,
    connect: room.connect,
    colors: seatColors(room),
    gold: !!room.gold,
    winsToWin: room.winsToWin,
    tour: room.tour ? {
      stage: room.tour.stage,
      name: Tour.stageInfo(room.tour.stage).name,
      wins: room.winsToWin
    } : null,
    names: room.players.map(x => x.name)
  });
}

/* ---------------------------------------------------------------- eslestirme */

function clearWait(p) {
  if (p && p.waitTimer) { clearTimeout(p.waitTimer); p.waitTimer = null; }
}

/* Bekleyenler RASTGELE eslestirilir: siraya gore degil, o an arayanlar
 * arasindan rastgele iki kisi. */
function takeRandom(arr) {
  const i = (Math.random() * arr.length) | 0;
  return arr.splice(i, 1)[0];
}

function tryQuickMatch() {
  queue = queue.filter(tok => {
    const p = players.get(tok);
    return p && p.ws && p.ws.readyState === 1 && !p.room;
  });
  // Yalnizca AYNI kurallari (4'lu / 6'li) secen oyuncular eslestirilir.
  const byMode = new Map();
  for (const tok of queue) {
    const p = players.get(tok);
    const k = (p.pref && p.pref.connect === 6) ? 6 : 4;
    if (!byMode.has(k)) byMode.set(k, []);
    byMode.get(k).push(tok);
  }
  for (const [mode, toks] of byMode) {
    while (toks.length >= 2) {
      const ta = takeRandom(toks), tb = takeRandom(toks);
      queue = queue.filter(t => t !== ta && t !== tb);
      const a = players.get(ta), b = players.get(tb);
      if (!a || !b) continue;
      stopWatching(a); stopWatching(b);
      const room = createRoom(a, true, a.pref || { connect: mode });
      clearWait(a); clearWait(b);
      b.seat = 2;
      b.room = room.code;
      room.players.push(b);
      onEnterRoom(a); onEnterRoom(b);
      broadcast(room, { t: 'matched', code: room.code, names: [a.name, b.name] });
      log('eslesme', a.name, 'vs', b.name, room.code, mode + 'lu');
      setTimeout(() => startRound(room), 900);
    }
  }
  for (const tok of queue) send(players.get(tok), { t: 'queued', size: queue.length });
}

/* ---------------------------------------------------------------- rovans */
/*
 * Rovans istegi ODAYA degil OYUNCUYA baglidir, boylece taraflardan biri baska
 * bir mactayken de gonderilebilir. Kural:
 *   - istegi gonderen "hazir" sayilir
 *   - karsi taraf mesgulse istek beklemeye alinir, gonderene haber verilir
 *   - karsi taraf macini bitirince teklif ona iletilir
 *   - kabul eden taraf hazir olur; bu sirada gonderen baska bir maca
 *     girdiyse onun hazirligi DUSER ve maci bitince yeniden sorulur
 *   - iki taraf da ayni anda hazir ve bos oldugunda yeni oda acilir
 *   - istek REMATCH_TTL_MS icinde sonuclanmazsa duser
 */

const rematches = new Map();   // id -> istek

function isOnline(p) { return !!(p && p.ws && p.ws.readyState === 1); }
function isBusy(p) {
  const r = p && p.room && rooms.get(p.room);
  return !!(r && !r.over);
}
function readyKey(req, tok) { return tok === req.from ? 'fromReady' : 'toReady'; }
function otherTok(req, tok) { return tok === req.from ? req.to : req.from; }

function dropRematch(req, reason) {
  if (!req || !rematches.has(req.id)) return;
  clearTimeout(req.timer);
  rematches.delete(req.id);
  for (const tok of [req.from, req.to]) {
    const p = players.get(tok);
    if (!p) continue;
    if (p.rematchId === req.id) p.rematchId = null;
    send(p, { t: 'rematchExpired', reason: reason || 'sure' });
  }
  log('rovans dustu', req.id, reason || 'sure');
}

/* Teklifi bir tarafa iletir; o taraf mesgulse karsi tarafi bilgilendirir. */
function offerTo(req, tok) {
  if (req[readyKey(req, tok)]) return;          // zaten hazir
  const p = players.get(tok), other = players.get(otherTok(req, tok));
  if (!p || !other) return;
  if (!isOnline(p)) return;
  if (isBusy(p)) { send(other, { t: 'rematchPending', name: p.name }); return; }
  send(p, { t: 'rematchOffer', id: req.id, name: other.name });
}

/* Iki taraf da hazir ve bossa yeni odayi acar. */
function tryStartRematch(req) {
  const a = players.get(req.from), b = players.get(req.to);
  if (!a || !b) return dropRematch(req, 'ayrildi');
  if (!req.fromReady || !req.toReady) return;
  if (isBusy(a) || isBusy(b)) return;
  if (!isOnline(a) || !isOnline(b)) return;

  clearTimeout(req.timer);
  rematches.delete(req.id);
  a.rematchId = null; b.rematchId = null;

  for (const p of [a, b]) {
    stopWatching(p);
    const r = p.room && rooms.get(p.room);
    if (r) closeRoom(r, 'rovans');
  }
  const room = createRoom(a, true, req.opts);
  b.seat = 2;
  b.room = room.code;
  room.players.push(b);
  onEnterRoom(a); onEnterRoom(b);
  broadcast(room, { t: 'matched', code: room.code, names: [a.name, b.name], rematch: true });
  log('rovans basladi', a.name, 'vs', b.name, room.code);
  setTimeout(() => startRound(room), 900);
}

/* Oyuncu yeni bir maca girdi: bekleyen rovans hazirligi duser. */
function onEnterRoom(p) {
  const req = p && p.rematchId && rematches.get(p.rematchId);
  if (req) req[readyKey(req, p.token)] = false;
}

/* Oyuncunun maci bitti: bekleyen rovans varsa simdi sorulur. */
function onRoomFree(p) {
  const req = p && p.rematchId && rematches.get(p.rematchId);
  if (!req) return;
  if (req[readyKey(req, otherTok(req, p.token))]) offerTo(req, p.token);
  tryStartRematch(req);
}

/* ------------------------------------------------------------ yapay rakip */

/* Bekleme suresi doldu: gercek rakip yok, yapay rakip ata.
 * Oyuncuya gonderilen mesajlar normal bir eslesmeden ayirt edilemez. */
function startBotMatch(player) {
  clearWait(player);
  stopWatching(player);
  if (player.room || !players.has(player.token)) return;
  if (!player.ws || player.ws.readyState !== 1) return;

  queue = queue.filter(t => t !== player.token);
  const pref = player.pref || { connect: 4 };
  const room = createRoom(player, true, pref);

  const bot = {
    id: uid(6), token: 'bot-' + uid(10), name: Bot.randomName(),
    ws: null, room: room.code, seat: 2, graceTimer: null,
    color: CONFIG.opponentOf(player.color).id,
    isBot: true
  };
  room.players.push(bot);
  onEnterRoom(player);
  room.hasBot = true;
  room.botSeq = 0;

  broadcast(room, { t: 'matched', code: room.code, names: [player.name, bot.name] });
  log('eslesme', player.name, 'vs', bot.name, '[bot]', room.code, room.connect + 'lu');
  setTimeout(() => startRound(room), 900);
}

/* Sira yapay rakipteyse hamlesini hazirlar. */
function maybeBotMove(room) {
  if (!room || !room.hasBot || !room.game || room.game.winner) return;
  // Odada IKI bot olabilir (izlenebilir kadro-kadro maci), bu yuzden
  // "bir bot" degil, SIRASI GELEN bot aranir.
  const bot = room.players.find(p => p.isBot && p.seat === room.game.turn);
  if (!bot) return;

  const stamp = ++room.botSeq;
  // Odada hic insan OYUNCU yoksa bu bir izleme macidir: gecikme kisalir.
  const izlemeMaci = room.players.every(p => p.isBot);
  const target = Bot.delayMs(izlemeMaci);
  const t0 = Date.now();
  const stale = () => !rooms.has(room.code) || room.botSeq !== stamp ||
                      !room.game || room.game.winner || room.game.turn !== bot.seat;

  Bot.think(Boards.encode(room.spec), room.game.moves.map(m => m.col),
            room.starter, room.connect, bot.opts || room.botOpts, (res) => {
    if (stale()) return;
    let col = res.col;
    if (col < 0 || Engine.landingRow(room.game, col) < 0) {
      const legal = Engine.legal(room.game);
      if (!legal.length) return;
      col = legal[(Math.random() * legal.length) | 0];
    }
    // dusunme suresi gecikmenin ICINDE sayilir, ustune eklenmez
    const wait = Math.max(150, target - (Date.now() - t0));
    setTimeout(() => {
      if (stale()) return;
      applyMove(room, bot.seat, col, false);
    }, wait);
  });
}

/* ---------------------------------------------------------------- tepkiler
 *
 * Sohbet yok; kapali bir tepki kiti var (bkz. client/js/reactions.js).
 * Frenler BURADA da uygulanir: istemci dugmeyi kapatsa da kapatmasa da
 * sunucu sinirin ustundeki tepkiyi gecirmez.
 */

function botSeat(room) {
  const b = room.players.find(p => p.isBot);
  return b ? b.seat : 0;
}

/* Yapay rakip de tepki verir - masanin karsisinda biri varmis hissinin
 * buyuk kismi bundan gelir. Her durumda degil, aralikli: surekli tepki
 * veren bir rakip insan gibi degil, bozuk bir oyuncak gibi durur. */
function botReact(room, situation, chance) {
  const seat = botSeat(room);
  if (!seat || !room.players.length) return;
  if (Math.random() > (chance === undefined ? 0.45 : chance)) return;
  const id = Reactions.pickFor(situation);
  if (!id) return;
  setTimeout(() => {
    if (!rooms.has(room.code)) return;
    broadcast(room, { t: 'react', seat, id });
  }, 700 + Math.random() * 1200);
}

function handleReact(player, room, id) {
  if (!room || !room.game || room.over) return;
  if (!Reactions.isValid(id)) return;
  const now = Date.now();
  if (now - (player.reactAt || 0) < CONFIG.REACT_COOLDOWN_MS) return;
  if ((player.reactCount || 0) >= CONFIG.REACT_MAX_PER_GAME) return;
  player.reactAt = now;
  player.reactCount = (player.reactCount || 0) + 1;
  broadcast(room, { t: 'react', seat: player.seat, id });
}

/* ---------------------------------------------------------------- turnuva
 *
 * Gunde tek hakli, sekiz kisilik eleme. Tablo mantigi tournament.js'te;
 * burada yalnizca ODALAR ve ZAMANLAMA var.
 *
 * Akis:
 *   tourJoin -> lobi (kisa sure gercek oyuncu beklenir)
 *            -> tablo kurulur (bos koltuklara 500 kisilik kadro oturur)
 *            -> her turda insan maclari gercekten oynanir, kadro maclari
 *               benzetilir; tur bitince kisa bir ara ve siradaki tur
 *            -> finali kazanan gunun kupasini alir
 */

const brackets = new Map();        // bracket.id -> tablo
const dailyEntries = new Map();    // cihaz kimligi -> girdigi gun ("2026-03-12")
let lobby = null;                  // { dayKey, tokens[], timer }

/* Gunluk hak kaydi sonsuza kadar birikmesin. */
setInterval(() => {
  const today = Tour.cupForNow().dayKey;
  for (const [dev, day] of dailyEntries) if (day !== today) dailyEntries.delete(dev);
}, 3600000);

/* Gunluk hak artik HESABA baglidir (server/accounts.js): tarayici verisini
 * silmek yeni hak kazandirmaz. Cihaz kimligi ikinci emniyet kemeri olarak
 * duruyor - ayni cihazdan iki ayri hesapla ayni gun iki kez girilmesin diye
 * degil (bu serbest), ayni hesabin iki sekmesi ayni anda tabloya oturmasin
 * diye. */
function deviceOf(p) { return (p.acc && p.acc.id) || p.device || p.token; }

function tourJoin(player) {
  if (player.tour || player.room) return;
  const dayKey = Tour.cupForNow().dayKey;
  if (!accounts.canEnter(player.acc, dayKey) || dailyEntries.get(deviceOf(player)) === dayKey) {
    return send(player, { t: 'tourDenied', reason: 'bugun', dayKey });
  }
  queue = queue.filter(t => t !== player.token);
  clearWait(player);

  if (!lobby || lobby.dayKey !== dayKey) {
    if (lobby) { clearTimeout(lobby.timer); clearTimeout(lobby.bekci); }
    lobby = { dayKey, tokens: [], timer: null, bekci: null, acildi: Date.now() };
  }
  if (!lobby.tokens.includes(player.token)) lobby.tokens.push(player.token);
  /* Oyuncuya KALAN sure bildirilir, sabit sure degil: lobiye sonradan
   * katilan biri bastan beklemesin, ekranda gercek geri sayim gorsun. */
  const gecen = Date.now() - lobby.acildi;
  const kalan = Math.max(1000, CONFIG.TOURNEY.FILL_WAIT_MS - gecen);
  send(player, {
    t: 'tourQueued',
    waitMs: kalan,
    size: lobby.tokens.length,
    hedef: Tour.SIZE
  });
  // lobideki herkese guncel sayiyi bildir: "kac kisi toplandi" gorunur olsun
  for (const tok of lobby.tokens) {
    const p = players.get(tok);
    if (p && p !== player && isOnline(p)) {
      send(p, { t: 'tourQueued', waitMs: kalan, size: lobby.tokens.length, hedef: Tour.SIZE });
    }
  }

  // Sekiz gercek oyuncu toplandiysa beklemenin anlami yok
  if (lobby.tokens.length >= Tour.SIZE) return closeLobby();
  if (!lobby.timer) lobby.timer = setTimeout(closeLobby, kalan);
  /* BEKCI: normal zamanlayici herhangi bir sebeple calismazsa (hata, yeniden
   * kurulan lobi, zamanlayicinin temizlenmesi) oyuncu sonsuza kadar bekler.
   * Bu, mutlak tavani isletim seviyesinde garantiler. */
  if (!lobby.bekci) {
    lobby.bekci = setTimeout(() => {
      if (lobby) { log('turnuva bekcisi devrede - tavan asildi'); closeLobby(); }
    }, CONFIG.TOURNEY.FILL_MAX_MS);
  }
}

function closeLobby() {
  const L = lobby;
  lobby = null;
  if (!L) return;
  clearTimeout(L.timer);
  clearTimeout(L.bekci);

  const humans = L.tokens.map(t => players.get(t)).filter(p => isOnline(p) && !p.room && !p.tour);
  if (!humans.length) return;

  const b = Tour.create(humans.map(p => ({
    token: p.token, name: p.name, level: p.level || 1, cups: p.cups || 0
  })));
  b.watchers = humans.map(p => p.token);
  brackets.set(b.id, b);

  for (const p of humans) {
    p.tour = b.id;
    dailyEntries.set(deviceOf(p), b.dayKey);
    // Hak BURADA yanar: tabloya oturdun, girdin sayilirsin. Kaydi sunucu
    // tutar, boylece oyuncu uygulamayi silse de o gun ikinci kez giremez.
    accounts.markEntered(p.acc, b.dayKey);
    send(p, { t: 'tourStart', bracket: Tour.view(b, p.token) });
    grantXp(p, 'turnuvaKatil');
    sendAccount(p);
  }
  log('turnuva basladi', b.id, humans.length + ' insan', b.cupName, '(' + b.dayKey + ')');
  setTimeout(() => startStage(b), CONFIG.TOURNEY.START_DELAY_MS);
}

function pushBracket(b) {
  for (const tok of b.watchers || []) {
    const p = players.get(tok);
    if (isOnline(p)) send(p, { t: 'tourBracket', bracket: Tour.view(b, tok) });
  }
}

/* Bu tabloda hala oynayacak insan var mi? */
/* Tabloyu IZLEYEN insan var mi?
 *
 * Elenen oyuncu tablodan atilmaz (bkz. onTourMatchEnd): kalan maclari
 * izleyebilsin diye turnuvada kalir. Bu yuzden tablonun oynanmaya devam
 * edip etmeyecegine "yarisan insan var mi" degil, "bakan insan var mi"
 * sorusu karar verir. Herkes cikinca tablo hemen sonuclanir. */
function anyHumanWatching(b) {
  for (const tok of b.watchers || []) {
    const p = players.get(tok);
    if (isOnline(p) && p.tour === b.id) return true;
  }
  return false;
}

/* Tabloda, artik yarismayan ama hala bakan bir insan var mi?
 * Varsa kalan maclar benzetilmez, GERCEKTEN oynanir - yoksa izlenecek
 * bir sey kalmaz. */
function elenenIzleyiciVar(b) {
  for (const tok of b.watchers || []) {
    const p = players.get(tok);
    if (!isOnline(p) || p.tour !== b.id) continue;
    const idx = Tour.indexOfToken(b, tok);
    if (idx >= 0 && Tour.isOut(b, idx)) return true;
  }
  return false;
}

/* Bir insan macinin odasini acar. Taraflardan biri ayrilmissa hukmen
 * sonuclandirir; tablo asla asili kalmaz. */
function openTourRoom(b, f) {
  const stage = b.stage, info = Tour.stageInfo(stage);
  const ia = f.m.a, ib = f.m.b;
  const ea = Tour.entrant(b, ia), eb = Tour.entrant(b, ib);
  const pa = ea.token ? players.get(ea.token) : null;
  const pb = eb.token ? players.get(eb.token) : null;

  const aOk = !ea.token || isOnline(pa);
  const bOk = !eb.token || isOnline(pb);
  if (!aOk || !bOk) {
    const w = (!aOk && !bOk) ? (Math.random() < 0.5 ? ia : ib) : (aOk ? ia : ib);
    Tour.setResult(b, stage, f.i, w, w === ia ? [info.wins, 0] : [0, info.wins]);
    return false;
  }

  const host = pa || pb;
  const hostIdx = pa ? ia : ib;
  const guestIdx = pa ? ib : ia;
  const guestEnt = Tour.entrant(b, guestIdx);
  const guest = guestEnt.token ? players.get(guestEnt.token) : null;

  for (const p of [host, guest]) {
    if (!p) continue;
    // Kendi maci basliyor: izledigi yayini birak, yoksa iki odanin
    // hamleleri ayni tahtaya islenir.
    stopWatching(p);
    const old = p.room && rooms.get(p.room);
    if (old) closeRoom(old, 'turnuva');
  }

  const pref = host.pref || { connect: 4 };
  const room = createRoom(host, true, {
    connect: pref.connect,
    winsToWin: info.wins,
    botOpts: Tour.foeOpts(stage),
    tour: { id: b.id, stage, i: f.i, seat1: hostIdx, seat2: guestIdx }
  });

  let other;
  if (guest) {
    guest.seat = 2;
    guest.room = room.code;
    room.players.push(guest);
    other = guest;
  } else {
    other = {
      id: uid(6), token: 'bot-' + uid(10), name: guestEnt.name,
      ws: null, room: room.code, seat: 2, graceTimer: null,
      color: CONFIG.opponentOf(host.color).id, isBot: true
    };
    room.players.push(other);
    room.hasBot = true;
    room.botSeq = 0;
  }

  f.m.live = true;
  f.m.room = room.code;
  onEnterRoom(host);
  if (guest) onEnterRoom(guest);

  broadcast(room, {
    t: 'matched', code: room.code, names: [host.name, other.name],
    tour: { stage, name: info.name, wins: info.wins }
  });
  log('turnuva maci', b.id, info.short, host.name, 'vs', other.name, guest ? '' : '[bot]');
  setTimeout(() => startRound(room), 900);
  return true;
}

/* Bu mac IZLENEBILIR mi?
 *
 * Bir turda oyuncunun siradaki rakibi, KARDES macin (i ^ 1) kazanandir.
 * Oyuncu kendi macini bitirip tabloya dondugunde beklemek zorunda kalmasin,
 * o maci canli izleyebilsin istiyoruz - ama izlenecek bir mac olmasi icin
 * macin GERCEKTEN oynanmasi gerekir.
 *
 * Bu yuzden yalnizca kardes mac gercek bir odada oynatilir; tablodaki diger
 * kadro-kadro maclari eskisi gibi benzetilir. Tur basina en fazla BIR fazladan
 * yapay zeka maci demek - sunucu yuku bununla sinirli kalir.
 */
function kardesteInsanVar(b, stage, i) {
  const sib = b.rounds[stage] && b.rounds[stage][i ^ 1];
  if (!sib) return false;
  for (const idx of [sib.a, sib.b]) {
    const e = Tour.entrant(b, idx);
    if (e && e.token && players.has(e.token)) return true;
  }
  return false;
}

/* Ayni anda acik tutulabilecek en fazla yapay zeka maci.
 *
 * Butun bot aramalari TEK bir is parcaciginda siraya girer (bkz.
 * server/bot.js: tek Worker). Yani fazladan oda fazladan cekirdek demek
 * degil, daha uzun sira demektir. Ucte tuttuk: elenen oyuncunun izleyecek
 * maci olur ama hala oynayan insanin rakibi sirada beklemez. */
const CANLI_BOT_MAX = 3;

/* Bu mac benzetilmek yerine GERCEKTEN oynatilsin mi?
 *
 * Iki sebep var:
 *   1. KARDES MAC - oyuncunun siradaki rakibini belirler. Kendi macini
 *      erken bitiren oyuncu bos ekrana bakmak yerine rakibinin kim
 *      olacagini canli gorsun.
 *   2. ELENEN IZLEYICI - turnuvadan dusen oyuncu tabloda kilitli kalmasin.
 *      Onun icin turnuvanin geri kalani da sahada oynanir; final dahil.
 *
 * Benzetilen mac izlenemez: izlemek icin ortada bir oda olmasi gerekir. */
function isWatchable(b, stage, i) {
  if (kardesteInsanVar(b, stage, i)) return true;
  return elenenIzleyiciVar(b);
}

/* Iki kadro oyuncusu arasindaki maci GERCEKTEN oynatir (izlenebilsin diye).
 * Odada insan yoktur; iki taraf da sunucudaki arama ile oynar. Her bot kendi
 * gucune gore oynar, boylece tablodaki guc farki sahaya yansir. */
function openBotRoom(b, f, esZamanli) {
  const stage = b.stage, info = Tour.stageInfo(stage);
  const ea = Tour.entrant(b, f.m.a), eb = Tour.entrant(b, f.m.b);
  if (!ea || !eb) return false;

  /* Dusunme suresi acik oda sayisina bolunur. Hepsi ayni is parcaciginda
   * siraya girdigi icin bu bolme olmazsa uc mac birbirini bekletir ve
   * izleyen oyuncu hamleler arasinda saniyelerce bos ekrana bakar. */
  const pay = Math.max(1, esZamanli || 1);
  const ham = Tour.foeOpts(stage);
  const base = {
    depth: ham.depth,
    randomness: ham.randomness,
    timeMs: Math.max(220, Math.round(ham.timeMs / pay))
  };
  const mk = (ent, seat, color) => ({
    id: uid(6), token: 'bot-' + uid(10), name: ent.name,
    ws: null, room: null, seat, graceTimer: null, color,
    isBot: true,
    // guclu kadro oyuncusu daha derin arar, zayifi daha cok hata yapar
    opts: {
      depth: base.depth,
      timeMs: base.timeMs,
      randomness: Math.max(0, Math.min(0.30, (1 - ent.skill) * 0.22))
    }
  });

  const a = mk(ea, 1, 'altin');
  const code = freeCode();
  const room = {
    code, isPublic: false, players: [a],
    connect: 4,
    roundIndex: 0, score: [0, 0], draws: 0,
    lastDraw: false, safePool: CONFIG.freshSafePool(), safeEntry: null,
    game: null, spec: null, starter: 1,
    turnTimer: null, turnEndsAt: 0, breakTimer: null,
    lastShapeId: null, over: false,
    winsToWin: info.wins,
    botOpts: base,
    tour: { id: b.id, stage, i: f.i, seat1: f.m.a, seat2: f.m.b },
    watchers: [],
    hasBot: true, botSeq: 0
  };
  const bb = mk(eb, 2, CONFIG.opponentOf('altin').id);
  room.players.push(bb);
  a.room = code; bb.room = code;
  rooms.set(code, room);

  f.m.live = true;
  f.m.room = code;
  log('turnuva maci', b.id, info.short, ea.name, 'vs', eb.name, '[izlenebilir]');
  setTimeout(() => { if (rooms.has(code)) startRound(room); }, 900);
  return true;
}

/* Turu acar: insan maclari oynanir, oyuncunun siradaki rakibini belirleyecek
 * kadro maci da GERCEKTEN oynanir (izlenebilsin diye); kalan kadro maclari
 * kisa bir gecikmeyle benzetilir. */
function startStage(b) {
  if (!brackets.has(b.id)) return;
  if (b.done) return finishTour(b);

  if (!anyHumanWatching(b)) {
    // bakan insan kalmadi: tabloyu hemen bitir, bosa zamanlayici tutma
    Tour.finish(b);
    return finishTour(b);
  }

  const stage = b.stage;
  for (const f of Tour.humanMatches(b, stage)) openTourRoom(b, f);

  const lo = CONFIG.TOURNEY.SIM_MS[0], hi = CONFIG.TOURNEY.SIM_MS[1];
  const botlar = Tour.botMatches(b, stage);
  // Kac tanesi canli oynanacak: sinirin altinda kalmak icin onceden sayilir,
  // boylece bot dusunme suresi bastan paylastirilabilir.
  const canliSayisi = Math.min(
    CANLI_BOT_MAX,
    botlar.filter(f => isWatchable(b, stage, f.i)).length);
  let acilan = 0;

  for (const f of botlar) {
    // Oyuncunun siradaki rakibini belirleyecek mac ve elenen oyuncunun
    // izleyecegi maclar: benzetilmez, gercekten oynanir.
    if (acilan < canliSayisi && isWatchable(b, stage, f.i) &&
        openBotRoom(b, f, canliSayisi)) { acilan++; continue; }

    setTimeout(() => {
      if (!brackets.has(b.id) || b.stage !== stage || f.m.done) return;
      const ea = Tour.entrant(b, f.m.a), eb = Tour.entrant(b, f.m.b);
      const r = Roster.simulate(ea, eb, Tour.stageInfo(stage).wins);
      const widx = r.winner === ea ? f.m.a : f.m.b;
      Tour.setResult(b, stage, f.i, widx,
                     r.winner === ea ? r.score : [r.score[1], r.score[0]]);
      pushBracket(b);
      checkStage(b);
    }, lo + Math.random() * (hi - lo));
  }

  pushBracket(b);
  checkStage(b);           // hepsi hukmen bittiyse beklemeden ilerle
}

/* Turnuva maci bitti: sonucu tabloya yaz, elenen insana haber ver. */
function onTourMatchEnd(room, winner) {
  const t = room.tour;
  const b = t && brackets.get(t.id);
  if (!b) return;
  const widx = winner === 1 ? t.seat1 : t.seat2;
  if (!Tour.setResult(b, t.stage, t.i, widx, (room.score || [0, 0]).slice())) return;

  // Turu gecen insan oyuncunun puani. Final ayri islenir (bkz. finishTour):
  // sampiyonluk odulu kupayla birlikte verilir.
  const kazanan = room.players.find(x => x.seat === winner);
  if (kazanan && !kazanan.isBot && kazanan.acc && t.stage < 2) {
    const info = Tour.stageInfo(t.stage);
    accounts.recordStage(kazanan.acc, info && info.id);
    grantXp(kazanan, t.stage === 0 ? 'turnuvaCeyrek' : 'turnuvaYari');
    refreshRank(kazanan);
    sendAccount(kazanan);
  }

  for (const idx of [t.seat1, t.seat2]) {
    const e = Tour.entrant(b, idx);
    if (!e || !e.token || idx === widx) continue;
    const p = players.get(e.token);
    if (!p) continue;
    /* p.tour KORUNUR. Eskiden burada sifirlaniyordu ve elenen oyuncu
     * turnuva sayfasinda kilitli kaliyordu: startWatching "turnuvan yok"
     * diyip her izleme istegini geri ceviriyordu. Artik oyuncu tabloda
     * kalir, yalnizca yarismayi birakir. Tablodan tamamen cikmak
     * istediginde tourLeave calisir. */
    send(p, {
      t: 'tourOut',
      bracket: Tour.view(b, e.token),
      placement: Tour.placement(b, idx),
      stage: t.stage,
      izlenebilir: true
    });
  }
  pushBracket(b);
  checkStage(b);
}

function checkStage(b) {
  if (b.done || b.advancing || !brackets.has(b.id)) return;
  if (!Tour.stageComplete(b)) return;
  b.advancing = true;
  setTimeout(() => {
    b.advancing = false;
    if (!brackets.has(b.id)) return;
    const next = Tour.advance(b);
    if (next === -1) return finishTour(b);
    pushBracket(b);
    startStage(b);
  }, CONFIG.TOURNEY.BREAK_MS);
}

/* Tablo bitti. Kupayi SUNUCU verir: gunu ve sampiyonu bilen taraf burasi. */
function finishTour(b) {
  if (!brackets.has(b.id)) return;
  brackets.delete(b.id);
  const champ = Tour.entrant(b, b.champion);

  /* Bu tabloya ait hala acik duran yapay zeka odalarini kapat. Tablo bitti,
   * izlenecek bir sey kalmadi; kapatilmazsa iki bot bos bir odada oynamaya
   * devam eder. Once odalar kapanir (izleyiciye 'watchEnd' gider), sonra
   * 'tourEnd' yollanir - boylece istemci once tabloya, sonra kutlamaya
   * gecer. */
  for (const r of Array.from(rooms.values())) {
    if (r.tour && r.tour.id === b.id) closeRoom(r, 'turnuva bitti');
  }

  for (const tok of b.watchers || []) {
    const p = players.get(tok);
    if (p && p.tour === b.id) p.tour = null;
    if (!isOnline(p)) continue;
    const idx = Tour.indexOfToken(b, tok);
    const won = idx >= 0 && idx === b.champion;

    // KUPA VE SAMPIYONLUK ODULU SUNUCUDA ISLENIR: gunu, sampiyonu ve hesabi
    // bilen taraf burasi. Istemci yalnizca kutlamayi gosterir.
    if (won && p.acc) {
      accounts.recordStage(p.acc, 'final');
      accounts.markWon(p.acc, b.dayKey, b.cup);
      grantXp(p, 'turnuvaSampiyon');
      refreshRank(p);
    }

    send(p, {
      t: 'tourEnd',
      bracket: Tour.view(b, tok),
      placement: Tour.placement(b, idx),
      champion: champ ? champ.name : '',
      won,
      cup: won ? b.cup : null,
      // koleksiyondaki adet de sunucudan gelir: kutlama ekraninda "2. kez"
      // yazabilmek icin istemcinin kendi sayimina guvenmesi gerekmez
      adet: (won && p.acc) ? (p.acc.cups[b.cup] | 0) : 0,
      cupName: b.cupName, cupDay: b.cupDay, dayKey: b.dayKey
    });
    sendAccount(p);
  }
  log('turnuva bitti', b.id, 'sampiyon', champ ? champ.name : '?',
      champ && !champ.bot ? '(insan)' : '');
}

/* Oyuncu turnuvadan ciktiginda: lobiden ve tablodan dusur. */
function tourLeave(player) {
  if (lobby) {
    lobby.tokens = lobby.tokens.filter(t => t !== player.token);
    if (!lobby.tokens.length) { clearTimeout(lobby.timer); lobby = null; }
  }
  const b = player.tour && brackets.get(player.tour);
  player.tour = null;
  if (!b) return;
  const idx = Tour.indexOfToken(b, player.token);
  if (idx >= 0 && !Tour.isOut(b, idx)) {
    const f = Tour.matchOf(b, idx);
    if (f && !f.m.done) {
      const other = f.m.a === idx ? f.m.b : f.m.a;
      const info = Tour.stageInfo(b.stage);
      Tour.setResult(b, b.stage, f.i, other,
                     f.m.a === idx ? [0, info.wins] : [info.wins, 0]);
      pushBracket(b);
      checkStage(b);
    }
  }
}

/* ---------------------------------------------------------------- izleme
 *
 * Turnuvada kendi macini bitiren oyuncu bos beklemek zorunda degil: siradaki
 * rakibini belirleyecek maci CANLI izleyebilir. Izleyici odanin butun
 * mesajlarini alir ama hicbir sey gonderemez - 'move' yalnizca koltuktaki
 * iki oyuncudan kabul edilir (applyMove zaten koltuk kontrolu yapar).
 */

/* Izleyiciye odanin o anki halini yollar. you:0 "koltukta degilsin" demektir;
 * istemci bunu gorunce tahtayi salt okunur acar. */
function watchTo(p, room) {
  const g = room.game;
  if (!g) return;
  send(p, {
    t: 'start',
    watch: true,
    you: 0,
    roundIndex: room.roundIndex,
    board: Boards.encode(room.spec),
    boardName: room.spec.name,
    starter: room.starter,
    moves: g.moves.map(m => m.col),
    turn: g.turn,
    winner: g.winner,
    line: g.winLine,
    turnMs: TURN_MS,
    msLeft: Math.max(0, room.turnEndsAt - Date.now()),
    score: room.score,
    draws: room.draws,
    connect: room.connect,
    colors: seatColors(room),
    gold: !!room.gold,
    winsToWin: room.winsToWin,
    tour: room.tour ? {
      stage: room.tour.stage,
      name: Tour.stageInfo(room.tour.stage).name,
      wins: room.winsToWin
    } : null,
    names: room.players.map(x => x.name)
  });
}

function stopWatching(player) {
  const code = player && player.watching;
  if (!code) return;
  player.watching = null;
  const r = rooms.get(code);
  if (r) r.watchers = (r.watchers || []).filter(t => t !== player.token);
}

/* Oyuncu tablodaki canli bir maci izlemek istiyor. */
function startWatching(player, stage, i) {
  const b = player.tour && brackets.get(player.tour);
  if (!b) return send(player, { t: 'watchEnd', reason: 'yok' });

  const mt = b.rounds[stage] && b.rounds[stage][i];
  if (!mt || mt.done || !mt.room) return send(player, { t: 'watchEnd', reason: 'bitti' });

  // Kendi maci surerken izlemeye gecemez: oyun ekranindan cikinca kendi
  // sayaci isler ve hukmen hamle yer. Izleme yalnizca BEKLEYEN oyuncu icin.
  const own = player.room && rooms.get(player.room);
  if (own && !own.over) return send(player, { t: 'watchEnd', reason: 'macinSuruyor' });

  const r = rooms.get(mt.room);
  if (!r || r.over) return send(player, { t: 'watchEnd', reason: 'bitti' });

  // kendi macini "izleyemez": zaten oyuncusu
  if (r.players.some(x => x.token === player.token)) return;

  stopWatching(player);
  r.watchers = r.watchers || [];
  if (!r.watchers.includes(player.token)) r.watchers.push(player.token);
  player.watching = r.code;
  // Oda acildi ama ilk oyun henuz baslamadiysa (startRound kisa bir gecikmeyle
  // calisir) tahtayi simdi gonderemeyiz; startRound izleyicilere kendisi yollar.
  if (r.game) watchTo(player, r);
  log('izliyor', player.name, '->', r.code, r.players.map(x => x.name).join(' vs '));
}

/* ---------------------------------------------------------------- baglanti */

wss.on('connection', (ws, req) => {
  let player = null;

  /* Ayni adresten acilabilecek es zamanli baglanti sayisi sinirli: tek bir
   * istemci soket acip birakarak sunucunun bellegini tuketemesin. Ev
   * aglarinda birkac cihaz ayni adresten gelebilecegi icin sinir comert. */
  const adres = adresOf(req);
  const acik = (ipSoket.get(adres) || 0) + 1;
  if (acik > IP_SOKET_SINIRI) {
    log('soket siniri asildi', adres, acik);
    try { ws.close(1013, 'cok fazla baglanti'); } catch (e) {}
    return;
  }
  ipSoket.set(adres, acik);
  ws.on('close', () => {
    const n = (ipSoket.get(adres) || 1) - 1;
    if (n > 0) ipSoket.set(adres, n); else ipSoket.delete(adres);
  });

  ws.isAlive = true;
  ws.on('pong', () => { ws.isAlive = true; });

  ws.on('message', (raw) => {
    // Devasa ya da sagnak mesajlar daha ayristirilmadan elenir: tek bir
    // istemci sunucunun bellegini ve islemcisini mesgul edememeli.
    if (raw.length > 16384) { try { ws.close(1009, 'cok buyuk'); } catch (e) {} return; }
    if (player && !tokenAl(player, 'mesaj', 600)) return;

    let m;
    try { m = JSON.parse(raw); } catch (e) { return; }

    if (m.t === 'hello') {
      const existing = m.token && players.get(m.token);
      if (existing) {
        // yeniden baglanma
        player = existing;
        clearTimeout(player.graceTimer);
        player.graceTimer = null;
        if (player.ws && player.ws !== ws) { try { player.ws.close(); } catch (e) {} }
        player.ws = ws;
        // Yeniden baglanan oyuncu kendi odasina senkronlanir. Izledigi bir
        // yayin varsa birakilir: yoksa hem kendi odasinin hem izledigi odanin
        // mesajlarini alir ve iki tahta birbirine karisir. Istemci tabloya
        // doner, isterse yeniden izlemeye baslar.
        if (player.watching) {
          stopWatching(player);
          send(player, { t: 'watchEnd', reason: 'yenidenBaglandi' });
        }
        player.name = m.name || player.name;
        if (m.color) player.color = CONFIG.colorById(m.color).id;
        if (m.device) player.device = String(m.device).slice(0, 48);
        // Ayni oturuma geri donen oyuncunun hesabi zaten bagli; yine de
        // istemci baska bir hesapla gelmis olabilir (cihaz degisti, giris
        // yapildi), o yuzden anahtar yeniden dogrulanir.
        const yeniAnahtar = attachAccount(player, m);
        send(player, { t: 'welcome', id: player.id, token: player.token, name: player.name, resumed: true });
        sendAccount(player, yeniAnahtar);
        const room = player.room && rooms.get(player.room);
        if (room) {
          const opp = opponentOf(room, player);
          if (opp) send(opp, { t: 'opponentBack' });
          resumeTurn(room);
          syncTo(player, room);
          maybeBotMove(room);
          const tb = player.tour && brackets.get(player.tour);
          if (tb) send(player, { t: 'tourBracket', bracket: Tour.view(tb, player.token) });
          log('geri dondu', player.name, room.code);
        }
        return;
      }
      const token = newToken();
      player = {
        id: uid(6), token,
        // adsiz gelen gercek oyunculara da ayni havuzdan rastgele bir ad verilir,
        // boylece oyuncu listesinde herkes ayni bicimde gorunur
        name: (m.name || '').toString().slice(0, 16) || Bot.randomName(),
        ws, room: null, seat: 0, graceTimer: null,
        color: CONFIG.colorById(m.color).id,
        // turnuvanin gunluk hakki HESABA baglidir (bkz. tourJoin); cihaz
        // kimligi yalnizca ikinci bir emniyet kemeri olarak tutulur
        device: m.device ? String(m.device).slice(0, 48) : null,
        level: 1,
        cups: 0,
        acc: null,
        tour: null, reactAt: 0, reactCount: 0
      };
      players.set(token, player);
      const yeniAnahtar = attachAccount(player, m);
      send(player, { t: 'welcome', id: player.id, token, name: player.name });
      sendAccount(player, yeniAnahtar);
      return;
    }

    if (!player) return;
    const room = player.room && rooms.get(player.room);

    switch (m.t) {
      case 'quickmatch': {
        if (odaMesgulMu(player)) { send(player, { t: 'error', code: 'macta' }); return; }
        if (m.color) player.color = CONFIG.colorById(m.color).id;
        player.pref = { connect: m.connect === 6 ? 6 : 4 };
        if (!queue.includes(player.token)) queue.push(player.token);

        /* Bekleme suresi HER ARAMADA YENIDEN secilir (6-12 sn). Sabit bir
         * sure, rakibin yapay oldugunu sayarak anlasilir hale getiriyordu.
         * Secilen sure istemciye de bildirilir ki ekrandaki geri sayim
         * gercekten olacak seyi gostersin. */
        const bekle = Bot.matchWaitMs();
        send(player, { t: 'queued', size: queue.length, waitMs: bekle });
        tryQuickMatch();

        // Surenin son parcasi yapay rakibin odaya girisine ayrilir; o ana
        // kadar gercek bir oyuncu gelirse yine o onceliklidir.
        if (!player.room && CONFIG.BOT_ENABLED) {
          clearWait(player);
          const ara = Math.max(800, bekle - CONFIG.BOT_JOIN_DELAY_MS);
          player.waitTimer = setTimeout(() => {
            player.waitTimer = setTimeout(() => startBotMatch(player), CONFIG.BOT_JOIN_DELAY_MS);
          }, ara);
        }
        break;
      }
      case 'createRoom': {
        if (odaMesgulMu(player)) { send(player, { t: 'error', code: 'macta' }); return; }
        queue = queue.filter(t => t !== player.token);
        clearWait(player);
        if (m.color) player.color = CONFIG.colorById(m.color).id;
        const r = createRoom(player, false, { connect: m.connect });
        send(player, { t: 'room', code: r.code, you: 1, waiting: true, connect: r.connect });
        log('oda kuruldu', r.code, player.name, r.connect + 'lu');
        break;
      }
      case 'joinRoom': {
        if (odaMesgulMu(player)) { send(player, { t: 'error', code: 'macta' }); return; }
        const code = (m.code || '').toString().toUpperCase().trim();
        const r = rooms.get(code);
        if (!r) return send(player, { t: 'error', code: 'yok', message: 'Boyle bir oda yok.' });
        if (r.players.length >= 2) return send(player, { t: 'error', code: 'dolu', message: 'Oda dolu.' });
        queue = queue.filter(t => t !== player.token);
        clearWait(player);
        if (m.color) player.color = CONFIG.colorById(m.color).id;
        player.seat = 2;
        player.room = r.code;
        r.players.push(player);
        broadcast(r, { t: 'matched', code: r.code, names: r.players.map(x => x.name) });
        log('odaya katildi', r.code, player.name);
        setTimeout(() => startRound(r), 900);
        break;
      }
      case 'move': {
        if (!room || !room.game) return;
        applyMove(room, player.seat, Number(m.col), false);
        break;
      }
      case 'rematch': {
        if (!room || !room.over) return;
        const opp = opponentOf(room, player);
        if (!opp) return;

        // yapay rakip her zaman kabul eder: ayni odada yeniden basla
        if (opp.isBot) {
          room.roundIndex = 0; room.score = [0, 0]; room.draws = 0;
          room.over = false; room.lastWinner = 0;
          // yeni mac -> guvenli havuz bastan acilir
          room.lastDraw = false;
          room.safePool = CONFIG.freshSafePool();
          room.safeEntry = null;
          broadcast(room, { t: 'rematchStart' });
          setTimeout(() => startRound(room), 700);
          return;
        }

        let req = player.rematchId && rematches.get(player.rematchId);
        if (!req) {
          req = {
            id: uid(8), from: player.token, to: opp.token,
            fromReady: true, toReady: false,
            opts: { connect: room.connect }
          };
          req.timer = setTimeout(() => dropRematch(req, 'sure'), CONFIG.REMATCH_TTL_MS);
          rematches.set(req.id, req);
          player.rematchId = req.id;
          opp.rematchId = req.id;
          log('rovans istegi', player.name, '->', opp.name, req.id);
        } else {
          req[readyKey(req, player.token)] = true;
        }
        offerTo(req, opp.token);
        tryStartRematch(req);
        break;
      }
      case 'rematchAccept': {
        const req = rematches.get(m.id) ||
                    (player.rematchId && rematches.get(player.rematchId));
        if (!req) return send(player, { t: 'rematchExpired', reason: 'sure' });
        req[readyKey(req, player.token)] = true;
        offerTo(req, otherTok(req, player.token));
        tryStartRematch(req);
        break;
      }
      case 'rematchDecline': {
        const req = player.rematchId && rematches.get(player.rematchId);
        if (req) dropRematch(req, 'red');
        break;
      }
      case 'leave': {
        queue = queue.filter(t => t !== player.token);
        clearWait(player);
        stopWatching(player);
        if (player.tour) tourLeave(player);
        if (room) {
          const opp = opponentOf(room, player);
          if (opp && !room.over) endMatch(room, opp.seat);
          else if (opp) send(opp, { t: 'opponentLeft' });
          closeRoom(room, 'ayrildi');
        }
        player.room = null;
        send(player, { t: 'left' });
        break;
      }
      case 'react': handleReact(player, room, m.id); break;

      case 'tourWatch': startWatching(player, Number(m.stage), Number(m.i)); break;

      case 'tourUnwatch': {
        stopWatching(player);
        send(player, { t: 'watchEnd', reason: 'cikti' });
        break;
      }

      case 'tourJoin': tourJoin(player); break;

      case 'tourLeave': {
        tourLeave(player);
        if (room && !room.over) {
          const opp = opponentOf(room, player);
          if (opp) endMatch(room, opp.seat);
          closeRoom(room, 'turnuvadan ayrildi');
          player.room = null;
        }
        send(player, { t: 'left' });
        break;
      }

      /* ------------------------------------------------------------ hesap
       *
       * Konuk hesap otomatik acilir; buradaki mesajlar yalnizca hesabi
       * KORUMAK (kullanici adi + sifre) ve BASKA CIHAZDAN girmek icindir.
       */

      // Puanli yerel olay (tek kisilik oyun). Miktari istemci soylemez.
      case 'xp': {
        if (!Career.YEREL_SEBEPLER.includes(m.reason)) break;
        if (!tokenAl(player, 'xp', 30)) break;
        grantXp(player, m.reason, m.level);
        break;
      }

      case 'accountClaim': {
        if (!tokenAl(player, 'hesap', 8)) {
          send(player, { t: 'accountErr', op: 'claim', err: 'cokHizli' });
          break;
        }
        const r = accounts.claim(player.acc, m.user, m.pass);
        if (r.err) { send(player, { t: 'accountErr', op: 'claim', err: r.err }); break; }
        log('hesap korundu', player.acc.id, player.acc.user);
        sendAccount(player, null, { ok: 'claim' });
        break;
      }

      case 'accountLogin': {
        if (!tokenAl(player, 'hesap', 8)) {
          send(player, { t: 'accountErr', op: 'login', err: 'cokHizli' });
          break;
        }
        if (player.room || player.tour) {
          send(player, { t: 'accountErr', op: 'login', err: 'macta' });
          break;
        }
        const r = accounts.login(m.user, m.pass);
        if (r.err) { send(player, { t: 'accountErr', op: 'login', err: r.err }); break; }
        player.acc = r.acc;
        player.anahtar = r.key;
        player.name = r.acc.name;
        refreshRank(player);
        log('hesaba girildi', r.acc.id, r.acc.user);
        send(player, { t: 'welcome', id: player.id, token: player.token, name: player.name });
        sendAccount(player, r.key, { ok: 'login' });
        break;
      }

      case 'accountPass': {
        if (!tokenAl(player, 'hesap', 8)) {
          send(player, { t: 'accountErr', op: 'pass', err: 'cokHizli' });
          break;
        }
        const r = accounts.changePass(player.acc, m.old, m.pass);
        if (r.err) send(player, { t: 'accountErr', op: 'pass', err: r.err });
        else sendAccount(player, null, { ok: 'pass' });
        break;
      }

      // CIKIS: yalnizca BU cihazin anahtari duser, hesap ve diger cihazlar
      // yerinde kalir. Cikan oyuncuya yeni bir konuk hesap acilir.
      case 'accountLogout': {
        if (player.room || player.tour) {
          send(player, { t: 'accountErr', op: 'logout', err: 'macta' });
          break;
        }
        accounts.revoke(player.acc, player.anahtar);
        const r = accounts.create(player.name, player.color);
        player.acc = r.acc;
        player.anahtar = r.key;
        refreshRank(player);
        sendAccount(player, r.key, { ok: 'logout' });
        break;
      }

      case 'board': {
        if (!tokenAl(player, 'board', 20)) break;
        const gun = Tour.cupForNow().dayKey;
        send(player, {
          t: 'board',
          dayKey: gun,
          list: accounts.top(50, gun),
          me: player.acc ? accounts.rankOf(player.acc) : 0
        });
        break;
      }

      case 'ping': send(player, { t: 'pong', ts: m.ts }); break;
    }
  });

  ws.on('close', () => {
    if (!player) return;
    queue = queue.filter(t => t !== player.token);
    clearWait(player);
    stopWatching(player);
    const room = player.room && rooms.get(player.room);
    if (!room) {
      // odada degil: kisa sure sakla, sonra sil
      player.graceTimer = setTimeout(() => players.delete(player.token), GRACE_MS);
      return;
    }
    const opp = opponentOf(room, player);
    if (opp) send(opp, { t: 'opponentGone', graceMs: GRACE_MS });
    pauseTurn(room);
    log('koptu', player.name, room.code, '-', (GRACE_MS / 1000) + 'sn bekleniyor');

    player.graceTimer = setTimeout(() => {
      if (player.tour) tourLeave(player);
      players.delete(player.token);
      const r = rooms.get(room.code);
      if (!r) return;
      const o = opponentOf(r, player);
      if (o && !r.over) endMatch(r, o.seat);
      else if (o) send(o, { t: 'opponentLeft' });
      closeRoom(r, 'sure doldu');
    }, GRACE_MS);
  });
});

/* kopuk baglantilari temizle */
setInterval(() => {
  wss.clients.forEach(ws => {
    if (ws.isAlive === false) return ws.terminate();
    ws.isAlive = false;
    try { ws.ping(); } catch (e) {}
  });
}, 25000);

/* Hesaplar belirli araliklarla da diske yazilir: surec beklenmedik sekilde
 * olurse (OOM, kernel) en fazla bu kadar ilerleme kaybolur. */
setInterval(() => accounts.flush(), 30000).unref();

/* Duzgun kapanis: pm2 reload / systemctl restart once SIGTERM gonderir.
 * Son yazmayi burada yapariz, yoksa son dakikanin puani kaybolur. */
let kapaniyor = false;
function kapat(sinyal) {
  if (kapaniyor) return;
  kapaniyor = true;
  log('kapaniyor (' + sinyal + ') - hesaplar yaziliyor');
  accounts.flush();
  try { wss.close(); } catch (e) {}
  server.close(() => process.exit(0));
  // Acik oyun baglantilari kapanmasa da surec 3 saniyede biter
  setTimeout(() => process.exit(0), 3000).unref();
}
process.on('SIGTERM', () => kapat('SIGTERM'));
process.on('SIGINT', () => kapat('SIGINT'));

/* Beklenmedik hata sunucuyu dusurmesin: oda durumu bellekte oldugu icin
 * cokme TUM maclari keser. Hata gunluge yazilir, surec yasamaya devam eder;
 * pm2 yine de bellek sinirini asarsa yeniden baslatir. */
process.on('uncaughtException', (e) => {
  log('YAKALANMAYAN HATA:', e && e.stack || e);
  accounts.flush();
});
process.on('unhandledRejection', (e) => {
  log('YAKALANMAYAN SOZ:', e && e.stack || e);
});

/* Hangi adrese baglanacagi disaridan verilebilir.
 *
 * Su an 0.0.0.0: sunucu dogrudan internete bakiyor. Ters vekil (Caddy)
 * arkasina alindiginda FOURHIT_BIND=127.0.0.1 verilir; o zaman surece
 * yalnizca vekil ulasir, disaridan dogrudan baglanilamaz. */
const BIND = process.env.FOURHIT_BIND || '0.0.0.0';

server.listen(PORT, BIND, () => {
  log('FourHit sunucu calisiyor  http://' + (BIND === '0.0.0.0' ? 'localhost' : BIND) +
      ':' + PORT + '   ws yolu ' + CONFIG.WS_PATH);
  log('hesap dosyasi:', accounts.file, '(' + accounts.size + ' hesap)');
  log('sinirlar: adres basina ' + IP_SOKET_SINIRI + ' soket, dakikada ' +
      IP_ISTEK_SINIRI + ' istek' + (TRUST_PROXY ? '  (vekil basligina guveniliyor)' : ''));
});
