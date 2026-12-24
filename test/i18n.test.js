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

/* BEKLEYEN_CEVIRI - ACILAN MUAFIYET, SONRA KAPANDI (gizlilik.* de/es)
 *
 * gizlilik.html'i i18n'e baglama gorevinde K4 karari ("de/es BILEREK
 * BOS birakilir, hukuki metin kendi inceleme turunu hak eder") ile
 * asagidaki testin ("her anahtar dort dilde de var") ozgun hali CATISTI:
 * o test M'deki HER anahtarin DORT dilde de dolu olmasini sart kosuyordu,
 * gizlilik.* ise bilerek yalnizca en/tr tasiyordu. Cozum olarak
 * ADLANDIRILMIS VE SAYILABILIR bir muafiyet listesi eklenmisti - DESEN
 * TABANLI degil (yani "gizlilik. ile baslayan her sey" gibi bir kural
 * YAZILMADI, cunku bu ileride eklenecek baska bir gizlilik.* anahtarini
 * da sessizce yutardi).
 *
 * O MUAFIYET ARTIK YOK: hukuki metnin hak ettigi ceviri/inceleme turu
 * yapildi ve 42 gizlilik.* anahtarinin TAMAMI de/es degerini aldi
 * ('gizlilik.epostaAdres' dahil - e-posta adresi cevrilmez, de/es'e AYNI
 * deger yazildi; boylece anahtar listede sonsuza dek "beklenen" olarak
 * kalmadi). Liste tek tek bosaltildi, asagidaki dort-dil testi artik
 * gizlilik.* anahtarlarini da TAM kapsiyor ve test/gizlilik.test.js'teki
 * "de/es BILEREK yok" iddiasi da tersine cevrildi (orada artik DORT
 * DILIN DE DOLU oldugu dogrulaniyor).
 *
 * LISTE NEDEN SILINMEDI (karar + gerekce): mekanizma, bir SONRAKI kismi
 * ceviri icin duran bir mandal olarak BOS DIZI halinde birakildi -
 * silmek de savunulabilirdi, ama o zaman bir sonraki "bir dil gecici
 * olarak eksik" durumunda bu uc sartli duzen SIFIRDAN kurulmak zorunda
 * kalirdi. Bos listenin BEDELI su: SART 2 ve SART 3 testleri hicbir sey
 * gezmeden gecer, yani "hicbir curume yok" ile "tarama bozuk" ayirt
 * edilemez hale gelir. Bu bedel SESSIZ BIRAKILMADI: taramanin KENDISI
 * asagida ayri bir testle YAPMA girdi uzerinde sinaniyor ("curume
 * taramasi gercekten calisiyor"). Desen depodan aliniyor - bkz.
 * test/gizlilik.test.js, "ters yon taramasi gercekten calisiyor".
 *
 * SART'LAR (liste yeniden dolarsa yine aynen gecerli):
 *   1. Anahtarlar TEK TEK burada yazili (bu dizi), desen degil.
 *   2. Muafiyet yalnizca de/es'i kapsar: listedeki her anahtarin en VE tr
 *      degeri yine de DOLU olmak zorunda ("BEKLEYEN_CEVIRI anahtarlarinin
 *      en ve tr degerleri dolu" testi).
 *   3. Muafiyet CURUMEZ: listedeki her anahtar (a) sozlukte hala var olmak
 *      zorunda (silinirse test duser) ve (b) de/es'i GERCEKTEN hala bos
 *      olmak zorunda (biri ceviri alirsa test duser - o zaman anahtar bu
 *      listeden CIKARILMALI, boylece muafiyet kendi kendini temizler). */
const BEKLEYEN_CEVIRI = [];
const BEKLEYEN_CEVIRI_KUMESI = new Set(BEKLEYEN_CEVIRI);

/* UC SARTIN DA MANTIGI AYRI ISLEVLERDE - liste BOS oldugu surece gercek
 * sozluk uzerinde hicbir sey gezmedikleri icin, ayni mantik asagida YAPMA
 * girdi uzerinde de kosuluyor ("muafiyet taramalari gercekten calisiyor").
 * Boylece bos liste MANTIGI olu birakmiyor; liste yeniden dolunca koruma
 * sinanmis halde hazir bulunur. */

/* SART 1 + dort-dil kapsami: muafiyet SADECE de/es'i, SADECE listedeki
 * anahtarlar icin ortebilir. Muaf kume bos gelirse tarama tam kapsamlidir. */
function eksikDilleriBul(sozluk, muafKume) {
  const eksik = [];
  for (const [anahtar, satir] of Object.entries(sozluk)) {
    for (const d of DILLER) {
      if (muafKume.has(anahtar) && (d === 'de' || d === 'es')) continue;
      if (!satir[d] || !String(satir[d]).trim()) eksik.push(anahtar + ' [' + d + ']');
    }
  }
  return eksik;
}

/* SART 2: muafiyet BOSLUGU ORTMEZ - listedeki anahtarin en VE tr degeri
 * yine de dolu olmak zorunda (sozlukte hic yoksa o da bir eksiktir). */
function enTrEksikleriBul(liste, sozluk) {
  const eksik = [];
  for (const anahtar of liste) {
    const satir = sozluk[anahtar];
    if (!satir) { eksik.push(anahtar + ' (sozlukte yok)'); continue; }
    if (!satir.en || !String(satir.en).trim()) eksik.push(anahtar + ' [en]');
    if (!satir.tr || !String(satir.tr).trim()) eksik.push(anahtar + ' [tr]');
  }
  return eksik;
}

/* SART 3'un iki curume bicimi:
 *   silinmis       - listede yazili ama sozlukte artik olmayan anahtar,
 *   artikCevrilmis - listede yazili ama de/es almis anahtar. */
function curumeBul(liste, sozluk) {
  return {
    silinmis: liste.filter(a => !sozluk[a]),
    artikCevrilmis: liste.filter(a => sozluk[a] &&
      (sozluk[a].de !== undefined || sozluk[a].es !== undefined))
  };
}

test('her anahtar dort dilde de var (BEKLEYEN_CEVIRI disinda)', () => {
  const eksik = eksikDilleriBul(M, BEKLEYEN_CEVIRI_KUMESI);
  assert.deepEqual(eksik, [], 'eksik ceviri: ' + eksik.join(', '));
});

/* SART 2: muafiyet BOSLUGU ORTMEZ - yalnizca de/es'i kapsar. */
test('BEKLEYEN_CEVIRI anahtarlarinin en ve tr degerleri dolu', () => {
  const eksik = enTrEksikleriBul(BEKLEYEN_CEVIRI, M);
  assert.deepEqual(eksik, [], 'BEKLEYEN_CEVIRI listesinde en/tr eksik: ' + eksik.join(', '));
});

/* SART 3: muafiyet CURUMEZ.
 *   (a) listedeki anahtar sozlukte hala var olmali (silinmis olmamali),
 *   (b) listedeki anahtarin de/es'i GERCEKTEN hala bos olmali - biri
 *       ceviri aldiysa bu test duser ve anahtarin listeden cikarilmasi
 *       gerektigini soyler (muafiyet boylece kendini temizler). */
test('BEKLEYEN_CEVIRI curumedi: anahtarlar hala var ve de/es hala bos', () => {
  const { silinmis, artikCevrilmis } = curumeBul(BEKLEYEN_CEVIRI, M);
  assert.deepEqual(silinmis, [],
    'BEKLEYEN_CEVIRI listesinde sozlukte artik olmayan anahtar var (silinmis mi?): ' +
    silinmis.join(', '));
  assert.deepEqual(artikCevrilmis, [],
    'BEKLEYEN_CEVIRI listesindeki su anahtarlar artik de/es almis - listeden CIKAR: ' +
    artikCevrilmis.join(', '));
});

/* SART 1 ve SART 2 de liste bosken hicbir sey gezmiyor. Bu test ikisinin
 * MANTIGINI yapma girdi uzerinde sinar - ozellikle dort-dil taramasindaki
 * "muaf anahtarda de/es'i atla" DALINI, ki o dal bugun gercek sozlukte hic
 * calismiyor (muaf kume bos). Dal yanlislikla silinse ya da muafiyet
 * en/tr'yi de ortecek sekilde genisletilse bu test DUSER. */
test('muafiyet taramalari gercekten calisiyor (yapma girdi yakalaniyor)', () => {
  const yapmaSozluk = {
    'x.tam':       { en: 'a', tr: 'b', de: 'c', es: 'd' },  /* eksigi yok */
    'x.muaf':      { en: 'a', tr: 'b' },                    /* de/es yok ama MUAF */
    'x.muafAmaTr': { en: 'a', tr: '   ' },                  /* MUAF ama tr BOS */
    'x.muafsiz':   { en: 'a', tr: 'b', de: 'c' }            /* es yok ve MUAF DEGIL */
  };
  const yapmaMuaf = new Set(['x.muaf', 'x.muafAmaTr']);

  /* SART 1: muafiyet yalnizca MUAF anahtarin de/es'ini ortebilir. */
  assert.deepEqual(eksikDilleriBul(yapmaSozluk, yapmaMuaf),
    ['x.muafAmaTr [tr]', 'x.muafsiz [es]'],
    'muaf anahtarin de/es eksigi ORTULMELI; muaf anahtarin tr eksigi ve ' +
    'muaf OLMAYAN anahtarin es eksigi GORULMELI');
  assert.deepEqual(eksikDilleriBul(yapmaSozluk, new Set()),
    ['x.muaf [de]', 'x.muaf [es]', 'x.muafAmaTr [tr]', 'x.muafAmaTr [de]',
     'x.muafAmaTr [es]', 'x.muafsiz [es]'],
    'muaf kume BOSKEN hicbir eksik ortulmemeli (bugunku gercek durum)');

  /* SART 2: muafiyet en/tr boslugunu ORTMEZ. */
  assert.deepEqual(enTrEksikleriBul(['x.muaf', 'x.muafAmaTr', 'x.yokOlmus'], yapmaSozluk),
    ['x.muafAmaTr [tr]', 'x.yokOlmus (sozlukte yok)'],
    'bos tr ve sozlukte olmayan anahtar yakalanmali, dolu en/tr yakalanmamali');
  assert.deepEqual(enTrEksikleriBul([], yapmaSozluk), [],
    'bos liste hicbir en/tr eksigi bildirmemeli (bugunku gercek durum)');
});

/* Liste BOS oldugu surece SART 3 testi de hicbir sey gezmeden gecer -
 * "curume yok" ile "tarama bozuk" ayirt edilemez. Bu test o ayrimi yapar:
 * taramayi YAPMA bir sozluk ve YAPMA bir liste uzerinde kosar ve iki
 * curume bicimini de yakalamasi gerektigini dogrular. */
test('curume taramasi gercekten calisiyor (yapma girdi yakalaniyor)', () => {
  const yapmaSozluk = {
    'x.bekleyen':  { en: 'a', tr: 'b' },
    'x.cevrilmis': { en: 'a', tr: 'b', de: 'c' },
    'x.esAlmis':   { en: 'a', tr: 'b', es: 'c' }
  };
  const bulgu = curumeBul(['x.bekleyen', 'x.cevrilmis', 'x.esAlmis', 'x.yokOlmus'], yapmaSozluk);
  assert.deepEqual(bulgu.silinmis, ['x.yokOlmus'],
    'sozlukte olmayan anahtar yakalanmali');
  assert.deepEqual(bulgu.artikCevrilmis, ['x.cevrilmis', 'x.esAlmis'],
    'de ya da es almis anahtarlarin ikisi de yakalanmali');
  assert.deepEqual(curumeBul([], yapmaSozluk), { silinmis: [], artikCevrilmis: [] },
    'bos liste hicbir curume bildirmemeli (bugunku gercek durum)');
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

/* ==================================================================
 * TEPKI KITI  (client/js/reactions.js)
 *
 * Tepkiler oyuncunun ekraninda balon olarak belirir ve ONLINE macin ilk
 * dakikasinda gorunur. Yukaridaki ters yon testlerinin hicbiri bu dosyaya
 * BAKMIYORDU: (b) yalnizca index.html agacini gezer, (c) yalnizca
 * boards.js'i yukler. Tepki yazilari ikisinin de disinda, bir VERI
 * TABLOSUNUN icinde duruyordu - ve tamami Turkceydi.
 *
 * Olculen sey boards.js'teki ile ayni: yazi sozlukten gelmeli, sozluksuz
 * kosuda (sunucu reactions.js'i yukler) YEDEK yazi donmeli.
 * ================================================================== */

function reactionsYukle(T) {
  const kutu = { module: { exports: {} }, console };
  kutu.self = kutu;
  if (T) kutu.T = T;
  vm.createContext(kutu);
  vm.runInContext(fs.readFileSync(path.join(KOK, 'client/js/reactions.js'), 'utf8'), kutu);
  return kutu.module.exports;
}

test('tepki yazilari sozlukten geliyor, sabit Turkce kalmadi', () => {
  const R = reactionsYukle(ISARET);
  assert.equal(R.KIT.length, 12, 'kit 12 tepkiden olusur');

  for (const r of R.KIT) {
    assert.ok(r.anahtar, r.id + ' icin sozluk anahtari yok');
    assert.ok(M[r.anahtar], 'sozlukte yok: ' + r.anahtar);
    for (const d of DILLER) {
      assert.ok(M[r.anahtar][d] && String(M[r.anahtar][d]).trim(),
                r.anahtar + ' [' + d + ']');
    }
    /* Ipucu (title/aria-label) ve - yazili tepkide - balonun yazisi. */
    assert.equal(r.label, ISARET(r.anahtar),
      r.id + ' etiketi sozlukten gelmiyor (sabit mi kaldi?): ' + r.label);
    if (r.kind === 'text') {
      assert.equal(r.text, ISARET(r.anahtar),
        r.id + ' balon yazisi sozlukten gelmiyor: ' + r.text);
      assert.equal(R.render(r.id), r.glyph + ' ' + ISARET(r.anahtar), r.id + ' render');
    } else {
      assert.equal(R.render(r.id), r.glyph, r.id + ' emoji balonu yalnizca simge olmali');
    }
  }
});

test('i18n yokken reactions.js patlamaz, yedek yazi doner', () => {
  /* Sunucu reactions.js'i T olmadan yukler (bkz. server/server.js). */
  const R = reactionsYukle(null);
  for (const r of R.KIT) {
    assert.equal(r.label, r.yedek, r.id + ' yedek yazi vermedi: ' + r.label);
    if (r.kind === 'text') assert.equal(r.text, r.yedek, r.id);
    assert.ok(/^[\x20-\x7E]+$/.test(r.yedek), 'yedek yazi saf ASCII olmali: ' + r.yedek);
  }
  /* Sunucunun kullandigi iki kapi calismaya devam etmeli. */
  assert.ok(R.isValid('hayir'));
  assert.ok(R.KIT.some(r => r.id === R.pickFor('oyunKaybetti', () => 0)));
});

test('cevirisi olmayan tepki anahtar olarak ekrana dusmez', () => {
  const R = reactionsYukle((a) => a);            // her anahtar "eksik"
  for (const r of R.KIT) assert.equal(r.label, r.yedek, r.id);
});

/* ==================================================================
 * EKRANA GIDEN SABIT METIN  (client/js/*.js)
 *
 * Yukaridaki "Turkceye ozgu harf" tarayicisi yalnizca Turkceye ozgu
 * harfleri arar. SAF ASCII yazilmis Turkce ondan KACAR: 'Rakip araniyor',
 * 'Tablo kuruluyor', 'Henuz bitmis bir mac yok' hepsi o deligin icinden
 * gecti. Bu kontrol delige baska yonden bakar: DILE bakmaz, metnin NEREYE
 * gittigine bakar.
 *
 * Yontem: ekrana yazi koyan cagrilar ve atamalar bulunur, metni tasiyan
 * ARGUMAN ayiklanir ve orada DIZGI SABITI aranir. Oyuncunun gordugu her
 * metin T() uzerinden gelmeli; T()'nin ciktisi dizgi sabiti degildir, bu
 * yuzden dogru kod kendiliginden temiz cikar.
 *
 * SINIRI (bilerek dar tutuldu, yanlis alarm uretmesin diye):
 *   - Yalnizca BOSLUK iceren dizgiler sayilir. Tek sozcuk ('Rakip')
 *     kacar; CSS sinif adlarini ve veri etiketlerini ayirmanin baska
 *     ucuz bir yolu yok.
 *   - Metin once bir degiskene ya da yardimci fonksiyona konursa
 *     (howtoText() gibi) izlenemez.
 *   - Veri tablolarindaki adlar buraya dusmez; onlarin kendi testleri var
 *     (boards.js ve yukaridaki tepki testleri).
 * ================================================================== */

/* Kaynaktan yorumlari siler ama uzunlugu KORUR, boylece konumlar kaymaz. */
function yorumsuz(kaynak) {
  return kaynak.replace(/\/\*[\s\S]*?\*\//g, m => m.replace(/[^\n]/g, ' '))
               .replace(/(^|[^:])\/\/[^\n]*/g, (m, a) => a + ' '.repeat(m.length - a.length));
}

function dizgiSonu(s, i) {
  const q = s[i];
  for (let j = i + 1; j < s.length; j++) {
    if (s[j] === '\\') { j++; continue; }
    if (s[j] === q) return j;
  }
  return s.length;
}

/* s[i] bir '(' iken cagrinin UST DUZEY argumanlarini dondurur. */
function argumanlar(s, i) {
  const out = [];
  let derinlik = 0, bas = i + 1;
  for (let j = i; j < s.length; j++) {
    const c = s[j];
    if (c === "'" || c === '"' || c === '`') { j = dizgiSonu(s, j); continue; }
    if (c === '(' || c === '[' || c === '{') derinlik++;
    else if (c === ')' || c === ']' || c === '}') {
      derinlik--;
      if (derinlik === 0) { out.push(s.slice(bas, j)); return out; }
    } else if (c === ',' && derinlik === 1) { out.push(s.slice(bas, j)); bas = j + 1; }
  }
  return out;
}

/* Atamanin sag tarafi: ust duzey ';' ya da kapanan parantez gorulene dek. */
function atamaSagi(s, i) {
  let derinlik = 0;
  for (let j = i; j < s.length; j++) {
    const c = s[j];
    if (c === "'" || c === '"' || c === '`') { j = dizgiSonu(s, j); continue; }
    if (c === '(' || c === '[' || c === '{') derinlik++;
    else if (c === ')' || c === ']' || c === '}') { if (derinlik === 0) return s.slice(i, j); derinlik--; }
    else if (c === ';' && derinlik === 0) return s.slice(i, j);
  }
  return s.slice(i);
}

/* Karsilastirma operandlarini ('win', 'limit' gibi) atar: bunlar ekrana
 * giden metin degil, bir KOSULUN degeridir ve sink ifadesinin icinde
 * siklikla bulunurlar. Yalnizca ===/!==/==/!= ile BITISIK duranlar atilir;
 * ucuncu bir dalda duran gercek bir metin elenmez. */
const DIZGI_DESENI = /'(?:[^'\\]|\\.)*'|"(?:[^"\\]|\\.)*"/.source;
function kosullariAt(parca) {
  return parca
    .replace(new RegExp('([=!]==?)\\s*(' + DIZGI_DESENI + ')', 'g'), '$1')
    .replace(new RegExp('(' + DIZGI_DESENI + ')\\s*([=!]==?)', 'g'), '$2');
}

/* Sozluk anahtari gorunumunde mi? ('tour.izle', 'ayar.hatirlatmaAcildi')
 * Bunlar T()'ye verilen anahtarlardir, ekrana giden metin degil. */
const ANAHTAR_GIBI = /^[a-z][A-Za-z0-9]*(\.[A-Za-z0-9]+)+$/;

function parcaDizgileri(parca) {
  const out = [];
  for (const m of kosullariAt(parca).matchAll(/'((?:[^'\\]|\\.)*)'|"((?:[^"\\]|\\.)*)"/g)) {
    out.push(m[1] !== undefined ? m[1] : m[2]);
  }
  return out;
}

/* Ekrana yazi koyan cagrilar: [desen, metni tasiyan arguman sirasi].
 * el() ve el2() ikisi de (etiket, sinif, metin) imzasini kullanir. */
const YAZI_CAGRILARI = [
  [/\bUI\.toast\(/g, 0], [/\bUI\.status\(/g, 0], [/\bUI\.netState\(/g, 0],
  [/\bUI\.onlineMode\(/g, 1],
  [/(?<![\w.$])alert\(/g, 0], [/(?<![\w.$])confirm\(/g, 0],
  [/(?<![\w.$])el\(/g, 2], [/(?<![\w.$])el2\(/g, 2]
];

/* Verilen KAYNAK METINDE ekrana giden dizgi sabitlerini bulur. */
function ekranDizgileriKaynak(kaynak) {
  const s = yorumsuz(kaynak);
  const bulgu = [];
  const ekle = (parca, nerede) => {
    for (const v of parcaDizgileri(parca)) {
      if (!/[A-Za-z]/.test(v)) continue;
      if (v.length < 2) continue;              // 'x' gibi tek harfli ayraclar
      if (ANAHTAR_GIBI.test(v)) continue;      // T()'ye verilen sozluk anahtari
      bulgu.push({ nerede, v });
    }
  };
  for (const [re, idx] of YAZI_CAGRILARI) {
    for (const m of s.matchAll(re)) {
      const a = argumanlar(s, m.index + m[0].length - 1);
      if (a[idx] !== undefined) ekle(a[idx], m[0]);
    }
  }
  for (const m of s.matchAll(/\.setAttribute\(/g)) {
    const a = argumanlar(s, m.index + m[0].length - 1);
    if (a.length > 1 && /'(aria-label|title|placeholder)'/.test(a[0])) ekle(a[1], 'setAttribute');
  }
  for (const m of s.matchAll(/\.(textContent|innerText|innerHTML|title)\s*=\s*(?!=)/g)) {
    ekle(atamaSagi(s, m.index + m[0].length), '.' + m[1] + ' =');
  }
  return bulgu;
}

function ekranDizgileri(dosya) {
  return ekranDizgileriKaynak(fs.readFileSync(path.join(KOK, 'client/js', dosya), 'utf8'))
    .map(b => Object.assign({ dosya }, b));
}

/* MUAFIYET: tek tek dizgi, aile degil - tam esitlikle sinanir.
 * Buraya yalnizca HER DILDE AYNI kalan isaretler girer. */
const EKRAN_MUAF = [
  ' vs ',       // online macta iki oyuncu adinin arasindaki ayrac
  'VS'          // turnuva tablosunda eslesme ayraci
];

/* vitrin.js OYUNUN parcasi degil: tasarim vitrini (client/vitrin.html)
 * icin yazilmis, index.html onu HIC yuklemez. Muafiyet kor nokta olmasin
 * diye bu iki iddia asagidaki testte dogrulanir. */
const VITRIN = 'vitrin.js';

function ekranTaranacakDosyalar() {
  return fs.readdirSync(path.join(KOK, 'client/js'))
    .filter(f => f.endsWith('.js') && f !== 'i18n.js' && f !== VITRIN);
}

test('ekrana giden sabit metin yok, hepsi T() uzerinden geliyor', () => {
  const kacak = [];
  for (const f of ekranTaranacakDosyalar()) {
    for (const b of ekranDizgileri(f)) {
      if (EKRAN_MUAF.includes(b.v)) continue;
      kacak.push(b.dosya + ' [' + b.nerede + '] ' + JSON.stringify(b.v));
    }
  }
  assert.deepEqual(kacak, [],
    'ekrana dogrudan yazilan sabit metin (sozluge tasi, T() ile cagir):\n  ' +
    kacak.join('\n  '));
});

test('ekran metni taramasinin muafiyetleri hala gecerli', () => {
  /* 1) vitrin.js gercekten oyunun disinda mi? */
  const index = fs.readFileSync(path.join(KOK, 'client/index.html'), 'utf8');
  const vitrin = fs.readFileSync(path.join(KOK, 'client/vitrin.html'), 'utf8');
  assert.ok(!index.includes(VITRIN),
    'vitrin.js artik index.html tarafindan yukleniyor; muafiyeti kaldir');
  assert.ok(vitrin.includes(VITRIN),
    'vitrin.html artik vitrin.js yuklemiyor; muafiyeti gozden gecir');

  /* 2) Muaf tutulan her dizgi hala kodda mi? Degilse liste curumus demektir. */
  const tum = [];
  for (const f of ekranTaranacakDosyalar()) for (const b of ekranDizgileri(f)) tum.push(b.v);
  for (const v of EKRAN_MUAF) {
    assert.ok(tum.includes(v), 'EKRAN_MUAF listesinde karsiliksiz dizgi: ' + JSON.stringify(v));
  }
});

/* Taramanin KENDISI calisiyor mu?
 *
 * Depoda kacak kalmadigi icin "hicbir sey bulamayan" bir tarama da sessizce
 * gecerdi. Burada taramaya, HER sink ailesinden birer ornek tasiyan yapma
 * bir kaynak verilir: bir aile listeden dusurulurse bu test duser.
 * Ayrica dort OLUMSUZ ornek var: sinif adi, T() cagrisi, yorum ve
 * karsilastirma operandi yakalanmamali. */
const YAPMA_KAYNAK = [
  "UI.toast('aa bb');",
  "UI.status('cc dd');",
  "UI.netState('ee ff');",
  "UI.onlineMode('waiting', { text: 'gg hh' });",
  "alert('ii jj');",
  "confirm('kk ll');",
  "box.appendChild(el('span', 'sinif', 'mm nn'));",
  "box.appendChild(el2('b', 'sinif', 'oo pp'));",
  "b.setAttribute('aria-label', 'qq rr');",
  "d.textContent = 'ss tt';",
  "d.innerText = 'uu vv';",
  "d.innerHTML = 'ww xx';",
  "d.title = 'yy zz';",
  /* --- yakalanmamasi gerekenler --- */
  "d.className = 'bir iki uc';",
  "UI.toast(T('ornek.anahtar'), 1800, 'ok');",
  "/* yorumdaki 'gizli metin' sayilmaz */",
  "d.textContent = (x === 'win') ? T('a.b') : T('c.d');"
].join('\n');

test('ekran metni taramasi her sink ailesini gercekten tariyor', () => {
  const bulunan = ekranDizgileriKaynak(YAPMA_KAYNAK).map(b => b.v).sort();
  const beklenen = ['aa bb', 'cc dd', 'ee ff', 'gg hh', 'ii jj', 'kk ll',
                    'mm nn', 'oo pp', 'qq rr', 'ss tt', 'uu vv', 'ww xx', 'yy zz'].sort();
  assert.deepEqual(bulunan, beklenen,
    'tarama sink ailelerinden birini kaybetti ya da yanlis alarm uretti');
});

test('ekran metni taramasi tek sozcuklu metni de goruyor', () => {
  /* 'oyuncu' rozeti ve 'WON' kurdelesi tam bu desende kacmisti: bosluksuz,
   * tek sozcuk. Sozluk anahtari gorunumunde olmadiklari icin yakalanirlar. */
  const bulunan = ekranDizgileriKaynak(
    "d.appendChild(el('span', 'btag', 'oyuncu'));\n" +
    "rb.appendChild(el('b', null, 'WON'));").map(b => b.v).sort();
  assert.deepEqual(bulunan, ['WON', 'oyuncu']);
});

/* ==================================================================
 * VERI TABLOLARINDAKI ADLAR  (config.js arenalari, career.js dereceleri)
 *
 * Bu adlar ekrana sink uzerinden DEGIL, bir nesnenin 'name' alani olarak
 * gider; yukaridaki tarama onlari goremez. boards.js ve reactions.js gibi
 * onlarin da kendi kapisi var: adAnahtar/adYedek + ceviren 'name' getter.
 *
 * Arena adi HER TURUN BASINDA arena kartinda, derece adi ANA MENUDEKI
 * seritte gorunur - ikisi de oyuncunun ilk saniyede gordugu yazilardir.
 * ================================================================== */

function modulYukle(yol, T) {
  const kutu = { module: { exports: {} }, console };
  kutu.self = kutu;
  if (T) kutu.T = T;
  vm.createContext(kutu);
  vm.runInContext(fs.readFileSync(path.join(KOK, yol), 'utf8'), kutu);
  return kutu.module.exports;
}

function arenalar(C) { return C.ARENAS.concat([C.GOLD, C.LOBBY]); }

test('arena adlari sozlukten geliyor, sabit Turkce ad kalmadi', () => {
  const C = modulYukle('client/js/config.js', ISARET);
  const liste = arenalar(C);
  assert.equal(liste.length, 5, 'uc tur arenasi + GOLD + LOBI');
  for (const a of liste) {
    assert.ok(a.adAnahtar, a.id + ' icin ad anahtari yok');
    assert.ok(M[a.adAnahtar], 'sozlukte yok: ' + a.adAnahtar);
    for (const d of DILLER) assert.ok(M[a.adAnahtar][d], a.adAnahtar + ' [' + d + ']');
    assert.equal(a.name, ISARET(a.adAnahtar),
      a.id + ' adi sozlukten gelmiyor (sabit mi kaldi?): ' + a.name);
  }
  // GOLD TUR'un adi oyun ekranindaki rozetle AYNI anahtardan gelmeli,
  // ikinci bir karsilik tutulmamali.
  assert.equal(C.GOLD.adAnahtar, 'oyun.gold');
  // arenaFor() ile secilen arena da cevrilmis ad vermeli.
  assert.equal(C.arenaFor(1).name, ISARET(C.ARENAS[1].adAnahtar));
});

test('i18n yokken config.js patlamaz, arena yedek adi doner', () => {
  // Sunucu ve testler config.js'i T olmadan yukler.
  const C = modulYukle('client/js/config.js', null);
  for (const a of arenalar(C)) {
    assert.equal(a.name, a.adYedek, a.id + ' yedek ad vermedi: ' + a.name);
    assert.ok(/^[\x20-\x7E]+$/.test(a.adYedek), 'yedek ad saf ASCII olmali: ' + a.adYedek);
  }
});

test('kariyer derece adlari sozlukten geliyor, sabit Turkce ad kalmadi', () => {
  const Career = modulYukle('client/js/career.js', ISARET);
  assert.equal(Career.TIERS.length, 8, 'sekiz basamak');
  for (const t of Career.TIERS) {
    assert.ok(t.adAnahtar, t.id + ' icin ad anahtari yok');
    assert.ok(M[t.adAnahtar], 'sozlukte yok: ' + t.adAnahtar);
    for (const d of DILLER) assert.ok(M[t.adAnahtar][d], t.adAnahtar + ' [' + d + ']');
    assert.equal(t.name, ISARET(t.adAnahtar),
      t.id + ' derece adi sozlukten gelmiyor: ' + t.name);
  }
  // Oyuncunun gordugu ad tierOf() ciktisindan okunur.
  assert.equal(Career.tierOf(1).name, ISARET(Career.TIERS[0].adAnahtar));
  assert.ok(Career.tierOf(999).name.startsWith('<<derece.'));
});

test('i18n yokken career.js patlamaz, derece yedek adi doner', () => {
  // career.js SUNUCUDA da calisir (server/accounts.js).
  const Career = modulYukle('client/js/career.js', null);
  for (const t of Career.TIERS) {
    assert.equal(t.name, t.adYedek, t.id + ' yedek ad vermedi: ' + t.name);
    assert.ok(/^[\x20-\x7E]+$/.test(t.adYedek), 'yedek ad saf ASCII olmali: ' + t.adYedek);
  }
  // Derece KARSILASTIRMASI id'ye bagli kalmali, ada degil.
  assert.ok(Career.tierOf(40).id > Career.tierOf(1).id);
});

/* Siralama listesindeki derece adi: sunucu artik ad GONDERMEZ, istemci
 * seviyeden kendi dilinde uretir. Sunucu yine ad gondermeye baslarsa o ad
 * tek dilde (yedek) olur ve listedeki herkes Ingilizce gorurdu. */
test('siralamada derece adi istemcide uretiliyor', () => {
  const accounts = fs.readFileSync(path.join(KOK, 'server/accounts.js'), 'utf8');
  assert.ok(!/tier:\s*Career\.tierOf\(lv\.level\)\.name/.test(accounts),
    'sunucu siralamada derece ADINI gonderiyor; istemci cevirisi devre disi kalir');
  const screens = fs.readFileSync(path.join(KOK, 'client/js/screens.js'), 'utf8');
  assert.ok(/root\.Career\.tierOf\(r\.level\)/.test(screens),
    'siralama satiri dereceyi seviyeden uretmiyor');
  assert.ok(!/r\.tier\b/.test(screens),
    'siralama satiri hala sunucunun gonderdigi r.tier alanini okuyor');
});

/* --------------------------------------------------------------------
 * HITAP TUTARLILIGI (du vs Sie/Ihr) - gorev hitap-tutarliligi/task-1.
 *
 * Oyun Almanca'da SAMIMI (du) hitapla konusuyor (56 du-ailesi kullanimi:
 * du/dich/dir/dein...). Dort anahtar (ad.baslik, ad.aciklama,
 * ad.placeholder, ayar.ad) bicimsel Sie/Ihr kullaniyordu - oyun iki farkli
 * sesle konusuyordu. Bu bolum o kusuru kalici olarak engeller.
 *
 * Toptan bir "Sie" yasagi YANLISTIR: gizlilik.anahtarMetin.de icinde
 * ("...gespeichert wird. Sie dient dazu...") MESRU bir zamir kullanimi var
 * (disil "Zahl" ismini karsiliyor, cumle basinda oldugu icin buyuk harfli).
 * Bu yuzden iki ayri kural kullanilir:
 *
 * 1) KESIN YASAK - buyuk harfli Ihr-ailesi: Ihr, Ihre, Ihrem, Ihren,
 *    Ihrer, Ihres, Ihnen. Bu sozcukler BICIMSEL HITAP disinda bir anlama
 *    gelmez (kucuk "ihr" = "onun/onlarin" AYRI SOZCUKTUR, case-sensitive
 *    \b eslesmesi onu zaten disarida birakir - yasaklanmaz).
 *
 * 2) KOSULLU YASAK - capitalized "Sie"/"SIE" yalnizca CUMLE BASINDA
 *    mesru sayilir (Almanca'da cumle basi her sozcugu buyutur; "sie" =
 *    o/onlar/siz zamiri de cumle basinda byk harfle yazilir). Cumle
 *    ORTASINDA buyuk harfli Sie/SIE ise bicimsel hitaptir ve yasaktir.
 *    "Cumle basi" = dizginin EN BASI VEYA bir onceki '.'/'!'/'?'
 *    isaretinden sonraki ilk sozcuk (aradaki bosluk/tirnak yok sayilir).
 *    BUYUK HARFLI BASLIK TUZAGI: bu kural \b(Sie|SIE)\b olarak YAZILIR -
 *    yalnizca kucuk harf \bSie\b yazilsaydi tumu buyuk harfli basliklar
 *    ("WIE HEISSEN SIE?") KACARDI (bu depoda ayni sinif - yerel/buyuk-harf
 *    duyarli tarama - test/magaza.test.js'te duz .toLowerCase() Turkce
 *    I/noktali-I yuzunden UC KEZ delik vermisti).
 *
 * KABUL EDILEN TEORIK BOSLUK: cumle basinda BILINCLI kullanilmis bicimsel
 * "Sie" ("Sie sind registriert." gibi yeni, ayri bir cumle) bu kuraldan
 * KACAR ve yakalanamaz - cunku zamir "sie" de ayni konumda ayni sekilde
 * buyur. Su an sozlukte boyle bir durum YOK (asagidaki tum-sozluk
 * taramasi bunu dogrular); ileride eklenirse elle incelenmesi gerekir.
 */

const IHR_AILESI = ['Ihr', 'Ihre', 'Ihrem', 'Ihren', 'Ihrer', 'Ihres', 'Ihnen'];

/* Metinde buyuk harfli Ihr-ailesinden biri gectiyse o sozcugu, gecmediyse
 * null doner. */
function ihrAilesiVurusu(metin) {
  for (const kelime of IHR_AILESI) {
    if (new RegExp('\\b' + kelime + '\\b').test(metin)) return kelime;
  }
  return null;
}

/* Metinde CUMLE ORTASINDA buyuk harfli Sie/SIE gectiyse baglamini (kisa
 * bir alinti) dondurur; hicbiri yoksa ya da hepsi cumle basindaysa null
 * doner. */
function cumleOrtasiSieVurusu(metin) {
  const re = /\b(Sie|SIE)\b/g;
  let m;
  while ((m = re.exec(metin))) {
    const once = metin.slice(0, m.index).replace(/[\s"']+$/, '');
    const cumleBasindaMi = once.length === 0 || /[.!?]$/.test(once);
    if (!cumleBasindaMi) {
      return metin.slice(Math.max(0, m.index - 20), m.index + m[0].length + 10);
    }
  }
  return null;
}

test('Almanca hitap tutarli: ad.baslik/ad.aciklama/ad.placeholder/ayar.ad artik du-ailesi', () => {
  const ANAHTARLAR = ['ad.baslik', 'ad.aciklama', 'ad.placeholder', 'ayar.ad'];
  for (const a of ANAHTARLAR) {
    assert.ok(M[a] && M[a].de, a + ' icin de degeri yok');
    const metin = M[a].de;
    assert.equal(ihrAilesiVurusu(metin), null,
      a + '.de hala bicimsel Ihr-ailesi iceriyor: "' + metin + '"');
    assert.equal(cumleOrtasiSieVurusu(metin), null,
      a + '.de hala cumle-ortasi bicimsel Sie/SIE iceriyor: "' + metin + '"');
  }
});

test('hitap kurali yanlis alarm uretmiyor: gizlilik.anahtarMetin mesru zamir Sie ile gecer', () => {
  const metin = M['gizlilik.anahtarMetin'] && M['gizlilik.anahtarMetin'].de;
  assert.ok(metin, 'gizlilik.anahtarMetin.de bulunamadi (olcum anahtari degisti mi?)');
  assert.ok(/\bSie\b/.test(metin),
    'beklenen mesru Sie zamiri bu metinde artik yok (olcum satiri degisti mi?)');
  assert.equal(ihrAilesiVurusu(metin), null, 'gizlilik.anahtarMetin.de Ihr-ailesi icermemeli');
  assert.equal(cumleOrtasiSieVurusu(metin), null,
    'mesru cumle-basi zamir Sie yanlislikla bicimsel hitap sayildi: "' + metin + '"');
});

test('hitap kurali TUM sozlukte (410 anahtar) 0 vurus veriyor', () => {
  const vurular = [];
  for (const anahtar of Object.keys(M)) {
    const metin = M[anahtar] && M[anahtar].de;
    if (!metin) continue;
    const ihr = ihrAilesiVurusu(metin);
    if (ihr) vurular.push(anahtar + ' (Ihr-ailesi: ' + ihr + ')');
    const sie = cumleOrtasiSieVurusu(metin);
    if (sie) vurular.push(anahtar + ' (cumle-ortasi Sie: "' + sie + '")');
  }
  assert.deepEqual(vurular, [],
    'sozlukte beklenmeyen hitap vurusu (beklenen: 0): ' + JSON.stringify(vurular));
});
