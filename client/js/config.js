/* FourHit - oyun yapilandirmasi
 *
 * Tum tablalarda SUTUN SAYISI TEKTIR (5 / 7 / 9) -> her tablanin gercek bir
 * merkez sutunu vardir, bu yuzden "CPU basliyorsa" kurgusu her zaman tutarlidir.
 *
 * Tablalar duz dikdortgen degildir: her tur, o sutun sayisina ait SILUET
 * havuzundan dogrulanmis bir sekil secilir. Tablanin ortasinda doldurulamayan
 * delik bulunmaz; sekil yalnizca tablanin disa vuran bicimini degistirir.
 */
(function (root, factory) {
  const m = factory();
  if (typeof module === 'object' && module.exports) module.exports = m;
  else root.CONFIG = m;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  /* ---------------- ekrana cikan arena adlari ----------------
   *
   * Arena adi her turun basinda arena kartinda yazilir (bkz. main.js
   * refreshHud -> UI.arenaCard), yani oyuncunun online macta GORDUGU ilk
   * yazilardan biridir. Ad sozlukten gelir.
   *
   * config.js hem tarayicida hem Node'da (sunucu, testler) yuklenir; Node
   * tarafinda i18n YOKTUR ve YEDEK ad doner. id alanlarina DOKUNULMAZ:
   * kayitli ayarlar ve ag mesajlari id'lere baglidir. */
  const KOK = (typeof self !== 'undefined') ? self
            : (typeof globalThis !== 'undefined') ? globalThis : {};

  function cevir(anahtar, yedek) {
    const T = KOK.T;
    if (!anahtar || typeof T !== 'function') return yedek;
    const m = T(anahtar);
    // T() eksik anahtarda anahtarin kendisini dondurur; o ekrana cikmasin.
    return (m && m !== anahtar) ? m : yedek;
  }

  /* Nesneye, her okunusunda o anki dilde ad veren bir 'name' alani takar.
   * Dil oyun acikken degisebilir; sabit bir dize takilsaydi arena karti
   * eski dilde kalirdi. */
  function adli(nesne, anahtar, yedek) {
    Object.defineProperty(nesne, 'name', {
      enumerable: true, configurable: true,
      get() { return cevir(anahtar, yedek); }
    });
    return nesne;
  }

  /* TABLA DONGUSU (tum modlar icin ayni).
   *
   * Mac "ilk 3 galibiyet" ile biter; sabit tur sayisi yoktur. Her oyunda sirada
   * bir sonraki olcu gelir, liste bitince basa doner.
   *
   * Olculer SUTUN x SATIR olarak dusunulmustur: sutun sayisi en fazla 8'de
   * tutulur, zorluk SATIR ekleyerek artar. Telefon ekrani dar oldugu icin
   * sutun eklemek hucreleri kucultur; satir eklemek kucultmez.
   *   390 px genislikte hucre boyu:  9 sutun -> 41 px,  8 sutun -> 46 px,
   *                                  7 sutun -> 52 px
   *
   * Not: 8 sutunlu tablalarda tek bir orta sutun yoktur (ortada iki sutun
   * bulunur), bu yuzden acilis avantaji 7 sutunlu tablalardakinden farklidir.
   */
  const BOARDS = [
    { cols: 7, rows: 8 },
    { cols: 7, rows: 9 },
    { cols: 7, rows: 10 },
    { cols: 8, rows: 8 },
    { cols: 8, rows: 9 },
    { cols: 8, rows: 10 }
  ];

  const MODES = {
    // Turkce etiket; diger dillerde yalnizca sayi kullanilir (bkz. main.js/connLabel)
    4: { connect: 4, label: "4'LÜ", rounds: BOARDS },
    6: { connect: 6, label: "6'LI", rounds: BOARDS }
  };

  const LEVELS = {
    easy:   { id: 'easy',   label: 'KOLAY', depth: 2,  randomness: 0.25, timeMs: 150 },
    medium: { id: 'medium', label: 'ORTA',  depth: 8,  randomness: 0.05, timeMs: 400 },
    hard:   { id: 'hard',   label: 'ZOR',   depth: 60, randomness: 0,    timeMs: 950 },
    /* ULTRA: ZOR ile AYNI depth, yalnizca timeMs buyutulur.
     *
     *   timeMs 950 -> 2700: TEK kaldirac budur, OLCULDU: ayni ara konumda
     *   ULTRA ~2.3 kat daha fazla dugum tarar ve 1-2 hamle daha derine
     *   iner (bkz. rapor). Tam oyun olcumunde de (ZOR'a karsi, 6 oyun)
     *   yalnizca timeMs'i arttirmak 5-1 kazandirdi.
     *
     *   depth BILEREK 60'TA BIRAKILDI - 100'e cikarilmisti ama OLCUM bunun
     *   YANLIS oldugunu gosterdi: "depth tavanina hic ulasilmiyor" varsayimi
     *   YALNIZCA orta oyun icin dogruydu. Oyunun SONUNA dogru, konum
     *   "olu"ye yaklasip (Engine.isDead) skor 0'da sikisinca (ne WIN ne de
     *   -WIN), iteratif derinlesmenin TEK erken-cikis sarti olan "kesin
     *   sonuc bulundu" (bestScore >= WIN-100) HICBIR ZAMAN tetiklenmez -
     *   donus/berabere icin esdeger bir erken-cikis YOKTUR. Sonuc: boyle
     *   konumlarda arama depth tavanina KADAR (ya da zaman asimina kadar)
     *   durmadan ayni "0" sonucunu tekrar tekrar kanitlar. OLCULDU: 3
     *   tam oyunun birinde (kilitle biten oyun) ZOR'un kendisi 40 hamlenin
     *   15'inde TAM OLARAK depth 60'a ulasti (diger iki oyun, kesin
     *   kazanmayla bitti, HIC ulasmadi - bkz. olcum). depth'i 100'e
     *   cikarmak bu konumlarda aramayi daha da UZUN SURE bos yere
     *   dondurur ve hangi iterasyonun sonucunun kullanilacagini (ve
     *   esit-degerli hamleler arasi rastgele secimi) degistirir - bu,
     *   coordinator'in olctugu "d100 ZOR'a karsi daha zayif" sonucunun
     *   acikca GOZLENEN sebebidir. Bu bir TASARIM BOSLUGU (donus/berabere
     *   icin erken-cikis yok) - ZOR'u da etkiler, ayri bir karar; burada
     *   DUZELTILMEDI. ULTRA bu yuzden depth'i ARTIRMAZ, yalnizca timeMs'i.
     *
     * randomness 0'da kaldi: ZOR'da da sifirdi, daha da dusurulemez. */
    ultra:  { id: 'ultra',  label: 'ULTRA', depth: 60,  randomness: 0,    timeMs: 2700 }
  };

  /* Degistirilebilir ayarlar (menudeki AYARLAR ekrani).
   *
   * KILITLENME AYARI YOKTUR - bilerek kaldirildi. Eskiden burada bir 'lock'
   * ayari duruyordu ve varsayilan degeri ('replay') kilitlenen turu
   * BERABERLIGE birakiyordu. Beraberlik istenmiyor; kural artik ayar degil,
   * oyunun sabit kurali: kilitlenen turu EN UZUN DIZIYI kuran alir
   * (bkz. Engine.decideLocked). Secenek birakmak, kurali tek dokunusla
   * yeniden ihlal edilebilir yapardi. */
  const DEFAULTS = {
    connect: 4,          // 4 (varsayilan) veya 6
    name: '',            // oyuncu adi (ilk aciliste bir kez sorulur)
    color: 'altin',      // 1. oyuncunun tas rengi (PIECE_COLORS id'si)
    color2: 'mor',       // 2. oyuncunun rengi (yalnizca iki kisilik modda)
    muted: false,
    // Gunluk turnuva hatirlatmasinin saati; 0 = kapali.
    // Yalnizca uygulama surumunde kullanilir (yerel bildirim).
    hatirlatma: 0
  };

  const STORE = 'fourhit.settings';

  /* Alti tas rengi ve her birinin RAKIP rengi.
   *
   * Eslesmeler elle secildi, ton farkina birakilmadi: iki acik mor tonu
   * (orkide/lavanta) ton cemberinde uzak gorunuyor ama ekranda birbirine
   * benziyordu. Kurallar:
   *   - her cift hem TON hem PARLAKLIK olarak ayrisir
   *   - kirmizi-yesil ciftinden kacinilir (en yaygin renk korlugu bunu karistirir)
   *   - eslesme karsiliklidir: A'nin rakibi B ise B'nin rakibi de A'dir
   */
  const PIECE_COLORS = [
    { id: 'altin',   name: 'ALTIN',   rival: 'mor',     main: '#ffc93c', light: '#fff0b0', dark: '#9a6a00' },
    { id: 'okyanus', name: 'OKYANUS', rival: 'mercan',  main: '#22d3ee', light: '#b6f3ff', dark: '#0b6b7e' },
    { id: 'mercan',  name: 'MERCAN',  rival: 'okyanus', main: '#ff4d6d', light: '#ffc2cd', dark: '#8f0523' },
    { id: 'yosun',   name: 'YOSUN',   rival: 'gumus',   main: '#4ade80', light: '#c6f6d5', dark: '#14663a' },
    { id: 'mor',     name: 'MOR',     rival: 'altin',   main: '#c15cff', light: '#f0d6ff', dark: '#6a1fb8' },
    { id: 'gumus',   name: 'GUMUS',   rival: 'yosun',   main: '#dfe7f5', light: '#ffffff', dark: '#5f6b84' }
  ];

  function load() {
    const s = Object.assign({}, DEFAULTS);
    try {
      const raw = localStorage.getItem(STORE);
      if (raw) Object.assign(s, JSON.parse(raw));
    } catch (e) { /* localStorage kapali olabilir */ }
    if (s.connect !== 6) s.connect = 4;
    // Eski kurulumlarda kayitli 'lock' ayari olabilir. Artik boyle bir ayar
    // yok: kayitli deger ne olursa olsun atilir, kural sabittir.
    delete s.lock;
    s.name = (s.name || '').toString().trim().slice(0, 16);
    if (!PIECE_COLORS.some(c => c.id === s.color)) s.color = DEFAULTS.color;
    if (!PIECE_COLORS.some(c => c.id === s.color2)) s.color2 = DEFAULTS.color2;
    s.hatirlatma = [0, 20, 21].includes(s.hatirlatma | 0) ? (s.hatirlatma | 0) : 0;
    return s;
  }

  function save(s) {
    try { localStorage.setItem(STORE, JSON.stringify(s)); } catch (e) {}
    return s;
  }

  const CONFIG = {
    MODES,
    LEVELS,
    DEFAULTS,
    load, save,
    modeFor(connect) { return MODES[connect === 6 ? 6 : 4]; },
    WINS_TO_WIN: 3,           // ilk 3 galibiyete ulasan maci kazanir (3-5 oyun)
    TURN_SECONDS: 10,         // hamle basina sure
    DROP_MS: 420,             // tas dusme animasyonu suresi
    RECONNECT_GRACE_MS: 15000,
    WS_PATH: '/ws',

    /* KURTARMA KANALI (bkz. client/js/net.js).
     *
     * Paketlenmis surumlerde sunucunun adresi uygulamanin ICINE gomulur
     * (mobil/hazirla.mjs). Sunucunun IP'si degisirse kurulu her surum
     * baglanamaz hale gelir ve tek care yeni bir magaza surumudur. Bunu
     * onlemek icin depoda acik duran sunucu.json okunabilir: IP degisince
     * O TEK DOSYAYI guncellemek kurulu butun surumleri kurtarir.
     *
     * Dosya ACILISTA OKUNMAZ. Once gomulu adres denenir; kesif yalnizca
     * baglanti ISRARLA kurulamayinca devreye girer. Nedeni: acilista
     * uzaktan dosya cekmek her acilisa gecikme ekler ve GitHub
     * erisilemezken CALISAN uygulamayi bozar. Kurtarma kanalinin yeri
     * yalnizca zaten bozuk olan durumdur. */
    KESIF_URL: 'https://raw.githubusercontent.com/s3rel/fourhit/main/sunucu.json',
    KESIF_ESIK: 3,              // kac basarisiz denemeden SONRA kesif denensin
    KESIF_ZAMAN_ASIMI_MS: 5000, // kesif istegi bu surede donmezse iptal

    /* Reklam kapilari. ADS_PROVIDER yoksa yer tutucu oynatici kullanilir
     * (bkz. client/js/ads.js). */
    AD_SECONDS: 5,            // yer tutucu reklamin suresi
    LOSS_STREAK_AD: 2,        // tek kisilikte ust uste bu kadar yenilince reklam
    REMATCH_TTL_MS: 300000,   // rovans istegi 5 dk sonra duser

    /* Hizli eslesme: gercek rakip aranir, bulunamazsa EN ZOR seviyede bir
     * yapay rakip atanir.
     *
     * Bekleme suresi SABIT DEGIL. Her maci tam 18. saniyede bulmak, rakibin
     * nereden geldigini ele veriyordu: gercek eslesmeler duzenli araliklarla
     * olmaz. Simdi sure her aramada 12-18 saniye arasindan rastgele secilir.
     *
     * Secilen sure RAKIBIN HAZIR OLDUGU ana kadar olan TOPLAM suredir; son
     * BOT_JOIN_DELAY_MS'i yapay rakibin odaya girisine ayrilir. Boylece
     * tavan her kosulda 18 saniyedir. Arama bitmeden gercek bir oyuncu
     * gelirse yine o onceliklidir. */
    MATCH_WAIT_MS: [12000, 18000],
    BOT_JOIN_DELAY_MS: 900,
    BOT_ENABLED: true,
    BOT_LEVEL: 'hard',
    BOT_THINK_MS: 800,        // sunucudaki arama butcesi
    BOT_DELAY_MS: [1200, 3400],   // hamleyi gonderme gecikmesi (insan hissi)

    /* IKI BOTUN oynadigi mac (turnuva tablosunda canli izlenen mac).
     *
     * Burada bir kez YANLIS karar verildi: "izleyen biri bekliyor, o halde
     * hizli oynasinlar" denip gecikme 320-760 ms'e indirilmisti. Sonuc,
     * izleyicinin ilk saniyede fark ettigi bir seydi - tas tas ustune
     * duser, iki taraf da hic duraklamaz, ekranda iki insan degil iki
     * makine oynar. Izleyici maci BEKLEMEZ, SEYREDER; seyredilen seyin
     * inandirici olmasi hizli bitmesinden onemli.
     *
     * Bu yuzden tempo artik insan ritmini taklit eder ve asil is
     * DEGISKENLIKTE: duz bir araliktan cekilen sure hala makine gibi
     * durur. Uc kip var:
     *   - SNAP: zorunlu cevap, dusunmeden oynanir
     *   - normal: olagan hamle
     *   - LONG: kritik pozisyon, oyuncu duraklar
     * Ustune her bot kendi TEMPO carpanini alir (bkz. server.js
     * openBotRoom): biri hizli, oburu agir oynar - iki ayri insan gibi.
     *
     * Tavan TURN_SECONDS'in ALTINDA kalmali: sayac dolarsa sunucu rastgele
     * bir hamle oynatir (bkz. server.js onTimeout) ve guclu bir rakibin
     * birden sacma oynamasi izleyiciye tuhaf gorunur. En kotu hal
     * 5200 x 1.28 = 6,7 sn; 10 sn'lik sayacta ~3,3 sn pay kalir. */
    WATCH_DELAY_MS:     [900, 2600],   // olagan hamle
    WATCH_SNAP_CHANCE:  0.16,          // zorunlu/aciksecik cevap orani
    WATCH_SNAP_MS:      [450, 900],
    WATCH_LONG_CHANCE:  0.16,          // uzun dusunme orani
    WATCH_LONG_MS:      [3400, 5200],
    WATCH_TEMPO:        [0.80, 1.28],  // bot basina kisisel tempo carpani

    /* ------------------------------------------------------------ turnuva
     *
     * Gunde tek hakli, sekiz kisilik eleme turnuvasi:
     *   CEYREK FINAL -> YARI FINAL -> FINAL
     *
     * Ceyrek ve yari kisa maclardir (2 galibiyet); FINAL uzundur (3 galibiyet),
     * boylece sampiyonluk kolay dusmez. Tamamini oynamak yaklasik 10-15 dk
     * surer - bir gunluk oturum icin dogru uzunluk.
     *
     * Sekiz kisilik tablo ANINDA dolar: o an turnuva arayan gercek oyuncular
     * rastgele yerlestirilir, bos kalan koltuklara 500 kisilik kadrodan
     * (server/roster.js) oyuncu oturur. Oyuncu hicbir zaman beklemez.
     *
     * Zorluk tur tur artar: ceyrekte rakip hata yapabilir, finalde yapmaz.
     */
    TOURNEY: {
      SIZE: 8,
      STAGES: [
        { id: 'ceyrek', name: 'CEYREK FINAL', short: 'CEYREK', wins: 2 },
        { id: 'yari',   name: 'YARI FINAL',   short: 'YARI',   wins: 2 },
        { id: 'final',  name: 'FINAL',        short: 'FINAL',  wins: 3 }
      ],
      /* Tabloyu doldurmadan once gercek oyuncu beklenir. Olculdu: katilma
       * aninda ilk maca kadar gecen sure 8,7 saniyeydi ve ekranda hicbir
       * geri bildirim yoktu - bu yuzden "cok bekliyor" hissi veriyordu.
       * Simdi geri sayim gosteriliyor ve sure iki yerden sinirli. */
      FILL_WAIT_MS: 6000,        // sekiz kisi toplanmazsa beklenen sure
      FILL_MAX_MS: 12000,        // MUTLAK tavan: ne olursa olsun bu suredeki
                                 // en gec anda tablo kurulur (bekci zamanlayici)
      START_DELAY_MS: 700,       // tablo ekrana gelince ilk macin acilmasi
                                 // (1800 ms idi; bekleme gereksiz uzuyordu)
      BREAK_MS: 4500,            // turlar arasi ara (tablo guncellenir)
      SIM_MS: [1200, 3200],      // tablodaki diger maclarin sonuclanma suresi
      /* Rakip gucu tur tur artar (ai.js seviye ayarlari). */
      FOE: [
        { depth: 10, randomness: 0.08, timeMs: 500 },   // ceyrek
        { depth: 14, randomness: 0.03, timeMs: 650 },   // yari
        { depth: 60, randomness: 0,    timeMs: 900 }    // final: tam guc
      ]
    },

    /* Tepki kiti frenleri. Sunucu bunlari bagimsiz uygular; istemci yalnizca
     * dugmeyi kapatir (bkz. client/js/reactions.js). */
    REACT_COOLDOWN_MS: 2500,
    REACT_MAX_PER_GAME: 12,

    /* Oyuncunun secebilecegi tas renkleri. Alti renk ton cemberine esit
     * dagitildi, boylece ikisi birbirine benzemez. Secilen renk mac boyunca
     * sabit kalir: oyuncunun kimligidir. */
    PIECE_COLORS,

    colorById(id) {
      return this.PIECE_COLORS.find(c => c.id === id) || this.PIECE_COLORS[0];
    },

    /* Secilen rengin rakip rengi. Eslesme karsiliklidir. */
    opponentOf(id) {
      const mine = this.colorById(id);
      return this.PIECE_COLORS.find(c => c.id === mine.rival) ||
             this.PIECE_COLORS.find(c => c.id !== mine.id);
    },

    /* [1. oyuncunun rengi, 2. oyuncunun rengi] */
    colorPair(myId, oppId) {
      const mine = this.colorById(myId);
      let theirs = oppId ? this.colorById(oppId) : this.opponentOf(mine.id);
      if (theirs.id === mine.id) theirs = this.opponentOf(mine.id);
      return [mine, theirs];
    },

    /* Her tur kendi mekaninda gecer: zemin, tabla malzemesi ve ortam isigi
     * degisir. Mac boyunca ucu de gorulur, boylece hicbir tur oncekine
     * benzemez. */
    ARENAS: [
      {
        id: 'derin', adAnahtar: 'mekan.derin', adYedek: 'THE DEEP',
        bgDeep: '#04141a', bgMid: '#0a2831', glowA: '#0e5566', glowB: '#123445',
        face: '#157d8f', dark: '#0a3d49', light: '#2bb3c7', rim: '#06222a',
        hole: '#04161c', accent: '#35d6e8'
      },
      {
        // 'OCAK' adi Ocak AYI ile karistiriliyordu; arena bir yerdir, ay degil
        id: 'lav', adAnahtar: 'mekan.lav', adYedek: 'LAVA',
        bgDeep: '#150802', bgMid: '#35150a', glowA: '#8a3209', glowB: '#4a1a09',
        face: '#8c3a0c', dark: '#471a04', light: '#bf5c18', rim: '#2a1004',
        hole: '#190802', accent: '#ff9545'
      },
      {
        id: 'zirve', adAnahtar: 'mekan.zirve', adYedek: 'SUMMIT',
        bgDeep: '#0b0618', bgMid: '#1e1040', glowA: '#4a1f9e', glowB: '#2a1366',
        face: '#3a2185', dark: '#1a0d4a', light: '#5634ab', rim: '#160a3f',
        hole: '#0a0520', accent: '#a98bff'
      }
    ],

    /* 2-2 berabere kalindiginda acilan karar oyunu arenasi.
     * Siyah-altin: plaka neredeyse siyah oldugu icin alti tas renginin
     * hicbiriyle karismaz, altin yalnizca isik ve kenar olarak girer. */
    GOLD: {
      id: 'gold', adAnahtar: 'oyun.gold', adYedek: 'GOLD ROUND',
      bgDeep: '#0a0702', bgMid: '#241a06', glowA: '#7a5c10', glowB: '#3a2a06',
      face: '#3d2f0c', dark: '#1b1304', light: '#705516', rim: '#0a0701',
      hole: '#070500', accent: '#ffd766'
    },

    /* Son oyuna gelindiyse (orn. 3 galibiyetlik macta 2-2) siradaki oyun
     * GOLD TUR'dur. Turnuva maclari daha kisa oldugu icin esik disaridan
     * verilebilir: 2 galibiyetlik macta karar oyunu 1-1'de acilir. */
    isDecider(score, winsToWin) {
      const n = (winsToWin || this.WINS_TO_WIN) - 1;
      return !!score && score[0] === n && score[1] === n;
    },

    /* ------------------------------------------------------- guvenli havuz
     *
     * Beraberlik ihtimalinin oldugu HER durumda tabla bu havuzdan secilir:
     *   (a) skor karar noktasina geldiginde (isDecider -> GOLD TUR),
     *   (b) bir tur gercekten berabere bittiginde (bir sonraki tur).
     *
     * Havuz TAHMIN DEGIL OLCUM: BOARDS'taki alti olcunun her siluetle
     * birlesimi (60 tabla) gercek motorla oynatildi - tabla basina 4.000
     * rastgele ve 600 asgari yetkin mac. Asgari yetkin oyunda (kazanma
     * hamlesini al, rakibi blokla) 36.000 macin HICBIRINDE kilit cikmadi;
     * kilit yalnizca iki taraf da kazanma hamlesini kacirinca gorulur.
     * TAMAMEN RASTGELE oyunda 60 tablanin 35'i en az bir kez kilitlendi,
     * en kotusu MERDIVEN 7x8 (%0,325). Asagidaki 25 birlesim rastgele
     * oyunda BILE hic kilitlenmedi; liste goz sayisina gore sirali, cunku
     * desen acik: goz sayisi ve pencere bollugu arttikca kilit sifira gider.
     *
     * HAVUZ ARENA ADI DEGIL, ARENA + OLCU CIFTIDIR. Ayni siluet bir olcude
     * guvenli, baskasinda riskli olabilir: PIRAMIT 7x10 havuzda ama
     * PIRAMIT 8x8 degil. MERDIVEN hicbir olcude havuzda degildir.
     *
     * OLCU DUZENI: cols/rows alanlari BOARDS ile birebir aynidir; tabla
     * Boards.pick(rows, cols) sirasiyla kurulur. Bu iki alanin yeri
     * degistirilirse BASKA bir tabla olculur - bir kez boyle bir olcum
     * hatasi yasandi, liste bu yuzden acikca cols/rows yazar.
     *
     * Havuz TEK BASINA yeterli degildir - olasiligi dusurur, garanti vermez
     * (olcum 4'lu dizilim icindir; 6'li dizilimde pencere cok daha azdir).
     * Garantiyi Engine.decideLocked'in karar oyunu dali verir. */
    SAFE_POOL: [
      { shape: 'klasik',  cols: 8, rows: 10 },  // 80 goz, 176 pencere
      { shape: 'dalga',   cols: 8, rows: 10 },  // 74 goz, 154 pencere
      { shape: 'klasik',  cols: 8, rows: 9  },  // 72 goz, 153 pencere
      { shape: 'kule',    cols: 8, rows: 10 },  // 72 goz, 143 pencere
      { shape: 'klasik',  cols: 7, rows: 10 },  // 70 goz, 145 pencere
      { shape: 'kalkan',  cols: 8, rows: 10 },  // 68 goz, 141 pencere
      { shape: 'dalga',   cols: 8, rows: 9  },  // 66 goz, 131 pencere
      { shape: 'dalga',   cols: 7, rows: 10 },  // 65 goz, 127 pencere
      { shape: 'kule',    cols: 7, rows: 10 },  // 64 goz, 119 pencere
      { shape: 'kalkan',  cols: 7, rows: 10 },  // 64 goz, 127 pencere
      { shape: 'klasik',  cols: 8, rows: 8  },  // 64 goz, 130 pencere
      { shape: 'vadi',    cols: 7, rows: 10 },  // 61 goz, 112 pencere
      { shape: 'vadi',    cols: 8, rows: 9  },  // 60 goz, 108 pencere
      { shape: 'kalkan',  cols: 8, rows: 9  },  // 60 goz, 118 pencere
      { shape: 'yelken',  cols: 8, rows: 9  },  // 60 goz, 114 pencere
      { shape: 'kadeh',   cols: 8, rows: 10 },  // 60 goz, 118 pencere
      { shape: 'dalga',   cols: 7, rows: 9  },  // 58 goz, 108 pencere
      { shape: 'piramit', cols: 7, rows: 10 },  // 58 goz, 111 pencere
      { shape: 'elmas',   cols: 7, rows: 10 },  // 58 goz, 109 pencere
      { shape: 'dalga',   cols: 8, rows: 8  },  // 58 goz, 108 pencere
      { shape: 'klasik',  cols: 7, rows: 8  },  // 56 goz, 107 pencere
      { shape: 'kule',    cols: 8, rows: 8  },  // 56 goz,  97 pencere
      { shape: 'kadeh',   cols: 8, rows: 9  },  // 52 goz,  95 pencere
      { shape: 'dalga',   cols: 7, rows: 8  },  // 51 goz,  89 pencere
      { shape: 'piramit', cols: 7, rows: 9  }   // 51 goz,  92 pencere
    ],

    safeKey(e) { return e.shape + ':' + e.cols + 'x' + e.rows; },

    /* Mac basinda havuzun tamami aciktir. Dizi MAC boyunca tuketilir, bu
     * yuzden her mac (ve her oda) kendi kopyasini tutar. */
    freshSafePool() { return this.SAFE_POOL.map(e => this.safeKey(e)); },

    /* Havuzdan rastgele bir birlesim atar. `kalan` o macta hala secilebilir
     * anahtarlarin listesidir.
     *
     * Havuz TUKENIRSE (havuzdaki her birlesimin ardi ardina beraberlikle
     * bitmesi gerekir - olculen veriyle pratikte imkansiz) havuz sifirlanir
     * ve goz sayisi en yuksek birlesim atanir. Boylece ne cokme ne de sonsuz dongu olur:
     * oyun her kosulda oynanabilir bir tabla ile devam eder. */
    pickSafe(kalan, rnd) {
      const rng = rnd || Math.random;
      if (!kalan.length) {
        for (const k of this.freshSafePool()) kalan.push(k);
        return this.SAFE_POOL[0];
      }
      const key = kalan[Math.floor(rng() * kalan.length) % kalan.length];
      return this.SAFE_POOL.find(e => this.safeKey(e) === key);
    },

    /* Atanan tabla YINE beraberlikle bittiyse o birlesim macin geri
     * kalaninda bir daha atanmaz. */
    dropSafe(kalan, entry) {
      if (!entry) return kalan;
      const i = kalan.indexOf(this.safeKey(entry));
      if (i >= 0) kalan.splice(i, 1);
      return kalan;
    },

    /* Bir turun tablasini secer. Kural TEK YERDE durur: yerel oyun da
     * (client/js/main.js) online oyun da (server/server.js) burayi cagirir,
     * boylece iki taraf ayrisamaz.
     *
     * `durum` mac/oda nesnesidir; su alanlar okunur: connect, roundIndex,
     * gold, lastDraw, safePool, lastShapeId. safeEntry ve lastShapeId
     * YAZILIR - safeEntry o tura havuzdan bir tabla atandiysa dolu olur ve
     * tur berabere biterse dropSafe'e verilir. */
    roundSpec(Boards, durum, rnd) {
      const rng = rnd || Math.random;
      let spec;
      if (durum.gold || durum.lastDraw) {
        durum.safeEntry = this.pickSafe(durum.safePool, rng);
        spec = Boards.fromEntry(durum.safeEntry, durum.connect);
      } else {
        durum.safeEntry = null;
        const r = this.boardFor(durum.connect, durum.roundIndex);
        spec = Boards.pick(r.rows, r.cols, rng, durum.lastShapeId, durum.connect);
      }
      durum.lastShapeId = spec.id;
      return spec;
    },

    /* Menu ve ara ekranlar icin notr arena */
    LOBBY: {
      id: 'lobi', adAnahtar: 'mekan.lobi', adYedek: 'LOBBY',
      bgDeep: '#07091a', bgMid: '#131b3c', glowA: '#2a3a8f', glowB: '#5a2a7a',
      face: '#2f5fd0', dark: '#16306e', light: '#5d8dff', rim: '#0d1a40',
      hole: '#090d22', accent: '#7aa2ff'
    },

    arenaFor(gameIndex) {
      const a = this.ARENAS;
      return a[((gameIndex % a.length) + a.length) % a.length];
    },

    /* Kacinci oyunda hangi olcu oynanir (liste bitince basa doner). */
    boardFor(connect, gameIndex) {
      const r = this.modeFor(connect).rounds;
      return r[((gameIndex % r.length) + r.length) % r.length];
    }
  };

  /* Arena adlarini sozluge bagla. Tek yerde yapilir ki yeni bir arena
   * eklendiginde adAnahtar/adYedek koymak yetsin. */
  for (const a of CONFIG.ARENAS.concat([CONFIG.GOLD, CONFIG.LOBBY])) {
    adli(a, a.adAnahtar, a.adYedek);
  }

  return CONFIG;
});
