/* FourHit - yapay rakip
 *
 * Hizli eslesmede CONFIG.MATCH_WAIT_MS icinde gercek rakip bulunamazsa odaya
 * bir yapay rakip alinir. Oyuncu tarafindan bakildiginda sira disi bir sey
 * yoktur: ayni protokol, ayni hamle mesajlari, ayni sure sinirlari.
 *
 * - Seviye: EN ZOR (tam guc arama, hatasiz)
 * - Arama ayri bir is parcaciginda yapilir, ana dongu bloke olmaz
 * - Hamle hemen degil, rastgele bir gecikmeden sonra gonderilir
 *
 * Sunucu gunlugunde bu oyuncular "[bot]" olarak isaretlenir.
 */
'use strict';

const path = require('path');
const { Worker } = require('worker_threads');
const CONFIG = require('../client/js/config.js');

/* ---------------------------------------------------------------- isimler */

const FIRST = [
  // Turkce
  'Emre', 'Zeynep', 'Kaan', 'Elif', 'Mert', 'Selin', 'Burak', 'Deniz', 'Yigit',
  'Ayse', 'Can', 'Ece', 'Baran', 'Nehir', 'Tolga', 'Ada', 'Kerem', 'Sude',
  'Efe', 'Derya', 'Ozan', 'Melis', 'Cagri', 'Irem', 'Serkan', 'Bade', 'Umut',
  'Defne', 'Onur', 'Ilayda', 'Arda', 'Pinar', 'Bora', 'Esra', 'Sinan', 'Nisan',
  // karisik
  'Alex', 'Nova', 'Viktor', 'Mika', 'Luca', 'Rin', 'Dante', 'Kira'
];

const TAG = [
  'pro', 'tr', 'xx', 'ace', 'king', 'kedi', 'kartal', 'bey', 'usta', 'hoca',
  'efsane', 'reis', 'gg', 'owl', 'nova'
];

function pick(a) { return a[(Math.random() * a.length) | 0]; }
function num(lo, hi) { return lo + Math.floor(Math.random() * (hi - lo + 1)); }

/* Gercek kullanici adlarina benzesin diye birkac farkli bicim. */
function randomName() {
  const n = pick(FIRST);
  switch (num(0, 5)) {
    case 0: return n;
    case 1: return n + num(2, 99);
    case 2: return n.toLowerCase() + '_' + num(10, 99);
    case 3: return n + '.' + pick(TAG);
    case 4: return pick(TAG) + n;
    default: return n.toLowerCase() + pick(TAG);
  }
}

/* ---------------------------------------------------------------- arama */

let worker = null;
let seq = 0;
const pending = new Map();

function ensureWorker() {
  if (worker) return worker;
  worker = new Worker(path.join(__dirname, 'ai-worker.js'));
  worker.on('message', (m) => {
    const cb = pending.get(m.id);
    if (!cb) return;
    pending.delete(m.id);
    cb(m);
  });
  worker.on('error', () => {
    // isci coktuyse bekleyen herkese "hamle yok" de; sunucu sure dolumuyla
    // zaten gecerli bir hamle oynatir
    for (const [, cb] of pending) cb({ col: -1 });
    pending.clear();
    worker = null;
  });
  worker.unref();
  return worker;
}

/* Verilen konum icin en iyi sutunu dondurur. */
function think(board, moves, starter, need, cb) {
  const w = ensureWorker();
  if (!w) return cb({ col: -1 });
  const id = ++seq;
  pending.set(id, cb);
  // isci yanit vermezse oyunu asili birakma
  setTimeout(() => {
    if (pending.has(id)) { pending.delete(id); cb({ col: -1 }); }
  }, Math.max(4000, CONFIG.BOT_THINK_MS * 4));
  w.postMessage({
    id, board, moves, starter, need,
    opts: {
      depth: CONFIG.LEVELS[CONFIG.BOT_LEVEL].depth,
      randomness: 0,                       // en zor: hata payi yok
      timeMs: CONFIG.BOT_THINK_MS
    }
  });
}

function delayMs() {
  const [lo, hi] = CONFIG.BOT_DELAY_MS;
  return num(lo, hi);
}

module.exports = { randomName, think, delayMs };
