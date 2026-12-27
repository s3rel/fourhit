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

const NAMES = require('./names.js');

function pick(a) { return a[(Math.random() * a.length) | 0]; }

/* Gercek bir oyuncu adi gibi gorunsun: "Berkan O.", "Nehir A."
 * Havuz 500 ad: 400 Turkce + 100 yabanci. Turkce adlar %80 agirlikla secilir,
 * yani liste oraniyla ayni dagilim. */
function randomName() {
  const first = Math.random() < NAMES.TR.length / (NAMES.TR.length + NAMES.FOREIGN.length)
    ? pick(NAMES.TR)
    : pick(NAMES.FOREIGN);
  return first + ' ' + pick(NAMES.INITIAL) + '.';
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

/* Varsayilan guc: hizli eslesmede atanan yapay rakip EN ZOR seviyededir. */
function defaultOpts() {
  return {
    depth: CONFIG.LEVELS[CONFIG.BOT_LEVEL].depth,
    randomness: 0,                       // en zor: hata payi yok
    timeMs: CONFIG.BOT_THINK_MS
  };
}

/* Verilen konum icin en iyi sutunu dondurur.
 *
 * opts verilmezse en zor seviye kullanilir. Turnuvada her tur kendi gucunu
 * gonderir: ceyrekte rakip hata yapabilir, finalde yapmaz
 * (bkz. CONFIG.TOURNEY.FOE). */
function think(board, moves, starter, need, opts, cb) {
  if (typeof opts === 'function') { cb = opts; opts = null; }
  const use = Object.assign(defaultOpts(), opts || {});
  const w = ensureWorker();
  if (!w) return cb({ col: -1 });
  const id = ++seq;
  pending.set(id, cb);
  // isci yanit vermezse oyunu asili birakma
  setTimeout(() => {
    if (pending.has(id)) { pending.delete(id); cb({ col: -1 }); }
  }, Math.max(4000, use.timeMs * 4));
  w.postMessage({ id, board, moves, starter, need, opts: use });
}

function araliktan(r) {
  const [lo, hi] = r;
  return lo + Math.floor(Math.random() * (hi - lo + 1));
}

/* Hamlenin gonderilmesinden once beklenecek sure.
 *
 * izleme=true ise oda iki bottan ibarettir ve karsisinda oynayan degil,
 * IZLEYEN biri vardir. Bir sure boyunca buradan "oyleyse hizli oynasinlar"
 * sonucu cikarildi ve gecikme 320-760 ms'e indirildi; izleyicinin gordugu
 * sey iki insan degil, hizlandirilmis bir kayit oldu. Izleyici maci
 * BEKLEMIYOR, SEYREDIYOR: tempo artik insan ritmini taklit eder.
 *
 * Duz bir araliktan sure cekmek YETMEZ - duzgun araliklarla gelen hamle
 * kendi basina bir makine isaretidir. Bu yuzden sure uc kipten birinden
 * secilir (snap / normal / uzun dusunme), tempo ise bota ozeldir:
 * ayni odadaki iki taraf ayni hizda oynamaz.
 *
 * tempo: bota ozel carpan (bkz. CONFIG.WATCH_TEMPO). Verilmezse 1. */
function delayMs(izleme, tempo) {
  if (!izleme) return araliktan(CONFIG.BOT_DELAY_MS);
  const r = Math.random();
  let ms;
  if (r < CONFIG.WATCH_SNAP_CHANCE) ms = araliktan(CONFIG.WATCH_SNAP_MS);
  else if (r < CONFIG.WATCH_SNAP_CHANCE + CONFIG.WATCH_LONG_CHANCE) ms = araliktan(CONFIG.WATCH_LONG_MS);
  else ms = araliktan(CONFIG.WATCH_DELAY_MS);
  return Math.round(ms * (tempo > 0 ? tempo : 1));
}

/* Bir kadro oyuncusuna turnuva maci boyunca kalacak kisisel tempo verir. */
function tempoOf() {
  const [lo, hi] = CONFIG.WATCH_TEMPO;
  return lo + Math.random() * (hi - lo);
}

/* Hizli eslesmede gercek rakibin aranacagi sure. Sabit degil: bkz.
 * CONFIG.MATCH_WAIT_MS. Eski surumlerle uyum icin tek sayi da kabul edilir. */
function matchWaitMs() {
  const w = CONFIG.MATCH_WAIT_MS;
  if (!Array.isArray(w)) return w;
  const [lo, hi] = w;
  return lo + Math.floor(Math.random() * (hi - lo + 1));
}

module.exports = { randomName, think, delayMs, tempoOf, matchWaitMs, defaultOpts };
