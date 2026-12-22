/* FourHit - online istemci
 *
 * Sunucu hakemdir: tahtayi, sirayi ve sureyi o tutar. Istemci yalnizca
 * "su sutuna oynamak istiyorum" der; onay gelmeden tas konmaz.
 */
(function (root) {
  'use strict';

  /* ----------------------------------------------------------- kurtarma
   *
   * Paketlenmis surumde sunucunun adresi uygulamanin ICINE gomulur
   * (mobil/hazirla.mjs). IP degisirse kurulu her surum baglanamaz hale
   * gelir. Bunun tek caresi yeni bir magaza surumu olmasin diye depodaki
   * sunucu.json bir KURTARMA KANALI olarak okunabilir.
   *
   * Kanal ACILISTA CALISMAZ: once gomulu adres denenir, kesif yalnizca
   * baglanti ISRARLA kurulamayinca devreye girer (bkz. scheduleRetry).
   * Acilista uzaktan dosya cekmek her acilisa gecikme ekler ve GitHub
   * erisilemezken CALISAN uygulamayi bozardi.
   *
   * Kesiften gelen adres hem bellekte hem localStorage'da tutulur: bellek
   * bu oturum icin yeter, localStorage ise uygulama kapanip acilinca
   * adresin kaybolmamasini saglar. Depolama on-eki projenin geri kalaniyla
   * ayni ("fourhit." - bkz. config.js, account.js, profile.js). */
  var ONBELLEK = 'fourhit.sunucu';
  var kesifAdresi = null;          // bu oturumda ogrenilen adres (bellekte)
  var yasakli = null;              // elenen adres: bir daha kullanilmaz

  /* Adres DOGRULANIR: dizgi olmali ve ws:// ya da wss:// ile baslamali.
   * Bos deger, sayi ya da http:// gelirse YOK SAYILIR - uzaktan gelen
   * yanlis bir deger yuzunden oyun kilitlenmemeli.
   *
   * DIKKAT: dogrulama her zaman duzelt()'ten SONRA yapilir. Once
   * dogrulanirsa 'ws:///' kapidan gecer (sondaki egik cizgi \S'i
   * karsilar), duzelt onu 'ws:' yapar ve bu deger her WebSocket cagrisini
   * attirir. */
  function gecerliAdres(v) {
    return typeof v === 'string' && /^wss?:\/\/\S/i.test(v);
  }

  function duzelt(v) {
    return typeof v === 'string' ? v.trim().replace(/\/+$/, '') : null;
  }

  /* TLS DUSURME KORUMASI.
   *
   * Kesif adresi YUKSELTEBILIR, ASLA DUSUREMEZ. Bugun gomulu adres ws://,
   * yarin alan adi gelince wss:// olacak. O noktada kesiften (ya da eski
   * bir onbellekten) ws:// bir adres gelirse CALISAN bir TLS baglantisi
   * sessizce duz metne duserdi: oyuncu bunu fark etmez, hesap anahtari ve
   * butun oyun trafigi aciga cikar. Ters yon (ws:// -> wss://) serbest,
   * zaten istenen sey. Ayni "yukseltir, dusurmez" mantigi
   * mobil/android-ats-uygula.mjs ve ios-uyumluluk-uygula.mjs icinde de var. */
  function tlsli(v) { return /^wss:\/\//i.test(String(v || '').trim()); }

  function dusurmeDegil(simdiki, yeni) {
    return !tlsli(simdiki) || tlsli(yeni);
  }

  /* localStorage gizli sekmede ATABILIR ve Node'da (testler bu dosyayi
   * yukluyor) hic yoktur. Her erisim sarili: basarisizlik "onbellek yok"
   * demektir, hata degil. */
  function onbellekOku() {
    try {
      var temiz = duzelt(localStorage.getItem(ONBELLEK));
      return gecerliAdres(temiz) ? temiz : null;
    } catch (e) { return null; }
  }

  /* Kesiften gelen adres, YALNIZCA gomulu adresi dusurmuyorsa ve daha once
   * ELENMEMISSE gecerlidir. Dusuruyorsa (orn. gomulu wss://, onbellekte
   * ws://) hem yok sayilir hem atilir - boyle bir deger onbellekte oturup
   * beklememeli. */
  function kurtarmaAdresi() {
    const v = kesifAdresi || onbellekOku();
    if (!v || v === yasakli) return null;
    if (!dusurmeDegil(taban(), v)) { kurtarmaSil(v); return null; }
    return v;
  }

  function kurtarmaYaz(v) {
    kesifAdresi = v;
    try { localStorage.setItem(ONBELLEK, v); } catch (e) { /* bellekte kalir */ }
  }

  /* Elenen adres AYRICA "yasakli" olarak isaretlenir. Sebep: localStorage
   * yazilabilir olmayabilir (removeItem atabilir) ve o durumda zehirli
   * deger diskte kalir, bir sonraki url() onu geri okur, net.tries her
   * turda sifirlanir ve deneme sayaci 12'ye HIC ULASMAZ - yani sonsuz
   * dongu. Yasakli listesi bellekte oldugu icin silme basarisiz olsa bile
   * deger bir daha kullanilmaz. */
  function kurtarmaSil(deger) {
    if (deger) yasakli = deger;
    kesifAdresi = null;
    try { localStorage.removeItem(ONBELLEK); } catch (e) { /* yasakli yeter */ }
  }

  /* Sunucunun adresi. Oncelik sirasi:
   *
   *   1. KESIFTEN gelen adres (varsa) - buraya ancak gomulu adresin oldugu
   *      ogrenildikten sonra bir deger yazilir, yani varsa dogrusu odur
   *   2. root.FOURHIT_SUNUCU - uygulamanin icine gomulen adres. Uygulamada
   *      sayfa cihazin icinden acilir, location.host "localhost" olur ve
   *      oraya baglanmak hicbir yere baglanmamak demektir; bu yuzden
   *      sarmalayici derlenirken bu deger yazilir (mobil/hazirla.mjs)
   *   3. sayfanin kokeni - tarayici yolu, oyun sunucunun kendisinden
   *      servis edilir */
  function url() {
    const kurtarma = kurtarmaAdresi();
    return kurtarma || temelAdres();
  }

  /* Kurtarma olmadan, uygulamanin kendi bildigi adres (2. ve 3. oncelik).
   * Ayri durur cunku dusurme korumasi bu adrese GORE karar verir. */
  function temelAdres() {
    const disaridan = root.FOURHIT_SUNUCU;
    if (disaridan) {
      const temiz = String(disaridan).replace(/\/+$/, '');
      // tam ws/wss adresi verildiyse oldugu gibi, http(s) verildiyse cevrilir
      if (/^wss?:\/\//i.test(temiz)) return temiz;
      const p = /^https:\/\//i.test(temiz) ? 'wss://' : 'ws://';
      return p + temiz.replace(/^https?:\/\//i, '') +
             (root.CONFIG ? root.CONFIG.WS_PATH : '/ws');
    }
    const proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
    return proto + '//' + location.host + (root.CONFIG ? root.CONFIG.WS_PATH : '/ws');
  }

  /* Dusurme kontrolu temel adresi SARILI okur: tarayici disinda (location
   * yokken, orn. Node testleri) temelAdres() atabilir ve o durumda
   * dusurulecek bir TLS baglantisi da yoktur. */
  function taban() {
    try { return temelAdres(); } catch (e) { return ''; }
  }

  function create() {
    const handlers = {};
    const net = {
      ws: null,
      state: 'kapali',     // kapali | baglaniyor | bagli | yeniden
      token: null,
      id: null,
      tries: 0,
      intentional: false,
      queue: []
    };

    let kesifDenendi = false;   // kesif bu oturumda BIR KEZ denenir
    let bekleyen = null;        // bekleyen yeniden baglanma zamanlayicisi

    function emit(name, data) { (handlers[name] || []).forEach(f => f(data)); }

    net.on = function (name, fn) { (handlers[name] = handlers[name] || []).push(fn); return net; };

    net.connect = function (name) {
      if (net.ws && (net.state === 'bagli' || net.state === 'baglaniyor')) return;
      net.intentional = false;
      net.state = net.tries ? 'yeniden' : 'baglaniyor';
      emit('state', net.state);
      let ws;
      try { ws = new WebSocket(url()); }
      catch (e) { scheduleRetry(); return; }
      net.ws = ws;

      ws.onopen = function () {
        net.tries = 0;
        net.state = 'bagli';
        emit('state', net.state);
        // net.extra() ile uygulama kendi kimlik alanlarini ekler
        // (cihaz kimligi, seviye, kupa sayisi - turnuva tablosu icin)
        const extra = typeof net.extra === 'function' ? (net.extra() || {}) : (net.extra || {});
        net.send(Object.assign({ t: 'hello', name: name || net.name, token: net.token }, extra));
        net.name = name || net.name;
        while (net.queue.length) ws.send(JSON.stringify(net.queue.shift()));
      };
      ws.onmessage = function (ev) {
        let m;
        try { m = JSON.parse(ev.data); } catch (e) { return; }
        if (m.t === 'welcome') { net.token = m.token; net.id = m.id; }
        emit(m.t, m);
        emit('*', m);
      };
      ws.onclose = function () {
        net.ws = null;
        if (net.intentional) { net.state = 'kapali'; emit('state', net.state); return; }
        scheduleRetry();
      };
      ws.onerror = function () { /* onclose zaten tetiklenir */ };
    };

    /* Baglanti ISRARLA kurulamiyor. Iki olasilik var ve karsiliklari farkli:
     *
     *   - su an KESIFTEN gelen adres kullaniliyorsa o adres yanlistir.
     *     Onbellek TEMIZLENIR ve gomulu adrese donulur; boylece yanlis bir
     *     deger (ya da sonradan yine olen bir sunucu) uygulamayi KALICI
     *     olarak kilitleyemez.
     *   - gomulu adres kullaniliyorsa sunucu tasinmis olabilir: depodaki
     *     sunucu.json BIR KEZ okunur.
     *
     * Her iki dal da sinirlidir: kesif oturumda bir kez denenir, onbellek
     * silindikten sonra bir daha "zehirli" durum olusmaz, deneme sayisi
     * yine 12'de biter. Sonsuz dongu kurulamaz. */
    function kurtarmayiDusun() {
      const CFG = root.CONFIG || {};
      const esik = CFG.KESIF_ESIK;
      if (!(esik > 0) || net.tries < esik) return;

      const simdiki = kurtarmaAdresi();
      if (simdiki) {
        kurtarmaSil(simdiki);
        net.tries = 0;          // gomulu adrese sifirdan bir sans
        return;
      }
      if (kesifDenendi) return;
      kesifDenendi = true;
      // buraya gelindiginde kurtarma adresi yok, yani url() === taban();
      // taban() sarili oldugu icin tarayici API'si yokken de atmaz
      kesfiCek(CFG, taban());
    }

    /* Depodaki sunucu.json'u okur. HICBIR basarisizlik oyunu bozmamali:
     * fetch yoksa, ag yoksa, istek atarsa, JSON bozuksa ya da alan
     * gecersizse sessizce bugunku davranisa donulur - zaten bu arada
     * normal yeniden baglanma dongusu kendi isini yapiyor. */
    function kesfiCek(CFG, suAnki) {
      const adres = CFG.KESIF_URL;
      if (!adres || typeof fetch !== 'function') return;

      /* Zaman asimi IKI parcali: AbortController varsa istek gercekten
       * iptal edilir, yoksa (cok eski tarayicilar) istek asili kalabilir
       * ama "iptal" bayragi GEC gelen cevaba gore adres degistirmemizi
       * engeller. Bayrak her kosulda kurulur: korumasiz tek dal birakmak,
       * tam da bu dosyada onlemeye calistigimiz sessiz hata turu. */
      let ctrl = null, saat = null, iptal = false;
      try { ctrl = new AbortController(); } catch (e) { ctrl = null; }
      saat = setTimeout(function () {
        iptal = true;
        if (ctrl) { try { ctrl.abort(); } catch (e) {} }
      }, CFG.KESIF_ZAMAN_ASIMI_MS || 5000);
      function saatiDurdur() { if (saat) { clearTimeout(saat); saat = null; } }

      let istek;
      try { istek = fetch(adres, ctrl ? { signal: ctrl.signal } : {}); }
      catch (e) { saatiDurdur(); return; }
      if (!istek || typeof istek.then !== 'function') { saatiDurdur(); return; }

      istek.then(function (cevap) { return cevap.json(); })
        .then(function (veri) {
          saatiDurdur();
          if (iptal || net.intentional) return; // gec geldi ya da kapatildi
          // dogrulama normalize ETTIKTEN sonra: 'ws:///' gibi degerler
          // duzelt sonrasi 'ws:' olur ve elenmeleri gerekir
          const temiz = duzelt(veri && veri.ws);
          if (!gecerliAdres(temiz)) return;     // bos / sayi / http:// -> yok say
          // su an wss:// kullaniliyorsa ws:// bir adres REDDEDILIR:
          // sessiz TLS dusurmesi olurdu (bkz. dusurmeDegil)
          if (!dusurmeDegil(suAnki, temiz)) return;
          if (temiz === suAnki) return;         // ayni adres: bosa dongu kurma
          if (temiz === yasakli) return;        // zaten denendi ve elendi

          /* UCTA KALAN SOKET once etkisizlestirilir.
           *
           * Kesif saniyeler surebilir; o arada yeniden baglanma
           * zamanlayicisi atesleyip ESKI adrese yeni bir soket acmis
           * olabilir. O soket birakilirsa, biz yeni adrese baglandiktan
           * SONRA kapanir ve onclose'u net.ws'i (CANLI soketi) sifirlar:
           * oyuncu "bagli" gorur ama hello kuyrukta kalir, oturum hic
           * kurulmaz. Sessiz ve tam da bu ozelligin hedef senaryosunda.
           *
           * CANLI oturuma (state === 'bagli') DOKUNULMAZ: kesif ucta iken
           * yeniden baglanma gomulu adrese basariyla baglanmis olabilir.
           * Onu kapatmak calisan bir oyunu sessizce koparir. Yeni adres
           * onbellege yazilir ve bir sonraki yeniden baglanmada kullanilir. */
          if (net.ws && net.state !== 'bagli') {
            try {
              net.ws.onopen = net.ws.onclose = net.ws.onerror = null;
              net.ws.close();
            } catch (e) {}
            net.ws = null;
          }

          kurtarmaYaz(temiz);
          net.tries = 0;
          if (bekleyen) { clearTimeout(bekleyen); bekleyen = null; }
          net.connect();
        })
        .catch(function () { saatiDurdur(); });
    }

    function scheduleRetry() {
      net.state = 'yeniden';
      emit('state', net.state);
      net.tries++;
      if (net.tries > 12) { net.state = 'kapali'; emit('state', net.state); emit('gaveup', {}); return; }
      kurtarmayiDusun();        // net.tries'i sifirlayabilir (asagidaki bekleme ona gore)
      const wait = Math.min(8000, 400 * Math.pow(1.7, net.tries));
      bekleyen = setTimeout(() => { bekleyen = null; net.connect(); }, wait);
    }

    net.send = function (obj) {
      if (net.ws && net.ws.readyState === 1) net.ws.send(JSON.stringify(obj));
      else net.queue.push(obj);
    };

    net.close = function () {
      net.intentional = true;
      net.queue.length = 0;
      if (bekleyen) { clearTimeout(bekleyen); bekleyen = null; }
      if (net.ws) { try { net.ws.close(); } catch (e) {} }
      net.ws = null;
      net.state = 'kapali';
    };

    return net;
  }

  root.Net = { create };
})(typeof self !== 'undefined' ? self : this);
