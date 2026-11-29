/* FourHit - ekran ve HUD yardimcilari */
(function (root) {
  'use strict';

  const $ = (sel, ctx) => (ctx || document).querySelector(sel);
  const $$ = (sel, ctx) => Array.prototype.slice.call((ctx || document).querySelectorAll(sel));

  let toastTimer = null;

  const UI = {
    $, $$,

    show(name) {
      $$('.screen').forEach(s => s.classList.toggle('is-active', s.id === 'screen-' + name));
      UI.current = name;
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

    setScore(score, target) {
      UI.fillStars($('#stars-1'), score[0], target);
      UI.fillStars($('#stars-2'), score[1], target);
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

    toast(text, ms) {
      const el = $('#toast');
      if (!text) { el.hidden = true; return; }
      el.textContent = text;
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
        $('#waiting-text').textContent = (opts && opts.text) || 'Rakip araniyor…';
        const cb = $('#code-box');
        if (opts && opts.code) { cb.hidden = false; $('#code-value').textContent = opts.code; }
        else cb.hidden = true;
      }
    }
  };

  root.UI = UI;
})(typeof self !== 'undefined' ? self : this);
