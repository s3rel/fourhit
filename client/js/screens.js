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
    if (fill) {
      fill.style.width = Math.round(s.pct * 100) + '%';
      fill.style.backgroundColor = s.tier.color;
      fill.style.color = s.tier.color;
    }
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
    const fill = $('#xp-fill');
    fill.style.width = Math.round(s.pct * 100) + '%';
    // backgroundColor: hacim veren gradyan CSS'te duruyor, renk altinda kalir.
    // color: parlamalar currentColor kullaniyor (bkz. .xp-bar i).
    fill.style.backgroundColor = s.tier.color;
    fill.style.color = s.tier.color;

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
      row.appendChild(el('span', 'coll-empty', 'Henüz kupan yok — günün turnuvasını kazan'));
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
        '  ·  her gün ayrı bir kupa, her ay yeniden';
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
    $('#today-day').textContent = 'Ayın ' + s.bugunKupa.day + '. günü  ·  ' +
      s.bugunKupa.day + ' ' + AYLAR[new Date().getMonth()];

    const st = $('#today-state');
    const own = Profile.cupCount(s.bugunKupa.id);
    if (s.bugunOynadi) {
      st.className = 'today-state off';
      st.textContent = 'Bugünlük hakkın bitti — yeni turnuva ' +
        sureMetni(Profile.msToTomorrow()) + ' sonra';
    } else {
      st.className = 'today-state on';
      st.textContent = own > 0
        ? 'Bu kupadan ' + own + ' tane var — kazanırsan x' + (own + 1) + ' olur'
        : 'Koleksiyonunda yok — kazanmak için tek şansın bugün';
    }
    const join = $('#tourney-join');
    if (join) {
      join.disabled = s.bugunOynadi;
      join.textContent = s.bugunOynadi ? 'YARIN TEKRAR GEL' : 'TURNUVAYA KATIL';
    }
  }

  /* Eleme tablosu.
   *
   * Her mac bir KART: iki oyuncu yan yana, aralarinda VS, kazananin ustunde
   * adi ve kupa ikonlu "WON" rozeti. Rakibin seviyesi karesinin sag ust kosesinde
   * duran altin rozette yazar - kiminle oynadigin tek bakista belli olsun.
   *
   * Telefonda uc sutunlu klasik agac okunmuyor (sekiz ad yan yana sigmiyor),
   * bu yuzden turlar ALT ALTA dizilir; kartlar yine de agac hissini verir.
   *
   * Finalin ustunde ODUL paneli durur: gunun kupasi ve sampiyonluk puani.
   * Oyuncu neyin icin oynadigini tablodan gormeli.
   */

  /* Avatar rengi addan turetilir: ayni oyuncu her tabloda ayni renkte cikar. */
  function avatarColor(name, isYou) {
    const pal = (root.CONFIG && root.CONFIG.PIECE_COLORS) || [];
    if (!pal.length) return { main: '#7aa2ff', dark: '#24365f', light: '#cfe0ff' };
    let h = 0;
    for (let i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) >>> 0;
    return pal[(isYou ? 0 : h) % pal.length];
  }

  function initial(name) {
    const t = (name || '?').trim();
    return (t[0] || '?').toLocaleUpperCase('tr');
  }

  /* Tek oyuncu karesi. */
  function slot(e, opts) {
    const o = opts || {};
    const d = el('div', 'bslot' +
      (o.win ? ' win' : '') + (o.lose ? ' lose' : '') + (e && e.you ? ' me' : ''));
    if (!e) {
      d.classList.add('empty');
      d.appendChild(el('span', 'bav empty', '?'));
      d.appendChild(el('span', 'bname', '—'));
      return d;
    }

    // seviye rozeti: sag ust kose
    const lv = el('span', 'blvl');
    lv.appendChild(el('i', null, '★'));
    lv.appendChild(document.createTextNode(String(e.level || 1)));
    d.appendChild(lv);

    const col = avatarColor(e.name, e.you);
    const av = el('span', 'bav', initial(e.name));
    av.style.setProperty('--av', col.main);
    av.style.setProperty('--av-dark', col.dark);
    av.style.setProperty('--av-light', col.light);
    d.appendChild(av);

    // Kazanan rozeti: ustte kupa ikonu, altinda WON kurdelesi.
    if (o.win) {
      const rb = el('span', 'bribbon');
      rb.appendChild(el('i', 'bribbon-ico', '🏆'));
      rb.appendChild(el('b', null, 'WON'));
      d.appendChild(rb);
    }

    d.appendChild(el('span', 'bname', e.name));
    if (!e.bot && !e.you) d.appendChild(el('span', 'btag', 'oyuncu'));
    return d;
  }

  /* Asamanin madeni. SONDAN sayilir: son tur her zaman ALTIN, ondan onceki
   * GUMUS, geri kalani BAKIR. Tur sayisi degisirse de kural bozulmaz -
   * final daima en degerli cerceveyi tasir. */
  const MADEN = ['bakir', 'gumus', 'altin'];
  function madenOf(si, toplam) {
    return MADEN[Math.max(0, MADEN.length - (toplam - si))];
  }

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
      const maden = madenOf(si, v.rounds.length);
      const sec = el('div', 'bracket-stage maden-' + maden +
        (si === v.stage && !v.done ? ' now' : '') +
        (si < v.stage || v.done ? ' gecildi' : ''));

      /* Asama basligi: ad BUYUK ve madeninin renginde. "YARI FINAL",
       * "FINAL" gibi ibarelerin tabloda kaybolmamasi gerekiyor - oyuncunun
       * nerede oldugunu soyleyen tek satir bu. */
      const t = el('div', 'bracket-stage-head');
      t.appendChild(el('span', 'bs-step', String(si + 1)));
      const ad = el('span', 'bs-name', st.name);
      t.appendChild(ad);
      t.appendChild(el('span', 'bs-wins', 'ilk ' + st.wins + ' galibiyet'));
      sec.appendChild(t);

      // FINALIN USTU: ne icin oynaniyor
      if (si === v.rounds.length - 1) sec.appendChild(prize(v));

      const kart = (m, mi) => {
        const ea = m.a >= 0 ? v.entrants[m.a] : null;
        const eb = m.b >= 0 ? v.entrants[m.b] : null;
        const card = el('div', 'bmatch maden-' + maden +
          (m.live ? ' live' : '') + (m.done ? ' done' : ''));

        // ust serit: kazanan / canli / bekliyor
        const bar = el('div', 'bmatch-head');
        if (m.done && m.winner >= 0) {
          bar.classList.add('won');
          bar.appendChild(el('span', null, v.entrants[m.winner].name + ' KAZANDI'));
          bar.appendChild(el('span', 'bmatch-score', m.score[0] + ' - ' + m.score[1]));
        } else if (m.live) {
          bar.classList.add('onair');
          bar.appendChild(el('span', null, 'CANLI'));
          bar.appendChild(el('span', 'bmatch-score', m.score[0] + ' - ' + m.score[1]));
        } else {
          bar.appendChild(el('span', null, ea && eb ? 'BASLAMADI' : 'RAKIP BEKLENIYOR'));
        }
        card.appendChild(bar);

        const body = el('div', 'bmatch-body');
        body.appendChild(slot(ea, { win: m.done && m.winner === m.a, lose: m.done && m.winner !== m.a }));
        body.appendChild(el('span', 'bvs', 'VS'));
        body.appendChild(slot(eb, { win: m.done && m.winner === m.b, lose: m.done && m.winner !== m.b }));
        card.appendChild(body);

        // Kendi macin icin izleme dugmesi gosterilmez: zaten oynuyorsun.
        const benimMacim = m.a === v.you || m.b === v.you;
        if (m.live && o.onWatch && !benimMacim) {
          const w = el('button', 'bs-watch');
          w.type = 'button';
          w.appendChild(el('i', 'bs-watch-ico', '▶'));
          w.appendChild(document.createTextNode('CANLI IZLE'));
          w.addEventListener('click', () => o.onWatch(si, mi));
          card.appendChild(w);
        }
        return card;
      };

      /* Kartlari IKISERLI baglar: bir ciftin kazanani bir sonraki turda ayni
       * sirada yer alir. Cift, sagindaki "}" bagiyla isaretlenir - dikey
       * tabloda eleme agacinin okunur karsiligi budur.
       *
       * Son turda (final) tek mac vardir, baglanacak bir cift yoktur. */
      const ciftli = si < v.rounds.length - 1;
      if (!ciftli) {
        ms.forEach((m, mi) => sec.appendChild(kart(m, mi)));
      } else {
        for (let k = 0; k < ms.length; k += 2) {
          const bitti = ms[k].done && (!ms[k + 1] || ms[k + 1].done);
          const pair = el('div', 'bpair' + (bitti ? ' resolved' : ''));
          const cards = el('div', 'bpair-cards');
          cards.appendChild(kart(ms[k], k));
          if (ms[k + 1]) cards.appendChild(kart(ms[k + 1], k + 1));
          pair.appendChild(cards);
          const link = el('div', 'bpair-link');
          link.appendChild(el('span', 'bpair-dot'));
          pair.appendChild(link);
          sec.appendChild(pair);
        }
      }

      box.appendChild(sec);

      // turlar arasi inen ok: bir sonraki asamaya gecis
      if (si < v.rounds.length - 1) {
        const j = el('div', 'bstage-join' + (si < v.stage || v.done ? ' passed' : ''));
        j.appendChild(el('span', 'bstage-arrow', '▼'));
        box.appendChild(j);
      }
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

  /* Finalin odulu: gunun kupasi + sampiyonluk puani.
   * Puan sabit degil, oyuncunun seviyesine gore hesaplanir ve her zaman
   * TAM IKI SEVIYE atlatir (bkz. profile.js/championXp). */
  function prize(v) {
    const box = el('div', 'bprize');
    const cup = Cups.byId[v.cup] || Cups.forDay(v.cupDay);

    const img = new Image();
    img.className = 'bprize-cup';
    img.alt = cup.name;
    img.src = Cups.sprite(cup, 64, { glow: true });
    box.appendChild(img);

    const col = el('span', 'bprize-text');
    const pts = el('b', 'bprize-pts');
    pts.appendChild(document.createTextNode('+' + Profile.championXp().toLocaleString('tr-TR')));
    pts.appendChild(el('i', null, '◆'));
    col.appendChild(pts);
    col.appendChild(el('em', null, cup.name + '  ·  2 seviye'));
    box.appendChild(col);

    return box;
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
  /* onPaylas verilirse ve cihaz paylasimi destekliyorsa PAYLAS dugmesi
   * gorunur. Desteklemeyen tarayicida dugme hic cikmaz - calismayan bir
   * dugme gostermek, dugmeyi hic gostermemekten kotudur. */
  function cupWin(cup, count, onPaylas) {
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
      ? 'Bu kupadan artık ' + count + ' tane var. Koleksiyonda "x' + count + '" olarak görünür.'
      : 'Ayın ' + cup.day + '. gününün kupası koleksiyonuna eklendi.';
    const pay = $('#cupwin-share');
    if (pay) {
      const olur = !!onPaylas && root.Native && root.Native.paylasilabilir();
      pay.hidden = !olur;
      pay.onclick = olur ? onPaylas : null;
    }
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

  /* --------------------------------------------------------------- hesap
   *
   * Ekran tek bir soruyu cevaplar: "ilerlemem guvende mi?"
   * Konuk hesapta uyari gorunur, korumali hesapta kullanici adi gorunur.
   */

  function account(info, s) {
    const durum = $('#acc-state');
    const rozet = $('#acc-badge');
    const aciklama = $('#acc-note');
    const konukKutu = $('#acc-guest');
    const korumaliKutu = $('#acc-safe');
    const girisKutu = $('#acc-login');

    if (!info.hazir) {
      if (durum) durum.textContent = 'SUNUCUYA BAGLANILIYOR';
      if (rozet) { rozet.textContent = '…'; rozet.className = 'acc-badge'; }
      if (aciklama) aciklama.textContent = 'Hesabin yuklenince burada gorunecek.';
      if (konukKutu) konukKutu.hidden = true;
      if (korumaliKutu) korumaliKutu.hidden = true;
      if (girisKutu) girisKutu.hidden = true;
      return;
    }

    if (info.korumali) {
      if (durum) durum.textContent = info.user ? info.user.toUpperCase() : 'KORUMALI HESAP';
      if (rozet) { rozet.textContent = 'KORUMALI'; rozet.className = 'acc-badge ok'; }
      if (aciklama) {
        aciklama.textContent = 'Ilerlemen bu kullanici adina bagli. Baska bir cihazda ' +
          'kullanici adin ve sifrenle girersen kariyerin ve koleksiyonun seninle gelir.';
      }
    } else {
      if (durum) durum.textContent = 'KONUK HESAP';
      if (rozet) { rozet.textContent = 'KORUMASIZ'; rozet.className = 'acc-badge warn'; }
      if (aciklama) {
        aciklama.textContent = 'Ilerlemen sunucuda duruyor ama yalnizca bu cihaza bagli. ' +
          'Bir kullanici adi ve sifre belirlersen telefonunu degistirsen de kaybolmaz.';
      }
    }
    if (konukKutu) konukKutu.hidden = info.korumali;
    if (korumaliKutu) korumaliKutu.hidden = !info.korumali;
    if (girisKutu) girisKutu.hidden = info.korumali;

    const ozet = $('#acc-sum');
    if (ozet && s) {
      ozet.textContent = '';
      const satir = [
        ['SEVIYE', s.level],
        ['DERECE', s.tier.name],
        ['KUPA', s.cups.farkli + ' / ' + s.cups.total],
        ['SIRALAMA', info.rank ? '#' + info.rank : '—']
      ];
      for (const [ad, deger] of satir) {
        const k = el('div', 'acc-cell');
        k.appendChild(el('b', null, String(deger)));
        k.appendChild(el('span', null, ad));
        ozet.appendChild(k);
      }
    }
    accountBusy(false);
  }

  /* Istek sunucuya gidip donene kadar dugmeleri kilitler: oyuncu ard arda
   * basip ayni istegi iki kez gondermesin. */
  function accountBusy(on) {
    for (const sel of ['#acc-claim-btn', '#acc-login-btn', '#acc-pass-btn', '#acc-logout-btn']) {
      const b = $(sel);
      if (b) b.disabled = !!on;
    }
  }

  /* ------------------------------------------------------------ siralama */

  function board(m) {
    const liste = $('#board-list');
    if (!liste) return;
    liste.textContent = '';

    if (!m || !m.list || !m.list.length) {
      liste.appendChild(el('p', 'hint', 'Henuz kimse puan toplamamis. Ilk sen ol.'));
      return;
    }

    const benimId = root.Account && root.Account.durum ? root.Account.durum.id : null;
    for (const r of m.list) {
      const satir = el('div', 'board-row' + (r.id === benimId ? ' me' : ''));
      satir.appendChild(el('span', 'board-rank' + (r.sira <= 3 ? ' top' : ''), String(r.sira)));

      const orta = el('div', 'board-who');
      orta.appendChild(el('b', null, r.name));
      const alt = el('span', 'board-sub');
      alt.textContent = r.tier + ' — SEVIYE ' + r.level;
      orta.appendChild(alt);
      satir.appendChild(orta);

      const sag = el('div', 'board-stat');
      sag.appendChild(el('b', null, r.cups + ' kupa'));
      sag.appendChild(el('span', null, r.turnuva ? r.turnuva + ' turnuva' : '—'));
      satir.appendChild(sag);

      liste.appendChild(satir);
    }

    const benim = $('#board-me');
    if (benim) {
      benim.textContent = m.me
        ? 'Siralaman: #' + m.me
        : 'Henuz siralamada degilsin — bir mac kazanmak yeter.';
    }
  }

  root.Screens = {
    menuChip, menuTourney,
    career, collection,
    account, accountBusy, board,
    today, bracket, hideBracket, tourneyMode, tourneyStatus, sureMetni,
    buildReactKit, showReact, clearReacts, reactKitOpen,
    cupWin, levelUp
  };
})(typeof self !== 'undefined' ? self : this);
