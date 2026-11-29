/* FourHit - vitrin sayfasi (yalnizca gosterim)
 *
 * Oyunun gorsel sistemlerini tek ekranda yan yana dizer: 30 kupa, 8 derece
 * madalyasi, uc eleme tablosu ornegi ve tepki kiti. Oyunun kendi cizim
 * kodunu (cups.js, screens.js) kullanir - buradaki hicbir sey ayri bir
 * uygulama degil, ayni parcalarin sergilenmesidir.
 */
(function (root) {
  'use strict';

  const C = root.CONFIG, Cups = root.Cups, Screens = root.Screens, React = root.Reactions;
  const $ = (s) => document.querySelector(s);

  function el(tag, cls, text) {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text !== undefined) n.textContent = text;
    return n;
  }

  /* ---------------------------------------------------------------- kupalar */

  function cupCell(cup, opts) {
    const o = opts || {};
    const b = el('div', 'cup-cell' + (o.locked ? '' : ' owned'));
    const img = new Image();
    img.className = 'cup-img';
    img.alt = cup.name;
    img.src = Cups.sprite(cup, 96, o);
    b.appendChild(img);
    b.appendChild(el('span', 'cup-day', String(cup.day)));
    b.appendChild(el('span', 'cup-name', cup.name));
    if (o.count > 1) {
      b.appendChild(el('span', 'cup-dup', 'x' + o.count + ' ' + cup.name + ' KUPASI'));
    }
    return b;
  }

  function drawCups() {
    const box = $('#v-cups');
    Cups.CUPS.forEach((cup, i) => {
      // birkac tanesini coklu goster: ustuste binme ve "xN" etiketi gorunsun
      const count = i === 3 ? 2 : (i === 11 ? 3 : 1);
      box.appendChild(cupCell(cup, { count }));
    });
    $('#v-credit').textContent = Cups.CREDIT;

    const locked = $('#v-cups-locked');
    [0, 5, 13, 21, 28, 29].forEach(i => {
      locked.appendChild(cupCell(Cups.CUPS[i], { locked: true }));
    });
  }

  /* -------------------------------------------------------------- madalyalar */

  function drawMedals() {
    const box = $('#v-medals');
    root.Profile.TIERS.forEach(t => {
      const c = el('div', 'v-medal');
      const img = new Image();
      img.alt = t.name;
      img.src = Cups.medalSprite(t.id, 90);
      c.appendChild(img);
      const b = el('b', null, t.name);
      b.style.color = t.color;
      c.appendChild(b);
      const lo = t.id * root.Profile.LEVELS_PER_TIER + 1;
      const hi = lo + root.Profile.LEVELS_PER_TIER - 1;
      c.appendChild(el('span', null,
        t.id === root.Profile.TIERS.length - 1 ? ('seviye ' + lo + '+') : ('seviye ' + lo + '-' + hi)));
      box.appendChild(c);
    });
  }

  /* ---------------------------------------------------------------- tablolar */

  const ADLAR = ['Berkan O.', 'Nehir A.', 'SEN', 'Tolga S.',
                 'Elif K.', 'Marco R.', 'Yigit B.', 'Sude T.'];

  /* Gercek sunucunun gonderdigi bicimin aynisi (bkz. server/tournament.js). */
  function view(stage, rounds, done, champion) {
    const cup = Cups.forDay(30);
    return {
      id: 'vitrin', dayKey: '2026-11-30',
      cup: cup.id, cupName: cup.name, cupDay: cup.day,
      stage, done: !!done, you: 2, champion: champion === undefined ? -1 : champion,
      stages: C.TOURNEY.STAGES.map(s => ({ id: s.id, name: s.name, short: s.short, wins: s.wins })),
      entrants: ADLAR.map((n, i) => ({
        name: n, bot: i !== 2 && i !== 5, level: 4 + i * 3, cups: i % 5, you: i === 2
      })),
      rounds
    };
  }

  function mac(a, b, winner, score, opts) {
    const o = opts || {};
    return {
      a, b,
      winner: winner === undefined ? -1 : winner,
      score: score || [0, 0],
      done: winner !== undefined && winner >= 0,
      live: !!o.live
    };
  }

  const BOS = [mac(-1, -1), mac(-1, -1)];

  function drawBrackets() {
    const onWatch = (si, mi) => {
      alert('Oyunda bu dugme o maci CANLI acar.\n\nTur: ' +
            C.TOURNEY.STAGES[si].name + '  ·  mac ' + (mi + 1));
    };

    // 1) Ceyrek final: kendi macimi aldim, rakibimi belirleyecek mac suruyor
    Screens.bracket(view(0, [
      [ mac(0, 1, 0, [2, 1]),
        mac(2, 3, 2, [2, 0]),
        mac(4, 5, undefined, [1, 1], { live: true }),
        mac(6, 7, 6, [2, 1]) ],
      [ mac(-1, -1), mac(-1, -1) ],
      [ mac(-1, -1) ]
    ]), $('#v-b1'), { onWatch });

    // 2) Yari final: iki mac da canli
    Screens.bracket(view(1, [
      [ mac(0, 1, 0, [2, 1]),
        mac(2, 3, 2, [2, 0]),
        mac(4, 5, 5, [1, 2]),
        mac(6, 7, 6, [2, 1]) ],
      [ mac(0, 2, undefined, [1, 1], { live: true }),
        mac(5, 6, undefined, [0, 1], { live: true }) ],
      [ mac(-1, -1) ]
    ]), $('#v-b2'), { onWatch });

    // 3) Final: bitti, kupa sahibini buldu
    Screens.bracket(view(2, [
      [ mac(0, 1, 0, [2, 1]),
        mac(2, 3, 2, [2, 0]),
        mac(4, 5, 5, [1, 2]),
        mac(6, 7, 6, [2, 1]) ],
      [ mac(0, 2, 2, [1, 2]),
        mac(5, 6, 6, [0, 2]) ],
      [ mac(2, 6, 2, [3, 2]) ]
    ], true, 2), $('#v-b3'), { onWatch });
  }

  /* --------------------------------------------------------------- tepkiler */

  function drawKit() {
    const add = (box, r) => {
      const b = el('button', 'react-btn-item ' + r.tone);
      b.type = 'button';
      b.title = r.label;
      if (r.kind === 'emoji') { b.classList.add('emoji'); b.textContent = r.glyph; }
      else {
        b.appendChild(el('span', 'ri-glyph', r.glyph));
        b.appendChild(el('span', 'ri-text', r.text));
      }
      box.appendChild(b);
    };
    React.emojis().forEach(r => add($('#v-emojis'), r));
    React.texts().forEach(r => add($('#v-texts'), r));

    const bub = $('#v-bubbles');
    ['iyiHamle', 'hayir', 'oh', 'sasir', 'helal', 'rahat'].forEach(id => {
      const r = React.byId(id);
      const n = el('span', 'react ' + r.tone, React.render(id));
      n.hidden = false;
      bub.appendChild(n);
    });
  }

  drawCups();
  drawMedals();
  drawBrackets();
  drawKit();
})(typeof self !== 'undefined' ? self : this);
