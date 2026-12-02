/* FourHit - uygulama akisi
 *
 * Uc mod ayni tur/tabla kurgusunu paylasir:
 *   cpu    : tek kisi, rakip yerel CPU (Web Worker'da arama yapar)
 *   local  : ayni cihazda iki kisi
 *   online : sunucu hakem, istemci yalnizca gosterir ve hamle onerir
 */
(function (root) {
  'use strict';

  const C = root.CONFIG, UI = root.UI, Sfx = root.Sfx;
  const $ = UI.$;

  /* Yerli kopru. Tarayicida her cagri sessizce bos doner, bu yuzden
   * cagiran tarafta "uygulamada miyiz" diye sormaya gerek yok. */
  const N = root.Native || {
    yerli: false, platform: 'web',
    titret() {}, haptikAyarla() {}, paylas() { return false; }, paylasilabilir() { return false; },
    hatirlatmaAc() { return Promise.resolve({ ok: false }); },
    hatirlatmaKapat() { return Promise.resolve(false); },
    ekraniUyanikTut() {}, ekranKilidiVar() { return false; },
    hazirla() { return Promise.resolve(); },
    durumDinle() {}, geriTusu() {}
  };

  const S = C.load();                                   // kalici ayarlar
  const rounds = () => C.modeFor(S.connect).rounds;     // aktif tur duzeni
  const connLabel = (n) => C.modeFor(n).label;          // "4'LU" / "6'LI"

  const app = {
    mode: null,
    level: 'hard',
    game: null,
    spec: null,
    roundIndex: 0,
    score: [0, 0],
    draws: 0,
    youSeat: 1,
    starter: 1,
    names: ['SEN', 'CPU'],
    busy: false,
    over: false,
    turnEndsAt: 0,
    timerOn: false,
    thinkId: 0,
    worker: null,
    net: null,
    oppGone: false,
    watching: false,   // baskasinin macini canli izliyor muyuz
    tour: null,        // { bracket, active } - acik turnuva tablosu
    tourStage: null    // { stage, name, wins } - oynanan turnuva maci
  };

  const view = root.Render.create($('#board'));
  view.start();

  const bg = root.Background.create($('#bg'));
  bg.start();

  /* Arena: zemin, tabla malzemesi ve vurgu rengi birlikte degisir. */
  function applyArena(theme, gold) {
    app.arena = theme;
    document.body.classList.toggle('is-gold', !!gold);
    bg.setTheme(theme);
    view.setTheme(theme);
    document.documentElement.style.setProperty('--accent', theme.accent);
  }

  /* Renkler KOLTUK sirasiyla verilir: [1. oyuncu, 2. oyuncu]. */
  function applySeatColors(id1, id2) {
    const bySeat = [C.colorById(id1), C.colorById(id2)];
    app.colors = bySeat;
    view.setColors(bySeat);
    bg.setColors(bySeat);
    // demo her zaman OYUNCUNUN kendi rengini gosterir
    const mine = bySeat[app.youSeat === 2 ? 1 : 0];
    if (demoSet) demoSet.setColor(mine);
    if (demoHow) demoHow.setColor(mine);
    const rs = document.documentElement.style;
    rs.setProperty('--p1', bySeat[0].main);
    rs.setProperty('--p2', bySeat[1].main);
  }

  /* Yerel modlar: oyuncunun secimi 1. koltuk, karsiti 2. koltuk. */
  function applyColors(mineId) {
    const pair = C.colorPair(mineId);
    applySeatColors(pair[0].id, pair[1].id);
  }

  /* ---------------------------------------------------------------- yardimcilar */

  function seatName(seat) { return app.names[seat - 1] || ('OYUNCU ' + seat); }

  function isHumanTurn() {
    if (!app.game || app.game.winner || app.over) return false;
    if (app.mode === 'cpu') return app.game.turn === app.youSeat;
    if (app.mode === 'local') return true;
    if (app.mode === 'online') return app.game.turn === app.youSeat && !app.oppGone;
    return false;
  }

  /* Tek kisilik mod bir SERIDIR: "3'e gelen kazanir" yoktur, oyunlar pes pese
   * gider. Bu yuzden HUD'da yildiz degil sayac gosterilir.
   *
   * Diger modlarda esik SUNUCUDAN gelir: normal mac 3 galibiyet, turnuvada
   * ceyrek ve yari 2, final 3. Sabit 3 yazmak turnuvada yanlis sayida yildiz
   * gosteriyordu. */
  function winsNeeded() { return app.winsToWin || C.WINS_TO_WIN; }
  function scoreTarget() { return app.mode === 'cpu' ? 0 : winsNeeded(); }

  function refreshHud() {
    const g = app.game;
    UI.setScore(app.score, scoreTarget());
    UI.setNames(seatName(1), seatName(2));
    UI.setActive(g && !g.winner ? g.turn : 0);
    if (!g || g.winner || app.over) { UI.banner(''); return; }
    if (app.mode === 'cpu') {
      UI.banner(g.turn === app.youSeat ? 'SIRA SENDE' : 'CPU DUSUNUYOR…');
    } else if (app.mode === 'local') {
      UI.banner('SIRA: ' + seatName(g.turn));
    } else if (app.watching) {
      UI.banner('IZLIYORSUN — ' + seatName(g.turn) + ' oynuyor');
    } else {
      UI.banner(g.turn === app.youSeat ? 'SIRA SENDE' : 'RAKIP OYNUYOR…');
    }
  }

  /* ---------------------------------------------------------------- sayac */

  function startTimer(ms) {
    app.turnEndsAt = Date.now() + (ms || C.TURN_SECONDS * 1000);
    app.timerOn = true;
  }
  function stopTimer() { app.timerOn = false; UI.setTimer(null); }

  let lastShownSec = -1;
  (function tick() {
    if (app.timerOn && app.game && !app.game.winner && !app.over) {
      const left = (app.turnEndsAt - Date.now()) / 1000;
      const shown = Math.max(0, Math.ceil(left));
      if (shown !== lastShownSec) {
        lastShownSec = shown;
        UI.setTimer(shown);
        if (shown <= 3 && shown > 0) Sfx.play('tick');
      }
      if (left <= 0) {
        app.timerOn = false;
        onTimeout();
      }
    }
    requestAnimationFrame(tick);
  })();

  function onTimeout() {
    if (app.mode === 'online') return;          // sunucu halleder
    if (!app.game || app.game.winner || app.busy) return;
    const legal = root.Engine.legal(app.game);
    if (!legal.length) return;
    const mid = (app.game.cols - 1) / 2;
    const w = legal.map(c => 1 + (mid - Math.abs(c - mid)));
    let total = w.reduce((a, b) => a + b, 0), v = Math.random() * total, col = legal[0];
    for (let i = 0; i < legal.length; i++) { v -= w[i]; if (v <= 0) { col = legal[i]; break; } }
    UI.toast('Suren doldu — otomatik hamle oynandi', 2200, 'warn');
    doLocalMove(col);
  }

  /* ---------------------------------------------------------------- yerel akis */

  function startMatch(mode, level) {
    app.mode = mode;
    app.level = level || app.level;
    app.roundIndex = 0;
    app.score = [0, 0];
    app.draws = 0;
    app.over = false;
    app.youSeat = 1;
    app.lastWinner = 0;
    app.lastShapeId = null;
    app.recorded = false;
    app.lossStreak = 0;
    app.winsToWin = C.WINS_TO_WIN;
    const me = (S.name || 'SEN').toUpperCase();
    app.names = mode === 'cpu'
      ? [me, 'CPU ' + C.LEVELS[app.level].label]
      : [me, 'OYUNCU 2'];
    app.rawNames = mode === 'cpu'
      ? [S.name || 'Sen', 'CPU ' + C.LEVELS[app.level].label]
      : [S.name || 'Oyuncu 1', 'Oyuncu 2'];
    if (mode === 'local') applySeatColors(S.color, S.color2);
    else applyColors(S.color);
    $('#restart-btn').hidden = false;
    app.tourStage = null;
    app.watching = false;
    syncWatchButtons();
    root.Screens.clearReacts();
    bg.setMode('game');
    UI.show('game');
    UI.overlay(null);
    if (demoSet) demoSet.stop();
    startRound(false);
    maybeShowHowto(S.connect);
  }

  function startRound(keepStarter) {
    const r = C.boardFor(S.connect, app.roundIndex);
    // GOLD TUR yalnizca MAC yapisi olan modlarda anlamlidir. Tek kisilik mod
    // bir seridir: skor 2-2 olsa bile belirlenecek bir sey yoktur.
    app.gold = app.mode !== 'cpu' && C.isDecider(app.score);
    app.spec = root.Boards.pick(r.rows, r.cols, Math.random, app.lastShapeId, S.connect);
    app.lastShapeId = app.spec.id;
    app.game = root.Engine.create(app.spec, S.connect);
    if (!keepStarter) {
      app.starter = app.roundIndex === 0
        ? (Math.random() < 0.5 ? 1 : 2)
        : (app.lastWinner === 1 ? 2 : app.lastWinner === 2 ? 1 : (app.starter === 1 ? 2 : 1));
    }
    app.game.turn = app.starter;
    app.busy = false;
    app.over = false;

    const arena = app.gold ? C.GOLD : C.arenaFor(app.roundIndex);
    applyArena(arena, app.gold);
    view.setGame(app.game);
    view.setEnabled(true);
    UI.overlay(null);
    const label = app.gold ? 'GOLD TUR' : ('OYUN ' + (app.roundIndex + 1));
    UI.setRound(label + '  ' + r.cols + 'x' + r.rows + '  ' + connLabel(S.connect), app.spec.name);
    UI.arenaCard(
      app.gold ? 'KAZANANI BELIRLER' : label,
      arena.name,
      (app.gold ? 'Son oyun — ' : '') + app.spec.name + '  ' + r.cols + 'x' + r.rows);
    UI.status(app.lastDraw ? 'Onceki oyun berabere bitti' : '');
    refreshHud();
    beginTurn();
  }

  function beginTurn() {
    if (!app.game || app.game.winner || app.over) return;
    refreshHud();
    if (app.mode === 'cpu' && app.game.turn !== app.youSeat) {
      stopTimer();
      UI.setTimer(null);
      view.setEnabled(false);
      thinkCpu();
    } else {
      view.setEnabled(true);
      startTimer();
    }
  }

  function doLocalMove(col) {
    const g = app.game;
    if (!g || g.winner || app.busy) return;
    const row = root.Engine.landingRow(g, col);
    if (row < 0) return;
    const player = g.turn;
    const res = root.Engine.play(g, col);
    if (!res) return;

    app.busy = true;
    stopTimer();
    view.setEnabled(false);
    view.setHover(-1);
    Sfx.play('drop');
    view.drop(col, row, player, () => {
      Sfx.play('land');
      N.titret('tas');
      app.busy = false;
      afterMove();
    });
  }

  function afterMove() {
    const g = app.game;
    const st = root.Engine.status(g);
    if (st === 'playing') { beginTurn(); return; }
    if (st === 'win') return onRoundWin(g.winner, g.winLine);
    return onRoundDead();
  }

  /* Kilitlenen turun neden o oyuncuya gittigini insanca anlatir.
   * Esit uzunlukta ise karar ADET farkindan gelir; bunu gizlemek yaniltici olur. */
  function lockReason(m1, m2, c1, c2) {
    if (m1 !== m2) {
      return 'Kilitlendi — en uzun dizi: ' + seatName(1) + ' ' + m1 +
             ' / ' + seatName(2) + ' ' + m2;
    }
    return 'Kilitlendi — ikisinde de en uzun dizi ' + m1 + '; ' + m1 +
           '’lu sayisi: ' + seatName(1) + ' ' + c1 + ' / ' + seatName(2) + ' ' + c2;
  }

  function onRoundWin(winner, line, reason) {
    stopTimer();
    view.setEnabled(false);
    view.setWinLine(line);
    app.lastWinner = winner;
    app.score[winner - 1]++;
    refreshHud();
    UI.setScore(app.score, scoreTarget());
    UI.banner('');

    const youWon = (app.mode === 'local') ? false : winner === app.youSeat;
    Sfx.play(app.mode === 'local' ? 'win' : (youWon ? 'win' : 'lose'));
    N.titret(youWon || app.mode === 'local' ? 'kazan' : 'kaybet');

    // tek kisilikte mac bitmez, seri devam eder
    if (app.mode === 'cpu' && winner === app.youSeat) {
      awardLocal('oyun');
    }
    const matchOver = app.mode !== 'cpu' && app.score[winner - 1] >= C.WINS_TO_WIN;
    if (app.mode === 'cpu') {
      app.lossStreak = (winner === app.youSeat) ? 0 : (app.lossStreak || 0) + 1;
    }
    setTimeout(() => {
      if (matchOver) return showMatchEnd(winner);
      UI.overlay({
        title: 'OYUNU ' + (app.mode === 'local' ? seatName(winner).toUpperCase() + ' ALDI' : (youWon ? 'SEN ALDIN' : 'CPU ALDI')),
        tone: app.mode === 'local' ? '' : (youWon ? 'win' : 'lose'),
        sub: reason || (C.isDecider(app.score)
          ? '2-2. Siradaki oyun GOLD TUR — kazanani belirler.'
          : 'Siradaki oyun: yeni tabla, yeni arena.'),
        score: app.score,
        actions: [
          {
            label: nextGateLabel(), primary: true, onClick: () => {
              goNextGame(() => {
                app.roundIndex++;
                app.lastDraw = false;
                startRound(false);
              });
            }
          },
          // Kapatma yolu HER overlay'de olmali: overlay HUD'un uzerini
          // ortuyor, yani buradaki dugmeler yoksa oyuncunun cikisi kalmiyor.
          cikisAksiyonu()
        ]
      });
    }, 1500);
  }

  /* Oyun sonu panellerindeki cikis dugmesi.
   *
   * Tek kisilik mod bir SERIDIR ve kendiliginden bitmez; iki kisilik modda da
   * oyuncular yarida birakmak isteyebilir. Panel tum ekrani kapattigi icin
   * HUD'daki ana menu simgesine erisilemiyordu - cikis buraya kondu. */
  function cikisAksiyonu() {
    return {
      label: app.mode === 'cpu' ? 'SERIYI BITIR' : 'ANA MENU',
      ghost: true,
      onClick: goHome
    };
  }

  function onRoundDead() {
    stopTimer();
    view.setEnabled(false);
    UI.banner('');

    // "En uzun dizi kazansin" ayari aciksa tur beraberlige birakilmaz
    if (S.lock === 'longest') {
      const d = root.Engine.decideLocked(app.game);
      if (d.winner) {
        UI.status(lockReason(d.p1.max, d.p2.max, d.p1.count, d.p2.count));
        return onRoundWin(d.winner, null, lockReason(d.p1.max, d.p2.max, d.p1.count, d.p2.count));
      }
    }

    app.draws++;
    Sfx.play('draw');
    setTimeout(() => {
      UI.overlay({
        title: 'BERABERLIK',
        sub: 'Kimse ' + connLabel(S.connect) + ' yapamadi. Skor degismiyor, ' +
             'bir oyun daha oynanir.',
        score: app.score,
        actions: [
          {
            label: nextGateLabel(), primary: true, onClick: () => {
              goNextGame(() => {
                // skor aynen kalir, siradaki tabla ve arena ile bir oyun daha
                app.roundIndex++;
                app.lastDraw = true;
                app.lastWinner = 0;    // kaybeden yok -> baslayan taraf degisir
                startRound(false);
              });
            }
          },
          cikisAksiyonu()
        ]
      });
    }, 900);
  }

  /* Tek kisilikte ust uste 2 yenilgiden sonra siradaki oyun reklamla acilir. */
  function needsAdGate() {
    return app.mode === 'cpu' && (app.lossStreak || 0) >= C.LOSS_STREAK_AD;
  }
  function nextGateLabel() {
    return needsAdGate() ? 'DEVAM (REKLAM IZLE)' : 'DEVAM';
  }
  function goNextGame(run) {
    if (!needsAdGate()) return run();
    root.Ads.play(() => { app.lossStreak = 0; run(); });
  }

  function showMatchEnd(winner) {
    app.over = true;
    recordMatch(app.score, false);
    if (app.mode !== 'local') {
      const kazandi = winner === app.youSeat;
      root.Profile.recordMatch(kazandi);
      if (kazandi) awardLocal('cpu', app.level);
    }
    stopTimer();
    view.setEnabled(false);
    const w = winner || (app.score[0] > app.score[1] ? 1 : app.score[1] > app.score[0] ? 2 : 0);
    const youWon = w === app.youSeat;
    let title, tone;
    if (app.mode === 'local') { title = w ? seatName(w).toUpperCase() + ' KAZANDI' : 'BERABERE'; tone = ''; }
    else if (!w) { title = 'BERABERE'; tone = ''; }
    else { title = youWon ? 'MACI KAZANDIN' : 'MACI KAYBETTIN'; tone = youWon ? 'win' : 'lose'; }
    Sfx.play(w && (youWon || app.mode === 'local') ? 'match' : 'lose');
    UI.overlay({
      title, tone,
      sub: 'Ilk ' + C.WINS_TO_WIN + ' galibiyete ulasan kazandi.',
      score: app.score,
      actions: [
        { label: 'TEKRAR OYNA', primary: true, onClick: () => startMatch(app.mode, app.level) },
        { label: 'ANA MENU', ghost: true, onClick: goHome }
      ]
    });
  }

  /* ---------------------------------------------------------------- CPU */

  function makeWorker() {
    try {
      const w = new Worker('js/ai.worker.js');
      w.onmessage = (e) => {
        const m = e.data;
        if (m.type !== 'move' || m.id !== app.thinkId) return;
        finishThink(m);
      };
      w.onerror = () => { app.worker = null; };
      return w;
    } catch (e) { return null; }
  }

  let thinkStartedAt = 0;
  function thinkCpu() {
    const g = app.game;
    if (!g || g.winner) return;
    const opts = root.AI.forLevel(app.level, C.LEVELS);
    app.thinkId++;
    thinkStartedAt = Date.now();
    UI.status('CPU dusunuyor…');

    if (!app.worker) app.worker = makeWorker();
    if (app.worker) {
      app.worker.postMessage({
        type: 'think',
        id: app.thinkId,
        board: root.Boards.encode(app.spec),
        moves: g.moves.map(m => m.col),
        starter: app.starter,
        opts
      });
    } else {
      // Worker yoksa ana is parcaciginda ara (kisa butce ile)
      setTimeout(() => {
        const res = root.AI.bestMove(g, Object.assign({}, opts, { timeMs: Math.min(opts.timeMs, 450) }));
        finishThink({ id: app.thinkId, col: res.col, depth: res.depth, nodes: res.nodes, reason: res.reason });
      }, 30);
    }
  }

  function finishThink(m) {
    if (!app.game || app.game.winner || app.over) return;
    const minDelay = 420;    // dusunuyor hissi
    const wait = Math.max(0, minDelay - (Date.now() - thinkStartedAt));
    setTimeout(() => {
      if (!app.game || app.game.winner || app.over) return;
      // yalnizca arama derinligi gosterilir; 'seviye hatasi' gibi ic etiketler
      // oyuncuya gosterilmez
      UI.status(m.depth ? ('CPU: ' + m.depth + ' hamle ileri') : '');
      if (m.col >= 0) doLocalMove(m.col);
    }, wait);
  }

  /* ---------------------------------------------------------------- online */

  /* Bekleme ekraninda gecen sureyi sayar; eslesince durur. */
  let queueT = null, queueFrom = 0;
  function startQueueTicker() {
    queueFrom = queueFrom || Date.now();
    if (queueT) return;
    const paint = () => {
      const sn = Math.floor((Date.now() - queueFrom) / 1000);
      const el = $('#waiting-text');
      if (el) el.textContent = 'Rakip araniyor… ' + sn + ' sn';
    };
    paint();
    queueT = setInterval(paint, 1000);
  }
  function stopQueueTicker() {
    clearInterval(queueT);
    queueT = null;
    queueFrom = 0;
  }

  function ensureNet() {
    if (app.net) return app.net;
    const net = root.Net.create();
    app.net = net;

    net.on('state', (s) => {
      if (s === 'bagli') UI.netState('Sunucuya baglandi', 'ok');
      else if (s === 'baglaniyor') UI.netState('Baglaniyor…');
      else if (s === 'yeniden') UI.netState('Baglanti koptu, yeniden deneniyor…', 'bad');
      else UI.netState('Baglanti yok', 'bad');
      if (app.mode === 'online' && UI.current === 'game') {
        if (s === 'bagli') UI.toast('');
        else UI.toast('Baglanti koptu, yeniden deneniyor…', 0, 'bad');
      }
    });
    net.on('gaveup', () => UI.netState('Sunucuya ulasilamadi', 'bad'));

    net.on('welcome', (m) => {
      try { sessionStorage.setItem('fourhit.token', m.token); } catch (e) {}
      app.myName = m.name;
    });

    net.on('queued', () => startQueueTicker());

    net.on('room', (m) => {
      UI.onlineMode('waiting', { text: 'Arkadasini bekliyorsun', code: m.code });
    });

    net.on('matched', (m) => {
      stopQueueTicker();
      closeInvite();
      Sfx.play('join');
      app.tourStage = m.tour || null;
      if (m.tour) {
        // turnuva maci: oyuncu zaten tablo ekraninda, online bekleme gosterilmez
        UI.toast(m.tour.name + ' — ' + (m.names || []).join(' vs '), 2800, 'ok');
        return;
      }
      UI.onlineMode('waiting', { text: 'Rakip bulundu: ' + (m.names || []).join(' vs ') });
    });

    net.on('error', (m) => {
      stopQueueTicker();
      UI.toast(m.message || 'Hata', 2600, 'bad');
      UI.onlineMode('menu');
    });

    net.on('start', (m) => (m.watch ? onNetWatch(m) : onNetStart(m)));
    net.on('sync', (m) => onNetSync(m));
    net.on('move', (m) => onNetMove(m));
    net.on('roundEnd', (m) => onNetRoundEnd(m));
    net.on('matchEnd', (m) => onNetMatchEnd(m));
    net.on('rematchStart', () => {
      UI.overlay(null); closeInvite();
      UI.toast('Rovans basliyor…', 1600, 'ok');
    });
    net.on('rematchOffer', (m) => showInvite(m.id, m.name || 'Rakip'));
    net.on('rematchPending', (m) => UI.toast(
      (m.name || 'Rakip') + ' su an oyunda. Oyunu bitince istegin iletilecek.', 4200, 'info'));
    net.on('rematchExpired', (m) => {
      closeInvite();
      UI.toast(m.reason === 'red'
        ? 'Rovans istegi reddedildi.'
        : 'Rovans istegi dustu. Yeniden gondermen gerekiyor.', 3400, 'warn');
    });

    net.on('opponentGone', (m) => {
      app.oppGone = true;
      UI.setGone(app.youSeat === 1 ? 2 : 1, true);
      stopTimer();
      UI.toast('Rakibin baglantisi koptu — ' + Math.round(m.graceMs / 1000) +
               ' sn bekleniyor', 0, 'warn');
    });
    net.on('opponentBack', () => {
      app.oppGone = false;
      UI.setGone(app.youSeat === 1 ? 2 : 1, false);
      UI.toast('Rakip geri geldi', 2000, 'ok');
    });
    net.on('opponentLeft', () => {
      app.oppGone = true;
      UI.toast('Rakip oyundan ayrildi', 2600, 'bad');
    });
    /* --------------------------------------------------- tepki ve turnuva */

    net.on('react', (m) => root.Screens.showReact(m.seat, m.id));

    /* Bekleme ekrani: GERI SAYIM gosterir.
     *
     * Olculdu: katilmadan ilk maca 8,7 saniye geciyordu ve ekranda yalnizca
     * "Rakipler toplaniyor…" yaziyordu. Sure kisaydi ama SINIRI
     * gorunmedigi icin uzun hissettiriyordu. Simdi hem kalan saniye hem
     * kac kisinin toplandigi yaziyor; sure dolunca ne olacagi da soyleniyor
     * ki oyuncu bos bir ekrana bakmasin. */
    net.on('tourQueued', (m) => {
      root.Screens.tourneyMode('waiting');
      startTourCountdown(m && m.waitMs, m && m.size, m && m.hedef);
    });

    net.on('tourDenied', () => {
      stopTourCountdown();
      UI.toast('Bugun turnuvaya zaten girdin. Yarin yeni kupa, yeni sans.', 3600, 'warn');
      renderTourney();
    });

    net.on('tourStart', (m) => {
      stopTourCountdown();
      app.tour = { bracket: m.bracket, active: true };
      app.tourStage = null;
      // Gunluk hak burada yanar: tabloya oturdun, girdin sayilirsin.
      root.Profile.markEntered(m.bracket.dayKey);
      UI.show('tourney');
      renderTourney();
      Sfx.play('join');
      UI.toast(m.bracket.cupName + ' turnuvasi — 8 kisi, tek eleme', 3200, 'ok');
    });

    net.on('watchEnd', (m) => {
      if (!app.watching) {
        /* Izlemiyorduk: bu, reddedilen bir izleme istegi. Sebebi soylenmezse
         * dugme tiklanmamis gibi gorunur. */
        if (m && m.reason === 'macinSuruyor') {
          UI.toast('Once kendi macini bitir — sonra diger maclari izleyebilirsin.',
                   3000, 'warn');
        } else if (m && m.reason === 'bitti') {
          UI.toast('O mac bitti — tabloda baska bir canli mac sec.', 2600, 'warn');
        } else if (m && m.reason === 'yok') {
          UI.toast('Turnuva tablosu kapandi.', 2600, 'warn');
        }
        return;
      }
      app.watching = false;      // sunucu zaten birakti, tekrar gondermeyelim
      stopTimer();
      app.game = null;
      view.setGame(null);
      app.mode = null;
      bg.setMode('menu');
      applyArena(C.LOBBY);
      UI.overlay(null);
      UI.status('');
      syncWatchButtons();
      UI.show('tourney');
      renderTourney();
      UI.toast('Izledigin mac bitti', 2200, 'info');
    });

    net.on('tourBracket', (m) => {
      app.tour = app.tour || {};
      app.tour.bracket = m.bracket;
      if (UI.current === 'tourney') {
        root.Screens.tourneyMode('bracket');
        root.Screens.bracket(m.bracket);
      }
    });

    net.on('tourOut', (m) => {
      app.tour = app.tour || {};
      app.tour.bracket = m.bracket;
      app.tour.active = false;
      app.tourStage = null;
      app.mode = null;
      app.over = true;
      stopTimer();
      UI.overlay(null);
      closeReactKit();
      bg.setMode('menu');
      applyArena(C.LOBBY);
      UI.show('tourney');
      renderTourney();
      Sfx.play('lose');
      UI.toast('Turnuvadan elendin — ' + stageName(m.stage) +
               '. Tabloda kaldin: kalan maclari canli izleyebilirsin.',
               4200, 'bad');
    });

    net.on('tourEnd', (m) => {
      app.tour = app.tour || {};
      app.tour.bracket = m.bracket;
      app.tour.active = false;
      app.tourStage = null;
      app.mode = null;
      app.over = true;
      stopTimer();
      UI.overlay(null);
      closeReactKit();
      bg.setMode('menu');
      applyArena(C.LOBBY);
      UI.show('tourney');

      if (m.won && m.cup) {
        // Kupayi SUNUCU verir: gunu ve sampiyonu bilen taraf orasi.
        const cup = root.Cups.byId[m.cup] || root.Cups.forDay(m.cupDay);
        // Kupayi ve adedi SUNUCU bildirir: koleksiyonun sayimi istemciye
        // birakilmaz (bkz. finishTour).
        const adet = m.adet || root.Profile.cupCount(m.cup) || 1;
        Sfx.play('match');
        N.titret('kupa');
        root.Screens.cupWin(cup, adet, () => paylasKupa(cup, adet));
      } else {
        UI.toast('Turnuva bitti — sampiyon ' + (m.champion || '—'), 3600, 'info');
      }
      renderTourney();
    });

    net.on('left', () => { stopQueueTicker(); UI.onlineMode('menu'); });

    /* ------------------------------------------------------------ hesap
     *
     * Kariyerin, koleksiyonun ve gunluk turnuva hakkinin ASIL KAYDI
     * sunucudadir. Buraya gelen her 'account' mesaji yerel kopyayi tazeler.
     */
    net.on('account', (m) => {
      root.Account.apply(m);
      refreshCareerChip();
      if (UI.current === 'career') renderCareer();
      if (UI.current === 'account') renderAccount();
      if (UI.current === 'tourney') renderTourney();
      if (m.ok === 'claim') UI.toast('Hesabin korundu. Artik baska cihazdan da girebilirsin.', 3600, 'ok');
      if (m.ok === 'login') UI.toast('Hesabina girildi — hos geldin ' + (m.profile.name || '') + '.', 3200, 'ok');
      if (m.ok === 'pass') UI.toast('Sifren degistirildi.', 2600, 'ok');
      if (m.ok === 'logout') UI.toast('Cikis yapildi. Bu cihazda yeni bir konuk hesap acildi.', 3200, 'info');
    });

    net.on('xp', (m) => awardRemote(m));

    net.on('accountErr', (m) => {
      UI.toast(root.Account.hataMetni(m.err), 3400, 'bad');
      root.Screens.accountBusy(false);
    });

    net.on('board', (m) => {
      app.board = m;
      if (UI.current === 'board') root.Screens.board(m);
    });

    let token = null;
    try { token = sessionStorage.getItem('fourhit.token'); } catch (e) {}
    net.token = token;
    // Hesap anahtari, bekleyen cevrimdisi puanlar ve (ilk kez baglaniyorsak)
    // hesap oncesi birikmis ilerleme 'hello' ile birlikte gider.
    net.extra = () => root.Account.helloFields();
    net.connect(S.name || undefined);   // ad bossa sunucu rastgele bir tane atar
    return net;
  }

  function onNetStart(m) {
    stopQueueTicker();
    app.watching = false;       // kendi macimiz; izleme modundan cikariz
    app.mode = 'online';
    app.youSeat = m.you;
    app.starter = m.starter;
    app.roundIndex = m.roundIndex;
    app.score = m.score || [0, 0];
    app.draws = m.draws || 0;
    app.winsToWin = m.winsToWin || C.WINS_TO_WIN;
    // Turnuva turu: 'matched' mesajini kacirmis olabiliriz (sayfa yenilendi),
    // bu yuzden esas kaynak start/sync icindeki alan.
    if (m.tour !== undefined) app.tourStage = m.tour || null;
    app.over = false;
    app.oppGone = false;
    if (m.roundIndex === 0 && (!m.score || (!m.score[0] && !m.score[1]))) app.recorded = false;
    // HUD buyuk harf kullanir; gecmiste ad oldugu gibi gorunsun diye ham hali saklanir
    app.rawNames = (m.names || ['Oyuncu 1', 'Oyuncu 2']).slice();
    app.names = app.rawNames.map((n, i) =>
      (i + 1 === m.you ? 'SEN' : (n || 'Rakip')).toUpperCase());
    app.spec = root.Boards.decode(m.board);
    app.game = root.Engine.create(app.spec, app.spec.need);
    app.game.turn = m.starter;
    app.busy = false;
    app.netConnect = app.spec.need;
    app.gold = !!m.gold;

    $('#restart-btn').hidden = true;
    UI.show('game');
    UI.overlay(null);
    UI.setGone(1, false); UI.setGone(2, false);
    const tourTag = app.tourStage ? (C.TOURNEY.STAGES[app.tourStage.stage] || {}).short + ' · ' : '';
    UI.setRound(tourTag + (app.gold ? 'GOLD TUR' : ('OYUN ' + (m.roundIndex + 1))) + '  ' +
      app.spec.cols + 'x' + app.spec.rows + '  ' + connLabel(app.spec.need),
      m.boardName || app.spec.name);
    UI.status('');
    const arena = app.gold ? C.GOLD : C.arenaFor(m.roundIndex);
    applyArena(arena, app.gold);
    if (m.colors) applySeatColors(m.colors[0], m.colors[1]);
    else applyColors(S.color);
    view.setGame(app.game);
    view.setEnabled(true);
    root.Screens.clearReacts();
    reactLimit.reset();
    syncReactButton();
    closeReactKit();
    refreshHud();
    startTimer(m.turnMs);
    UI.arenaCard(
      app.gold ? 'KAZANANI BELIRLER' : ('OYUN ' + (m.roundIndex + 1)),
      arena.name,
      (app.gold ? 'Son oyun — ' : '') + app.spec.name + '  ' +
        app.spec.cols + 'x' + app.spec.rows);
    maybeShowHowto(app.spec.need);
  }

  /* Baskasinin macini canli izleme.
   *
   * Sunucu 'start' mesajini you:0 ve watch:true ile gonderir. Koltukta
   * olmadigimiz icin isHumanTurn() zaten false doner; yine de tahtayi
   * kapatip tepki/yeniden dugmelerini gizliyoruz. */
  function onNetWatch(m) {
    onNetStart(Object.assign({}, m, { you: 0 }));
    app.watching = true;        // onNetStart bayragi temizler, sonra kuruyoruz
    for (const col of (m.moves || [])) root.Engine.play(app.game, col);
    view.setGame(app.game);
    view.setEnabled(false);
    if (m.winner) { view.setWinLine(m.line); stopTimer(); }
    else startTimer(m.msLeft || m.turnMs);
    syncWatchButtons();
    refreshHud();
    UI.status('Rakibini belirleyecek mac');
    UI.toast('Canli izliyorsun — ' + (m.names || []).join(' vs '), 2800, 'info');
  }

  function stopWatching(sessiz) {
    if (!app.watching) return;
    app.watching = false;
    if (app.net) app.net.send({ t: 'tourUnwatch' });
    stopTimer();
    app.game = null;
    view.setGame(null);
    app.mode = null;
    bg.setMode('menu');
    applyArena(C.LOBBY);
    UI.overlay(null);
    UI.status('');
    syncWatchButtons();
    UI.show('tourney');
    renderTourney();
    if (!sessiz) UI.toast('Tabloya donuldu', 1600, 'info');
  }

  /* Izlerken oynama dugmeleri gizlenir, "TABLOYA DON" gorunur. */
  function syncWatchButtons() {
    const w = $('#watch-stop');
    if (w) w.hidden = !app.watching;
    const r = $('#restart-btn');
    if (r && app.watching) r.hidden = true;
    syncReactButton();
  }

  function onNetSync(m) {
    onNetStart(Object.assign({}, m, { draws: app.draws }));
    // hamleleri animasyonsuz uygula
    for (const col of (m.moves || [])) root.Engine.play(app.game, col);
    view.setGame(app.game);
    if (m.winner) {
      view.setWinLine(m.line);
      stopTimer();
    } else {
      startTimer(m.msLeft || m.turnMs);
    }
    refreshHud();
    UI.toast('Oyuna geri donuldu', 2000, 'ok');
  }

  function onNetMove(m) {
    const g = app.game;
    if (!g) return;
    const row = root.Engine.landingRow(g, m.col);
    const res = root.Engine.play(g, m.col);
    if (!res) return;
    app.busy = true;
    view.setEnabled(false);
    Sfx.play('drop');
    if (m.timeout) {
      UI.toast(m.by === app.youSeat
        ? 'Suren doldu — otomatik hamle oynandi'
        : 'Rakibin suresi doldu — otomatik hamle', 2200, 'warn');
    }
    view.drop(m.col, row, m.by, () => {
      Sfx.play('land');
      N.titret('tas');
      app.busy = false;
      if (!g.winner) {
        view.setEnabled(true);
        refreshHud();
        startTimer(m.turnMs);
      }
    });
  }

  function onNetRoundEnd(m) {
    stopTimer();
    view.setEnabled(false);
    app.score = m.score || app.score;
    UI.setScore(app.score, scoreTarget());
    if (m.result === 'win' || m.result === 'longest') {
      if (m.line) view.setWinLine(m.line);
      const youWon = m.winner === app.youSeat;
      Sfx.play(youWon ? 'win' : 'lose');
      const sub = m.result === 'longest'
        ? lockReason(m.runs[0], m.runs[1],
                     (m.counts || [0, 0])[0], (m.counts || [0, 0])[1])
        : (C.isDecider(app.score, winsNeeded())
            ? app.score.join('-') + '. Siradaki oyun GOLD TUR — kazanani belirler.'
            : 'Siradaki oyun hazirlaniyor…');
      setTimeout(() => UI.overlay({
        title: youWon ? 'OYUNU SEN ALDIN' : 'OYUNU RAKIP ALDI',
        tone: youWon ? 'win' : 'lose',
        sub,
        score: app.score,
        actions: []
      }), 1400);
    } else {
      app.draws = m.draws || app.draws + 1;
      Sfx.play('draw');
      UI.overlay({
        title: 'BERABERLIK',
        sub: 'Kimse ' + connLabel(app.netConnect || 4) + ' yapamadi. Skor degismiyor, ' +
             'bir oyun daha basliyor…',
        score: app.score,
        actions: []
      });
    }
  }

  function onNetMatchEnd(m) {
    // Izleyiciysek bu bizim macimiz degil: sunucudan 'watchEnd' gelecek,
    // skor ve rovans ekrani acmanin anlami yok.
    if (app.watching) {
      stopTimer();
      view.setEnabled(false);
      const kz = (m.names || [])[(m.winner || 1) - 1];
      UI.status(m.winner ? ('Maci ' + (seatName(m.winner) || kz) + ' aldi') : 'Berabere');
      return;
    }
    app.over = true;
    app.score = m.score || app.score;
    recordMatch(app.score, m.forfeit);
    stopTimer();
    view.setEnabled(false);
    closeReactKit();
    const youWon = m.winner === app.youSeat;
    Sfx.play(youWon ? 'match' : 'lose');
    N.titret(youWon ? 'kazan' : 'kaybet');
    // Istatistik ve puan SUNUCUDA islenir; buraya 'xp' ve 'account'
    // mesajlariyla doner (bkz. ensureNet).

    // TURNUVA MACI: siradaki adimi tablo belirler (tourBracket / tourOut /
    // tourEnd). Rovans ya da yeni rakip dugmesi gostermek akisi bozardi.
    if (app.tourStage) {
      const st = app.tourStage;

      // Kazandiysak TABLOYA doneriz: siradaki rakibi belirleyecek maclar
      // hala oynaniyor olabilir, orada bekler (istersek canli izleriz).
      if (youWon) {
        setTimeout(() => {
          if (app.watching || !app.tour) return;
          UI.overlay(null);
          app.mode = null;
          app.game = null;
          view.setGame(null);
          bg.setMode('menu');
          applyArena(C.LOBBY);
          UI.show('tourney');
          renderTourney();
        }, 2400);
      }
      return UI.overlay({
        title: youWon ? stageName(st.stage) + ' SENIN' : 'ELENDIN',
        tone: youWon ? 'win' : 'lose',
        sub: youWon
          ? 'Tabloya donuluyor — rakibini belirleyecek maci izleyebilirsin.'
          : 'Tabloya donuluyor — kalan maclari canli izleyebilirsin.',
        score: m.score || app.score,
        actions: []
      });
    }

    UI.overlay({
      title: !m.winner ? 'BERABERE' : (youWon ? 'MACI KAZANDIN' : 'MACI KAYBETTIN'),
      tone: !m.winner ? '' : (youWon ? 'win' : 'lose'),
      sub: m.forfeit ? 'Rakip oyundan ayrildi.' : 'Ilk ' + winsNeeded() + ' galibiyete ulasan kazandi.',
      score: m.score || app.score,
      actions: [
        {
          label: 'ROVANS (REKLAM IZLE)', primary: true, onClick: () => {
            // reklami yalnizca dugmeye BASAN taraf izler
            root.Ads.play(() => {
              app.net.send({ t: 'rematch' });
              UI.toast('Rovans istegi gonderildi', 2400, 'ok');
            });
          }
        },
        { label: 'YENI RAKIP ARA', onClick: () => findNewOpponent() },
        { label: 'ANA MENU', ghost: true, onClick: goHome }
      ]
    });
  }

  /* ---------------------------------------------------------------- oyuncu adi */

  function cleanName(v) { return (v || '').toString().trim().replace(/\s+/g, ' ').slice(0, 16); }

  function setName(v) {
    const n = cleanName(v);
    if (n.length < 2) return false;
    S.name = n;
    C.save(S);
    if (app.net) app.net.send({ t: 'hello', name: S.name, token: app.net.token });
    return true;
  }

  /* ---------------------------------------------------------------- gecmis */

  const AY = ['Oca','Sub','Mar','Nis','May','Haz','Tem','Agu','Eyl','Eki','Kas','Ara'];

  function tarih(ts) {
    const d = new Date(ts), now = new Date();
    const hhmm = String(d.getHours()).padStart(2, '0') + ':' +
                 String(d.getMinutes()).padStart(2, '0');
    const gun = (x) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
    const fark = Math.round((gun(now) - gun(d)) / 86400000);
    if (fark === 0) return 'bugun ' + hhmm;
    if (fark === 1) return 'dun ' + hhmm;
    return d.getDate() + ' ' + AY[d.getMonth()] + ' ' + hhmm;
  }

  /* Biten maci gecmise yazar. Bir mac yalnizca bir kez kaydedilir. */
  function recordMatch(score, forfeit) {
    if (app.recorded || !app.mode) return;
    app.recorded = true;
    root.History.add({
      mode: app.mode,
      level: app.mode === 'cpu' ? app.level : null,
      connect: app.game ? app.game.need : S.connect,
      you: app.youSeat,
      score: score.slice(),
      opponent: (app.rawNames && app.rawNames[app.youSeat === 1 ? 1 : 0]) ||
                seatName(app.youSeat === 1 ? 2 : 1),
      forfeit: !!forfeit
    });
  }

  function renderHistory() {
    const list = root.History.load();
    const items = list.map((e) => {
      const mine = e.score[e.you - 1];
      const theirs = e.score[e.you === 1 ? 1 : 0];
      const o = root.History.outcome(e);
      const mod = e.mode === 'cpu' ? 'Tek kisi'
                : e.mode === 'local' ? 'Iki kisi' : 'Online';
      const parts = [mod, (e.connect || 4) + '’lu', tarih(e.at)];
      if (e.forfeit) parts.push('hukmen');
      if (e.mode === 'local') {
        const w = e.score[0] > e.score[1] ? 1 : (e.score[1] > e.score[0] ? 2 : 0);
        return {
          outcome: 'draw', badge: w ? String(w) : '=',
          title: w ? ('Oyuncu ' + w + ' kazandi') : 'Berabere',
          who: w ? ('Oyuncu ' + w + ' kazandi') : 'Berabere',
          meta: parts.join(' · '),
          score: e.score[0] + ' - ' + e.score[1]
        };
      }
      const who = e.mode === 'cpu'
        ? ('CPU ' + ((C.LEVELS[e.level] || {}).label || '').toUpperCase())
        : (e.opponent || 'Rakip');
      return {
        outcome: o,
        title: o === 'win' ? 'Galibiyet' : (o === 'lose' ? 'Maglubiyet' : 'Berabere'),
        who,
        meta: parts.join(' · '),
        score: mine + ' - ' + theirs
      };
    });
    UI.renderHistory(items, root.History.stats(list),
      { win: 'Galibiyet', lose: 'Maglubiyet', draw: 'Berabere' });
    $('#hist-clear').hidden = list.length === 0;
  }

  /* ---------------------------------------------------------------- kalip demosu */

  let demoSet = null, demoHow = null;

  function labelInto(nameSel, countSel) {
    return function (name, i, total) {
      $(nameSel).textContent = name;
      $(countSel).textContent = i + ' / ' + total;
    };
  }

  function settingsDemo() {
    if (!demoSet) {
      demoSet = root.Demo.create($('#demo-canvas'),
        { onLabel: labelInto('#demo-name', '#demo-count') });
    }
    return demoSet;
  }
  function howtoDemo() {
    if (!demoHow) {
      demoHow = root.Demo.create($('#howto-canvas'),
        { onLabel: labelInto('#howto-name', '#howto-count') });
    }
    return demoHow;
  }

  function howtoText(need) {
    return need === 6
      ? '6 tasi DUZ dizersen (yatay, dikey ya da capraz) veya BLOK, L, T sekillerinden birini kurarsan turu alirsin.'
      : '4 tasi yatay, dikey ya da capraz yan yana dizersen turu alirsin.';
  }

  function openHowto(need) {
    const d = howtoDemo();
    d.setNeed(need);
    $('#howto-title').textContent = connLabel(need) + ' NASIL KAZANILIR';
    $('#howto-sub').textContent = howtoText(need);
    $('#howto').hidden = false;
    d.start();
  }
  function closeHowto() {
    $('#howto').hidden = true;
    if (demoHow) demoHow.stop();
  }

  /* 6'li mod ilk kez oynandiginda kaliplari bir kez kendiliginden goster. */
  function maybeShowHowto(need) {
    if (need !== 6) return;
    let seen = false;
    try { seen = sessionStorage.getItem('fourhit.howto6') === '1'; } catch (e) {}
    if (seen) return;
    try { sessionStorage.setItem('fourhit.howto6', '1'); } catch (e) {}
    openHowto(6);
  }

  /* ----------------------------------------------- iki kisilik renk secimi */

  /* Bir rengi secen oyuncu onu alir: obur oyuncunun izgarasinda o renk pasiftir.
   * Boylece iki oyuncu ayni renge sahip olamaz, otomatik kaydirma da gerekmez. */
  function renderColorPick() {
    UI.renderSwatches('#sw-p1', C.PIECE_COLORS, S.color, 'color', S.color2);
    UI.renderSwatches('#sw-p2', C.PIECE_COLORS, S.color2, 'color2', S.color);
    UI.renderVersus('#versus-2p', C.colorById(S.color), C.colorById(S.color2),
                    'oyuncu 1', 'oyuncu 2');
  }

  /* ---------------------------------------------------------------- ayarlar */

  function renderSettings() {
    UI.$$('[data-set]').forEach(b => {
      const k = b.dataset.set;
      const cur = k === 'muted' ? (S.muted ? '1' : '0') : String(S[k]);
      b.classList.toggle('on', b.dataset.value === cur);
    });
    const warn = $('#warn-connect');
    if (warn) warn.hidden = S.connect !== 6;
    // Hatirlatma yalnizca uygulamada anlamli: tarayicida yerel bildirim
    // planlanamaz, bolum tumden gizlenir.
    const hat = $('#setting-hatirlatma');
    if (hat) hat.hidden = !N.yerli;
    const R = rounds();
    $('#menu-mode').textContent =
      'Online ve iki kisilikte ilk ' + C.WINS_TO_WIN + ' galibiyet kazanir, ' +
      'tek kisilikte seri surer. ' + connLabel(S.connect) +
      ' dizilim, tablalar ' + R.map(r => r.cols + 'x' + r.rows).join(' / ') +
      '. Kilitlenirse ' + (S.lock === 'longest'
        ? 'en uzun dizi kazanir.' : 'beraberlik yazilir, bir oyun daha oynanir.');
    $('#sound-btn').textContent = S.muted ? '🔇' : '🔊';
    settingsDemo().setNeed(S.connect);
    settingsDemo().setColor(C.colorById(S.color));
    UI.renderSwatches('#swatches', C.PIECE_COLORS, S.color, 'color');
    UI.renderMyColor('#versus', C.colorById(S.color), ' — senin rengin');
    const ni = $('#settings-name');
    if (ni && document.activeElement !== ni) ni.value = S.name || '';
  }

  function applySetting(key, value) {
    if (key === 'connect') {
      S.connect = value === '6' ? 6 : 4;
      // 6'li modda beraberlik cok sik: kullanici aksini secmedikce karara bagla
      if (S.connect === 6 && S.lock === 'replay') S.lock = 'longest';
    } else if (key === 'lock') {
      S.lock = value === 'longest' ? 'longest' : 'replay';
    } else if (key === 'color') {
      if (value === S.color2) return;          // obur oyuncu almis
      S.color = C.colorById(value).id;
      applyColors(S.color);
      renderColorPick();
    } else if (key === 'color2') {
      if (value === S.color) return;           // obur oyuncu almis
      S.color2 = C.colorById(value).id;
      renderColorPick();
    } else if (key === 'muted') {
      S.muted = value === '1';
      Sfx.setMuted(S.muted);
      // Ses kapaliysa titresim de kapanir: ikisi de "sessiz oyna" demek
      N.haptikAyarla(!S.muted);
    } else if (key === 'hatirlatma') {
      const saat = value | 0;
      S.hatirlatma = saat;
      if (saat > 0) {
        N.hatirlatmaAc(saat, 0).then(r => {
          if (r && r.ok) UI.toast('Her gun saat ' + saat + ':00 hatirlatilacak', 2600, 'ok');
          else {
            // Izin verilmediyse ayari geri al: acik gorunen ama calismayan
            // bir anahtar, kapali anahtardan kotudur.
            S.hatirlatma = 0;
            C.save(S);
            renderSettings();
            UI.toast('Bildirim izni verilmedi', 2800, 'warn');
          }
        });
      } else {
        N.hatirlatmaKapat();
      }
    }
    C.save(S);
    renderSettings();
  }

  /* Mac sonunda ayni odadan cikip yeniden kuyruga girer. */
  function findNewOpponent() {
    if (!app.net) return;
    UI.overlay(null);
    closeInvite();
    app.net.send({ t: 'leave' });
    app.net.send({ t: 'quickmatch', connect: S.connect, lock: S.lock, color: S.color });
    app.mode = null;
    app.over = true;
    bg.setMode('menu');
    applyArena(C.LOBBY);
    UI.show('online');
    UI.onlineMode('waiting', { text: 'Rakip araniyor…' });
    startQueueTicker();
  }

  function showInvite(id, name) {
    app.inviteId = id;
    $('#invite-sub').textContent = name + ' seninle rovans oynamak istiyor.';
    $('#invite').hidden = false;
    Sfx.play('join');
  }
  function closeInvite() {
    app.inviteId = null;
    const el = $('#invite');
    if (el) el.hidden = true;
  }

  /* ------------------------------------------------- kariyer ve puanlar
   *
   * Seviye her macta ilerler. Puan kazanimi oyuncuya BILDIRILIR: sessizce
   * artan bir sayinin motive edici bir yani yok.
   */

  /* Cevrimdisi de kazanilabilen puan (tek kisilik oyun). Yerel kopyaya hemen
   * islenir, ayrica sunucuya bildirilir; baglanti yoksa kuyruga girer ve bir
   * sonraki aciliste gider (bkz. profile.js addLocal). */
  function awardLocal(reason, level) {
    const r = root.Profile.addLocal(reason, level);
    if (!r) return null;
    if (app.net && app.net.state === 'bagli') {
      app.net.send({ t: 'xp', reason: reason, level: level });
      root.Profile.clearPending();
    }
    return goster(r);
  }

  /* Sunucudan gelen puan sonucu: toplam puan sunucudan alinir. */
  function awardRemote(m) {
    const r = root.Profile.applyXp(m);
    return r ? goster(r) : null;
  }

  function goster(r) {
    if (r.leveledUp) {
      Sfx.play('match');
      root.Screens.levelUp(r);
    } else if (r.gain > 0) {
      UI.toast('+' + r.gain + ' puan' + (r.reason ? ' — ' + xpAdi(r.reason) : ''), 1800, 'ok');
    }
    refreshCareerChip();
    return r;
  }

  /* Puan sebeplerinin oyuncuya gosterilen adlari. */
  const XP_ADI = {
    oyun: 'oyun kazandin',
    cpu: 'CPU galibiyeti',
    onlineKazan: 'online galibiyet',
    onlineKayip: 'online mac',
    turnuvaKatil: 'turnuvaya katilim',
    turnuvaCeyrek: 'ceyrek final',
    turnuvaYari: 'yari final',
    turnuvaSampiyon: 'SAMPIYONLUK'
  };
  function xpAdi(r) { return XP_ADI[r] || r; }

  function award(n, reason) {
    const r = root.Profile.addXp(n, reason);
    if (r.leveledUp) {
      Sfx.play('match');
      root.Screens.levelUp(r);
    } else if (n > 0) {
      UI.toast('+' + n + ' puan' + (reason ? ' — ' + reason : ''), 1800, 'ok');
    }
    refreshCareerChip();
    return r;
  }

  function refreshCareerChip() {
    const s = root.Profile.summary();
    root.Screens.menuChip(s);
    root.Screens.menuTourney(s);
    return s;
  }

  function renderCareer() { root.Screens.career(root.Profile.summary()); }

  /* Kupa paylasimi: kazanilan kupayi disari anlatmanin yolu.
   * Uygulamada yerli paylasim sayfasi, tarayicida Web Share API acilir;
   * ikisi de yoksa dugme zaten gosterilmez. */
  function paylasKupa(cup, adet) {
    const metin = 'FourHit oyununda ' + cup.name + ' kupasini kazandim' +
      (adet > 1 ? ' (' + adet + '. kez)' : '') + '! Gunde tek hak, bugun benimdi.';
    N.paylas('FourHit — ' + cup.name, metin, 'http://72.60.178.166:8090/');
  }

  /* ----------------------------------------------------------- hesap ekrani */

  function renderAccount() {
    ensureNet();                       // hesap sunucudan gelir
    root.Screens.account(root.Account.info(), root.Profile.summary());
  }

  function accField(sel) {
    const el = $(sel);
    return el ? el.value : '';
  }
  function accClear(list) {
    for (const sel of list) { const el = $(sel); if (el) el.value = ''; }
  }

  function accClaim() {
    const user = accField('#acc-user').trim(), pass = accField('#acc-pass');
    if (user.length < 3) return UI.toast('Kullanici adi en az 3 karakter olmali', 2600, 'warn');
    if (pass.length < 4) return UI.toast('Sifre en az 4 karakter olmali', 2600, 'warn');
    root.Screens.accountBusy(true);
    ensureNet().send({ t: 'accountClaim', user: user, pass: pass });
    accClear(['#acc-pass']);
  }

  function accLogin() {
    const user = accField('#acc-luser').trim(), pass = accField('#acc-lpass');
    if (!user || !pass) return UI.toast('Kullanici adi ve sifre gerekli', 2600, 'warn');
    root.Screens.accountBusy(true);
    ensureNet().send({ t: 'accountLogin', user: user, pass: pass });
    accClear(['#acc-lpass']);
  }

  function accPass() {
    const eski = accField('#acc-old'), yeni = accField('#acc-new');
    if (!eski || yeni.length < 4) return UI.toast('Eski sifre ve en az 4 karakterlik yeni sifre gerekli', 3000, 'warn');
    root.Screens.accountBusy(true);
    ensureNet().send({ t: 'accountPass', old: eski, pass: yeni });
    accClear(['#acc-old', '#acc-new']);
  }

  /* Cikis ilerlemeyi SILMEZ, yalnizca bu cihazi hesaptan ayirir. Yine de
   * geri donusu kullanici adi + sifre gerektirdigi icin onay sorulur. */
  function accLogout() {
    const bilgi = root.Account.info();
    if (!bilgi.korumali) return UI.toast('Konuk hesaptan cikis yapilmaz', 2600, 'warn');
    if (!confirm('Bu cihazdan cikilsin mi? Ilerlemen hesapta kalir, geri girmek icin kullanici adin ve sifren gerekir.')) return;
    root.Screens.accountBusy(true);
    ensureNet().send({ t: 'accountLogout' });
  }

  /* --------------------------------------------------------- siralama */

  function renderBoard() {
    ensureNet().send({ t: 'board' });
    root.Screens.board(app.board || null);
  }

  function renderCups() {
    root.Screens.collection(root.Profile.collection(), (it) => {
      const c = it.cup;
      if (it.count > 0) {
        UI.toast(c.name + ' — koleksiyonunda ' + it.count + ' tane', 2600, 'ok');
        return;
      }
      const d = root.Profile.nextChanceFor(c.day);
      const bugun = d.toDateString() === new Date().toDateString();
      UI.toast(c.name + ' — ' + (bugun
        ? 'bugunku turnuvanin kupasi, kazanirsan senin'
        : 'siradaki sans ' + d.getDate() + ' ' + AY[d.getMonth()]), 3200, 'info');
    });
  }

  /* -------------------------------------------------------------- turnuva */

  function renderTourney() {
    const s = refreshCareerChip();
    root.Screens.today(s);
    if (!app.tour || !app.tour.bracket) { root.Screens.tourneyMode('menu'); return; }

    const v = app.tour.bracket;
    root.Screens.tourneyMode('bracket');
    root.Screens.bracket(v, null, {
      // Izleme dugmesi YALNIZCA bekleyen oyuncuya gosterilir. Kendi maci
      // surerken izlemeye gecen oyuncu kendi sayacini kaybeder.
      onWatch: bekliyorMu(v) ? (stage, i) => {
        if (!app.net) return;
        app.net.send({ t: 'tourWatch', stage, i });
        UI.toast('Mac aciliyor…', 1600, 'info');
      } : null
    });
    root.Screens.tourneyStatus(tourStatusText(v), v.done ? 'on' : 'off');
  }

  /* Oyuncu su an bos mu? (bu turdaki kendi maci bitmis ya da hic yok)
   * Bostaysa baska maclari izleyebilir. */
  function bekliyorMu(v) {
    if (v.done) return false;
    const me = v.you;
    if (me < 0) return false;
    const ms = v.rounds[v.stage] || [];
    const mine = ms.find(m => m.a === me || m.b === me);
    return !mine || mine.done;
  }

  /* Tablonun o anki halini tek cumlede anlatir. Asil isi, kendi macini
   * bitirmis oyuncuya NE BEKLEDIGINI soylemek. */
  function tourStatusText(v) {
    if (v.done) {
      return v.champion >= 0 && v.entrants[v.champion] && v.entrants[v.champion].you
        ? 'Turnuvayi kazandin — kupa koleksiyonunda.'
        : 'Turnuva bitti. Sampiyon: ' + (v.champion >= 0 ? v.entrants[v.champion].name : '—');
    }
    const me = v.you;
    if (me < 0) return '';

    // elendim mi?
    for (let st = 0; st <= v.stage; st++) {
      const ms = v.rounds[st] || [];
      for (const m of ms) {
        if ((m.a === me || m.b === me) && m.done && m.winner !== me) {
          /* Elenen oyuncu tabloda KALIR. Sunucu, bakan bir insan oldugu
           * surece kalan maclari benzetmek yerine gercekten oynatir
           * (bkz. server.js/isWatchable), yani izlenecek mac vardir. */
          const canli = (v.rounds[v.stage] || []).filter(x => x.live).length;
          return canli > 0
            ? 'Elendin ama tablo senin: devam eden ' + canli +
              ' maci canli izleyebilirsin.'
            : 'Elendin. Siradaki maclar aciliyor — hepsini canli izleyebilirsin.';
        }
      }
    }

    const ms = v.rounds[v.stage] || [];
    const mine = ms.findIndex(m => m.a === me || m.b === me);
    if (mine < 0) return 'Siradaki tur hazirlaniyor…';

    const m = ms[mine];
    if (!m.done) {
      return m.live ? 'Macin basladi.' : 'Macin hazirlaniyor…';
    }
    // kendi macimi kazandim: bu turdaki OBUR maclar rakibimi belirleyecek
    const bekleyen = ms.filter(x => !x.done).length;
    if (bekleyen > 0) {
      return v.stages[v.stage].name + ' turunu gectin. Rakibin, devam eden ' +
             bekleyen + ' macin sonucundan belli olacak — istersen canli izle.';
    }
    return 'Tur tamamlandi, siradaki eslesme aciliyor…';
  }

  /* Turnuvada her tur kendi puanini verir; finali kazanmak ayrica kupa.
   * Miktari SUNUCU hesaplar ve 'xp' mesajiyla bildirir (bkz. server.js
   * onTourMatchEnd / finishTour), bu yuzden burada tablo tutulmaz. */
  function stageName(stage) {
    const st = C.TOURNEY.STAGES[stage];
    return st ? st.name : 'TUR';
  }

  /* ------------------------------------------------- turnuva geri sayimi */

  let tourT = null;

  function stopTourCountdown() {
    if (tourT) { clearInterval(tourT); tourT = null; }
  }

  function startTourCountdown(waitMs, size, hedef) {
    stopTourCountdown();
    const bitis = Date.now() + Math.max(0, waitMs || C.TOURNEY.FILL_WAIT_MS);
    const toplam = hedef || 8;
    let kisi = size || 1;

    const ciz = () => {
      const kalan = Math.max(0, Math.ceil((bitis - Date.now()) / 1000));
      const el = $('#tourney-waiting-text');
      if (!el) return;
      el.textContent = '';
      const b = document.createElement('b');
      b.className = 'bekle-sayi';
      b.textContent = kalan > 0 ? String(kalan) : '0';
      el.appendChild(b);
      const d = document.createElement('span');
      d.className = 'bekle-metin';
      d.textContent = kalan > 0
        ? 'Rakipler toplanıyor… ' + kisi + ' / ' + toplam + ' oyuncu'
        : 'Tablo kuruluyor…';
      el.appendChild(d);
      const n = document.createElement('span');
      n.className = 'bekle-not';
      n.textContent = kalan > 0
        ? 'Süre dolunca boş koltuklara en güçlü rakipler oturur ve turnuva başlar.'
        : 'Eşleşmeler yapılıyor.';
      el.appendChild(n);
      if (kalan <= 0) stopTourCountdown();
    };

    ciz();
    tourT = setInterval(ciz, 250);
  }

  function tourJoin() {
    const net = ensureNet();
    if (!root.Profile.canEnter()) {
      UI.toast('Bugunluk hakkin bitti. Yeni turnuva ' +
               root.Screens.sureMetni(root.Profile.msToTomorrow()) + ' sonra.', 3400, 'warn');
      return;
    }
    net.send({ t: 'tourJoin' });
    root.Screens.tourneyMode('waiting');
    $('#tourney-waiting-text').textContent = 'Tablo kuruluyor…';
  }

  /* -------------------------------------------------------------- tepkiler */

  const reactLimit = root.Reactions.limiter();

  function reactAllowed() {
    return app.mode === 'online' && app.game && !app.game.winner && !app.over;
  }

  function openReactKit() {
    if (!reactAllowed()) return;
    root.Screens.buildReactKit(sendReact);
    root.Screens.reactKitOpen(true, reactLimit.left());
  }
  function closeReactKit() { root.Screens.reactKitOpen(false, reactLimit.left()); }

  function sendReact(id) {
    const chk = reactLimit.check();
    if (!chk.ok) {
      UI.toast(chk.reason === 'limit'
        ? 'Bu oyunda tepki hakkin doldu'
        : 'Biraz bekle — tepkiler arasinda ' +
          Math.ceil(root.Reactions.COOLDOWN_MS / 1000) + ' sn var', 1800, 'warn');
      return;
    }
    reactLimit.note();
    if (app.net) app.net.send({ t: 'react', id });
    closeReactKit();
  }

  /* Oyun ekraninda tepki dugmesi yalnizca ONLINE maclarda anlamlidir. */
  function syncReactButton() {
    const b = $('#react-btn');
    // izleyici tepki gonderemez: masada degil
    if (b) b.hidden = app.mode !== 'online' || app.watching;
  }

  /* ---------------------------------------------------------------- girdi */

  function goHome() {
    stopTimer();
    app.over = true;
    // tek kisilik seri bitti: skoru gecmise yaz
    if (app.mode === 'cpu' && (app.score[0] + app.score[1]) > 0) {
      recordMatch(app.score, false);
    }
    if (app.mode === 'online' && app.net) {
      // Turnuva macindan cikmak turnuvadan cekilmektir: sunucu maci hukmen
      // sonuclandirir ve tablo oyuncusuz devam eder.
      app.net.send({ t: app.tourStage ? 'tourLeave' : 'leave' });
    }
    if (app.watching) { app.watching = false; if (app.net) app.net.send({ t: 'tourUnwatch' }); }
    syncWatchButtons();
    if (app.tourStage) { app.tourStage = null; app.tour = null; }
    closeReactKit();
    root.Screens.clearReacts();
    app.mode = null;
    app.game = null;
    view.setGame(null);
    UI.overlay(null);
    closeHowto();
    closeInvite();
    bg.setMode('menu');
    applyArena(C.LOBBY);
    UI.toast('');
    UI.show('menu');
  }

  const canvas = $('#board');
  function colFromEvent(e) {
    const t = e.touches && e.touches[0] ? e.touches[0] : e;
    return view.columnAt(t.clientX, t.clientY);
  }
  canvas.addEventListener('pointermove', (e) => {
    if (!isHumanTurn() || app.busy) { view.setHover(-1); return; }
    view.setHover(colFromEvent(e));
  });
  canvas.addEventListener('pointerleave', () => view.setHover(-1));
  canvas.addEventListener('pointerdown', (e) => {
    Sfx.unlock();
    if (!isHumanTurn() || app.busy) return;
    const col = colFromEvent(e);
    if (col < 0) return;
    if (root.Engine.landingRow(app.game, col) < 0) { UI.toast('Bu sutun dolu', 1400, 'warn'); return; }
    if (app.mode === 'online') {
      app.net.send({ t: 'move', col });
      view.setEnabled(false);
      view.setHover(-1);
    } else {
      doLocalMove(col);
    }
  });

  document.addEventListener('click', (e) => {
    const el = e.target.closest('[data-go],[data-action],[data-level],[data-set]');
    if (!el) return;
    Sfx.unlock();
    Sfx.play('click');

    if (el.dataset.set) return applySetting(el.dataset.set, el.dataset.value);

    if (el.dataset.go) {
      if (el.dataset.go === 'online') { ensureNet(); UI.onlineMode('menu'); }
      if (el.dataset.go === 'settings' || el.dataset.go === 'menu') renderSettings();
      if (el.dataset.go === 'history') renderHistory();
      if (el.dataset.go === 'menu') refreshCareerChip();
      if (el.dataset.go === 'career') renderCareer();
      if (el.dataset.go === 'cups') renderCups();
      if (el.dataset.go === 'account') renderAccount();
      if (el.dataset.go === 'board') renderBoard();
      if (el.dataset.go === 'tourney') { ensureNet(); renderTourney(); }
      // demo yalnizca ayarlar ekranindayken donsun
      if (el.dataset.go === 'settings') settingsDemo().start();
      else if (demoSet) demoSet.stop();
      return UI.show(el.dataset.go === 'menu' ? 'menu' : el.dataset.go);
    }
    if (el.dataset.level) return startMatch('cpu', el.dataset.level);

    switch (el.dataset.action) {
      case 'local2p':
        renderColorPick();
        if (demoSet) demoSet.stop();
        return UI.show('colors');
      case 'startLocal': return startMatch('local');
      case 'home': return goHome();
      case 'restart':
        if (app.mode && app.mode !== 'online') return startMatch(app.mode, app.level);
        return;
      case 'sound': return applySetting('muted', S.muted ? '0' : '1');
      case 'saveName': {
        const v = $('#name-input').value;
        if (!setName(v)) { $('#name-warn').hidden = false; return; }
        $('#name-warn').hidden = true;
        renderSettings();
        return UI.show('menu');
      }
      case 'renameMe': {
        if (!setName($('#settings-name').value)) return UI.toast('En az 2 harf yaz', 1800, 'warn');
        renderSettings();
        return UI.toast('Adin kaydedildi', 1800, 'ok');
      }
      case 'inviteAccept':
        if (app.net) app.net.send({ t: 'rematchAccept', id: app.inviteId });
        closeInvite();
        return;
      case 'inviteDecline':
        if (app.net) app.net.send({ t: 'rematchDecline' });
        closeInvite();
        return;
      case 'demoNext': return settingsDemo().next();
      case 'tourJoin': return tourJoin();
      case 'accClaim': return accClaim();
      case 'accLogin': return accLogin();
      case 'accPass': return accPass();
      case 'accLogout': return accLogout();
      case 'watchStop': return stopWatching();
      case 'reactOpen': return openReactKit();
      case 'reactClose': return closeReactKit();
      case 'cupwinClose': {
        $('#cupwin').hidden = true;
        renderCups();
        return UI.show('cups');
      }
      case 'levelupClose': {
        $('#levelup').hidden = true;
        return;
      }
      case 'clearHistory':
        root.History.clear();
        renderHistory();
        UI.toast('Gecmis silindi', 1800, 'ok');
        return;
      case 'howtoOpen': return openHowto(app.game ? app.game.need : S.connect);
      case 'howtoClose': return closeHowto();
      case 'quickmatch':
        ensureNet().send({ t: 'quickmatch', connect: S.connect, lock: S.lock, color: S.color });
        UI.onlineMode('waiting', { text: 'Rakip araniyor…' });
        startQueueTicker();
        return;
      case 'createRoom':
        ensureNet().send({ t: 'createRoom', connect: S.connect, lock: S.lock, color: S.color });
        return UI.onlineMode('waiting', { text: 'Oda kuruluyor…' });
      case 'joinRoom': {
        const code = ($('#room-code').value || '').toUpperCase().trim();
        if (code.length < 4) return UI.toast('Oda kodunu gir', 1800, 'warn');
        ensureNet().send({ t: 'joinRoom', code, color: S.color });
        return UI.onlineMode('waiting', { text: 'Odaya katiliniyor…' });
      }
      case 'cancelQueue':
        stopQueueTicker();
        if (app.net) app.net.send({ t: 'leave' });
        return UI.onlineMode('menu');
      case 'copyCode': {
        const code = $('#code-value').textContent;
        if (navigator.clipboard) navigator.clipboard.writeText(code).then(() => UI.toast('Kod kopyalandi', 1600, 'ok'));
        return;
      }
    }
  });

  window.addEventListener('keydown', (e) => {
    if (!isHumanTurn() || app.busy || !app.game) return;
    const n = parseInt(e.key, 10);
    if (n >= 1 && n <= app.game.cols) {
      const col = n - 1;
      if (root.Engine.landingRow(app.game, col) < 0) return;
      if (app.mode === 'online') app.net.send({ t: 'move', col });
      else doLocalMove(col);
    }
  });

  /* ilk acilis */
  // Dugme ikonlari: HTML'de yalnizca data-ikon durur, SVG burada eklenir
  if (root.BtnIcons) root.BtnIcons.uygula();
  // Yerli taraf: durum cubugu, acilis gorselinin kaldirilmasi
  N.hazirla();
  N.haptikAyarla(!S.muted);
  // Uygulama arkaya alininca ekran kilidini birak
  N.durumDinle((aktif) => N.ekraniUyanikTut(aktif && UI.current === 'game'));
  // Android geri tusu: oyundayken ana menuye, menudeyken uygulamadan cikma
  N.geriTusu(() => { if (UI.current !== 'menu') goHome(); });
  Sfx.setMuted(S.muted);
  applyArena(C.LOBBY);
  applyColors(S.color);
  renderSettings();
  refreshCareerChip();
  if (!S.name) {
    const inp = $('#name-input');
    if (inp) setTimeout(() => inp.focus(), 150);
    UI.show('name');
  } else {
    UI.show('menu');
  }

  /* Sekme yenilendiyse ve elimizde bir oturum anahtari varsa hemen baglan:
   * sunucu hala bir odada tutuyorsa 'sync' gelir ve oyuna geri donulur. */
  try {
    if (sessionStorage.getItem('fourhit.token')) ensureNet();
  } catch (e) { /* sessionStorage kapali olabilir */ }

  /* Uygulama kisayollari (manifest.webmanifest -> shortcuts): telefonun
   * simgesine uzun basip "Gunun turnuvasi" secildiginde dogrudan o ekran
   * acilir. Ad henuz sorulmadiysa once ad ekrani gelir, kisayol yok sayilir. */
  if (S.name) {
    const git = new URLSearchParams(location.search).get('git');
    if (git === 'tourney') { ensureNet(); renderTourney(); UI.show('tourney'); }
    else if (git === 'online') { ensureNet(); UI.onlineMode('menu'); UI.show('online'); }
  }

  app.view = view;
  app.bg = bg;          // zemini konsoldan denemek icin
  root.FourHit = app;   // hata ayiklama kolayligi
})(typeof self !== 'undefined' ? self : this);
