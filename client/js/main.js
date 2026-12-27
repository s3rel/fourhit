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

  /* Metinler sozlukten gelir (bkz. js/i18n.js). I18N yoksa anahtarin kendisi
   * doner: ekran bos kalmaz, eksik anahtar gorunur olur. */
  const T = (a, d) => (root.I18N ? root.I18N.T(a, d) : a);

  const S = C.load();                                   // kalici ayarlar
  const rounds = () => C.modeFor(S.connect).rounds;     // aktif tur duzeni
  /* Dizilim etiketi: "4'LÜ" Turkcede dogru, Ingilizcede degil. Sayiya
   * takilan ek dile gore degistigi icin etiket sozlukten gelir; config'teki
   * label yalnizca Turkce yedek olarak durur. */
  const connLabel = (n) => {
    const m = C.modeFor(n);
    return (root.I18N && root.I18N.dil === 'tr') ? m.label : String(m.connect);
  };

  const app = {
    mode: null,
    level: 'hard',
    game: null,
    spec: null,
    roundIndex: 0,
    score: [0, 0],
    draws: 0,
    connect: 4,        // bu macin dizilim uzunlugu (CONFIG.roundSpec okur)
    lastDraw: false,   // onceki tur berabere mi bitti (guvenli havuzu tetikler)
    safePool: [],      // bu macta hala atanabilir guvenli tablalar
    safeEntry: null,   // bu tura atanan guvenli tabla (yoksa null)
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

  function seatName(seat) { return app.names[seat - 1] || T('oyun.oyuncu', { n: seat }); }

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
      /* FourHit AI dusunurken UST AFIS BOS kalir: ayni bilgi sag alttaki
       * durum satirinda zaten var (oyun.cpuDusunuyorKisa) ve iki yerde
       * birden yazmak tablanin ustunu gereksiz kapatiyordu. Sira oyuncuya
       * gecince afis yine yazar - asil ise yarayan bilgi odur. */
      UI.banner(g.turn === app.youSeat ? T('oyun.siraSende') : '');
    } else if (app.mode === 'local') {
      UI.banner(T('oyun.sira', { ad: seatName(g.turn) }));
    } else if (app.watching) {
      UI.banner(T('tour.izliyorsun', { ad: seatName(g.turn) }));
    } else {
      UI.banner(T(g.turn === app.youSeat ? 'oyun.siraSende' : 'oyun.rakipOynuyor'));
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
    UI.toast(T('oyun.sureDoldu'), 2200, 'warn');
    doLocalMove(col);
  }

  /* ---------------------------------------------------------------- yerel akis */

  function startMatch(mode, level) {
    app.mode = mode;
    app.level = level || app.level;
    app.roundIndex = 0;
    app.score = [0, 0];
    app.draws = 0;
    // Guvenli havuz MAC BASINA tutulur: yeni mac, tamamen acik havuz.
    app.lastDraw = false;
    app.safePool = C.freshSafePool();
    app.safeEntry = null;
    app.over = false;
    app.youSeat = 1;
    app.lastWinner = 0;
    app.lastShapeId = null;
    app.recorded = false;
    app.lossStreak = 0;
    app.winsToWin = C.WINS_TO_WIN;
    const me = (S.name || T('oyun.sen')).toLocaleUpperCase(root.I18N ? root.I18N.dil : 'en');
    const cpuAd = T('oyun.cpu') + ' ' + C.LEVELS[app.level].label;
    app.names = mode === 'cpu' ? [me, cpuAd] : [me, T('oyun.oyuncu', { n: 2 })];
    app.rawNames = mode === 'cpu'
      ? [S.name || T('oyun.sen'), cpuAd]
      : [S.name || T('oyun.oyuncu', { n: 1 }), T('oyun.oyuncu', { n: 2 })];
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
    // GOLD TUR yalnizca MAC yapisi olan modlarda anlamlidir. Tek kisilik mod
    // bir seridir: skor 2-2 olsa bile belirlenecek bir sey yoktur.
    app.gold = app.mode !== 'cpu' && C.isDecider(app.score);
    /* Tabla secimi ORTAK kuraldir (bkz. CONFIG.roundSpec): beraberlik
     * ihtimalinin oldugu turlarda - karar oyununda ve bir onceki tur
     * berabere bittiginde - guvenli havuz kullanilir, normal turlarda
     * sirali olcu ve tam siluet havuzu. */
    app.connect = S.connect;
    app.spec = C.roundSpec(root.Boards, app, Math.random);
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
    const label = app.gold ? T('oyun.gold') : T('oyun.tur', { n: app.roundIndex + 1 });
    const olcu = app.spec.cols + 'x' + app.spec.rows;
    UI.setRound(label + '  ' + olcu + '  ' + connLabel(S.connect), app.spec.name);
    UI.arenaCard(
      app.gold ? T('oyun.goldNot') : label,
      arena.name,
      (app.gold ? T('oyun.sonOyun') + ' ' : '') + app.spec.name + '  ' + olcu);
    UI.status(app.gold ? T('oyun.goldKural') : '');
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
   * Karar Engine.decideLocked'tan gelir; hangi basamakta verildigini
   * ('uzun' / 'adet' / 'sira') gizlemek yaniltici olur. */
  function lockReason(res) {
    if (res.reason === 'uzun') {
      return T('kilit.uzun', { a1: seatName(1), m1: res.p1.max, a2: seatName(2), m2: res.p2.max });
    }
    if (res.reason === 'adet') {
      return T('kilit.esit', { m: res.p1.max, a1: seatName(1), c1: res.p1.count,
                               a2: seatName(2), c2: res.p2.count });
    }
    return T('kilit.sira', { a: seatName(res.winner) });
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
        title: app.mode === 'local'
          ? T('son.oyunAldi', { ad: seatName(winner).toLocaleUpperCase(root.I18N ? root.I18N.dil : 'en') })
          : T(youWon ? 'son.oyunSenAldin' : 'son.oyunCpuAldi'),
        tone: app.mode === 'local' ? '' : (youWon ? 'win' : 'lose'),
        sub: reason || (C.isDecider(app.score)
          ? T('son.gold', { skor: app.score.join('-') })
          : T('son.siradaki')),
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
      label: T(app.mode === 'cpu' ? 'son.seriyiBitir' : 'ortak.anamenu'),
      ghost: true,
      onClick: goHome
    };
  }

  function onRoundDead() {
    stopTimer();
    view.setEnabled(false);
    UI.banner('');

    /* Kilitlenen tur beraberlige birakilmaz: en uzun diziyi kuran alir.
     * KARAR OYUNUNDA (GOLD TUR) tam esitlik bile karara baglanir - orada
     * beraberlik maci sonucsuz birakirdi. */
    const d = root.Engine.decideLocked(app.game, app.gold);
    if (d.winner) {
      const neden = lockReason(d);
      UI.status(neden);
      return onRoundWin(d.winner, null, neden);
    }

    // Gercek beraberlik: bu tabla bir daha atanmaz (bkz. CONFIG.SAFE_POOL).
    C.dropSafe(app.safePool, app.safeEntry);
    app.draws++;
    Sfx.play('draw');
    setTimeout(() => {
      UI.overlay({
        title: T('son.berabere'),
        sub: T('son.beraberlikAciklama', { n: connLabel(S.connect) }),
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
    return T(needsAdGate() ? 'son.devamReklam' : 'son.devam');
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
    const BUY = (x) => x.toLocaleUpperCase(root.I18N ? root.I18N.dil : 'en');
    if (app.mode === 'local') { title = w ? T('son.kazandi', { ad: BUY(seatName(w)) }) : T('son.berabere'); tone = ''; }
    else if (!w) { title = T('son.berabere'); tone = ''; }
    else { title = T(youWon ? 'son.macKazandin' : 'son.macKaybettin'); tone = youWon ? 'win' : 'lose'; }
    Sfx.play(w && (youWon || app.mode === 'local') ? 'match' : 'lose');
    UI.overlay({
      title, tone,
      sub: T('son.ilkGalibiyet', { n: C.WINS_TO_WIN }),
      score: app.score,
      actions: [
        { label: T('son.tekrarOyna'), primary: true, onClick: () => startMatch(app.mode, app.level) },
        { label: T('ortak.anamenu'), ghost: true, onClick: goHome }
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
    UI.status(T('oyun.cpuDusunuyorKisa'));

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
      UI.status(m.depth ? T('cpu.derinlik', { n: m.depth }) : '');
      if (m.col >= 0) doLocalMove(m.col);
    }, wait);
  }

  /* ---------------------------------------------------------------- online */

  /* Bekleme ekraninda GERI SAYIM gosterir; eslesince durur.
   *
   * Sunucu 'queued' ile waitMs gonderir: yapay rakibin devreye girecegi
   * ana kadar kalan sure (bkz. server.js quickmatch). Geri sayim bu sureyi
   * kullanir ki ekran GERCEKTEN olacak seyi gostersin. Sunucu kuyruk boyu
   * guncellemek icin AYNI mesaji IKINCI KEZ waitMs'SIZ de gonderir - bu
   * ikinci mesaj geri sayimi SIFIRLAMAMALI (queueDeadlineKesin bunu onler).
   *
   * EMNIYET KEMERI: sunucu bir sebeple hic cevap vermezse (sessiz kalirsa)
   * ekran sonsuza kadar saymaz. Beklenen sureden bir pay sonra hala
   * eslesme/hata/oda gelmediyse kullaniciya acikca soylenir ve menuye
   * donulur. Olculdu: oda uzerindeyken tekrar aranince sunucu 12 saniye
   * boyunca hicbir sey gondermiyordu, ekran sonsuza kadar sayiyordu. */
  let queueT = null, queueFrom = 0, queueDeadline = 0, queueDeadlineKesin = false, queueSafety = null;
  const QUEUE_VARSAYILAN_MS = 15000;  // sunucu cevabi gelene kadar GECICI tahmin
  const QUEUE_EMNIYET_PAYI_MS = 6000; // beklenen sureden sonra bu kadar daha bekle

  function queueGuvenligiKur() {
    clearTimeout(queueSafety);
    const kalan = Math.max(0, queueDeadline - Date.now());
    queueSafety = setTimeout(onQueueZamanAsimi, kalan + QUEUE_EMNIYET_PAYI_MS);
  }

  function startQueueTicker(waitMs) {
    queueFrom = queueFrom || Date.now();
    if (typeof waitMs === 'number' && waitMs > 0 && !queueDeadlineKesin) {
      // sunucudan gelen GERCEK sure: geri sayim ve emniyet kemeri bundan kurulur
      queueDeadline = Date.now() + waitMs;
      queueDeadlineKesin = true;
      queueGuvenligiKur();
    } else if (!queueDeadline) {
      // sunucu cevabi henuz gelmedi: gecici bir tahminle basla, dogrusu gelince duzelir
      queueDeadline = Date.now() + QUEUE_VARSAYILAN_MS;
      queueGuvenligiKur();
    }
    if (queueT) return;
    const paint = () => {
      const sn = Math.max(0, Math.ceil((queueDeadline - Date.now()) / 1000));
      const el = $('#waiting-text');
      if (el) el.textContent = T('online.rakipAraniyorSn', { sn: sn });
    };
    paint();
    queueT = setInterval(paint, 1000);
  }
  function stopQueueTicker() {
    clearInterval(queueT);
    queueT = null;
    queueFrom = 0;
    queueDeadline = 0;
    queueDeadlineKesin = false;
    clearTimeout(queueSafety);
    queueSafety = null;
  }
  function onQueueZamanAsimi() {
    queueSafety = null;
    if (!queueT) return;   // zaten eslesmis ya da durmus
    stopQueueTicker();
    UI.toast(T('online.ulasilamadi'), 2600, 'bad');
    UI.onlineMode('menu');
  }

  function ensureNet() {
    if (app.net) return app.net;
    const net = root.Net.create();
    app.net = net;

    net.on('state', (s) => {
      if (s === 'bagli') UI.netState(T('online.bagli'), 'ok');
      else if (s === 'baglaniyor') UI.netState(T('online.baglaniyor'));
      else if (s === 'yeniden') UI.netState(T('online.koptu'), 'bad');
      else UI.netState(T('online.yok'), 'bad');
      if (app.mode === 'online' && UI.current === 'game') {
        if (s === 'bagli') UI.toast('');
        else UI.toast(T('online.koptu'), 0, 'bad');
      }
    });
    net.on('gaveup', () => UI.netState(T('online.ulasilamadi'), 'bad'));

    net.on('welcome', (m) => {
      try { sessionStorage.setItem('fourhit.token', m.token); } catch (e) {}
      app.myName = m.name;
    });

    net.on('queued', (m) => startQueueTicker(m && m.waitMs));

    net.on('room', (m) => {
      UI.onlineMode('waiting', { text: T('online.arkadasBekleniyor'), code: m.code });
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
      UI.onlineMode('waiting',
        { text: T('online.rakipBulundu', { kim: (m.names || []).join(' vs ') }) });
    });

    net.on('error', (m) => {
      stopQueueTicker();
      // 'macta' sunucudan metinsiz gelir: metin sozlukten (dort dilde) gelsin
      // diye ayni kod hesap hatalarinda da kullanilan hataMetni'ne verilir.
      const metin = m.code === 'macta' ? root.Account.hataMetni('macta') : (m.message || T('hata.genel'));
      UI.toast(metin, 2600, 'bad');
      UI.onlineMode('menu');
    });

    net.on('start', (m) => (m.watch ? onNetWatch(m) : onNetStart(m)));
    net.on('sync', (m) => onNetSync(m));
    net.on('move', (m) => onNetMove(m));
    net.on('roundEnd', (m) => onNetRoundEnd(m));
    net.on('matchEnd', (m) => onNetMatchEnd(m));
    net.on('rematchStart', () => {
      UI.overlay(null); closeInvite();
      UI.toast(T('rovans.basliyor'), 1600, 'ok');
    });
    net.on('rematchOffer', (m) => showInvite(m.id, m.name || T('rovans.rakip')));
    net.on('rematchPending', (m) => UI.toast(
      T('rovans.mesgul', { ad: m.name || T('rovans.rakip') }), 4200, 'info'));
    net.on('rematchExpired', (m) => {
      closeInvite();
      UI.toast(T(m.reason === 'red' ? 'rovans.red' : 'rovans.dustu'), 3400, 'warn');
    });

    net.on('opponentGone', (m) => {
      app.oppGone = true;
      UI.setGone(app.youSeat === 1 ? 2 : 1, true);
      stopTimer();
      UI.toast(T('online.rakipKoptu', { n: Math.round(m.graceMs / 1000) }), 0, 'warn');
    });
    net.on('opponentBack', () => {
      app.oppGone = false;
      UI.setGone(app.youSeat === 1 ? 2 : 1, false);
      UI.toast(T('online.rakipDondu'), 2000, 'ok');
    });
    net.on('opponentLeft', () => {
      app.oppGone = true;
      UI.toast(T('online.rakipAyrildi'), 2600, 'bad');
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
      UI.toast(T('tour.bugunGirdin'), 3600, 'warn');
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
      UI.toast(T('tour.turnuvaBasladi', { ad: m.bracket.cupName }), 3200, 'ok');
    });

    net.on('watchEnd', (m) => {
      if (!app.watching) {
        /* Izlemiyorduk: bu, reddedilen bir izleme istegi. Sebebi soylenmezse
         * dugme tiklanmamis gibi gorunur. */
        if (m && m.reason === 'macinSuruyor') {
          UI.toast(T('tour.onceKendi'), 3000, 'warn');
        } else if (m && m.reason === 'bitti') {
          UI.toast(T('tour.macBitti'), 2600, 'warn');
        } else if (m && m.reason === 'yok') {
          UI.toast(T('tour.kapandi'), 2600, 'warn');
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
      UI.toast(T('tour.izlemeBitti'), 2200, 'info');
    });

    net.on('tourBracket', (m) => {
      app.tour = app.tour || {};
      app.tour.bracket = m.bracket;
      /* renderTourney() CAGRILIR, Screens.bracket() DOGRUDAN DEGIL.
       *
       * Burada dogrudan Screens.bracket(m.bracket) cagriliyordu ve ikinci
       * parametre (opts) bos gidiyordu: opts.onWatch olmayinca Screens
       * "CANLI IZLE" dugmesini hic basmiyor (bkz. screens.js bracket()).
       * Yani tablo her guncellendiginde - tur acilisi dahil - dugme
       * kayboluyordu; elenen oyuncuya ancak baska bir sebeple tam cizim
       * yapilinca geri geliyordu. "Izleme dugmesi cok gec geliyor"
       * sikayetinin kaynagi buydu. Durum satiri da ayni sekilde
       * guncellenmiyordu. */
      if (UI.current === 'tourney') renderTourney();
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
      UI.toast(T('tour.elendinKisa', { asama: stageName(m.stage) }), 4200, 'bad');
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
        UI.toast(T('tour.bitti', { ad: m.champion || '—' }), 3600, 'info');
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
      if (m.ok === 'claim') UI.toast(T('hesap.korundu'), 3600, 'ok');
      if (m.ok === 'login') UI.toast(T('hesap.girildi', { ad: m.profile.name || '' }), 3200, 'ok');
      if (m.ok === 'pass') UI.toast(T('hesap.sifreDegisti'), 2600, 'ok');
      if (m.ok === 'logout') UI.toast(T('hesap.cikildi'), 3200, 'info');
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
    app.rawNames = (m.names ||
      [T('oyun.oyuncuKucuk', { n: 1 }), T('oyun.oyuncuKucuk', { n: 2 })]).slice();
    app.names = app.rawNames.map((n, i) =>
      (i + 1 === m.you ? T('oyun.sen') : (n || T('rovans.rakip'))).toUpperCase());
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
    /* Asamanin KISA adi (CEYREK / QF / VF / CF): T('tour.' + id + 'Kisa'). */
    const tourSt = app.tourStage ? C.TOURNEY.STAGES[app.tourStage.stage] : null;
    const tourTag = tourSt ? T('tour.' + tourSt.id + 'Kisa') + ' · ' : '';
    UI.setRound(tourTag + (app.gold ? T('oyun.gold') : T('oyun.tur', { n: m.roundIndex + 1 })) + '  ' +
      app.spec.cols + 'x' + app.spec.rows + '  ' + connLabel(app.spec.need),
      /* Tabla adi YEREL sozlukten gelir: sunucuda i18n yoktur, m.boardName
       * her zaman yedek (Turkce) addir ve normalde KULLANILMAZ.
       * Tek istisna surum farki: sunucu bizim tanimadigimiz bir tabla
       * gonderirse decode ad uretemez, ham id'yi buyuk harfe cevirir
       * ("YOKBOYLE") - o durumda sunucunun gercek adi ham id'den iyidir. */
      app.spec.bilinmiyor ? (m.boardName || app.spec.name) : app.spec.name);
    UI.status(app.gold ? T('oyun.goldKural') : '');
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
      app.gold ? T('oyun.goldNot') : T('oyun.tur', { n: m.roundIndex + 1 }),
      arena.name,
      (app.gold ? T('oyun.sonOyun') + ' ' : '') + app.spec.name + '  ' +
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
    UI.status(T('tour.rakipBelirleyen'));
    UI.toast(T('tour.canliIzliyorsun', { kim: (m.names || []).join(' vs ') }), 2800, 'info');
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
    if (!sessiz) UI.toast(T('tour.tabloyaDonuldu'), 1600, 'info');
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
    UI.toast(T('online.donuldu'), 2000, 'ok');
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
      UI.toast(T(m.by === app.youSeat ? 'oyun.sureDoldu' : 'oyun.rakipSureDoldu'),
               2200, 'warn');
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
        ? lockReason({ winner: m.winner, reason: m.reason,
                       p1: { max: m.runs[0], count: (m.counts || [0, 0])[0] },
                       p2: { max: m.runs[1], count: (m.counts || [0, 0])[1] } })
        : (C.isDecider(app.score, winsNeeded())
            ? T('son.gold', { skor: app.score.join('-') })
            : T('son.siradakiHazir'));
      setTimeout(() => UI.overlay({
        title: T(youWon ? 'son.oyunSenAldin' : 'son.oyunRakipAldi'),
        tone: youWon ? 'win' : 'lose',
        sub,
        score: app.score,
        actions: []
      }), 1400);
    } else {
      app.draws = m.draws || app.draws + 1;
      Sfx.play('draw');
      UI.overlay({
        title: T('son.berabere'),
        sub: T('son.beraberlikSira', { n: connLabel(app.netConnect || 4) }),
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
      UI.status(m.winner ? T('son.maciAldi', { ad: seatName(m.winner) || kz })
                         : T('son.berabere'));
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
        title: youWon ? T('son.asamaSenin', { asama: stageName(st.stage) })
                      : T('son.elendin'),
        tone: youWon ? 'win' : 'lose',
        sub: T(youWon ? 'son.tabloyaDon' : 'tour.elendin'),
        score: m.score || app.score,
        actions: []
      });
    }

    UI.overlay({
      title: !m.winner ? T('son.berabere') : T(youWon ? 'son.macKazandin' : 'son.macKaybettin'),
      tone: !m.winner ? '' : (youWon ? 'win' : 'lose'),
      sub: m.forfeit ? T('son.rakipAyrildi') : T('son.ilkGalibiyet', { n: winsNeeded() }),
      score: m.score || app.score,
      actions: [
        {
          label: T('son.rovans'), primary: true, onClick: () => {
            // reklami yalnizca dugmeye BASAN taraf izler
            root.Ads.play(() => {
              app.net.send({ t: 'rematch' });
              UI.toast(T('rovans.gonderildi'), 2400, 'ok');
            });
          }
        },
        { label: T('son.yeniRakip'), onClick: () => findNewOpponent() },
        { label: T('ortak.anamenu'), ghost: true, onClick: goHome }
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

  /* Gun + kisa ay adi, secili dilin kendi tablosundan ("3 Ara" / "3 Dec").
   * Elde ay listesi tutmak dort dilde dort liste demekti; tarayici bunu
   * zaten biliyor. */
  function kisaTarih(d) {
    const dil = root.I18N ? root.I18N.dil : 'en';
    try {
      return new Intl.DateTimeFormat(dil, { day: 'numeric', month: 'short' }).format(d);
    } catch (e) {
      return d.getDate() + '.' + (d.getMonth() + 1);
    }
  }

  function tarih(ts) {
    const d = new Date(ts), now = new Date();
    const hhmm = String(d.getHours()).padStart(2, '0') + ':' +
                 String(d.getMinutes()).padStart(2, '0');
    const gun = (x) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
    const fark = Math.round((gun(now) - gun(d)) / 86400000);
    if (fark === 0) return T('gecmis.bugun', { saat: hhmm });
    if (fark === 1) return T('gecmis.dun', { saat: hhmm });
    return kisaTarih(d) + ' ' + hhmm;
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
      const mod = e.mode === 'cpu' ? T('ayar.tekKisi')
                : e.mode === 'local' ? T('ayar.ikiKisi') : 'Online';
      // Dizilim eki dile gore degisir ("4'LU" yalnizca Turkcede dogru):
      // sayiyi ham birlestirmek yerine connLabel() kullanilir.
      const parts = [mod, connLabel(e.connect || 4), tarih(e.at)];
      if (e.forfeit) parts.push(T('gecmis.hukmen'));
      if (e.mode === 'local') {
        const w = e.score[0] > e.score[1] ? 1 : (e.score[1] > e.score[0] ? 2 : 0);
        const yazi = w ? T('gecmis.kazandi', { n: w }) : T('gecmis.berabere');
        return {
          outcome: 'draw', badge: w ? String(w) : '=',
          title: yazi,
          who: yazi,
          meta: parts.join(' · '),
          score: e.score[0] + ' - ' + e.score[1]
        };
      }
      const who = e.mode === 'cpu'
        ? (T('oyun.cpu') + ' ' + ((C.LEVELS[e.level] || {}).label || '').toUpperCase())
        : (e.opponent || T('rovans.rakip'));
      return {
        outcome: o,
        title: T(o === 'win' ? 'gecmis.galibiyet'
                             : (o === 'lose' ? 'gecmis.maglubiyet' : 'gecmis.berabere')),
        who,
        meta: parts.join(' · '),
        score: mine + ' - ' + theirs
      };
    });
    UI.renderHistory(items, root.History.stats(list),
      { win: T('gecmis.galibiyet'), lose: T('gecmis.maglubiyet'), draw: T('gecmis.berabere') });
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
    return T(need === 6 ? 'oyun.nasilAlti' : 'oyun.nasilDort');
  }

  function openHowto(need) {
    const d = howtoDemo();
    d.setNeed(need);
    $('#howto-title').textContent = connLabel(need) + ' ' + T('oyun.nasil');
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
                    T('oyun.oyuncuKucuk', { n: 1 }), T('oyun.oyuncuKucuk', { n: 2 }));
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
    // Dizilim dugmeleri ("4'LÜ" / "4") dile gore yazilir
    for (const b of document.querySelectorAll('[data-conn-label]')) {
      b.textContent = connLabel(Number(b.dataset.connLabel));
    }
    $('#menu-mode').textContent = T('menu.ozet', {
      n: C.WINS_TO_WIN,
      dizi: connLabel(S.connect)
    });
    $('#sound-btn').textContent = S.muted ? '🔇' : '🔊';
    settingsDemo().setNeed(S.connect);
    settingsDemo().setColor(C.colorById(S.color));
    UI.renderSwatches('#swatches', C.PIECE_COLORS, S.color, 'color');
    UI.renderMyColor('#versus', C.colorById(S.color), T('ayar.seninRengin'));
    const ni = $('#settings-name');
    if (ni && document.activeElement !== ni) ni.value = S.name || '';
  }

  function applySetting(key, value) {
    if (key === 'connect') {
      S.connect = value === '6' ? 6 : 4;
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
          if (r && r.ok) UI.toast(T('ayar.hatirlatmaAcildi', { saat: saat }), 2600, 'ok');
          else {
            // Izin verilmediyse ayari geri al: acik gorunen ama calismayan
            // bir anahtar, kapali anahtardan kotudur.
            S.hatirlatma = 0;
            C.save(S);
            renderSettings();
            UI.toast(T('ayar.izinYok'), 2800, 'warn');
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
    app.net.send({ t: 'quickmatch', connect: S.connect, color: S.color });
    app.mode = null;
    app.over = true;
    bg.setMode('menu');
    applyArena(C.LOBBY);
    UI.show('online');
    UI.onlineMode('waiting', { text: T('online.rakipAraniyor') });
    startQueueTicker();
  }

  function showInvite(id, name) {
    app.inviteId = id;
    $('#invite-sub').textContent = T('rovans.istiyor', { ad: name });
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
      UI.toast(T('odul.puanKazandin', { n: r.gain, sebep: xpAdi(r.reason) }).replace(/ — $/, ''), 1800, 'ok');
    }
    refreshCareerChip();
    return r;
  }

  /* Puan sebeplerinin oyuncuya gosterilen adlari. */
  const XP_ADI = {
    oyun: 'sebep.oyun',
    cpu: 'sebep.cpu',
    onlineKazan: 'sebep.onlineKazan',
    onlineKayip: 'sebep.onlineKayip',
    turnuvaKatil: 'sebep.turnuvaKatil',
    turnuvaCeyrek: 'sebep.turnuvaCeyrek',
    turnuvaYari: 'sebep.turnuvaYari',
    turnuvaSampiyon: 'sebep.turnuvaSampiyon'
  };
  function xpAdi(r) { return XP_ADI[r] ? T(XP_ADI[r]) : (r || ''); }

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
    const metin = adet > 1
      ? T('paylas.kupaKez', { ad: cup.name, n: adet })
      : T('paylas.kupa', { ad: cup.name });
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
    if (user.length < 3) return UI.toast(T('hesap.adGerek'), 2600, 'warn');
    if (pass.length < 4) return UI.toast(T('hesap.sifreGerek'), 2600, 'warn');
    root.Screens.accountBusy(true);
    ensureNet().send({ t: 'accountClaim', user: user, pass: pass });
    accClear(['#acc-pass']);
  }

  function accLogin() {
    const user = accField('#acc-luser').trim(), pass = accField('#acc-lpass');
    if (!user || !pass) return UI.toast(T('hesap.ikisiGerek'), 2600, 'warn');
    root.Screens.accountBusy(true);
    ensureNet().send({ t: 'accountLogin', user: user, pass: pass });
    accClear(['#acc-lpass']);
  }

  function accPass() {
    const eski = accField('#acc-old'), yeni = accField('#acc-new');
    if (!eski || yeni.length < 4) return UI.toast(T('hesap.sifreIkisi'), 3000, 'warn');
    root.Screens.accountBusy(true);
    ensureNet().send({ t: 'accountPass', old: eski, pass: yeni });
    accClear(['#acc-old', '#acc-new']);
  }

  /* Cikis ilerlemeyi SILMEZ, yalnizca bu cihazi hesaptan ayirir. Yine de
   * geri donusu kullanici adi + sifre gerektirdigi icin onay sorulur. */
  function accLogout() {
    const bilgi = root.Account.info();
    if (!bilgi.korumali) return UI.toast(T('hesap.konukCikis'), 2600, 'warn');
    if (!confirm(T('hesap.cikisOnay'))) return;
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
        UI.toast(T('kol.sende', { ad: c.name, n: it.count }), 2600, 'ok');
        return;
      }
      const d = root.Profile.nextChanceFor(c.day);
      const bugun = d.toDateString() === new Date().toDateString();
      UI.toast(bugun ? T('kol.bugun', { ad: c.name })
                     : T('kol.siradaki', { ad: c.name, tarih: kisaTarih(d) }), 3200, 'info');
    });
  }

  /* ------------------------------------------------------------------ dil
   *
   * Dil secimi iki yerde durur: giris (ad) ekraninda ve ayarlarda. Ikisi de
   * ayni listeden - I18N.DILLER - kurulur, boylece yeni bir dil eklemek tek
   * yerde degisiklik demektir.
   *
   * Dil degisince TEK BIR cagriyla her sey tazelenir: data-i18n tasiyan
   * ogeleri I18N.uygula yeniler, JS'in urettigi ekranlari asagidaki
   * dilDegisti tazeler. */
  function dilSeciciKur(id) {
    const kok = $('#' + id);
    if (!kok || !root.I18N) return;
    kok.textContent = '';
    for (const d of root.I18N.DILLER) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'dil-btn' + (d.kod === root.I18N.dil ? ' secili' : '');
      b.dataset.dil = d.kod;
      b.setAttribute('lang', d.kod);
      b.setAttribute('aria-pressed', d.kod === root.I18N.dil ? 'true' : 'false');
      b.appendChild(el2('span', 'dil-kod', d.bayrak));
      b.appendChild(el2('span', 'dil-ad', d.ad));
      b.addEventListener('click', () => root.I18N.sec(d.kod));
      kok.appendChild(b);
    }
  }

  function el2(t, c, x) {
    const n = document.createElement(t);
    if (c) n.className = c;
    if (x !== undefined) n.textContent = x;
    return n;
  }

  /* Dil degisti: isaretli ogeleri I18N zaten yeniledi; burada JS'in CIZDIGI
   * ekranlar tazelenir. Hangi ekranda oldugumuz onemli - gorunmeyen ekrani
   * bosuna cizmeyiz, zaten ekrana gelirken yeniden cizilir. */
  function dilDegisti() {
    for (const id of ['dil-ad', 'dil-ayar']) dilSeciciKur(id);
    renderSettings();
    refreshCareerChip();
    switch (UI.current) {
      case 'tourney': renderTourney(); break;
      case 'career':  renderCareer();  break;
      case 'history': renderHistory(); break;
      case 'account': renderAccount(); break;
      case 'board':   renderBoard();   break;
      case 'cups':    renderCups();    break;
    }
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
        UI.toast(T('tour.macAciliyor'), 1600, 'info');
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
        ? T('tour.kazandinSen')
        : T('tour.bitti', { ad: v.champion >= 0 ? v.entrants[v.champion].name : '—' });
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
            ? T('tour.elendinIzle', { n: canli })
            : T('tour.elendinBekle');
        }
      }
    }

    const ms = v.rounds[v.stage] || [];
    const mine = ms.findIndex(m => m.a === me || m.b === me);
    if (mine < 0) return T('tour.siradakiTur');

    const m = ms[mine];
    if (!m.done) return T(m.live ? 'tour.macinBasladi' : 'tour.macinHazir');

    // kendi macimi kazandim: bu turdaki OBUR maclar rakibimi belirleyecek
    const bekleyen = ms.filter(x => !x.done).length;
    if (bekleyen > 0) {
      return T('tour.rakipBelliDegil', { tur: stageName(v.stage), n: bekleyen });
    }
    return T('tour.turTamam');
  }

  /* Turnuvada her tur kendi puanini verir; finali kazanmak ayrica kupa.
   * Miktari SUNUCU hesaplar ve 'xp' mesajiyla bildirir (bkz. server.js
   * onTourMatchEnd / finishTour), bu yuzden burada tablo tutulmaz. */
  function stageName(stage) {
    const st = C.TOURNEY.STAGES[stage];
    return st ? T('tour.' + st.id) : T('ortak.tur');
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
        ? T('tour.toplaniyor', { kisi: kisi, hedef: toplam })
        : T('tour.kuruluyor');
      el.appendChild(d);
      const n = document.createElement('span');
      n.className = 'bekle-not';
      n.textContent = T(kalan > 0 ? 'tour.toplaniyorNot' : 'tour.eslesmeler');
      el.appendChild(n);
      if (kalan <= 0) stopTourCountdown();
    };

    ciz();
    tourT = setInterval(ciz, 250);
  }

  function tourJoin() {
    const net = ensureNet();
    if (!root.Profile.canEnter()) {
      UI.toast(T('tour.hakBitti',
               { sure: root.Screens.sureMetni(root.Profile.msToTomorrow()) }), 3400, 'warn');
      return;
    }
    net.send({ t: 'tourJoin' });
    root.Screens.tourneyMode('waiting');
    $('#tourney-waiting-text').textContent = T('tour.kuruluyor');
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
        ? T('tepki.doldu')
        : T('tepki.bekle', { sn: Math.ceil(root.Reactions.COOLDOWN_MS / 1000) }),
        1800, 'warn');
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

  /* ----------------------------------------------- SUTUN SECICI
   *
   * Eskiden tablaya dokunuldugu AN tas dusuyordu. Telefonu tutarken parmagin
   * kenara degmesi hamleyi yakiyordu ve geri alinamiyordu. Akis artik iki
   * asamali:
   *
   *   1. tablaya dokunus            -> o sutun SECILIR (vurgu, cerceve,
   *                                    hayalet tas ve nabiz gibi atan halka)
   *   2. AYNI sutuna ikinci dokunus -> tas birakilir
   *   3. BASKA sutuna dokunus       -> secim oraya TASINIR, tas dusmez
   *   4. parmak basiliyken surukleme-> secim parmagin altina tasinir, ama
   *                                    birakma onayi IPTAL olur; onay her
   *                                    zaman ayri bir dokunusla verilir ki
   *                                    yanlislikla kayan parmak hamle olmasin
   *
   * TEK KURAL: "dokunulan sutun ZATEN secili ise birak, degilse sec."
   *
   * FAREDE DAVRANIS DEGISMEZ. Imlec sutunun uzerinde gezerken pointermove o
   * sutunu zaten secili yapar, bu yuzden tiklama birinci kurala takilir ve
   * tas TEK TIKLA duser - masaustunde fazladan tiklama olmaz.
   *
   * Secim ayri bir degiskende DEGIL view.hover uzerinde tutulur. Boylece
   * hamleden ve sira degisiminden sonra calisan MEVCUT temizlikler
   * (view.setHover(-1), view.setEnabled(false)) secimi de temizler; unutulup
   * takili kalabilecek ikinci bir durum olusmaz. */
  let basiliId = -1;            // su an basili olan isaretcinin kimligi
  let birakmaOnayi = false;     // bu basis zaten secili sutunun ONAYI mi
  let secimIpucuVerildi = false;  // ipucu balonu acilista BIR KEZ gosterilir

  function sutunSec(col, dokunarak) {
    if (view.hover === col) return;
    view.setHover(col, true);
    Sfx.play('hover');
    N.titret('tas');
    // Ipucu yalnizca PARMAKLA secimde anlamli: farede tek tik zaten birakir.
    if (dokunarak && !secimIpucuVerildi) {
      secimIpucuVerildi = true;
      UI.toast(T('oyun.sutunSecildi'), 2400);
    }
  }

  function tasiBirak(col) {
    if (!isHumanTurn() || app.busy) return;
    if (col < 0 || col !== view.hover) return;   // parmak baska yere kaymis
    // Sutun secildikten SONRA dolmus olabilir (online'da rakip oynar):
    // onay aninda bir daha bakilir.
    if (root.Engine.landingRow(app.game, col) < 0) { UI.toast(T('oyun.sutunDolu'), 1400, 'warn'); return; }
    if (app.mode === 'online') {
      app.net.send({ t: 'move', col });
      view.setEnabled(false);
      view.setHover(-1);
    } else {
      doLocalMove(col);
    }
  }

  canvas.addEventListener('pointermove', (e) => {
    if (!isHumanTurn() || app.busy) { view.setHover(-1); return; }
    const col = colFromEvent(e);
    if (e.pointerId === basiliId) {
      // basili surukleme: secim parmagin altina tasinir, onay iptal olur
      if (col >= 0 && col !== view.hover && root.Engine.landingRow(app.game, col) >= 0) {
        birakmaOnayi = false;
        sutunSec(col, e.pointerType !== 'mouse');
      }
      return;
    }
    if (e.pointerType === 'mouse') view.setHover(col);   // masaustu onizlemesi
  });

  canvas.addEventListener('pointerleave', (e) => {
    /* Dokunmatikte parmak kalkinca da pointerleave gelir. Secim burada
     * silinirse ikinci dokunus asla "ayni sutun" olamaz ve tas HIC
     * birakilamaz. Bu yuzden yalnizca FARE tabladan cikinca temizlenir. */
    if (e.pointerType === 'mouse') view.setHover(-1);
  });

  canvas.addEventListener('pointerdown', (e) => {
    Sfx.unlock();
    basiliId = -1;
    birakmaOnayi = false;
    if (!isHumanTurn() || app.busy) return;
    const col = colFromEvent(e);
    if (col < 0) return;
    if (root.Engine.landingRow(app.game, col) < 0) { UI.toast(T('oyun.sutunDolu'), 1400, 'warn'); return; }
    basiliId = e.pointerId;
    birakmaOnayi = (view.hover === col);
    if (!birakmaOnayi) sutunSec(col, e.pointerType !== 'mouse');
  });

  /* Tas parmak KALKINCA birakilir, basinca degil: boylece yanlislikla
   * degen parmak kaydirilarak secimden vazgecilebilir. */
  canvas.addEventListener('pointerup', (e) => {
    if (e.pointerId !== basiliId) return;
    basiliId = -1;
    if (!birakmaOnayi) return;            // bu dokunus yalnizca SECTI
    birakmaOnayi = false;
    tasiBirak(colFromEvent(e));
  });

  canvas.addEventListener('pointercancel', (e) => {
    if (e.pointerId !== basiliId) return;
    basiliId = -1;
    birakmaOnayi = false;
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
        if (!setName($('#settings-name').value)) return UI.toast(T('ad.uyari'), 1800, 'warn');
        renderSettings();
        return UI.toast(T('ayar.adKaydedildi'), 1800, 'ok');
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
        UI.toast(T('gecmis.silindi'), 1800, 'ok');
        return;
      case 'howtoOpen': return openHowto(app.game ? app.game.need : S.connect);
      case 'howtoClose': return closeHowto();
      case 'quickmatch':
        ensureNet().send({ t: 'quickmatch', connect: S.connect, color: S.color });
        UI.onlineMode('waiting', { text: T('online.rakipAraniyor') });
        startQueueTicker();
        return;
      case 'createRoom':
        ensureNet().send({ t: 'createRoom', connect: S.connect, color: S.color });
        return UI.onlineMode('waiting', { text: T('online.odaKuruluyor') });
      case 'joinRoom': {
        const code = ($('#room-code').value || '').toUpperCase().trim();
        if (code.length < 4) return UI.toast(T('online.kodGir'), 1800, 'warn');
        ensureNet().send({ t: 'joinRoom', code, color: S.color });
        return UI.onlineMode('waiting', { text: T('online.odayaKatiliniyor') });
      }
      case 'cancelQueue':
        stopQueueTicker();
        if (app.net) app.net.send({ t: 'leave' });
        return UI.onlineMode('menu');
      case 'copyCode': {
        const code = $('#code-value').textContent;
        if (navigator.clipboard) navigator.clipboard.writeText(code).then(() => UI.toast(T('online.kodKopyalandi'), 1600, 'ok'));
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
  /* DIL EN BASTA kurulur: bundan sonrasinda cizilen her sey - dugme
   * ikonlari, ayarlar, kariyer rozeti - dogru dilde dogar. Secim daha once
   * yapilmadiysa cihazin dili ve saat dilimi bakilir; hicbiri tutmazsa
   * oyunun ana dili olan Ingilizce kalir (bkz. i18n.js/algila). */
  if (root.I18N) {
    root.I18N.kur();
    root.I18N.degisince(dilDegisti);
    for (const id of ['dil-ad', 'dil-ayar']) dilSeciciKur(id);
  }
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
