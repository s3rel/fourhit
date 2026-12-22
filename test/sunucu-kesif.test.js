/* FourHit - sunucu kesfi (kurtarma kanali)
 *
 *   node --test test/sunucu-kesif.test.js
 *
 * Paketlenmis surumde sunucunun adresi uygulamanin ICINE gomulur. IP
 * degisirse kurulu HER surum olur ve tek care yeni bir magaza surumudur.
 * client/js/net.js bunun icin bir KURTARMA KANALI tutar: baglanti israrla
 * kurulamayinca depodaki sunucu.json okunur ve yeni adrese gecilir.
 *
 * Bu kanalin iki yonu de sessizce bozulabilir, ikisi de burada olculur:
 *
 *   1. KANAL ACILISTA CALISMAMALI. Her acilista uzaktan dosya cekmek
 *      gecikme ekler ve GitHub erisilemezken CALISAN uygulamayi bozar.
 *      Mutlu yolda tek bir kesif istegi bile atilmamali.
 *   2. KANAL UYGULAMAYI KILITLEYEMEMELI. Kesiften gelen adres de olursa
 *      onbellek temizlenip gomulu adrese DONULMELI; yanlis bir deger
 *      kurulu surumu kalici olarak kilitleyemez.
 *
 * Ayrica kanal TLS'i ASLA DUSUREMEZ: gomulu adres wss:// iken kesiften
 * ws:// gelirse calisan bir TLS baglantisi sessizce duz metne duser,
 * oyuncu bunu fark etmez ve hesap anahtari dahil her sey aciga cikar.
 * Kesif YUKSELTEBILIR, dusuremez.
 *
 * NOT: net.js hem tarayicida hem Node'da yuklenir. Burada WebSocket,
 * fetch ve localStorage sahteleriyle calisilir; gercek ag kullanilmaz.
 */
'use strict';

const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');

const KOK = path.resolve(__dirname, '..');
const NET = path.join(KOK, 'client', 'js', 'net.js');
const CONFIG = require(path.join(KOK, 'client', 'js', 'config.js'));
const ANAHTAR = 'fourhit.sunucu';

function bekle(ms) { return new Promise(r => setTimeout(r, ms)); }

/* Kosul saglanana kadar bekler; saglanmazsa false doner (assert cagirana
 * birakilir, boylece hata mesaji testin kendi diliyle yazilabilir). */
async function kosulBekle(fn, ms) {
  const son = Date.now() + (ms || 8000);
  while (Date.now() < son) {
    if (fn()) return true;
    await bekle(10);
  }
  return false;
}

/* Kuresel degeri testin SONUNDA eski haline dondurur. t.after kullanilir
 * cunku duz bir geri alma satiri ilk patlayan assert'te atlanir ve
 * sonraki testler kirli bir kuresel alanda kosar. */
function kuresel(t, ad, deger) {
  const vardi = Object.prototype.hasOwnProperty.call(global, ad);
  const onceki = global[ad];
  global[ad] = deger;
  t.after(() => { if (vardi) global[ad] = onceki; else delete global[ad]; });
}

/* Tek bir test icin yalitilmis bir net.js ornegi kurar.
 *
 * secenekler:
 *   gomulu    - uygulamanin icine gomulu adres (FOURHIT_SUNUCU)
 *   onbellek  - teste baslarken localStorage'da duran kesif adresi
 *   esik      - KESIF_ESIK (verilmezse CONFIG'in gercek degeri)
 *   acilir    - true | false | (adres, sira) => boolean; soket acilir mi
 *   asili     - (adres, sira) => boolean; soket NE ACILSIN NE KAPANSIN
 *   acildiginda - (adres, sira) => void; soket KURULDUGU anda cagrilir
 *   cevap     - kesif isteginden donecek JSON govdesi
 *   kesifElde - kesif sozunu test cozsun (durum.kesifCoz)
 *   kesifAtar - fetch cagrisi SENKRON atsin
 *   kesifRed  - fetch sozu reddedilsin
 *   bozukJson - govde JSON olarak cozulemesin
 *   depoAtar  - localStorage her erisimde atsin (gizli sekme)
 *   silmeAtar - yalnizca removeItem atsin (okuma/yazma calissin)
 *   zamanAsimi - CONFIG.KESIF_ZAMAN_ASIMI_MS yerine kullanilacak deger
 */
function ortam(t, secenekler) {
  const o = secenekler || {};
  const durum = {
    acilan: [],        // sirayla denenen WebSocket adresleri
    kesifSayaci: 0,
    kesifAdresi: null,
    depo: {},
    yazilanlar: [],    // localStorage'a yazilmaya CALISILAN her deger
    soketler: [],      // kurulan sahte WebSocket nesneleri
    gonderilen: [],    // { adres, veri } - soketten GERCEKTEN cikan mesajlar
    kesifCoz: null,    // kesifElde ile: cevabi testin kendisi verir
    bitti: false
  };

  if (o.onbellek) durum.depo[ANAHTAR] = o.onbellek;

  function acilirMi(adres, sira) {
    return typeof o.acilir === 'function' ? !!o.acilir(adres, sira) : !!o.acilir;
  }

  /* Sahte WebSocket: adresi kaydeder, sonra istenen sonuca gore ya acilir
   * ya kapanir. Kapanma ASENKRON olmali - net.connect() onclose'u ancak
   * yapicidan DONDUKTEN sonra bagliyor. */
  function SahteWS(adres) {
    durum.acilan.push(adres);
    durum.soketler.push(this);
    const sira = durum.soketler.length;   // 1'den baslayan deneme numarasi
    this.url = adres;
    this.readyState = 0;
    const ws = this;
    const basarili = acilirMi(adres, sira);
    const asili = typeof o.asili === 'function' ? !!o.asili(adres, sira) : false;

    /* acildiginda, soketin acilmasindan HEMEN ONCE calisir: net.connect
     * geri donmus ve net.ws atanmistir, ama onopen henuz tetiklenmemistir.
     * Yaris senaryolarinin kritik araligi tam burasi - zamanlayici
     * ayarlayip sans denemek yerine sira ELLE kuruluyor. (Ayni gecikmeli
     * iki zamanlayici kayit sirasiyla calisir.) */
    if (typeof o.acildiginda === 'function') {
      setTimeout(function () {
        if (durum.bitti) return;
        o.acildiginda(adres, sira);
      }, 0);
    }
    if (!asili) {
      setTimeout(function () {
        if (durum.bitti) return;
        if (basarili) { ws.readyState = 1; if (ws.onopen) ws.onopen(); }
        else { ws.readyState = 3; if (ws.onclose) ws.onclose(); }
      }, 0);
    }
  }
  SahteWS.prototype.send = function (ham) {
    let veri; try { veri = JSON.parse(ham); } catch (e) { veri = ham; }
    durum.gonderilen.push({ adres: this.url, veri: veri });
  };
  SahteWS.prototype.close = function () { this.readyState = 3; };

  function sahteFetch(adres) {
    durum.kesifSayaci++;
    durum.kesifAdresi = adres;
    if (o.kesifAtar) throw new Error('ag yok');
    if (o.kesifRed) return Promise.reject(new Error('ag yok'));
    const govde = function (deger) {
      return {
        json: function () {
          if (o.bozukJson) return Promise.reject(new SyntaxError('bozuk JSON'));
          return Promise.resolve(deger);
        }
      };
    };
    if (o.kesifElde) {
      return new Promise(function (coz) {
        durum.kesifCoz = function (deger) { coz(govde(deger)); };
      });
    }
    return Promise.resolve(govde(o.cevap));
  }

  /* yazilanlar AYRICA tutulur: net.js yanlis bir adresi once yazip sonra
   * okurken eleyebilir; o durumda depo temiz gorunur ama hata yine de
   * yapilmistir. Dusurme korumasi bu yuzden YAZMA anindan olculur. */
  const depo = o.depoAtar ? {
    getItem() { throw new Error('gizli sekme'); },
    setItem(k, v) { durum.yazilanlar.push(String(v)); throw new Error('gizli sekme'); },
    removeItem() { throw new Error('gizli sekme'); }
  } : {
    getItem(k) { return Object.prototype.hasOwnProperty.call(durum.depo, k) ? durum.depo[k] : null; },
    setItem(k, v) { durum.yazilanlar.push(String(v)); durum.depo[k] = String(v); },
    removeItem(k) {
      // silmeAtar: okuma/yazma calisir ama SILME atar - gercek bir gizli
      // sekme davranisi degil, "silinemeyen zehirli deger" senaryosu
      if (o.silmeAtar) throw new Error('silinemiyor');
      delete durum.depo[k];
    }
  };

  kuresel(t, 'WebSocket', SahteWS);
  kuresel(t, 'fetch', sahteFetch);
  kuresel(t, 'localStorage', depo);

  // net.js kuresel degil MODUL duzeyinde de durum tutar (kesif bir kez
  // denenir); her test taze bir ornek alsin diye onbellek bosaltilir.
  delete require.cache[require.resolve(NET)];
  const mod = require(NET);
  const ekstra = {};
  if (o.esik) ekstra.KESIF_ESIK = o.esik;
  if (o.zamanAsimi) ekstra.KESIF_ZAMAN_ASIMI_MS = o.zamanAsimi;
  mod.CONFIG = Object.keys(ekstra).length ? Object.assign({}, CONFIG, ekstra) : CONFIG;
  if (o.gomulu) mod.FOURHIT_SUNUCU = o.gomulu;

  durum.net = mod.Net.create();
  t.after(() => { durum.bitti = true; durum.net.close(); });
  return durum;
}

/* --- 1. mutlu yol: kesif ACILISTA calismaz -------------------------- */

test('gomulu adres calisirken kesif HIC denenmez', async (t) => {
  const GOMULU = 'ws://gomulu.test:8090/ws';
  const o = ortam(t, {
    gomulu: GOMULU,
    acilir: true,
    cevap: { ws: 'ws://baska.test:9000/ws' }   // denense gorulur
  });

  o.net.connect('deneme');
  assert.ok(await kosulBekle(() => o.net.state === 'bagli', 2000),
    'gomulu adresle baglanti kurulmaliydi');

  await bekle(500);   // acilista bir istek atilacaksa burada atilirdi

  assert.equal(o.kesifSayaci, 0,
    'calisan baglantida kesif istegi ATILMAMALI - acilisa gecikme eklemez ' +
    've GitHub erisilemezken calisan uygulamayi bozmaz');
  assert.deepEqual(o.acilan, [GOMULU], 'yalnizca gomulu adres denenmeli');
  assert.equal(o.depo[ANAHTAR], undefined, 'onbellege bir sey yazilmamali');
});

/* --- 2. esige ulasinca kesif ve adres degisimi ---------------------- */

test('esige ulasinca kesif denenir ve FARKLI adrese gecilir', async (t) => {
  const GOMULU = 'ws://eski.test:8090/ws';
  const YENI = 'ws://yeni.test:9000/ws';
  const o = ortam(t, {
    gomulu: GOMULU,
    acilir: (adres) => adres === YENI,   // eski adres artik hic acilmiyor
    cevap: { ws: YENI }
  });

  o.net.connect('deneme');
  assert.ok(await kosulBekle(() => o.net.state === 'bagli', 15000),
    'kesiften gelen adresle baglanilmaliydi, denenenler: ' + o.acilan.join(', '));

  assert.equal(o.kesifSayaci, 1, 'kesif TAM OLARAK bir kez denenmeli');
  assert.equal(o.kesifAdresi, CONFIG.KESIF_URL, 'CONFIG.KESIF_URL kullanilmali');
  assert.equal(o.acilan[o.acilan.length - 1], YENI, 'son deneme yeni adres olmali');
  assert.equal(o.depo[ANAHTAR], YENI, 'yeni adres onbellege yazilmali');

  /* Esikten ONCE kesfe gidilmemeli: ilk KESIF_ESIK deneme hep gomulu
   * adres olmali, yoksa "once gomulu adresi dene" sarti delinmis olur. */
  const once = o.acilan.slice(0, CONFIG.KESIF_ESIK);
  assert.equal(once.length, CONFIG.KESIF_ESIK, 'esik kadar deneme yapilmali');
  assert.ok(once.every(a => a === GOMULU),
    'esige kadar yalnizca gomulu adres denenmeli: ' + once.join(', '));
});

test('kesif sirasinda UCTA KALAN soket yeni oturumu sessizce bozmaz', async (t) => {
  const ESKI = 'ws://eski.test:8090/ws';
  const YENI = 'ws://yeni.test:9000/ws';

  /* Kesif saniyeler surebilir (zaman asimi 5000 ms), yeniden baglanma
   * beklemesi ise cok daha kisadir. Yani kesif donerken ESKI adrese acilmis
   * bir soket UCTA olabilir. Birakilirsa, yeni adrese baglandiktan SONRA
   * kapanir ve onclose'u CANLI soketin referansini (net.ws) sifirlar:
   * oyuncu "bagli" gorur, ama hello kuyrukta kalir ve oturum hic kurulmaz.
   *
   * Yaris zamanlayiciya birakilmaz; en kotu sira ELLE kuruluyor: ucuncu
   * soket net.ws'e atandiktan SONRA ama ACILMADAN once, ucta kalan ikinci
   * soketin onclose'u tetikleniyor. */
  let o;
  o = ortam(t, {
    gomulu: ESKI,
    esik: 1,
    acilir: (adres) => adres === YENI,
    asili: (adres, sira) => sira === 2,     // 2. deneme ucta kalir
    kesifElde: true,                        // kesif cevabini test verir
    acildiginda: (adres, sira) => {
      if (sira === 3 && o.soketler[1] && o.soketler[1].onclose) o.soketler[1].onclose();
    }
  });

  o.net.connect('deneme');
  assert.ok(await kosulBekle(() => o.acilan.length >= 2 && o.kesifCoz, 6000),
    'ikinci deneme baslamali ve kesif istegi ucta olmali');
  assert.equal(o.acilan[1], ESKI, 'ucta kalan soket eski adrese acilmis olmali');

  o.kesifCoz({ ws: YENI });                 // kesif TAM BU ANDA donuyor
  assert.ok(await kosulBekle(() => o.net.state === 'bagli', 6000),
    'yeni adrese baglanilmaliydi, denenenler: ' + o.acilan.join(', '));
  await bekle(100);

  const hello = o.gonderilen.filter(g => g.adres === YENI && g.veri && g.veri.t === 'hello');
  assert.equal(hello.length, 1,
    'hello YENI adrese GERCEKTEN gonderilmeli - kuyrukta kalirsa oyuncu ' +
    '"bagli" gorur ama oturum hic kurulmaz. Gonderilenler: ' +
    JSON.stringify(o.gonderilen));
  assert.equal(o.net.queue.length, 0, 'kuyruk bos kalmali');
  assert.equal(o.net.ws, o.soketler[o.soketler.length - 1],
    'canli soketin referansi silinmemeli');
});

test('kesif donerken baglanti KURULMUSSA canli oturum kapatilmaz', async (t) => {
  const ESKI = 'ws://eski.test:8090/ws';
  const YENI = 'ws://yeni.test:9000/ws';

  /* Ucta kalan soketi etkisizlestirmek (bir ustteki test) CANLI oturumu
   * da kapatacak sekilde yazilirsa yeni bir sessiz hata dogar: kesif 5
   * saniyeye kadar surebilir ve o arada yeniden baglanma gomulu adrese
   * BASARIYLA baglanmis olabilir. Kesif farkli bir adres donunce calisan
   * oyun koparilmamali; yeni adres onbellege yazilip bir sonraki yeniden
   * baglanmaya birakilmali. */
  const o = ortam(t, {
    gomulu: ESKI,
    esik: 1,
    acilir: (adres, sira) => sira >= 2,   // 1. deneme duser, 2. deneme ACILIR
    kesifElde: true
  });

  o.net.connect('deneme');
  assert.ok(await kosulBekle(() => o.net.state === 'bagli' && o.kesifCoz, 6000),
    'ikinci deneme baglanmali ve kesif istegi ucta olmali');
  const canli = o.net.ws;
  assert.equal(canli, o.soketler[1], 'canli soket ikinci deneme olmali');

  o.kesifCoz({ ws: YENI });               // kesif FARKLI bir adres donuyor
  await bekle(200);

  assert.equal(o.net.state, 'bagli', 'oturum acik kalmali');
  assert.equal(o.net.ws, canli, 'canli soketin referansi degismemeli');
  assert.notEqual(canli.readyState, 3,
    'calisan oturum KAPATILMAMALI - oyuncunun maci ortasinda kopar');
  assert.ok(o.acilan.every(a => a === ESKI),
    'canli oturum varken yeni adrese soket acilmamali: ' + o.acilan.join(', '));
  assert.equal(o.depo[ANAHTAR], YENI,
    'yeni adres onbellege yazilmali - bir sonraki yeniden baglanmada kullanilir');
});

test('zaman asimindan SONRA gelen kesif cevabi yok sayilir', async (t) => {
  const GOMULU = 'ws://gomulu.test:8090/ws';
  const YENI = 'ws://gec.test:9000/ws';
  const o = ortam(t, {
    gomulu: GOMULU,
    esik: 1,
    zamanAsimi: 60,          // kesif 60 ms icinde donmezse iptal
    acilir: false,
    kesifElde: true
  });

  o.net.connect('deneme');
  assert.ok(await kosulBekle(() => !!o.kesifCoz, 5000), 'kesif istegi atilmaliydi');
  await bekle(250);          // zaman asimi coktan doldu
  o.kesifCoz({ ws: YENI });  // cevap GEC geldi
  await bekle(200);

  assert.deepEqual(o.yazilanlar, [],
    'gec gelen cevap onbellege YAZILMAMALI: ' + o.yazilanlar.join(', '));
  assert.ok(o.acilan.every(a => a === GOMULU),
    'gec gelen cevaba gore adres degistirilmemeli: ' + o.acilan.join(', '));
});

/* --- 3. gecersiz degerler yok sayilir ------------------------------- */

const GECERSIZ = [
  ['bos dizgi', { ws: '' }],
  ['sayi', { ws: 8090 }],
  ['http:// adresi', { ws: 'http://sahte.test/ws' }],
  ['govdesiz ws://', { ws: 'ws://' }],
  // 'ws:///' once dogrulanip sonra normalize edilirse 'ws:' olur ve her
  // WebSocket cagrisini attirir - sirayi tersine cevirmenin bekcisi
  ['sadece egik cizgi', { ws: 'ws:///' }],
  ['ws alani yok', { guncellendi: '2026-12-22' }]
];

for (const [ad, cevap] of GECERSIZ) {
  test('kesif gecersiz deger donerse YOK SAYILIR: ' + ad, async (t) => {
    const GOMULU = 'ws://gomulu.test:8090/ws';
    const o = ortam(t, { gomulu: GOMULU, esik: 1, acilir: false, cevap: cevap });

    o.net.connect('deneme');
    assert.ok(await kosulBekle(() => o.kesifSayaci > 0, 5000), 'kesif denenmeliydi');
    await bekle(400);   // gecersiz deger islenecekse bu arada islenir

    assert.deepEqual(o.yazilanlar, [],
      'gecersiz deger onbellege YAZILMAYA BILE kalkisilmamali: ' + o.yazilanlar.join(', '));
    assert.equal(o.depo[ANAHTAR], undefined, 'gecersiz deger onbellege YAZILMAMALI');
    assert.ok(o.acilan.every(a => a === GOMULU),
      'gomulu adres disina cikilmamali: ' + o.acilan.join(', '));
  });
}

test('kesif govdesi JSON olarak cozulemezse oyun bozulmaz', async (t) => {
  const GOMULU = 'ws://gomulu.test:8090/ws';
  const o = ortam(t, { gomulu: GOMULU, esik: 1, acilir: false, bozukJson: true });

  o.net.connect('deneme');
  assert.ok(await kosulBekle(() => o.acilan.length >= 3, 6000),
    'yeniden baglanma dongusu surmeli, ' + o.acilan.length + ' deneme oldu');
  assert.equal(o.kesifSayaci, 1,
    'kesif yine de BIR KEZ denenmeli - yoksa test kesif tamamen kapaliyken de gecer');
  assert.equal(o.depo[ANAHTAR], undefined, 'onbellege bir sey yazilmamali');
  assert.ok(o.acilan.every(a => a === GOMULU), 'adres degismemeli');
});

/* --- 4. onbellek zehirlenmesi --------------------------------------- */

test('onbellekteki adres de basarisiz olursa onbellek TEMIZLENIR ve gomulu adrese donulur', async (t) => {
  const GOMULU = 'ws://gomulu.test:8090/ws';
  const ZEHIR = 'ws://zehir.test:9999/ws';
  const o = ortam(t, {
    gomulu: GOMULU,
    onbellek: ZEHIR,
    esik: 2,
    acilir: (adres) => adres === GOMULU,
    cevap: { ws: ZEHIR }
  });

  o.net.connect('deneme');
  assert.ok(await kosulBekle(() => o.net.state === 'bagli', 15000),
    'gomulu adrese donulup baglanilmaliydi, denenenler: ' + o.acilan.join(', '));

  assert.equal(o.acilan[0], ZEHIR, 'once onbellekteki adres denenmeli');
  assert.equal(o.acilan[o.acilan.length - 1], GOMULU, 'sonunda gomulu adrese donulmeli');
  assert.equal(o.depo[ANAHTAR], undefined,
    'israrla basarisiz olan onbellek TEMIZLENMELI - yanlis bir deger ' +
    'uygulamayi kalici olarak kilitleyememeli');
  assert.equal(o.kesifSayaci, 0,
    'onbellek elden cikarilirken kesfe gerek yok: gomulu adres zaten calisiyor');
});

/* --- 5. dayaniklilik: fetch ve localStorage atarsa ------------------ */

test('fetch ATARSA ve localStorage ATARSA oyun bozulmaz', async (t) => {
  const GOMULU = 'ws://gomulu.test:8090/ws';
  const o = ortam(t, {
    gomulu: GOMULU, esik: 1, acilir: false, kesifAtar: true, depoAtar: true
  });

  o.net.connect('deneme');
  assert.ok(await kosulBekle(() => o.acilan.length >= 3, 8000),
    'yeniden baglanma dongusu surmeli, ' + o.acilan.length + ' deneme oldu');

  assert.equal(o.kesifSayaci, 1, 'kesif yine de BIR KEZ denenmeli');
  assert.ok(o.acilan.every(a => a === GOMULU), 'gomulu adres disina cikilmamali');
  assert.ok(['yeniden', 'baglaniyor'].includes(o.net.state),
    'istemci hala denemeye devam etmeli, bulundugu durum: ' + o.net.state);
});

test('kesif istegi REDDEDILIRSE oyun bozulmaz', async (t) => {
  const GOMULU = 'ws://gomulu.test:8090/ws';
  const o = ortam(t, { gomulu: GOMULU, esik: 1, acilir: false, kesifRed: true });

  o.net.connect('deneme');
  assert.ok(await kosulBekle(() => o.acilan.length >= 3, 6000),
    'yeniden baglanma dongusu surmeli');
  assert.equal(o.kesifSayaci, 1,
    'kesif yine de BIR KEZ denenmeli - yoksa test kesif tamamen kapaliyken de gecer');
  assert.ok(o.acilan.every(a => a === GOMULU), 'adres degismemeli');
});

test('onbellek SILINEMESE bile zehirli adres bir daha kullanilmaz', async (t) => {
  const GOMULU = 'ws://gomulu.test:8090/ws';
  const ZEHIR = 'ws://zehir.test:9999/ws';

  /* localStorage.removeItem atarsa zehirli deger DISKTE kalir. Eleme
   * yalnizca bellege yazilsaydi bir sonraki url() degeri geri okur,
   * net.tries her turda sifirlanir ve deneme sayaci 12'ye HIC ulasmazdi:
   * sonsuz dongu. Burada hicbir adres acilmiyor, yani dongu durmuyor -
   * zehirli adresin ESIK kadar denenip BIR DAHA donmemesi gerekiyor. */
  const o = ortam(t, {
    gomulu: GOMULU, onbellek: ZEHIR, esik: 2, acilir: false, silmeAtar: true
  });

  o.net.connect('deneme');
  assert.ok(await kosulBekle(() => o.acilan.length >= 6, 10000),
    'dongu surmeli, ' + o.acilan.length + ' deneme oldu');

  const zehirSayisi = o.acilan.filter(a => a === ZEHIR).length;
  assert.equal(zehirSayisi, 2,
    'zehirli adres yalnizca esik kadar denenmeli, denenenler: ' + o.acilan.join(', '));
  assert.equal(o.depo[ANAHTAR], ZEHIR, 'silme atmali - senaryonun kendisi bu');
  assert.ok(o.acilan.slice(2).every(a => a === GOMULU),
    'elendikten sonra yalnizca gomulu adres denenmeli: ' + o.acilan.join(', '));
});

/* --- 6. TLS dusurme korumasi ---------------------------------------- */

test('gomulu adres wss:// iken kesiften gelen ws:// REDDEDILIR', async (t) => {
  const GOMULU = 'wss://guvenli.test/ws';
  const o = ortam(t, {
    gomulu: GOMULU, esik: 1, acilir: false, cevap: { ws: 'ws://duz.test:8090/ws' }
  });

  o.net.connect('deneme');
  assert.ok(await kosulBekle(() => o.kesifSayaci > 0, 5000), 'kesif denenmeliydi');
  await bekle(400);

  /* Yazip sonra silmek de YETMEZ: deger bir an bile onbellege gectiyse
   * uygulama bir sonraki acilista onu okuyabilirdi. Bu yuzden YAZMA
   * denemesinin kendisi olculuyor. */
  assert.deepEqual(o.yazilanlar, [],
    'duz metin adres onbellege YAZILMAYA BILE kalkisilmamali - sessiz TLS ' +
    'dusurmesi olurdu, oyuncu fark etmez: ' + o.yazilanlar.join(', '));
  assert.equal(o.depo[ANAHTAR], undefined, 'onbellek bos kalmali');
  assert.ok(o.acilan.every(a => a === GOMULU),
    'adres degismemeli, denenenler: ' + o.acilan.join(', '));
});

test('gomulu adres ws:// iken kesiften gelen wss:// YUKSELTME olarak kabul edilir', async (t) => {
  const GOMULU = 'ws://duz.test:8090/ws';
  const TLS = 'wss://guvenli.test/ws';
  const o = ortam(t, {
    gomulu: GOMULU, esik: 1, acilir: (adres) => adres === TLS, cevap: { ws: TLS }
  });

  o.net.connect('deneme');
  assert.ok(await kosulBekle(() => o.net.state === 'bagli', 8000),
    'yukseltilmis adresle baglanilmaliydi, denenenler: ' + o.acilan.join(', '));

  assert.equal(o.acilan[o.acilan.length - 1], TLS, 'wss:// adrese gecilmeli');
  assert.equal(o.depo[ANAHTAR], TLS, 'yukseltme onbellege yazilmali');
});

test('onbellekte duran ws:// adres, gomulu adres wss:// ise KULLANILMAZ ve atilir', async (t) => {
  const GOMULU = 'wss://guvenli.test/ws';
  const o = ortam(t, {
    gomulu: GOMULU, onbellek: 'ws://duz.test:8090/ws', acilir: true
  });

  o.net.connect('deneme');
  assert.ok(await kosulBekle(() => o.net.state === 'bagli', 3000), 'baglanilmaliydi');

  assert.equal(o.acilan[0], GOMULU,
    'ILK deneme bile duz metne dusmemeli - eski bir onbellek kaydi TLS i geri alamaz');
  assert.equal(o.depo[ANAHTAR], undefined, 'dusurucu onbellek kaydi atilmali');
});

/* --- 7. yapilandirma ve sunucu.json tutarliligi --------------------- */

test('CONFIG kesif ayarlari ve depodaki sunucu.json tutarli', () => {
  assert.ok(/^https:\/\/raw\.githubusercontent\.com\/.+\/sunucu\.json$/.test(CONFIG.KESIF_URL),
    'kesif adresi raw.githubusercontent.com uzerindeki sunucu.json olmali: ' + CONFIG.KESIF_URL);
  assert.ok(Number.isInteger(CONFIG.KESIF_ESIK) && CONFIG.KESIF_ESIK > 0,
    'esik pozitif bir tam sayi olmali');
  assert.ok(CONFIG.KESIF_ZAMAN_ASIMI_MS > 0, 'zaman asimi verilmeli');

  const ham = fs.readFileSync(path.join(KOK, 'sunucu.json'), 'utf8');
  const veri = JSON.parse(ham);
  assert.ok(/^wss?:\/\/\S+/.test(veri.ws), 'ws alani gecerli bir adres olmali: ' + veri.ws);
  assert.ok(veri.not && veri.not.length > 20,
    'JSON yorum kabul etmedigi icin ne yapilacagi "not" alaninda yazmali');
  assert.ok(!/[^\x00-\x7F]/.test(ham), 'sunucu.json saf ASCII olmali');
});
