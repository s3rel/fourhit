/* FourHit - dil sozlugu butunlugu
 *
 *   node test/i18n.test.js
 *
 * Ceviri hatalarinin cogu sessizdir: bir anahtar bir dilde unutulur,
 * oyuncunun ekraninda bos ya da yabanci bir satir kalir ve kimse fark
 * etmez. Bu test o sessizligi bozar.
 *
 * Sinanan seyler:
 *   - her anahtar DORT dilde de var mi,
 *   - bir dildeki {yer} tutucular Ingilizcesiyle birebir ayni mi
 *     (eksik tutucu = ekranda kaybolan sayi, fazlasi = "{n}" yazisi),
 *   - kodda cagrilan her anahtar sozlukte var mi,
 *   - index.html'deki her data-i18n karsiligini buluyor mu,
 *   - ulkeye gore acilis dili dogru mu.
 *
 * Ve TERS YON (dosyanin ikinci yarisi) - sozlukten ekrana degil, EKRANDAN
 * sozluge bakar; "ceviri var ama baglanmamis" hatalari ancak oradan gorunur:
 *   - sozlukte durup hicbir yerden cagrilmayan anahtar var mi,
 *   - index.html'de i18n'den gecmeyen gorunur metin kaldi mi,
 *   - boards.js'teki tabla ve kazanma sekli adlari sozlukten mi geliyor.
 */
'use strict';

const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const KOK = path.resolve(__dirname, '..');
const DILLER = ['en', 'tr', 'de', 'es'];

/* i18n.js tarayici modulu; dusak bir pencere icinde calistirilir. */
function yukle(navigator, timeZone) {
  const kutu = {
    navigator: navigator || {},
    localStorage: { getItem: () => null, setItem: () => {} },
    document: null,
    Intl: {
      DateTimeFormat: () => ({ resolvedOptions: () => ({ timeZone: timeZone || 'UTC' }) })
    }
  };
  kutu.self = kutu;
  vm.createContext(kutu);
  vm.runInContext(fs.readFileSync(path.join(KOK, 'client/js/i18n.js'), 'utf8'), kutu);
  return kutu.I18N;
}

/* Sozlugu ham metinden okur: T() yalnizca SECILI dili verir, biz hepsini
 * gormek istiyoruz. */
function sozluk() {
  const kaynak = fs.readFileSync(path.join(KOK, 'client/js/i18n.js'), 'utf8');
  const bas = kaynak.indexOf('const M = {');
  const son = kaynak.indexOf('\n  };', bas);
  assert.ok(bas > 0 && son > bas, 'sozluk blogu bulunamadi');
  const kutu = {};
  vm.createContext(kutu);
  vm.runInContext(kaynak.slice(bas, son + 4) + '\nthis.M = M;', kutu);
  return kutu.M;
}

const M = sozluk();

/* ------------------------------------------------------------------ */

test('her anahtar dort dilde de var', () => {
  const eksik = [];
  for (const [anahtar, satir] of Object.entries(M)) {
    for (const d of DILLER) {
      if (!satir[d] || !String(satir[d]).trim()) eksik.push(anahtar + ' [' + d + ']');
    }
  }
  assert.deepEqual(eksik, [], 'eksik ceviri: ' + eksik.join(', '));
});

test('yer tutucular her dilde ayni', () => {
  const tut = (m) => (String(m).match(/\{\w+\}/g) || []).slice().sort().join(',');
  const bozuk = [];
  for (const [anahtar, satir] of Object.entries(M)) {
    const olcu = tut(satir.en);
    for (const d of DILLER) {
      if (tut(satir[d]) !== olcu) {
        bozuk.push(anahtar + ' [' + d + ']: "' + tut(satir[d]) + '" != "' + olcu + '"');
      }
    }
  }
  assert.deepEqual(bozuk, [], 'yer tutucu uyusmazligi:\n  ' + bozuk.join('\n  '));
});

test('kodda cagrilan her anahtar sozlukte var', () => {
  const eksik = new Set();
  for (const dosya of ['client/js/main.js', 'client/js/screens.js', 'client/js/account.js']) {
    const kaynak = fs.readFileSync(path.join(KOK, dosya), 'utf8');
    for (const m of kaynak.matchAll(/\bT\('([\w.]+)'/g)) {
      // T('tour.' + st.id) gibi PARCALI anahtarlar burada yakalanamaz;
      // onlar asagidaki ayri testte tek tek dogrulanir.
      if (m[1].endsWith('.')) continue;
      if (!M[m[1]]) eksik.add(dosya + ': ' + m[1]);
    }
  }
  assert.deepEqual([...eksik], [], 'sozlukte olmayan anahtar: ' + [...eksik].join(', '));
});

test('index.html icindeki her data-i18n karsiligini buluyor', () => {
  const html = fs.readFileSync(path.join(KOK, 'client/index.html'), 'utf8');
  const eksik = new Set();
  let adet = 0;
  for (const m of html.matchAll(/data-i18n(?:-ph|-title)?="([\w.]+)"/g)) {
    adet++;
    if (!M[m[1]]) eksik.add(m[1]);
  }
  assert.ok(adet > 100, 'sayfada en az 100 isaretli metin olmali, bulunan: ' + adet);
  assert.deepEqual([...eksik], [], 'sayfada sozlukte olmayan anahtar: ' + [...eksik].join(', '));
});

test('oyunun ana dili Ingilizce', () => {
  const I = yukle({ languages: ['ja-JP'], language: 'ja-JP' }, 'Asia/Tokyo');
  assert.equal(I.kur(), 'en', 'taninmayan dilde Ingilizceye dusulmeli');
});

test('cihazin dili taninir', () => {
  for (const [kod, dil] of [['tr-TR', 'tr'], ['de-AT', 'de'], ['es-MX', 'es'], ['en-GB', 'en']]) {
    const I = yukle({ languages: [kod], language: kod }, 'UTC');
    assert.equal(I.kur(), dil, kod + ' -> ' + dil);
  }
});

test('cihaz dili Ingilizce olsa bile Turkiye Turkce acilir', () => {
  // Magazadan Turkiye'de indirilen cihazlarin dili Ingilizce birakilmis
  // olabilir; ulkeyi ele veren sey saat dilimi.
  const I = yukle({ languages: ['en-US'], language: 'en-US' }, 'Europe/Istanbul');
  assert.equal(I.kur(), 'tr');
});

test('eksik ceviri sessizce Ingilizceye duser, anahtar ekrana yazilmaz', () => {
  const I = yukle({ languages: ['tr-TR'] }, 'Europe/Istanbul');
  I.kur();
  assert.equal(I.T('tanimsiz.anahtar'), 'tanimsiz.anahtar',
               'olmayan anahtar kendi adini dondurmeli ki eksik gorunur olsun');
  assert.ok(I.T('menu.tek').length > 0);
});

test('yer tutucular degerlerle doldurulur', () => {
  const I = yukle({ languages: ['en-US'] }, 'UTC');
  I.kur();
  const m = I.T('tour.toplaniyor', { kisi: 3, hedef: 8 });
  assert.ok(m.includes('3') && m.includes('8'), 'degerler yerine gecmeli: ' + m);
  assert.ok(!m.includes('{'), 'doldurulmamis tutucu kalmamali: ' + m);
});

test('ad kutusunun yazisi dort dilde de dolu', () => {
  // Oyuncunun gordugu ILK kutu bu; bos kalmasi en gorunur hata olurdu.
  for (const d of DILLER) assert.ok(M['ad.placeholder'][d].length >= 3);
  assert.equal(M['ad.placeholder'].tr, 'Adınız');
  assert.equal(M['ad.placeholder'].en, 'Your name');
});

/* Asama adi T('tour.' + stageInfo.id), oyun ekranindaki KISA etiketi ise
 * T('tour.' + stageInfo.id + 'Kisa') ile kurulur; ikisi de parcali oldugu
 * icin yukaridaki tarama goremez, ters yon testi de ikisini DINAMIK diye
 * muaf tutar. Yani sozlukte var olduklarini SOYLEYECEK tek yer burasi:
 * STAGES'e yeni bir asama eklenip anahtari unutulursa oyuncu ekranda ham
 * anahtari gorur ("tour.onsekizlikKisa · OYUN 1"). */
test('turnuva asamalarinin adlari eksiksiz', () => {
  const config = require('../client/js/config.js');
  for (const st of config.TOURNEY.STAGES) {
    for (const anahtar of ['tour.' + st.id, 'tour.' + st.id + 'Kisa']) {
      assert.ok(M[anahtar], 'eksik asama anahtari: ' + anahtar);
      for (const d of DILLER) assert.ok(M[anahtar][d], anahtar + ' [' + d + ']');
    }
  }
});

/* ULKE dile karar verir, cihaz dili ikinci sirada gelir.
 *
 * Istenen davranis buydu: oyun hangi ulkede indirildiyse o dille acilsin.
 * Cihaz dilini once bakmak kurali bozuyordu - Turkiye'de Ingilizce telefon
 * siradan bir sey. */
test('ulke dili belirler, cihaz dili degil', () => {
  const durumlar = [
    [{ languages: ['en-US'] }, 'Europe/Istanbul', 'tr', 'Turkiye + Ingilizce telefon'],
    [{ languages: ['en-US'] }, 'Europe/Berlin',   'de', 'Almanya + Ingilizce telefon'],
    [{ languages: ['en-US'] }, 'America/Mexico_City', 'es', 'Meksika + Ingilizce telefon'],
    [{ languages: ['en-TR'] }, 'UTC',             'tr', 'dildeki bolge eki de sayilir'],
    [{ languages: ['tr-TR'] }, 'Europe/Istanbul', 'tr', 'Turkiye + Turkce telefon'],
    [{ languages: ['en-US'] }, 'America/New_York','en', 'ABD -> ana dil'],
    [{ languages: ['tr'] },    'America/New_York','tr', 'ulke bilinmiyorsa cihaz dili'],
    [{ languages: ['ja-JP'] }, 'Asia/Tokyo',      'en', 'taninmayan her sey -> Ingilizce']
  ];
  for (const [nav, tz, beklenen, not] of durumlar) {
    assert.equal(yukle(nav, tz).kur(), beklenen, not);
  }
});

/* Secim yapildiktan sonra ulke de cihaz dili de konusmaz. */
test('oyuncunun secimi her seyin onunde', () => {
  const kutu = yukle({ languages: ['en-US'] }, 'Europe/Istanbul');
  assert.equal(kutu.kur(), 'tr', 'secim yokken ulke konusur');
});

/* ==================================================================
 * TERS YON: sozlukle ekran arasindaki BOSLUK
 *
 * Yukaridaki testler tek bir yone bakar: "kodda cagrilan anahtar
 * sozlukte var mi". Bu yon bir hatayi goremez - ZOR dugmesi tam bu
 * yuzden Almanca arayuzde Turkce kaldi: ceviri SOZLUKTE VARDI, kimse
 * HTML'de cagirmayi unutmustu. Asagidaki testler ters yonu olcer:
 *
 *   (a) sozlukte duran ama hicbir yerden CAGRILMAYAN anahtar,
 *   (b) ekranda gorunen ama i18n'den HIC GECMEYEN metin,
 *   (c) boards.js'teki adlarin gercekten sozlukten gelmesi.
 *
 * ALT-DIZE TUZAGI: 'cpu.zor' dizgisi 'cpu.zorNot'un ICINDE gecer. Ham
 * metinde indexOf ile arayan bir kontrol cpu.zor'u "kullaniliyor" sanir
 * ve hatayi kacirir. Bu yuzden asagidaki tarama anahtarlari TIRNAK
 * SINIRLARIYLA, yani TAM eslesmeyle cikarir.
 * ================================================================== */

/* client/ ve server/ altindaki tum .js ve .html dosyalari. i18n.js'in
 * kendisi disarida birakilir: sozlugun TANIM satirlari "kullanim" sayilmaz,
 * sayilsaydi her anahtar kendi kendini kullaniyor gorunurdu. */
function kaynakDosyalari() {
  const out = [];
  const sozluk = path.join(KOK, 'client', 'js', 'i18n.js');
  function gez(d, uzanti) {
    for (const g of fs.readdirSync(d, { withFileTypes: true })) {
      const p = path.join(d, g.name);
      if (g.isDirectory()) { if (g.name !== 'node_modules') gez(p, uzanti); }
      else if (uzanti.test(g.name) && path.resolve(p) !== sozluk) out.push(p);
    }
  }
  gez(path.join(KOK, 'client'), /\.(js|html)$/);
  gez(path.join(KOK, 'server'), /\.js$/);
  return out;
}

function kaynakMetni() {
  return kaynakDosyalari().map(p => fs.readFileSync(p, 'utf8')).join('\n');
}

/* Kaynaklarda TAM olarak gecen anahtar benzeri dizgiler. 'cpu.zorNot'
 * burada tek parca cikar, 'cpu.zor' ile karismaz. */
function kullanilanAnahtarlar() {
  const kume = new Set();
  for (const m of kaynakMetni().matchAll(/'([\w.]+)'|"([\w.]+)"/g)) kume.add(m[1] || m[2]);
  return kume;
}

/* (a) ---------------------------------------------------------------
 *
 * MUAFIYETLER ve GEREKCELERI
 *
 * 1. DINAMIK ANAHTARLAR: kodda tam dizgi olarak gecmezler, parca
 *    birlestirilerek kurulurlar. Muafiyet KOR NOKTA olmasin diye
 *    'desen' alani kodda ARANIR; birlestirme kaldirilirsa muafiyet de
 *    gecersiz olur ve test duser.
 *
 *      tour.<asama>      <- main.js: T('tour.' + st.id)
 *      tour.<asama>Kisa  <- main.js: T('tour.' + tourSt.id + 'Kisa')
 *
 *    'hata.<kod>' ailesi BURADA DEGIL: account.js kod -> anahtar
 *    eslemesini tam dizgilerle tutar, tarama onlari zaten gorur.
 *
 * 2. HENUZ BAGLANMAMIS ANAHTARLAR: sozlukte dort dilde hazir duruyorlar
 *    ama bugun hicbir ekran onlari cagirmiyor. Liste TAM esitlikle
 *    sinanir: yenisi eklenirse test duser, biri baglandiginda listeden
 *    cikarilmasi gerekir - liste curuyemez. */
const ASAMALAR = require('../client/js/config.js').TOURNEY.STAGES.map(s => s.id);

const DINAMIK = [
  { desen: "T('tour.' + st.id)",
    uyeler: ASAMALAR.map(id => 'tour.' + id) },
  { desen: "T('tour.' + tourSt.id + 'Kisa')",
    uyeler: ASAMALAR.map(id => 'tour.' + id + 'Kisa') }
];

const BAGLANMAMIS = [
  'ad.dil',          // dil secici kutusunun basligi: kutu simdilik yalnizca bayrak gosteriyor
  'hesap.cikisOnay', // cikis onay metni: cikis dogrudan yapiliyor, onay ekrani yok
  'kol.bugun',       // koleksiyon kupasi ipuclari: kart simdilik yalnizca 'kol.adet' yaziyor
  'kol.sende',
  'kol.siradaki',
  'online.limit',    // oda limiti hatasini sunucu kendi mesajiyla gonderiyor
  'ortak.kapat',     // kapatma dugmeleri yazi degil simge (x) kullaniyor
  'ortak.kupa',      // 'puan'/'kupa' sozcukleri bugun hep birlesik anahtarlarin icinde geciyor
  'ortak.puan',
  'oyun.tepkiGeldi', // tepki balonu yazisiz gosteriliyor
  'rovans.bekliyor', // rovans beklemesi toast yerine dugme durumuyla anlatiliyor
  'son.tabloDevam',  // turnuva tablosu bilgisi 'tour.*' metinleriyle veriliyor
  'tour.odul'        // odul satiri turnuva ekranina henuz konmadi
];

test('sozlukte durup hicbir yerden cagrilmayan anahtar yok', () => {
  const kullanilan = kullanilanAnahtarlar();
  const tumKaynak = kaynakMetni();

  // Muafiyetin dayandigi birlestirme hala kodda mi? Degilse muaf tutmayiz.
  assert.deepEqual(DINAMIK.filter(d => tumKaynak.includes(d.desen)).map(d => d.desen),
                   DINAMIK.map(d => d.desen),
                   'dinamik anahtar muafiyeti kodda karsiliksiz kaldi; DINAMIK listesini guncelle');

  /* Muafiyet AILE DEGIL, tek tek anahtar: uyeler config'teki gercek asama
   * id'lerinden uretilir. 'tour.' ile baslayan her anahtari muaf saymak
   * tour.odul gibi hic baglanmamis bir anahtari da gizlerdi. */
  const muaf = new Set(DINAMIK.flatMap(d => d.uyeler));

  const yetim = Object.keys(M).filter(a => !kullanilan.has(a) && !muaf.has(a)).sort();

  assert.deepEqual(yetim, BAGLANMAMIS.slice().sort(),
    'sozlukte olup kullanilmayan anahtar listesi degisti.\n' +
    '  Yeni anahtar eklendiyse: onu bir ekrana BAGLA (data-i18n ya da T()).\n' +
    '  Bir anahtar artik baglandiysa: BAGLANMAMIS listesinden CIKAR.\n' +
    '  bulunan: ' + yetim.join(', '));
});

/* (b) ---------------------------------------------------------------
 *
 * index.html'de gozle gorunur metin tasiyip i18n'den gecmeyen oge
 * kalmamali. ZOR dugmesi tam bu desende kacmisti: kardesi
 * (<em data-i18n="cpu.zorNot">) cevriliydi, kendisi degildi.
 *
 * Duzyazi regex'i yetmez - ogenin KARDESLERINI ve COCUKLARINI da gormek
 * gerekir - bu yuzden minik bir HTML agaci kurulur. */

const BOS_ETIKET = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img',
  'input', 'link', 'meta', 'param', 'source', 'track', 'wbr']);

function htmlAgaci(kaynak) {
  const kok = { etiket: '#kok', oznitelik: '', cocuk: [], metin: '', ust: null };
  const yigin = [kok];
  let i = 0;
  const re = /<!--[\s\S]*?-->|<\/([a-zA-Z][\w-]*)\s*>|<([a-zA-Z][\w-]*)((?:"[^"]*"|'[^']*'|[^>"'])*?)(\/?)>/g;
  let m;
  while ((m = re.exec(kaynak))) {
    const ust = yigin[yigin.length - 1];
    ust.metin += kaynak.slice(i, m.index);
    i = re.lastIndex;
    if (m[0].startsWith('<!--')) continue;
    if (m[1]) {                                     // kapanis etiketi
      for (let k = yigin.length - 1; k > 0; k--) {
        if (yigin[k].etiket === m[1].toLowerCase()) { yigin.length = k; break; }
      }
      continue;
    }
    const etiket = m[2].toLowerCase();
    const dugum = { etiket, oznitelik: m[3] || '', cocuk: [], metin: '', ust };
    ust.cocuk.push(dugum);
    if (!BOS_ETIKET.has(etiket) && !m[4]) yigin.push(dugum);
  }
  kok.metin += kaynak.slice(i);
  return kok;
}

function tumDugumler(kok) {
  const out = [];
  (function gez(d) { for (const c of d.cocuk) { out.push(c); gez(c); } })(kok);
  return out;
}

/* Ogenin KENDI metni (cocuklarininki degil). Varlik kodlari (&times;) ve
 * noktalama yazi sayilmaz; harf araniyor. */
function kendiMetni(d) {
  const t = d.metin.replace(/&[#\w]+;/g, ' ').replace(/\s+/g, ' ').trim();
  return /[A-Za-z]/.test(t) ? t : '';
}
function cevriliMi(d) { return /data-i18n(?:-ph|-title)?\s*=/.test(d.oznitelik); }
function idsi(d) { const m = /id="([\w-]+)"/.exec(d.oznitelik); return m ? m[1] : null; }

/* Cevrilmesi BEKLENMEYEN ogeler; her satirin gerekcesi var ve liste
 * asagidaki testte curume karsi ayrica dogrulanir. */
const METIN_DISI_ETIKET = new Set(['title', 'script', 'style', 'noscript']);
const MARKA = ['FOUR', 'HIT'];        // oyunun adi; hicbir dilde cevrilmez
/* Bu ogelerin yazisini JS calisma aninda yazar; HTML'deki metin yalnizca
 * yer tutucudur. "JS gercekten yaziyor mu" asagida ayrica olculur. */
const JS_DOLDURUR = ['career-chip-tier', 'career-chip-level', 'rank-tier',
  'rank-level', 'round-label', 'board-name', 'pname-1', 'pname-2', 'levelup-title'];

test('ekranda gorunen her metin i18n uzerinden geciyor', () => {
  const kok = htmlAgaci(fs.readFileSync(path.join(KOK, 'client/index.html'), 'utf8'));
  const kacak = [];
  for (const d of tumDugumler(kok)) {
    const metin = kendiMetni(d);
    if (!metin) continue;
    if (cevriliMi(d)) continue;
    if (METIN_DISI_ETIKET.has(d.etiket)) continue;
    if (MARKA.includes(metin)) continue;
    if (JS_DOLDURUR.includes(idsi(d))) continue;
    const kardesCevrili = d.ust.cocuk.some(k => k !== d && cevriliMi(k));
    const cocukCevrili = d.cocuk.some(cevriliMi);
    kacak.push('<' + d.etiket + (idsi(d) ? ' id=' + idsi(d) : '') + '> "' + metin.slice(0, 40) + '"' +
      (kardesCevrili ? '  (KARDESI cevrili, kendisi degil)' : '') +
      (cocukCevrili ? '  (COCUGU cevrili, kendi metni degil)' : ''));
  }
  assert.deepEqual(kacak, [], 'data-i18n tasimayan gorunur metin:\n  ' + kacak.join('\n  '));
});

/* Muafiyet listesi curumesin: artik var olmayan ya da artik cevrilmis bir
 * id listede kalirsa gercek bir kacagi sessizce ortebilir. */
test('ekran metni muafiyetleri hala gerekli', () => {
  const kok = htmlAgaci(fs.readFileSync(path.join(KOK, 'client/index.html'), 'utf8'));
  const idler = new Map();
  for (const d of tumDugumler(kok)) if (idsi(d)) idler.set(idsi(d), d);

  const js = ['ui.js', 'screens.js', 'main.js', 'career.js', 'profile.js']
    .map(f => fs.readFileSync(path.join(KOK, 'client/js', f), 'utf8')).join('\n');

  for (const id of JS_DOLDURUR) {
    const d = idler.get(id);
    assert.ok(d, 'JS_DOLDURUR listesinde olmayan id: ' + id + ' (listeden cikar)');
    assert.ok(!cevriliMi(d), id + ' artik data-i18n tasiyor; muafiyet listesinden cikar');
    assert.ok(kendiMetni(d), id + ' artik yer tutucu metin tasimiyor; muafiyet listesinden cikar');
    // Yer tutucu iddiasinin karsiligi: JS gercekten bu ogenin yazisini degistiriyor mu?
    const re = new RegExp('#' + id + "'[\\s\\S]{0,160}?(textContent|innerHTML|innerText)");
    assert.ok(re.test(js), id + ' icin JS bir yazi yazmiyor; metin HTML\'de oldugu gibi kalir');
  }
});

/* (c) ---------------------------------------------------------------
 *
 * boards.js hem tarayicida hem Node'da yuklenir. Tarayicida ad SOZLUKTEN
 * gelmeli; Node'da (sunucu, isci, testler) i18n yoktur, YEDEK ad donmeli
 * ve hicbir sey patlamamali. Ikisi de olculur. */

/* boards.js'i verilen kuresel T ile yukler; T verilmezse Node kosusu
 * taklit edilir. */
function boardsYukle(T) {
  const kutu = { module: { exports: {} }, console };
  kutu.self = kutu;
  if (T) kutu.T = T;
  vm.createContext(kutu);
  vm.runInContext(fs.readFileSync(path.join(KOK, 'client/js/boards.js'), 'utf8'), kutu);
  return kutu.module.exports;
}

const ISARET = (a) => '<<' + a + '>>';        // cevirinin izi

test('tabla adlari sozlukten geliyor, sabit Turkce ad kalmadi', () => {
  const B = boardsYukle(ISARET);

  for (const s of B.SHAPES) {
    assert.ok(s.adAnahtar, s.id + ' icin ad anahtari yok');
    assert.ok(M[s.adAnahtar], 'sozlukte yok: ' + s.adAnahtar);
    for (const d of DILLER) assert.ok(M[s.adAnahtar][d], s.adAnahtar + ' [' + d + ']');
    assert.equal(s.name, ISARET(s.adAnahtar),
      s.id + ' adi sozlukten gelmiyor (sabit mi kaldi?): ' + s.name);
  }

  // Oyuncunun gordugu rozet shapesFor/pick/decode ciktisindan okunur;
  // adin oralarda da cevrilmis olmasi gerekir.
  for (const spec of B.shapesFor(7, 7, 4)) {
    assert.ok(spec.name.startsWith('<<arena.'), spec.id + ': ' + spec.name);
  }
  const secilen = B.pick(7, 7, () => 0, null, 4);
  assert.ok(secilen.name.startsWith('<<arena.'), 'pick: ' + secilen.name);
  assert.ok(B.decode(B.encode(secilen)).name.startsWith('<<arena.'), 'decode adi cevrilmedi');
});

/* Sozlukte karsiligi olmayan anahtar ekrana ANAHTAR olarak dusmemeli:
 * T() eksik anahtarda anahtarin kendisini dondurur, boards.js bunu
 * yakalayip yedek ada doner. Taninmayan tabla id'si (eski surumden gelen
 * ag mesaji) tam bu yoldan gecer. */
test('cevirisi olmayan tabla adi anahtar olarak ekrana dusmez', () => {
  const B = boardsYukle((a) => a);                 // her anahtar "eksik"
  for (const s of B.SHAPES) assert.equal(s.name, s.adYedek, s.id);
  const tanimsiz = B.decode('7x7:yokboyle:4:' + '1'.repeat(49));
  assert.equal(tanimsiz.name, 'YOKBOYLE', 'taninmayan id icin ad: ' + tanimsiz.name);
});

test('kazanma sekli adlari sozlukten geliyor', () => {
  const B = boardsYukle(ISARET);
  for (const n of [4, 6]) {
    const adlar = B.showcase(n);
    assert.ok(adlar.length >= 4, n + "'li modda kalip listesi bos");
    for (const it of adlar) {
      assert.ok(it.name.startsWith('<<kazan.'), n + "'li modda sabit ad kaldi: " + it.name);
      const anahtar = it.name.slice(2, -2);
      assert.ok(M[anahtar], 'sozlukte yok: ' + anahtar);
      for (const d of DILLER) assert.ok(M[anahtar][d], anahtar + ' [' + d + ']');
    }
  }
});

test('i18n yokken boards.js patlamaz, yedek ad doner', () => {
  // Sunucu ve isci parcacigi boards.js'i T olmadan yukler.
  const B = boardsYukle(null);
  for (const s of B.SHAPES) {
    assert.equal(s.name, s.adYedek, s.id + ' yedek ad vermedi: ' + s.name);
    assert.ok(/^[\x20-\x7E]+$/.test(s.name), 'yedek ad saf ASCII olmali: ' + s.name);
  }
  assert.equal(B.showcase(4)[0].name, 'YATAY');
  assert.ok(B.pick(7, 7, () => 0, null, 4).name.length > 0);
});

/* CPU arama derinligi oyun ekraninda yazili cikar ("CPU: 14 hamle ileri").
 * Sabit Turkce birakilirsa dort dilin ucunde yanlis gorunur. */
test('CPU derinlik yazisi i18n uzerinden geciyor', () => {
  const main = fs.readFileSync(path.join(KOK, 'client/js/main.js'), 'utf8');
  assert.ok(main.includes("T('cpu.derinlik'"), 'cpu.derinlik cagrilmiyor');
  assert.ok(!/hamle ileri/.test(main), 'main.js icinde sabit Turkce derinlik yazisi kaldi');
  const I = yukle({ languages: ['de-DE'] }, 'Europe/Berlin');
  I.kur();
  const m = I.T('cpu.derinlik', { n: 14 });
  assert.ok(m.includes('14') && !m.includes('{'), 'derinlik degeri yerine gecmeli: ' + m);
  assert.ok(!/hamle/.test(m), 'Almanca metinde Turkce sozcuk kaldi: ' + m);
});

/* Taninmayan tabla: sunucu bizde olmayan bir tabla gonderirse (surum farki)
 * decode cevrilecek bir ad uretemez ve ham id'yi buyuk harfe cevirir. Bu
 * durumu cagirana SOYLEMEK zorunda - soylemezse "yedege dus" dali olu kalir
 * ve ekranda sunucunun gercek adi yerine ham id gorunur. */
test('decode taninmayan tablayi isaretler', () => {
  const B = boardsYukle(ISARET);
  const bilinen = B.decode(B.encode(B.pick(7, 7, () => 0, null, 4)));
  assert.equal(bilinen.bilinmiyor, false, 'bilinen tabla bilinmiyor isaretlendi');
  assert.ok(bilinen.name.startsWith('<<arena.'));

  const yabanci = B.decode('7x7:yokboyle:4:' + '1'.repeat(49));
  assert.equal(yabanci.bilinmiyor, true, 'taninmayan tabla isaretlenmedi');
  assert.equal(yabanci.name, 'YOKBOYLE');
});

/* Oyun ekranindaki rozet bu isareti GERCEKTEN kullanmali. Eski hali
 * (app.spec.name || m.boardName) hicbir zaman ikinci tarafa dusmuyordu:
 * decode bos ad dondurmez, ham id dondurur. Yani o dal OLU idi. */
test('tabla rozeti taninmayan tabla dalini gercekten kullanir', () => {
  const main = fs.readFileSync(path.join(KOK, 'client/js/main.js'), 'utf8');
  assert.ok(main.includes('app.spec.bilinmiyor ? (m.boardName || app.spec.name) : app.spec.name'),
    'rozet taninmayan tabla dalini kullanmiyor');
  assert.ok(!/app\.spec\.name \|\| m\.boardName/.test(main),
    'olu dal geri geldi: app.spec.name hicbir zaman bos olmaz');
});

/* Sabit Turkce ekran metni avcisi.
 *
 * Kodun kendisi saf ASCII olmali; Turkceye OZGU harfler ('ğ','ş','ı','İ',
 * 'ü','ö','ç') ve Turkce kesme isareti ('’') bir dizginin icinde gorunuyorsa
 * o dizgi oyuncuya gosterilen, cevrilmemis bir metindir.
 *
 * Bu kontrol gercek bir kacagi yakaladi: gecmis satirinda modu cevirip
 * hemen yanindaki eki birakmak - (e.connect || 4) + '’lu' - Almanca
 * ekranda "Einzelspieler · 4’lu" uretiyordu. Dogrusu connLabel(). */
test('client/js kodunda Turkceye ozgu harf tasiyan dizgi yok', () => {
  const TURKCE = /[ğĞşŞıİüÜöÖçÇ’]/;
  /* Tek muafiyet: Turkce dizilim eki ("4'LÜ") config'te YEDEK olarak durur
   * ve yalnizca dil tr iken connLabel() ile ekrana cikar. */
  const MUAF = ["4'LÜ"];
  const kacak = [];
  const dizin = path.join(KOK, 'client/js');
  for (const f of fs.readdirSync(dizin)) {
    if (!f.endsWith('.js') || f === 'i18n.js') continue;   // sozlugun kendisi haric
    const kaynak = fs.readFileSync(path.join(dizin, f), 'utf8');
    // Yorumlar ayri bir is; burada yalnizca DIZGILERE bakilir.
    const kod = kaynak.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1');
    for (const m of kod.matchAll(/'((?:[^'\\]|\\.)*)'|"((?:[^"\\]|\\.)*)"/g)) {
      const v = m[1] !== undefined ? m[1] : m[2];
      if (TURKCE.test(v) && !MUAF.includes(v)) kacak.push(f + ': ' + JSON.stringify(v));
    }
  }
  assert.deepEqual(kacak, [],
    'koda gomulu Turkce metin (sozluge tasi):\n  ' + kacak.join('\n  '));
});

/* Hesap hata mesajlari.
 *
 * account.js sunucudan gelen hata KODUNU bir sozluk anahtarina cevirir ve
 * metni T() ile alir. Anahtarlar orada DEGER olarak durur, T('...') cagrisi
 * olarak degil - yani "kodda cagrilan her anahtar sozlukte var" taramasi
 * (T('...') desenini arar) bu haritayi GOREMEZ. Haritayi okuyan tek yer
 * burasi; eksik bir anahtar olsa oyuncu hata yerine ham anahtar gorurdu. */
test('hesap hata kodlarinin anahtarlari sozlukte ve dort dilde', () => {
  const kaynak = fs.readFileSync(path.join(KOK, 'client/js/account.js'), 'utf8');
  const blok = /const HATA = \{([\s\S]*?)\};/.exec(kaynak);
  assert.ok(blok, 'account.js icinde HATA haritasi bulunamadi');

  const anahtarlar = [...blok[1].matchAll(/:\s*'([\w.]+)'/g)].map(m => m[1]);
  assert.ok(anahtarlar.length >= 8, 'HATA haritasi beklenenden kucuk: ' + anahtarlar.length);

  // Taninmayan kodun dustugu genel mesaj da ayni yoldan gecer.
  const genel = /HATA\[kod\] \|\| '([\w.]+)'/.exec(kaynak);
  assert.ok(genel, 'taninmayan kod icin yedek anahtar bulunamadi');
  anahtarlar.push(genel[1]);

  for (const a of anahtarlar) {
    assert.ok(a.startsWith('hata.'), 'beklenmeyen anahtar: ' + a);
    assert.ok(M[a], 'sozlukte yok: ' + a);
    for (const d of DILLER) assert.ok(M[a][d], a + ' [' + d + ']');
  }
});
