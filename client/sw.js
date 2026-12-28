/* FourHit - servis iscisi (cevrimdisi destek ve hizli acilis)
 *
 * NE YAPAR: oyunun dosyalarini onbellege alir. Boylece uygulama internetsiz
 * de acilir - tek kisilik oyun, koleksiyon ve kariyer calisir. Online mac ve
 * turnuva dogal olarak baglanti ister.
 *
 * NE YAPMAZ: WebSocket, /api ve /health'e hic dokunmaz. Oyun durumu
 * sunucudadir; onbellekten oyun verisi servis etmek eski tablo gostermek
 * demek olurdu.
 *
 * GUNCELLEME STRATEJISI - iki farkli kural, cunku riskler farkli:
 *   - HTML (gezinme): once ag. Yeni surum yayinlandiginda oyuncu onu gorsun;
 *     ag yoksa onbellekteki sayfa acilir.
 *   - js/css/ikon: onbellekten ver, arkada tazele. Acilis aninda olur,
 *     bir sonraki aciliste yeni surum gelir.
 *
 * SURUM degistiginde eski onbellek silinir. Yayinlarken bu sayiyi artirin
 * (deploy/deploy.sh bunu hatirlatir).
 */
'use strict';

const SURUM = 'v16';
const ONBELLEK = 'fourhit-' + SURUM;

/* Uygulama kabugu: ilk kurulumda indirilen dosyalar. Listede olmayan bir
 * dosya da istendiginde onbellege eklenir (bkz. tazele). */
const KABUK = [
  './',
  './index.html',
  './gizlilik.html',
  './manifest.webmanifest',
  './css/style.css',
  './js/i18n.js',
  './js/config.js',
  './js/boards.js',
  './js/engine.js',
  './js/ai.js',
  './js/ai.worker.js',
  './js/audio.js',
  './js/render.js',
  './js/history.js',
  './js/ads.js',
  './js/ads-admob.js',
  './js/background.js',
  './js/demo.js',
  './js/net.js',
  './js/icons.js',
  './js/cups.js',
  './js/career.js',
  './js/btnicons.js',
  './js/native.js',
  './js/profile.js',
  './js/account.js',
  './js/reactions.js',
  './js/ui.js',
  './js/screens.js',
  './js/main.js',
  './assets/ikon-192.png',
  './assets/ikon-512.png'
];

self.addEventListener('install', (e) => {
  // Tek bir dosya indirilemezse kurulum tumden basarisiz olmasin: oyun
  // onbelleksiz de calisir, yarim onbellek hic onbellekten iyidir.
  e.waitUntil(
    caches.open(ONBELLEK)
      .then(c => Promise.allSettled(KABUK.map(u => c.add(u))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then(adlar => Promise.all(adlar.filter(a => a !== ONBELLEK).map(a => caches.delete(a))))
      .then(() => self.clients.claim())
  );
});

function agDisi(url) {
  return url.pathname.startsWith('/ws') ||
         url.pathname.startsWith('/api') ||
         url.pathname.startsWith('/health');
}

self.addEventListener('fetch', (e) => {
  const istek = e.request;
  if (istek.method !== 'GET') return;

  const url = new URL(istek.url);
  if (url.origin !== self.location.origin) return;   // disaridan gelen hic bize sorulmaz
  if (agDisi(url)) return;                           // canli veri: dogrudan aga

  // Gezinme: once ag, olmazsa onbellek
  if (istek.mode === 'navigate') {
    e.respondWith(
      fetch(istek)
        .then(cevap => {
          const kopya = cevap.clone();
          caches.open(ONBELLEK).then(c => c.put(istek, kopya));
          return cevap;
        })
        .catch(() => caches.match(istek).then(c => c || caches.match('./index.html')))
    );
    return;
  }

  // Dosyalar: onbellekten ver, arkada tazele
  e.respondWith(
    caches.match(istek).then(onbellekte => {
      const agdan = fetch(istek).then(cevap => {
        if (cevap && cevap.status === 200 && cevap.type === 'basic') {
          const kopya = cevap.clone();
          caches.open(ONBELLEK).then(c => c.put(istek, kopya));
        }
        return cevap;
      }).catch(() => onbellekte);
      return onbellekte || agdan;
    })
  );
});

/* Sayfa "hemen gec" derse bekleyen surum devreye girer. */
self.addEventListener('message', (e) => {
  if (e.data === 'hemenGec') self.skipWaiting();
});
