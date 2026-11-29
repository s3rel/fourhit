/* FourHit - turnuva tablosu
 *
 * Gunde tek hakli, sekiz kisilik eleme:
 *   CEYREK FINAL (4 mac) -> YARI FINAL (2 mac) -> FINAL (1 mac)
 *
 * Kazanan, O GUNUN kupasini alir. Ayin her gunu ayri bir kupa verir ve
 * siradaki ay ayni gunler ayni kupayi tekrarlar; yani bugun kaybeden oyuncu
 * bu kupayi ancak gelecek ay ayni gun yeniden deneyebilir (bkz. cups.js).
 *
 * TABLO NASIL DOLAR
 *
 * O sirada turnuva arayan gercek oyuncular once ve RASTGELE yerlestirilir.
 * Kalan koltuklara 500 kisilik kadrodan (roster.js) oyuncu oturur. Oyuncu
 * bekletilmez: tablo her zaman sekiz kisidir.
 *
 * MACLAR
 *
 * Icinde insan olan macin tamami gercekten oynanir (sunucu hakem). Iki kadro
 * oyuncusu arasindaki mac ise benzetilir - kimse izlemiyor, yalnizca sonucu
 * tabloda goruluyor. Bir turdaki butun maclar bitmeden siradaki tur acilmaz.
 *
 * Bu dosya ODA YONETMEZ. Yalnizca tabloyu tutar ve "sirada su mac var" der;
 * odayi acan, hamleleri dogrulayan ve sonucu geri bildiren server.js'tir.
 */
'use strict';

const CONFIG = require('../client/js/config.js');
const Cups = require('../client/js/cups.js');
const Roster = require('./roster.js');

const STAGES = CONFIG.TOURNEY.STAGES;
const SIZE = CONFIG.TOURNEY.SIZE;

let seq = 0;

/* ---------------------------------------------------------------- yardimci */

function shuffle(a) {
  for (let i = a.length - 1; i > 0; i--) {
    const j = (Math.random() * (i + 1)) | 0;
    const t = a[i]; a[i] = a[j]; a[j] = t;
  }
  return a;
}

/* Gunun kupasi SUNUCUNUN takvimine gore belirlenir. Istemcinin saatine
 * guvenilmez: saat ileri alinarak kacirilan kupa geri alinamamali. */
function cupForNow(now) {
  const d = now || new Date();
  return { cup: Cups.forDate(d), dayKey: Cups.dayKey(d) };
}

/* ---------------------------------------------------------------- kurulum */

/* humans: [{ token, name, level, cups }]  (1..8 kisi, cogu zaman 1)
 *
 * Kadro oyuncularina turnuva basina gecici bir "guc" verilir; gercek
 * maclarda bu guc turun zorluk ayarina (CONFIG.TOURNEY.FOE) cevrilir. */
function create(humans, now) {
  const { cup, dayKey } = cupForNow(now);
  const list = (humans || []).slice(0, SIZE).map(h => ({
    id: 'h' + h.token.slice(0, 8),
    token: h.token,
    name: h.name,
    bot: false,
    skill: 0.5,
    level: h.level || 1,
    cups: h.cups || 0
  }));

  const dolgu = Roster.pick(SIZE - list.length, list.map(e => e.name));
  for (const p of dolgu) {
    list.push({
      id: p.id, token: null, name: p.name, bot: true,
      skill: p.skill, level: p.level, cups: p.cups
    });
  }

  // Eslesme RASTGELE: tabloda kimin kimle karsilasacagi onceden belli degil
  shuffle(list);

  const bracket = {
    id: 't' + (++seq).toString(36) + Date.now().toString(36).slice(-4),
    dayKey,
    cup: cup.id,
    cupName: cup.name,
    cupDay: cup.day,
    createdAt: Date.now(),
    entrants: list,
    rounds: STAGES.map((s, i) => {
      const n = SIZE >> (i + 1);
      const ms = [];
      for (let k = 0; k < n; k++) {
        ms.push({ a: i === 0 ? k * 2 : -1, b: i === 0 ? k * 2 + 1 : -1,
                  winner: -1, score: [0, 0], done: false, live: false, room: null });
      }
      return ms;
    }),
    stage: 0,
    done: false,
    champion: -1
  };
  return bracket;
}

/* ---------------------------------------------------------------- sorgular */

function stageInfo(i) { return STAGES[Math.max(0, Math.min(STAGES.length - 1, i))]; }

function entrant(b, idx) { return idx >= 0 ? b.entrants[idx] : null; }

function indexOfToken(b, token) {
  return b.entrants.findIndex(e => e.token === token);
}

/* Bu turda verilen oyuncunun maci (yoksa null). */
function matchOf(b, idx, stage) {
  const st = stage === undefined ? b.stage : stage;
  const ms = b.rounds[st];
  if (!ms) return null;
  for (let i = 0; i < ms.length; i++) {
    if (ms[i].a === idx || ms[i].b === idx) return { m: ms[i], i, stage: st };
  }
  return null;
}

/* Oyuncu elendi mi? (tabloda artik maci yok) */
function isOut(b, idx) {
  if (idx < 0) return true;
  for (let s = 0; s <= b.stage && s < b.rounds.length; s++) {
    const f = matchOf(b, idx, s);
    if (f && f.m.done && f.m.winner !== idx) return true;
  }
  return false;
}

/* Oyuncunun nerede kaldigi: sampiyon | final | yari | ceyrek */
function placement(b, idx) {
  if (idx < 0) return null;
  if (b.champion === idx) return 'sampiyon';
  for (let s = b.rounds.length - 1; s >= 0; s--) {
    const f = matchOf(b, idx, s);
    if (f) return STAGES[s].id;
  }
  return null;
}

/* Bu turda icinde insan olan maclar. */
function humanMatches(b, stage) {
  const st = stage === undefined ? b.stage : stage;
  const out = [];
  (b.rounds[st] || []).forEach((m, i) => {
    if (m.done) return;
    const a = entrant(b, m.a), bb = entrant(b, m.b);
    if ((a && a.token) || (bb && bb.token)) out.push({ m, i, stage: st });
  });
  return out;
}

/* Bu turda iki kadro oyuncusu arasinda gecen, benzetilecek maclar. */
function botMatches(b, stage) {
  const st = stage === undefined ? b.stage : stage;
  const out = [];
  (b.rounds[st] || []).forEach((m, i) => {
    if (m.done) return;
    const a = entrant(b, m.a), bb = entrant(b, m.b);
    if (a && bb && !a.token && !bb.token) out.push({ m, i, stage: st });
  });
  return out;
}

function stageComplete(b, stage) {
  const st = stage === undefined ? b.stage : stage;
  return (b.rounds[st] || []).every(m => m.done);
}

/* ---------------------------------------------------------------- ilerleme */

function setResult(b, stage, i, winnerIdx, score) {
  const m = b.rounds[stage] && b.rounds[stage][i];
  if (!m || m.done) return false;
  m.winner = winnerIdx;
  m.score = (score || [0, 0]).slice();
  m.done = true;
  m.live = false;
  m.room = null;
  return true;
}

/* Kalan kadro-kadro maclarini zar atarak sonuclandirir. */
function simulateBots(b, stage) {
  const st = stage === undefined ? b.stage : stage;
  const wins = stageInfo(st).wins;
  const out = [];
  for (const f of botMatches(b, st)) {
    const a = entrant(b, f.m.a), bb = entrant(b, f.m.b);
    const r = Roster.simulate(a, bb, wins);
    const widx = r.winner === a ? f.m.a : f.m.b;
    setResult(b, st, f.i, widx, r.winner === a ? r.score : [r.score[1], r.score[0]]);
    out.push({ i: f.i, winner: widx });
  }
  return out;
}

/* Turu kapatir ve siradaki turun eslesmelerini yazar.
 * Donus: yeni tur indeksi, ya da turnuva bittiyse -1. */
function advance(b) {
  if (b.done) return -1;
  if (!stageComplete(b, b.stage)) return b.stage;

  if (b.stage >= b.rounds.length - 1) {
    const f = b.rounds[b.stage][0];
    b.champion = f.winner;
    b.done = true;
    return -1;
  }

  const next = b.stage + 1;
  b.rounds[next].forEach((m, k) => {
    m.a = b.rounds[b.stage][k * 2].winner;
    m.b = b.rounds[b.stage][k * 2 + 1].winner;
  });
  b.stage = next;
  return next;
}

/* Insan kalmadiysa turnuvanin geri kalanini tek seferde bitirir
 * (oyuncu elendi, tablo yine de sonuclansin). */
function finish(b) {
  let guard = 0;
  while (!b.done && guard++ < 10) {
    simulateBots(b, b.stage);
    if (!stageComplete(b, b.stage)) break;   // hala oynanan insan maci var
    advance(b);
  }
  return b.done;
}

/* Turun zorluk ayari: ceyrekte rakip hata yapabilir, finalde yapmaz. */
function foeOpts(stage) {
  const f = CONFIG.TOURNEY.FOE;
  return f[Math.max(0, Math.min(f.length - 1, stage))];
}

/* ---------------------------------------------------------------- gorunum */

/* Istemciye giden tablo. Oyuncunun kendi satiri isaretlenir. */
function view(b, token) {
  const me = token ? indexOfToken(b, token) : -1;
  return {
    id: b.id,
    dayKey: b.dayKey,
    cup: b.cup,
    cupName: b.cupName,
    cupDay: b.cupDay,
    stage: b.stage,
    done: b.done,
    you: me,
    champion: b.champion,
    stages: STAGES.map(s => ({ id: s.id, name: s.name, short: s.short, wins: s.wins })),
    entrants: b.entrants.map(e => ({
      name: e.name, bot: e.bot, level: e.level, cups: e.cups, you: e.token === token
    })),
    rounds: b.rounds.map(ms => ms.map(m => ({
      a: m.a, b: m.b, winner: m.winner, score: m.score, done: m.done, live: m.live
    })))
  };
}

module.exports = {
  STAGES, SIZE,
  create, view,
  entrant, indexOfToken, matchOf, isOut, placement,
  humanMatches, botMatches, stageComplete,
  setResult, simulateBots, advance, finish,
  stageInfo, foeOpts, cupForNow
};
