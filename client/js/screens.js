/* FourHit - kariyer, koleksiyon, turnuva ve tepki ekranlari
 *
 * Yalnizca CIZIM yapar: verilen veriyi DOM'a doker, karar vermez. Kararlar
 * main.js'te, veri profile.js ve sunucudadir.
 *
 * Isimler oyunculardan gelir, bu yuzden her yerde textContent kullanilir;
 * innerHTML ile ad basmak bir oyuncunun baskasinin ekranina kod sokmasi
 * demek olurdu.
 */
(function (root) {
  'use strict';

  const UI = root.UI, Cups = root.Cups, Profile = root.Profile, React = root.Reactions;
  const $ = UI.$;

  function el(tag, cls, text) {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text !== undefined && text !== null) n.textContent = text;
    return n;
  }

  /* ---------------------------------------------------------------- menu */

  /* Ana menudeki kucuk kariyer serididi: derece, seviye ve ilerleme cubugu. */
  function menuChip(s) {
    const medal = $('#career-chip-medal');
    if (medal) medal.src = Cups.medalSprite(s.tier.id, 44);
    const tier = $('#career-chip-tier');
    if (tier) { tier.textContent = s.tier.name; tier.style.color = s.tier.color; }
    const lv = $('#career-chip-level');
    if (lv) lv.textContent = 'SEVIYE ' + s.level;
    const fill = $('#career-chip-fill');
    if (fill) fill.style.width = Math.round(s.pct * 100) + '%';
  }

  /* Menudeki turnuva dugmesi: bugunun kupasi ve hak durumu. */
  function menuTourney(s) {
    const img = $('#menu-cup');
    if (img) img.src = Cups.sprite(s.bugunKupa, 46, { locked: s.bugunOynadi });
    const note = $('#menu-tourney-note');
    if (!note) return;
    note.textContent = s.bugunOynadi
      ? 'Bugun oynadin — yarin yeni kupa'
      : s.bugunKupa.name + ' seni bekliyor';
  }

  /* -------------------------------------------------------------- kariyer */

  function career(s) {
    const medal = $('#rank-medal');
    if (medal) medal.src = Cups.medalSprite(s.tier.id, 108);

    const tier = $('#rank-tier');
    if (tier) { tier.textContent = s.tier.name; tier.style.color = s.tier.color; }
    $('#rank-level').textContent = 'SEVIYE ' + s.level;
    $('#xp-fill').style.width = Math.round(s.pct * 100) + '%';
    $('#xp-fill').style.background = s.tier.color;

    const next = $('#rank-next');
    next.textContent = s.nextTier
      ? (s.need - s.into) + ' puan sonra seviye ' + (s.level + 1) +
        '  ·  ' + s.toNextTier + ' seviye sonra ' + s.nextTier.name
      : (s.need - s.into) + ' puan sonra seviye ' + (s.level + 1) + '  ·  en ust derece';

    const grid = $('#stat-grid');
    grid.textContent = '';
    const cells = [
      ['MAC', s.stats.mac],
      ['GALIBIYET', s.stats.galip],
      ['KAZANMA', '%' + s.rate],
      ['TURNUVA', s.stats.turnuva],
      ['SAMPIYONLUK', s.stats.turnuvaGalip],
      ['EN IYI SERI', s.stats.enIyiSeri]
    ];
    for (const [k, v] of cells) {
      const c = el('div', 'stat');
      c.appendChild(el('b', null, String(v)));
      c.appendChild(el('span', null, k));
      grid.appendChild(c);
    }

    $('#coll-count').textContent = s.cups.farkli + ' / ' + s.cups.total;

    // son kazanilan birkac kupa (yoksa bugunun kupasi kilitli olarak)
    const row = $('#coll-strip-row');
    row.textContent = '';
    const owned = s.cups.list.filter(x => x.count > 0).slice(0, 6);
    const show = owned.length ? owned
      : [{ cup: s.bugunKupa, count: 0 }];
    for (const it of show) {
      const img = new Image();
      img.className = 'coll-mini';
      img.alt = it.cup.name;
      img.src = Cups.sprite(it.cup, 40, { locked: !it.count, count: it.count });
      row.appendChild(img);
    }
    if (!owned.length) {
      row.appendChild(el('span', 'coll-empty', 'Henuz kupan yok — gunun turnuvasini kazan'));
    }
  }

  /* ----------------------------------------------------------- koleksiyon */

  /* Ayin 30 gunu, 30 kupa. Kazanilmayanlar kursuni siluet olarak durur:
   * oyuncu neyi kacirdigini gormeli, yoksa geri gelmek icin sebebi olmaz. */
  function collection(col, onPick) {
    const sum = $('#cups-sum');
    if (sum) {
      const dup = col.toplam - col.farkli;
      sum.textContent = col.farkli + ' / ' + col.total + ' kupa' +
        (dup > 0 ? '  ·  ' + dup + ' fazladan' : '') +
        '  ·  her gun ayri bir kupa, her ay yeniden';
    }

    const grid = $('#cup-grid');
    grid.textContent = '';
    for (const it of col.list) {
      const b = el('button', 'cup-cell' + (it.count ? ' owned' : ''));
      b.type = 'button';
      b.dataset.cup = it.cup.id;

      const img = new Image();
      img.className = 'cup-img';
      img.alt = it.cup.name;
      img.src = Cups.sprite(it.cup, 84, { locked: !it.count, count: it.count });
      b.appendChild(img);

      b.appendChild(el('span', 'cup-day', String(it.cup.day)));
      b.appendChild(el('span', 'cup-name', it.cup.name));

      // Ayni kupadan birden fazlasi: gorselde ustuste binmis durur,
      // altinda "x2 ... KUPASI" yazar.
      if (it.count > 1) {
        b.appendChild(el('span', 'cup-dup', 'x' + it.count + ' ' + it.cup.name + ' KUPASI'));
      }
      if (onPick) b.addEventListener('click', () => onPick(it));
      grid.appendChild(b);
    }

    const cr = $('#cup-credit');
    if (cr) cr.textContent = Cups.CREDIT;
  }

  /* ------------------------------------------------------------- turnuva */

  const AYLAR = ['Ocak','Subat','Mart','Nisan','Mayis','Haziran',
                 'Temmuz','Agustos','Eylul','Ekim','Kasim','Aralik'];

  function sureMetni(ms) {
    const sn = Math.max(0, Math.floor(ms / 1000));
    const s = Math.floor(sn / 3600), d = Math.floor((sn % 3600) / 60);
    if (s >= 1) return s + ' saat ' + d + ' dk';
    return d + ' dk';
  }

  /* Turnuva ekranindaki giris karti. */
  function today(s) {
    const img = $('#today-cup');
    if (img) img.src = Cups.sprite(s.bugunKupa, 96, { locked: s.bugunOynadi, glow: !s.bugunOynadi });
    $('#today-name').textContent = s.bugunKupa.name;
    $('#today-day').textContent = 'Ayin ' + s.bugunKupa.day + '. gunu  ·  ' +
      s.bugunKupa.day + ' ' + AYLAR[new Date().getMonth()];

    const st = $('#today-state');
    const own = Profile.cupCount(s.bugunKupa.id);
    if (s.bugunOynadi) {
      st.className = 'today-state off';
      st.textContent = 'Bugunluk hakkin bitti — yeni turnuva ' +
        sureMetni(Profile.msToTomorrow()) + ' sonra';
    } else {
      st.className = 'today-state on';
      st.textContent = own > 0
        ? 'Bu kupadan ' + own + ' tane var — kazanirsan x' + (own + 1) + ' olur'
        : 'Koleksiyonunda yok — kazanmak icin tek sansin bugun';
    }
    const join = $('#tourney-join');
    if (join) {
      join.disabled = s.bugunOynadi;
      join.textContent = s.bugunOynadi ? 'YARIN TEKRAR GEL' : 'TURNUVAYA KATIL';
    }
  }

  /* Eleme tablosu.
   *
   * Telefonda uc sutunlu klasik agac okunmuyor (sekiz ad yan yana sigmiyor),
   * bu yuzden turlar ALT ALTA dizilir. Her mac iki satirdir; kazanan
   * isaretlenir, oyuncunun kendi satiri vurgulanir. */
  function bracket(v, target, opts) {
    const box = target || $('#bracket');
    if (!box) return;
    const o = opts || {};
    box.hidden = false;
    box.textContent = '';

    const head = el('div', 'bracket-head');
    head.appendChild(el('b', null, v.cupName));
    head.appendChild(el('span', null, 'ayin ' + v.cupDay + '. gunu'));
    box.appendChild(head);

    v.rounds.forEach((ms, si) => {
      const st = v.stages[si];
      const sec = el('div', 'bracket-stage' + (si === v.stage && !v.done ? ' now' : ''));
      const t = el('div', 'bracket-stage-head');
      t.appendChild(el('span', 'bs-name', st.name));
      t.appendChild(el('span', 'bs-wins', 'ilk ' + st.wins + ' galibiyet'));
      sec.appendChild(t);

      ms.forEach((m, mi) => {
        const pair = el('div', 'bracket-match' + (m.live ? ' live' : '') + (m.done ? ' done' : ''));
        for (const side of ['a', 'b']) {
          const idx = m[side];
          const e = idx >= 0 ? v.entrants[idx] : null;
          const row = el('div', 'bracket-slot');
          if (e && e.you) row.classList.add('me');
          if (m.done && m.winner === idx) row.classList.add('win');
          else if (m.done) row.classList.add('lose');

          row.appendChild(el('span', 'bs-who', e ? e.name : '—'));
          if (e && !e.bot && !e.you) row.appendChild(el('span', 'bs-tag', 'oyuncu'));
          const sc = el('span', 'bs-score',
            m.done ? String(m.score[side === 'a' ? 0 : 1]) : (m.live ? '•' : ''));
          row.appendChild(sc);
          pair.appendChild(row);
        }
        // Oyuncu turunu gectiyse siradaki rakibini belirleyecek mac hala
        // oynaniyor olabilir. O maci CANLI izleyebilsin: beklemek zorunda
        // kalmak yerine izlemek, bekleme suresini oyunun parcasi yapar.
        // Kendi macin icin izleme dugmesi gosterilmez: zaten oynuyorsun.
        const benimMacim = m.a === v.you || m.b === v.you;
        if (m.live && o.onWatch && !benimMacim) {
          const w = el('button', 'bs-watch', 'CANLI IZLE');
          w.type = 'button';
          w.addEventListener('click', () => o.onWatch(si, mi));
          pair.appendChild(w);
        }
        sec.appendChild(pair);
      });
      box.appendChild(sec);
    });

    if (v.done && v.champion >= 0) {
      const c = el('div', 'bracket-champ');
      const img = new Image();
      img.className = 'champ-cup';
      img.src = Cups.sprite(Cups.byId[v.cup] || Cups.forDay(v.cupDay), 54, { glow: true });
      img.alt = v.cupName;
      c.appendChild(img);
      const txt = el('span', 'champ-text');
      txt.appendChild(el('b', null, v.entrants[v.champion].name));
      txt.appendChild(el('em', null, v.cupName + ' sampiyonu'));
      c.appendChild(txt);
      box.appendChild(c);
    }
  }

  /* Tur arasi durum satiri: "turunu gectin, rakibini bekliyorsun" gibi.
   * tone: 'on' (iyi) | 'off' (notr/bekleme) */
  function tourneyStatus(text, tone) {
    const el2 = $('#tourney-status');
    if (!el2) return;
    if (!text) { el2.hidden = true; el2.textContent = ''; return; }
    el2.className = 'tour-status ' + (tone || 'off');
    el2.textContent = text;
    el2.hidden = false;
  }

  function hideBracket() {
    const b = $('#bracket');
    if (b) { b.hidden = true; b.textContent = ''; }
  }

  function tourneyMode(mode) {
    // mode: 'menu' | 'waiting' | 'bracket'
    $('#tourney-menu').hidden = mode !== 'menu';
    $('#tourney-waiting').hidden = mode !== 'waiting';
    $('#tourney-today').hidden = mode === 'bracket';
    if (mode !== 'bracket') { hideBracket(); tourneyStatus(''); }
  }

  /* ------------------------------------------------------------- tepkiler */

  /* Kit bir kez kurulur: alti emoji ustte, alti yazili tepki altta. */
  function buildReactKit(onPick) {
    const em = $('#react-emojis'), tx = $('#react-texts');
    if (!em || !tx || em.childElementCount) return;
    const add = (box, r) => {
      const b = el('button', 'react-btn-item ' + r.tone);
      b.type = 'button';
      b.title = r.label;
      b.setAttribute('aria-label', r.label);
      if (r.kind === 'emoji') {
        b.classList.add('emoji');
        b.textContent = r.glyph;
      } else {
        b.appendChild(el('span', 'ri-glyph', r.glyph));
        b.appendChild(el('span', 'ri-text', r.text));
      }
      b.addEventListener('click', () => onPick(r.id));
      box.appendChild(b);
    };
    React.emojis().forEach(r => add(em, r));
    React.texts().forEach(r => add(tx, r));
  }

  /* Tepki balonu: gonderen oyuncunun ADININ ALTINDA belirir, kendiliginden
   * soner. Ust uste gelen tepkiler oncekini degistirir. */
  const reactTimers = {};
  function showReact(seat, id) {
    const node = $('#react-' + seat);
    const r = React.byId(id);
    if (!node || !r) return;
    node.className = 'react ' + r.tone;
    node.textContent = React.render(id);
    node.hidden = true;
    void node.offsetWidth;            // animasyonu her seferinde bastan oynat
    node.hidden = false;
    clearTimeout(reactTimers[seat]);
    reactTimers[seat] = setTimeout(() => { node.hidden = true; }, React.SHOW_MS);
  }

  function clearReacts() {
    for (const seat of [1, 2]) {
      const n = $('#react-' + seat);
      if (n) n.hidden = true;
      clearTimeout(reactTimers[seat]);
    }
  }

  function reactKitOpen(open, left) {
    const k = $('#react-kit');
    if (!k) return;
    k.hidden = !open;
    const note = $('#react-note');
    if (note) {
      note.textContent = left > 0
        ? left + ' tepki hakkin kaldi (oyun basina ' + React.MAX_PER_GAME + ')'
        : 'Bu oyunda tepki hakkin doldu.';
    }
  }

  /* ------------------------------------------------------------- odul */

  /* Kazanilan kupa kartini cizer. */
  function cupWin(cup, count) {
    const cv = $('#cupwin-canvas');
    if (cv) {
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const size = 200;
      cv.width = size * dpr; cv.height = size * dpr;
      cv.style.width = size + 'px'; cv.style.height = size + 'px';
      const ctx = cv.getContext('2d');
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, size, size);
      Cups.draw(ctx, cup, 0, 0, size, size, { glow: true, count: count });
    }
    $('#cupwin-name').textContent = cup.name;
    $('#cupwin-sub').textContent = count > 1
      ? 'Bu kupadan artik ' + count + ' tane var. Koleksiyonda "x' + count + '" olarak gorunur.'
      : 'Ayin ' + cup.day + '. gununun kupasi koleksiyonuna eklendi.';
    $('#cupwin').hidden = false;
  }

  function levelUp(info) {
    const img = $('#levelup-medal');
    if (img) img.src = Cups.medalSprite(info.tier.id, 96);
    $('#levelup-kicker').textContent = info.tierUp ? 'DERECE ATLADIN' : 'SEVIYE ATLADIN';
    $('#levelup-title').textContent = info.tierUp
      ? info.tier.name
      : 'SEVIYE ' + info.level;
    $('#levelup-sub').textContent = info.tierUp
      ? 'Artik ' + info.tier.name + ' derecesindesin — seviye ' + info.level + '.'
      : 'Siradaki derece ' + Profile.toNextTier(info.level) + ' seviye sonra.';
    $('#levelup').hidden = false;
  }

  root.Screens = {
    menuChip, menuTourney,
    career, collection,
    today, bracket, hideBracket, tourneyMode, tourneyStatus, sureMetni,
    buildReactKit, showReact, clearReacts, reactKitOpen,
    cupWin, levelUp
  };
})(typeof self !== 'undefined' ? self : this);
