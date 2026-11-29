/* FourHit - mac gecmisi
 *
 * Biten her mac cihazda saklanir (localStorage). Hukmen biten maclar da
 * normal skorla yazilir: ayrilan taraf 0, kazanan taraf WINS_TO_WIN.
 *
 * Kayit bicimi:
 *   { at, mode, level, connect, you, score:[s1,s2], opponent, forfeit }
 *   you   : oyuncunun koltugu (1 ya da 2)
 *   score : KOLTUK sirasiyla, yani score[you-1] oyuncunun skorudur
 */
(function (root) {
  'use strict';

  const KEY = 'fourhit.history';
  const LIMIT = 60;

  function load() {
    try {
      const raw = localStorage.getItem(KEY);
      const a = raw ? JSON.parse(raw) : [];
      return Array.isArray(a) ? a : [];
    } catch (e) { return []; }
  }

  function save(list) {
    try { localStorage.setItem(KEY, JSON.stringify(list.slice(0, LIMIT))); } catch (e) {}
  }

  function add(entry) {
    const list = load();
    list.unshift(Object.assign({ at: Date.now() }, entry));
    save(list);
    return list;
  }

  function clear() {
    try { localStorage.removeItem(KEY); } catch (e) {}
  }

  /* Oyuncu acisindan sonuc: 'win' | 'lose' | 'draw' */
  function outcome(e) {
    const mine = e.score[e.you - 1];
    const theirs = e.score[e.you === 1 ? 1 : 0];
    if (mine > theirs) return 'win';
    if (mine < theirs) return 'lose';
    return 'draw';
  }

  function stats(list) {
    const l = list || load();
    let w = 0, d = 0, n = 0;
    for (const e of l) {
      // iki kisilik maclarda "sen" yoktur, galibiyet oranina katilmaz
      if (e.mode === 'local') continue;
      n++;
      const o = outcome(e);
      if (o === 'win') w++; else if (o === 'draw') d++;
    }
    return { total: n, wins: w, draws: d, losses: n - w - d,
             rate: n ? Math.round(w * 100 / n) : 0 };
  }

  root.History = { load, add, clear, outcome, stats, LIMIT };
})(typeof self !== 'undefined' ? self : this);
