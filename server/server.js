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

const PORT = Number(process.env.PORT || 8080);
const CLIENT_DIR = path.resolve(__dirname, '..', 'client');
const TURN_MS = CONFIG.TURN_SECONDS * 1000;
const GRACE_MS = CONFIG.RECONNECT_GRACE_MS;
const ROUND_BREAK_MS = 2600;

/* ---------------------------------------------------------------- statik */

const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8',
  '.png': 'image/png', '.svg': 'image/svg+xml', '.ico': 'image/x-icon',
  '.webmanifest': 'application/manifest+json'
};

const server = http.createServer((req, res) => {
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
      rssMB: +(mem.rss / 1048576).toFixed(1),
      heapMB: +(mem.heapUsed / 1048576).toFixed(1),
      uptime: process.uptime() | 0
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
function broadcast(room, obj) { for (const p of room.players) send(p, obj); }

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
    lock: o.lock === 'longest' ? 'longest' : 'replay',
    roundIndex: 0, score: [0, 0], draws: 0,
    game: null, spec: null, starter: 1,
    turnTimer: null, turnEndsAt: 0, breakTimer: null,
    lastShapeId: null, over: false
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
  rooms.delete(room.code);
  log('oda kapandi', room.code, reason || '');
}

function opponentOf(room, p) { return room.players.find(x => x !== p) || null; }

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

/* Mac "ilk 3 galibiyet" ile biter; sabit tur sayisi yoktur. Tabla olcusu
 * ve arena her oyunda sirayla ilerler, liste bitince basa doner. */
function boardOf(room) { return CONFIG.boardFor(room.connect, room.roundIndex); }

function roundSpecFor(room) {
  const r = boardOf(room);
  const spec = Boards.pick(r.rows, r.cols, Math.random, room.lastShapeId, room.connect);
  room.lastShapeId = spec.id;
  return spec;
}

function startRound(room, keepStarter) {
  clearTimeout(room.breakTimer);
  room.spec = roundSpecFor(room);
  room.game = Engine.create(room.spec, room.connect);
  if (!keepStarter) {
    // ilk turda rastgele, sonrasinda bir onceki turu KAYBEDEN baslar
    room.starter = room.roundIndex === 0
      ? (Math.random() < 0.5 ? 1 : 2)
      : (room.lastWinner === 1 ? 2 : room.lastWinner === 2 ? 1 : (room.starter === 1 ? 2 : 1));
  }
  room.game.turn = room.starter;

  const r = boardOf(room);
  room.gold = CONFIG.isDecider(room.score);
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
      lock: room.lock,
      colors: seatColors(room),
      gold: room.gold,
      winsToWin: CONFIG.WINS_TO_WIN,
      names: room.players.map(x => x.name)
    });
  }
  armTurn(room);
  maybeBotMove(room);
  log('oyun basladi', room.code, 'oyun', room.roundIndex + 1, room.spec.id,
      r.rows + 'x' + r.cols, room.connect + 'lu',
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
    room.score[w - 1]++;
    broadcast(room, { t: 'roundEnd', result: 'win', winner: w, line: g.winLine, score: room.score });
    if (room.score[w - 1] >= CONFIG.WINS_TO_WIN) return endMatch(room);
    room.roundIndex++;
    room.breakTimer = setTimeout(() => startRound(room), ROUND_BREAK_MS);
  } else {
    // olu konum: kimse artik hedefe ulasamaz.
    // 'longest' kuralinda tur en uzun diziyi kurana verilir, beraberlik kalmaz.
    if (room.lock === 'longest') {
      const d = Engine.decideLocked(g);
      if (d.winner) {
        room.lastWinner = d.winner;
        room.score[d.winner - 1]++;
        broadcast(room, { t: 'roundEnd', result: 'longest', winner: d.winner,
                          runs: [d.p1.max, d.p2.max],
                          counts: [d.p1.count, d.p2.count], score: room.score });
        if (room.score[d.winner - 1] >= CONFIG.WINS_TO_WIN) return endMatch(room);
        room.roundIndex++;
        room.breakTimer = setTimeout(() => startRound(room), ROUND_BREAK_MS);
        return;
      }
    }
    // Beraberlik: skor DEGISMEZ, siradaki tabla ve arena ile bir oyun daha
    // oynanir. Yine 3 galibiyete ulasan maci alir.
    room.draws++;
    broadcast(room, { t: 'roundEnd', result: 'dead', winner: 0, score: room.score, draws: room.draws });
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
    const w = CONFIG.WINS_TO_WIN;
    room.score = forfeitWinner === 1 ? [w, 0] : [0, w];
  }

  broadcast(room, { t: 'matchEnd', winner, score: room.score,
                    forfeit: !!forfeitWinner, winsToWin: CONFIG.WINS_TO_WIN });
  log('mac bitti', room.code, 'kazanan', winner, room.score.join('-'), forfeitWinner ? '(hukmen)' : '');

  // mac bitti -> taraflar artik bos; bekleyen rovans varsa simdi sorulur
  for (const p of room.players.slice()) {
    if (!p.isBot) setTimeout(() => onRoomFree(p), 300);
  }
}

function syncTo(p, room) {
  const g = room.game;
  if (!g) return;
  const r = boardOf(room);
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
    lock: room.lock,
    colors: seatColors(room),
    gold: !!room.gold,
    winsToWin: CONFIG.WINS_TO_WIN,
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
  if (player.room || !players.has(player.token)) return;
  if (!player.ws || player.ws.readyState !== 1) return;

  queue = queue.filter(t => t !== player.token);
  const pref = player.pref || { connect: 4, lock: 'replay' };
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
  const bot = room.players.find(p => p.isBot);
  if (!bot || room.game.turn !== bot.seat) return;

  const stamp = ++room.botSeq;
  const target = Bot.delayMs();
  const t0 = Date.now();
  const stale = () => !rooms.has(room.code) || room.botSeq !== stamp ||
                      !room.game || room.game.winner || room.game.turn !== bot.seat;

  Bot.think(Boards.encode(room.spec), room.game.moves.map(m => m.col),
            room.starter, room.connect, (res) => {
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

/* ---------------------------------------------------------------- baglanti */

wss.on('connection', (ws, req) => {
  let player = null;

  ws.isAlive = true;
  ws.on('pong', () => { ws.isAlive = true; });

  ws.on('message', (raw) => {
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
        player.name = m.name || player.name;
        if (m.color) player.color = CONFIG.colorById(m.color).id;
        send(player, { t: 'welcome', id: player.id, token: player.token, name: player.name, resumed: true });
        const room = player.room && rooms.get(player.room);
        if (room) {
          const opp = opponentOf(room, player);
          if (opp) send(opp, { t: 'opponentBack' });
          resumeTurn(room);
          syncTo(player, room);
          maybeBotMove(room);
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
        color: CONFIG.colorById(m.color).id
      };
      players.set(token, player);
      send(player, { t: 'welcome', id: player.id, token, name: player.name });
      return;
    }

    if (!player) return;
    const room = player.room && rooms.get(player.room);

    switch (m.t) {
      case 'quickmatch': {
        if (player.room) return;
        if (m.color) player.color = CONFIG.colorById(m.color).id;
        player.pref = { connect: m.connect === 6 ? 6 : 4, lock: m.lock === 'longest' ? 'longest' : 'replay' };
        if (!queue.includes(player.token)) queue.push(player.token);
        send(player, { t: 'queued', size: queue.length, waitMs: CONFIG.MATCH_WAIT_MS });
        tryQuickMatch();
        // Once MATCH_WAIT_MS boyunca gercek rakip aranir; cikmazsa kisa bir
        // bekleme daha olur (o arada gercek biri gelirse yine o onceliklidir)
        // ve ardindan yapay rakip atanir.
        if (!player.room && CONFIG.BOT_ENABLED) {
          clearWait(player);
          player.waitTimer = setTimeout(() => {
            player.waitTimer = setTimeout(() => startBotMatch(player), CONFIG.BOT_JOIN_DELAY_MS);
          }, CONFIG.MATCH_WAIT_MS);
        }
        break;
      }
      case 'createRoom': {
        if (player.room) return;
        queue = queue.filter(t => t !== player.token);
        clearWait(player);
        if (m.color) player.color = CONFIG.colorById(m.color).id;
        const r = createRoom(player, false, { connect: m.connect, lock: m.lock });
        send(player, { t: 'room', code: r.code, you: 1, waiting: true, connect: r.connect });
        log('oda kuruldu', r.code, player.name, r.connect + 'lu');
        break;
      }
      case 'joinRoom': {
        if (player.room) return;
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
          broadcast(room, { t: 'rematchStart' });
          setTimeout(() => startRound(room), 700);
          return;
        }

        let req = player.rematchId && rematches.get(player.rematchId);
        if (!req) {
          req = {
            id: uid(8), from: player.token, to: opp.token,
            fromReady: true, toReady: false,
            opts: { connect: room.connect, lock: room.lock }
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
      case 'ping': send(player, { t: 'pong', ts: m.ts }); break;
    }
  });

  ws.on('close', () => {
    if (!player) return;
    queue = queue.filter(t => t !== player.token);
    clearWait(player);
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

server.listen(PORT, () => {
  log('FourHit sunucu calisiyor  http://localhost:' + PORT + '   ws yolu ' + CONFIG.WS_PATH);
});
