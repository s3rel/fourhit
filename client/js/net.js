/* FourHit - online istemci
 *
 * Sunucu hakemdir: tahtayi, sirayi ve sureyi o tutar. Istemci yalnizca
 * "su sutuna oynamak istiyorum" der; onay gelmeden tas konmaz.
 */
(function (root) {
  'use strict';

  /* Sunucunun adresi.
   *
   * Tarayicida oyun sunucunun kendisinden servis edilir, yani adres
   * sayfanin adresidir. UYGULAMADA (iOS/Android) ise sayfa cihazin
   * icinden acilir - location.host "localhost" olur ve oraya baglanmak
   * hicbir yere baglanmamak demektir. Bu yuzden sarmalayici derlenirken
   * FOURHIT_SUNUCU yazilir (bkz. mobil/hazirla.mjs) ve varsa o kazanir. */
  function url() {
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

    function scheduleRetry() {
      net.state = 'yeniden';
      emit('state', net.state);
      net.tries++;
      if (net.tries > 12) { net.state = 'kapali'; emit('state', net.state); emit('gaveup', {}); return; }
      const wait = Math.min(8000, 400 * Math.pow(1.7, net.tries));
      setTimeout(() => net.connect(), wait);
    }

    net.send = function (obj) {
      if (net.ws && net.ws.readyState === 1) net.ws.send(JSON.stringify(obj));
      else net.queue.push(obj);
    };

    net.close = function () {
      net.intentional = true;
      net.queue.length = 0;
      if (net.ws) { try { net.ws.close(); } catch (e) {} }
      net.ws = null;
      net.state = 'kapali';
    };

    return net;
  }

  root.Net = { create };
})(typeof self !== 'undefined' ? self : this);
