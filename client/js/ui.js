/* FourHit - ekran ve HUD yardimcilari */
(function (root) {
  'use strict';

  const $ = (sel, ctx) => (ctx || document).querySelector(sel);
  const $$ = (sel, ctx) => Array.prototype.slice.call((ctx || document).querySelectorAll(sel));

  /* Metinler sozlukten gelir (bkz. js/i18n.js). I18N yuklenmemisse anahtarin
   * kendisi doner - ekran bos kalmaz, eksiklik gorunur olur. */
  const T = (a, d) => (root.I18N ? root.I18N.T(a, d) : a);

  let toastTimer = null;

  const UI = {
    $, $$,

    show(name) {
      $$('.screen').forEach(s => s.classList.toggle('is-active', s.id === 'screen-' + name));
      UI.current = name;
      /* Oyun ekranindayken ekran sonmemeli: hamle basina 10 saniye var ve
       * oyuncu dusunurken ekranin kararmasi sure kaybettirir. Kilit tek
       * yerden yonetilsin diye ekran degisiminde alinip birakiliyor. */
      if (root.Native) root.Native.ekraniUyanikTut(name === 'game');
    },

    fillStars(el, n, total) {
      el.textContent = '';
      for (let i = 0; i < total; i++) {
        const s = document.createElement('span');
        s.className = i < n ? 'star on' : 'star';
        s.textContent = '★';
        el.appendChild(s);
      }
    },

    setRound(label, boardName) {
      $('#round-label').textContent = label || '';
      $('#board-name').textContent = boardName || '';
    },

    setNames(n1, n2) {
      $('#pname-1').textContent = n1;
      $('#pname-2').textContent = n2;
    },

    /* target > 0 ise yildiz, 0 ise duz sayac (tek kisilik seri modu). */
    setScore(score, target) {
      const a = $('#stars-1'), b = $('#stars-2');
      if (!target) {
        a.className = 'stars count'; b.className = 'stars count';
        a.textContent = score[0]; b.textContent = score[1];
        return;
      }
      a.className = 'stars'; b.className = 'stars';
      UI.fillStars(a, score[0], target);
      UI.fillStars(b, score[1], target);
    },

    setActive(seat) {
      $('#pcard-1').classList.toggle('active', seat === 1);
      $('#pcard-2').classList.toggle('active', seat === 2);
    },

    setGone(seat, gone) {
      const el = $('#pcard-' + seat);
      if (el) el.classList.toggle('gone', !!gone);
    },

    setTimer(sec) {
      const el = $('#timer');
      if (sec === null || sec === undefined) { el.textContent = '–'; el.classList.remove('low'); return; }
      el.textContent = String(Math.max(0, Math.ceil(sec)));
      el.classList.toggle('low', sec <= 3);
    },

    banner(text) {
      const el = $('#turn-banner');
      if (!text) { el.classList.add('hide'); return; }
      el.textContent = text;
      el.classList.remove('hide');
    },

    status(text) { $('#status').textContent = text || ''; },

    /* Ustten inen bildirim. kind: 'info' | 'warn' | 'ok' | 'bad' */
    toast(text, ms, kind) {
      const el = $('#toast');
      if (!text) { el.hidden = true; return; }
      const k = kind || 'info';
      $('#toast-text').textContent = text;
      $('#toast-icon').textContent =
        k === 'ok' ? '✓' : (k === 'bad' ? '✕' : '!');
      el.className = 'push ' + k;

      // Oyun ekraninda bildirim HUD'un ALTINA iner. Yuksekligi sabit degil
      // (dar ekranda HUD iki satira cikar), bu yuzden olcup konumlandiriyoruz.
      // Ayrica tepki balonlari oyuncu adinin hemen altinda durur; bildirim
      // onlarin da altina gecmeli, yoksa ustlerini kapatir.
      const game = document.getElementById('screen-game');
      if (game && game.classList.contains('is-active')) {
        const hud = game.querySelector('.hud');
        let alt = hud ? hud.getBoundingClientRect().bottom : 64;
        // Tepki balonlari oyuncu kartinin ALTINDA durur ve HUD'dan tasabilir;
        // bildirim onlarin da altina inmeli, yoksa ustlerini kapatir.
        game.querySelectorAll('.pcard').forEach(c => {
          alt = Math.max(alt, c.getBoundingClientRect().bottom + 32);
        });
        el.style.top = Math.round(alt + 12) + 'px';
      } else {
        el.style.top = '';
      }

      el.hidden = true;
      void el.offsetWidth;           // animasyonu her seferinde bastan oynat
      el.hidden = false;
      clearTimeout(toastTimer);
      if (ms !== 0) toastTimer = setTimeout(() => { el.hidden = true; }, ms || 2600);
    },

    /* actions: [{label, primary, onClick}] */
    overlay(opts) {
      const ov = $('#overlay');
      if (!opts) { ov.hidden = true; return; }
      const title = $('#ov-title');
      title.textContent = opts.title || '';
      title.className = opts.tone || '';
      $('#ov-sub').textContent = opts.sub || '';
      const sc = $('#ov-score');
      sc.textContent = '';
      if (opts.score) {
        const a = document.createElement('span'); a.className = 's1'; a.textContent = Number(opts.score[0]) || 0;
        const b = document.createElement('span'); b.className = 's2'; b.textContent = Number(opts.score[1]) || 0;
        sc.appendChild(a);
        sc.appendChild(document.createTextNode(' - '));
        sc.appendChild(b);
      }
      const box = $('#ov-actions');
      box.innerHTML = '';
      (opts.actions || []).forEach(a => {
        const b = document.createElement('button');
        b.className = 'btn' + (a.primary ? ' btn-primary' : (a.ghost ? ' btn-ghost' : ''));
        b.textContent = a.label;
        b.onclick = a.onClick;
        box.appendChild(b);
      });
      ov.hidden = false;
    },

    /* Tur basinda bir kez gecen arena karti. */
    arenaCard(round, name, board) {
      const el = $('#arena-card');
      if (!el) return;
      $('#arena-round').textContent = round || '';
      $('#arena-name').textContent = name || '';
      $('#arena-board').textContent = board || '';
      el.hidden = true;
      // animasyonu bastan oynatmak icin yeniden akista birak
      void el.offsetWidth;
      el.hidden = false;
      clearTimeout(UI._arenaT);
      UI._arenaT = setTimeout(() => { el.hidden = true; }, 1900);
    },

    /* Tas rengi secici. disabledId verilirse o renk pasiftir (baskasi almistir). */
    renderSwatches(boxSel, colors, selectedId, setKey, disabledId) {
      const box = typeof boxSel === 'string' ? $(boxSel) : boxSel;
      if (!box) return;
      box.textContent = '';
      for (const c of colors) {
        const taken = c.id === disabledId;
        const b = document.createElement('button');
        b.className = 'swatch' + (c.id === selectedId ? ' on' : '') + (taken ? ' taken' : '');
        b.type = 'button';
        if (!taken) { b.dataset.set = setKey; b.dataset.value = c.id; }
        b.disabled = taken;
        b.title = taken ? T('ayar.renkAlindi', { ad: c.name }) : c.name;
        b.setAttribute('aria-label', b.title);
        b.setAttribute('aria-pressed', c.id === selectedId ? 'true' : 'false');
        b.style.setProperty('--sw-main', c.main);
        b.style.setProperty('--sw-light', c.light);
        b.style.setProperty('--sw-dark', c.dark);
        box.appendChild(b);
      }
    },

    /* Yalnizca oyuncunun kendi rengini gosterir (rakip oyun baslarken belli olur). */
    renderMyColor(sel, color, note) {
      const v = typeof sel === 'string' ? $(sel) : sel;
      if (!v || !color) return;
      v.textContent = '';
      const chip = document.createElement('span');
      chip.className = 'chip';
      chip.style.background = color.main;
      v.appendChild(chip);
      const b = document.createElement('b');
      b.textContent = color.name;
      b.style.color = color.main;
      v.appendChild(b);
      if (note) v.appendChild(document.createTextNode(note));
    },

    /* "X sen - Y rakip" satiri. */
    renderVersus(sel, mine, theirs, leftLabel, rightLabel) {
      const v = typeof sel === 'string' ? $(sel) : sel;
      if (!v || !mine || !theirs) return;
      v.textContent = '';
      const chip = (col) => {
        const d = document.createElement('span');
        d.className = 'chip';
        d.style.background = col.main;
        return d;
      };
      v.appendChild(chip(mine));
      v.appendChild(document.createTextNode(mine.name + (leftLabel ? ' ' + leftLabel : '')));
      const sep = document.createElement('span');
      sep.textContent = '—';
      sep.style.opacity = '.5';
      v.appendChild(sep);
      v.appendChild(chip(theirs));
      v.appendChild(document.createTextNode(theirs.name + (rightLabel ? ' ' + rightLabel : '')));
    },

    /* Mac gecmisi listesi. */
    renderHistory(list, stats, labels) {
      const sum = $('#hist-sum'), box = $('#hist-list');
      if (!sum || !box) return;

      sum.textContent = '';
      const col = (big, small) => {
        const d = document.createElement('div');
        d.className = 'col';
        const b = document.createElement('b');
        b.textContent = big;
        const s = document.createElement('span');
        s.textContent = small;
        d.appendChild(b); d.appendChild(s);
        return d;
      };
      sum.appendChild(col(stats.wins, T('gecmis.galibiyet')));
      sum.appendChild(col(stats.losses, T('gecmis.maglubiyet')));
      sum.appendChild(col(T('gecmis.oranDeger', { n: stats.rate }), T('gecmis.oran')));

      box.textContent = '';
      if (!list.length) {
        const e = document.createElement('p');
        e.className = 'hist-empty';
        e.textContent = T('gecmis.bos');
        box.appendChild(e);
        return;
      }
      for (const it of list) {
        const row = document.createElement('div');
        row.className = 'hist-row ' + it.outcome;

        const badge = document.createElement('span');
        badge.className = 'hist-badge';
        badge.textContent = it.badge ||
          (it.outcome === 'win' ? T('gecmis.rozetG')
                                : (it.outcome === 'lose' ? T('gecmis.rozetM') : '='));
        badge.title = it.title || labels[it.outcome] || '';

        const mid = document.createElement('div');
        const who = document.createElement('div');
        who.className = 'hist-who';
        who.textContent = it.who;
        const meta = document.createElement('div');
        meta.className = 'hist-meta';
        meta.textContent = it.meta;
        mid.appendChild(who); mid.appendChild(meta);

        const sc = document.createElement('span');
        sc.className = 'hist-score';
        sc.textContent = it.score;

        row.appendChild(badge); row.appendChild(mid); row.appendChild(sc);
        box.appendChild(row);
      }
    },

    netState(text, cls) {
      const el = $('#net-state');
      if (!el) return;
      el.textContent = text;
      el.className = 'net-state' + (cls ? ' ' + cls : '');
    },

    onlineMode(mode, opts) {
      // mode: 'menu' | 'waiting'
      $('#online-menu').hidden = mode !== 'menu';
      $('#online-waiting').hidden = mode !== 'waiting';
      $('#online-back').hidden = mode === 'waiting';
      if (mode === 'waiting') {
        $('#waiting-text').textContent = (opts && opts.text) || T('online.rakipAraniyor');
        const cb = $('#code-box');
        if (opts && opts.code) { cb.hidden = false; $('#code-value').textContent = opts.code; }
        else cb.hidden = true;
      }
    }
  };

  root.UI = UI;
})(typeof self !== 'undefined' ? self : this);
