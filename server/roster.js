/* FourHit - 500 kisilik oyuncu kadrosu
 *
 * Turnuva tablosu her zaman sekiz kisiliktir. O an gercekten turnuva arayan
 * insanlar once yerlestirilir; bos kalan koltuklara buradaki kadrodan oyuncu
 * oturur. Boylece oyuncu hicbir zaman "rakip bekleniyor" ekranina takilmaz.
 *
 * Kadro RASTGELE URETILMEZ, SABITTIR. 500 oyuncunun her biri adindan
 * turetilen bir tohumla kurulur; sunucu yeniden baslasa da "Berkan O." ayni
 * Berkan O.'dur: ayni seviye, ayni derece, ayni guc. Bunun sebebi su:
 * oyuncu ayni ismi birkac gun ust uste gorup "bu adam iyi oynuyordu" diyecek.
 * Her acilista yeniden zar atilsaydi kadro kalabalik degil, gurultu olurdu.
 *
 * Havuz: 400 Turkce + 100 yabanci ad (names.js). Her ada bir soyadi bas harfi
 * verilir -> "Berkan O.", "Nehir A.". Toplam tam 500 benzersiz oyuncu.
 */
'use strict';

const NAMES = require('./names.js');

/* ------------------------------------------------------------------ tohum */

/* FNV-1a: kisa, hizli, bu is icin fazlasiyla yeterli. */
function hash(str) {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = (h + ((h << 1) + (h << 4) + (h << 7) + (h << 8) + (h << 24))) >>> 0;
  }
  return h >>> 0;
}

/* mulberry32: tohumdan tekrarlanabilir sayi dizisi uretir. */
function rng(seed) {
  let a = seed >>> 0;
  return function () {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* ------------------------------------------------------------------ kadro */

/* Guc dagilimi cani kasten carpik: cok iyi oyuncu AZ olmali, yoksa her
 * turnuva duvara tosluyor. Uc zarin ortalamasi ortaya toplanan bir egri
 * verir; ustten kirparak tepeyi biraz asagi cekiyoruz. */
function skillOf(r) {
  const s = (r() + r() + r()) / 3;        // 0..1, ortasi kalabalik
  return Math.max(0.08, Math.min(0.96, s * 0.92 + 0.04));
}

function build() {
  const list = [];
  const seen = new Set();
  const pool = NAMES.TR.map(n => ({ n, tr: true }))
    .concat(NAMES.FOREIGN.map(n => ({ n, tr: false })));

  for (const item of pool) {
    const seed = hash(item.n + '|fourhit');
    const r = rng(seed);
    const initial = NAMES.INITIAL[(r() * NAMES.INITIAL.length) | 0];
    const name = item.n + ' ' + initial + '.';
    if (seen.has(name)) continue;
    seen.add(name);

    const skill = skillOf(r);
    list.push({
      id: 'u' + (seed % 1000000).toString(36),
      name,
      tr: item.tr,
      skill,
      // gosterim icin: seviye ve kupa sayisi guce yakin seyreder
      level: 1 + Math.round(skill * 44 + (r() - 0.5) * 6),
      cups: Math.max(0, Math.round(skill * 16 + (r() - 0.5) * 5))
    });
  }

  list.forEach(p => { if (p.level < 1) p.level = 1; });
  return list;
}

const ROSTER = build();

if (ROSTER.length !== 500) {
  throw new Error('kadro eksik: ' + ROSTER.length + ' (500 bekleniyordu)');
}

const byId = new Map(ROSTER.map(p => [p.id, p]));

/* ------------------------------------------------------------------ secim */

/* Tabloyu doldurmak icin n farkli oyuncu secer. 'exclude' zaten masada olan
 * adlari disarida birakir (ayni turnuvada iki Berkan O. olmasin). */
function pick(n, exclude) {
  const out = [];
  const used = new Set(exclude || []);
  let guard = 0;
  while (out.length < n && guard++ < n * 40) {
    const p = ROSTER[(Math.random() * ROSTER.length) | 0];
    if (used.has(p.name)) continue;
    used.add(p.name);
    out.push(p);
  }
  return out;
}

/* Iki kadro oyuncusu arasindaki macin sonucu.
 *
 * Gercek bir arama calistirmanin anlami yok: oyuncu o maci gormuyor, yalnizca
 * tabloda sonucunu goruyor. Guc farki kazanma olasiligina cevrilir ve zar
 * atilir. Fark buyukse surpriz sansi kucuk ama SIFIR DEGILDIR - tablo
 * tahmin edilebilir olmamali. */
function simulate(a, b, wins) {
  const need = wins || 2;
  const d = (a.skill - b.skill) * 2.4;
  const p = 1 / (1 + Math.exp(-d));         // lojistik egri
  let sa = 0, sb = 0, guard = 0;
  while (sa < need && sb < need && guard++ < 40) {
    if (Math.random() < p) sa++; else sb++;
  }
  return { winner: sa > sb ? a : b, score: [sa, sb] };
}

module.exports = { ROSTER, byId, pick, simulate, hash, rng };
