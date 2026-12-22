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

  /* Metinler sozlukten gelir (bkz. js/i18n.js). I18N yuklenmemisse anahtarin
   * kendisi doner - ekran bos kalmaz, eksiklik gorunur olur. */
  const T = (a, d) => (root.I18N ? root.I18N.T(a, d) : a);
  const dil = () => (root.I18N ? root.I18N.dil : 'en');

  /* Sayi ve ay adi, secili dilin kurallarina gore bicimlenir: Turkcede
   * binlik ayraci nokta, Ingilizcede virguldur; ay adlari da dile gore
   * degisir. Elde liste tutmak yerine tarayicinin kendi tablosu kullanilir. */
  const sayi = (n) => Number(n).toLocaleString(dil());
  const ayAdi = (ay) => new Intl.DateTimeFormat(dil(), { month: 'long' })
    .format(new Date(2000, ay, 1));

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
    if (lv) lv.textContent = T('ortak.seviye') + ' ' + s.level;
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
      ? T('menu.oynadin')
      : T('menu.bekliyor', { ad: s.bugunKupa.name });
  }

  /* -------------------------------------------------------------- kariyer */

  function career(s) {
    const medal = $('#rank-medal');
    if (medal) medal.src = Cups.medalSprite(s.tier.id, 108);

    const tier = $('#rank-tier');
    if (tier) { tier.textContent = s.tier.name; tier.style.color = s.tier.color; }
    $('#rank-level').textContent = T('ortak.seviye') + ' ' + s.level;
    const fill = $('#xp-fill');
    fill.style.width = Math.round(s.pct * 100) + '%';
    // backgroundColor: hacim veren gradyan CSS'te duruyor, renk altinda kalir.
    // color: parlamalar currentColor kullaniyor (bkz. .xp-bar i).
    fill.style.backgroundColor = s.tier.color;
    fill.style.color = s.tier.color;

    const next = $('#rank-next');
    next.textContent = s.nextTier
      ? T('kariyer.sonraki', { puan: sayi(s.need - s.into), seviye: s.level + 1,
                               n: s.toNextTier, derece: s.nextTier.name })
      : T('kariyer.enUst', { puan: sayi(s.need - s.into), seviye: s.level + 1 });

    const grid = $('#stat-grid');
    grid.textContent = '';
    const cells = [
      [T('kariyer.mac'), s.stats.mac],
      [T('kariyer.galip'), s.stats.galip],
      // Yuzde isaretinin yeri dile gore degisir: "%64" (tr) / "64%" (en)
      [T('kariyer.oran'), dil() === 'tr' ? '%' + s.rate : s.rate + '%'],
      [T('kariyer.turnuva'), s.stats.turnuva],
      [T('kariyer.sampiyon'), s.stats.turnuvaGalip],
      [T('kariyer.seri'), s.stats.enIyiSeri]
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
      row.appendChild(el('span', 'coll-empty', T('kol.bos')));
    }
  }

  /* ----------------------------------------------------------- koleksiyon */

  /* Ayin 30 gunu, 30 kupa. Kazanilmayanlar kursuni siluet olarak durur:
   * oyuncu neyi kacirdigini gormeli, yoksa geri gelmek icin sebebi olmaz. */
  function collection(col, onPick) {
    const sum = $('#cups-sum');
    if (sum) {
      const dup = col.toplam - col.farkli;
      sum.textContent = T('kol.ozet', { farkli: col.farkli, toplam: col.total }) +
        (dup > 0 ? '  ·  ' + T('kol.fazladan', { n: dup }) : '');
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
        b.appendChild(el('span', 'cup-dup', T('kol.adet', { n: it.count, ad: it.cup.name })));
      }
      if (onPick) b.addEventListener('click', () => onPick(it));
      grid.appendChild(b);
    }

    const cr = $('#cup-credit');
    if (cr) cr.textContent = Cups.CREDIT;
  }

  /* ------------------------------------------------------------- turnuva */

  function sureMetni(ms) {
    const sn = Math.max(0, Math.floor(ms / 1000));
    const s = Math.floor(sn / 3600), d = Math.floor((sn % 3600) / 60);
    if (s >= 1) return T('sure.saatDk', { s: s, d: d });
    return T('sure.dk', { d: d });
  }

  /* Turnuva ekranindaki giris karti. */
  function today(s) {
    const img = $('#today-cup');
    if (img) img.src = Cups.sprite(s.bugunKupa, 96, { locked: s.bugunOynadi, glow: !s.bugunOynadi });
    $('#today-name').textContent = s.bugunKupa.name;
    $('#today-day').textContent = T('tour.gunu', { n: s.bugunKupa.day }) + '  ·  ' +
      s.bugunKupa.day + ' ' + ayAdi(new Date().getMonth());

    const st = $('#today-state');
    const own = Profile.cupCount(s.bugunKupa.id);
    if (s.bugunOynadi) {
      st.className = 'today-state off';
      st.textContent = T('tour.hakBitti', { sure: sureMetni(Profile.msToTomorrow()) });
    } else {
      st.className = 'today-state on';
      st.textContent = own > 0
        ? T('tour.varKoleksiyon', { n: own, sonra: own + 1 })
        : T('tour.yokKoleksiyon');
    }
    const join = $('#tourney-join');
    if (join) {
      join.disabled = s.bugunOynadi;
      join.textContent = T(s.bugunOynadi ? 'tour.yarin' : 'tour.katil');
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
      rb.appendChild(el('b', null, T('tour.rozetKazandi')));
      d.appendChild(rb);
    }

    d.appendChild(el('span', 'bname', e.name));
    if (!e.bot && !e.you) d.appendChild(el('span', 'btag', T('tour.insan')));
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
    head.appendChild(el('span', null, T('tour.gunu', { n: v.cupDay })));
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
      t.appendChild(el('span', 'bs-wins', T('tour.ilkGalibiyet', { n: st.wins })));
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
          bar.appendChild(el('span', null, T('tour.kazandi', { ad: v.entrants[m.winner].name })));
          bar.appendChild(el('span', 'bmatch-score', m.score[0] + ' - ' + m.score[1]));
        } else if (m.live) {
          bar.classList.add('onair');
          bar.appendChild(el('span', null, T('tour.canli')));
          bar.appendChild(el('span', 'bmatch-score', m.score[0] + ' - ' + m.score[1]));
        } else {
          bar.appendChild(el('span', null, T(ea && eb ? 'tour.baslamadi' : 'tour.rakipBekleniyor')));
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
          /* Bu dugme tabloda OYNANACAK tek seydir: kendi macini bitirmis
           * oyuncunun elindeki yegane eylem. Kartin icinde silik bir serit
           * olarak durdugunda goze carpmiyordu; artik kendi zemini,
           * nabiz atan canli noktasi ve gercek bir oynat ucgeni var. */
          const w = el('button', 'bs-watch');
          w.type = 'button';
          w.appendChild(el('span', 'bs-watch-dot'));
          w.appendChild(el('span', 'bs-watch-play'));
          w.appendChild(el('span', 'bs-watch-text', T('tour.izle')));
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
      txt.appendChild(el('em', null, T('tour.sampiyonu', { ad: v.cupName })));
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
    pts.appendChild(document.createTextNode('+' + sayi(Profile.championXp())));
    pts.appendChild(el('i', null, '◆'));
    col.appendChild(pts);
    col.appendChild(el('em', null, T('odul.seviyeleri', { ad: cup.name })));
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

  /* Kit her acilista BASTAN kurulur: alti emoji ustte, alti yazili tepki
   * altta. Bir kez kurulup saklansaydi oyuncu dili degistirdiginde kit eski
   * dilde kalirdi - tepki yazilari sozlukten gelir. */
  function buildReactKit(onPick) {
    const em = $('#react-emojis'), tx = $('#react-texts');
    if (!em || !tx) return;
    em.textContent = '';
    tx.textContent = '';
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
        ? T('tepki.kalan', { n: left, max: React.MAX_PER_GAME })
        : T('tepki.doldu');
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
      ? T('odul.kupaTekrar', { n: count })
      : T('odul.kupaAlindi', { gun: cup.day });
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
    $('#levelup-kicker').textContent = T(info.tierUp ? 'odul.dereceAtladin' : 'odul.seviyeAtladin');
    $('#levelup-title').textContent = info.tierUp
      ? info.tier.name
      : T('ortak.seviye') + ' ' + info.level;
    $('#levelup-sub').textContent = info.tierUp
      ? T('odul.dereceOldun', { derece: info.tier.name, seviye: info.level })
      : T('odul.sonrakiDerece', { n: Profile.toNextTier(info.level) });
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
      if (durum) durum.textContent = T('hesap.yukleniyor');
      if (rozet) { rozet.textContent = '…'; rozet.className = 'acc-badge'; }
      if (aciklama) aciklama.textContent = T('hesap.yukleniyorNot');
      if (konukKutu) konukKutu.hidden = true;
      if (korumaliKutu) korumaliKutu.hidden = true;
      if (girisKutu) girisKutu.hidden = true;
      return;
    }

    if (info.korumali) {
      if (durum) durum.textContent = info.user ? info.user.toUpperCase() : T('hesap.korumaliHesap');
      if (rozet) { rozet.textContent = T('hesap.korumali'); rozet.className = 'acc-badge ok'; }
      if (aciklama) aciklama.textContent = T('hesap.korumaliNot');
    } else {
      if (durum) durum.textContent = T('hesap.konuk');
      if (rozet) { rozet.textContent = T('hesap.korumasiz'); rozet.className = 'acc-badge warn'; }
      if (aciklama) aciklama.textContent = T('hesap.konukNot');
    }
    if (konukKutu) konukKutu.hidden = info.korumali;
    if (korumaliKutu) korumaliKutu.hidden = !info.korumali;
    if (girisKutu) girisKutu.hidden = info.korumali;

    const ozet = $('#acc-sum');
    if (ozet && s) {
      ozet.textContent = '';
      const satir = [
        [T('ortak.seviye'), s.level],
        [T('hesap.derece'), s.tier.name],
        [T('hesap.kupa'), s.cups.farkli + ' / ' + s.cups.total],
        [T('hesap.siralamaYok'), info.rank ? '#' + info.rank : '—']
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
      liste.appendChild(el('p', 'hint', T('sira.bos')));
      return;
    }

    const benimId = root.Account && root.Account.durum ? root.Account.durum.id : null;
    for (const r of m.list) {
      const satir = el('div', 'board-row' + (r.id === benimId ? ' me' : ''));
      satir.appendChild(el('span', 'board-rank' + (r.sira <= 3 ? ' top' : ''), String(r.sira)));

      const orta = el('div', 'board-who');
      orta.appendChild(el('b', null, r.name));
      const alt = el('span', 'board-sub');
      // Derece adi SEVIYEDEN hesaplanir; sunucudan ad beklenirse o ad
      // sunucunun dilinde (yedek) gelir ve listede tek dil kalirdi.
      const derece = root.Career ? root.Career.tierOf(r.level) : null;
      alt.textContent = (derece ? derece.name + ' — ' : '') +
                        T('ortak.seviye') + ' ' + r.level;
      orta.appendChild(alt);
      satir.appendChild(orta);

      const sag = el('div', 'board-stat');
      sag.appendChild(el('b', null, T('sira.kupaSayi', { n: r.cups })));
      sag.appendChild(el('span', null, r.turnuva ? T('sira.turnuvaSayi', { n: r.turnuva }) : '—'));
      satir.appendChild(sag);

      liste.appendChild(satir);
    }

    const benim = $('#board-me');
    if (benim) {
      benim.textContent = m.me
        ? T('sira.benim', { n: m.me })
        : T('sira.yok');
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
