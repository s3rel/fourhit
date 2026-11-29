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
  'Berkan', 'Cansu', 'Hakan', 'Merve', 'Tuna', 'Zehra', 'Furkan', 'Gizem',
  'Alper', 'Buse', 'Koray', 'Sevgi', 'Taner', 'Yasemin', 'Volkan', 'Beril',
  // karisik
  'Alex', 'Nova', 'Viktor', 'Mika', 'Luca', 'Dante', 'Kira', 'Elena'
];

// soyadi bas harfi (Turkce alfabede bulunmayan Q, W, X yok)
const INITIAL = 'ABCDEFGHIJKLMNOPRSTUVYZ'.split('');

function pick(a) { return a[(Math.random() * a.length) | 0]; }

/* Gercek bir oyuncu adi gibi gorunsun: "Berkan O.", "Nehir A." */
function randomName() {
  return pick(FIRST) + ' ' + pick(INITIAL) + '.';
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
  return lo + Math.floor(Math.random() * (hi - lo + 1));
}

module.exports = { randomName, think, delayMs };
