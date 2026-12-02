/* FourHit - PM2 yapilandirmasi
 *
 *   cd /var/www/fourhit/server && npm install --omit=dev
 *   pm2 start /var/www/fourhit/deploy/ecosystem.config.js
 *   pm2 save && pm2 startup
 *
 * SUNUCUDA BASKA PROJELER DE OLABILIR: bu dosya yalnizca 'fourhit' adli
 * surece dokunur. Port, dizin ve gunluk yollari da FourHit'e ozeldir;
 * baska bir projeyle cakismamasi icin 8080 degil 8090 secildi.
 */
module.exports = {
  apps: [{
    name: 'fourhit',
    script: 'server.js',
    cwd: '/var/www/fourhit/server',
    instances: 1,                 // oda durumu bellekte tutulur: TEK surec olmali
    exec_mode: 'fork',
    autorestart: true,
    max_memory_restart: '400M',
    // Cokme dongusune girerse sonsuza kadar yeniden baslatmaya calismasin
    max_restarts: 15,
    restart_delay: 2000,
    // Duzgun kapanis: SIGTERM gelince hesaplar diske yazilir (bkz. server.js)
    kill_timeout: 5000,
    env: {
      NODE_ENV: 'production',
      PORT: 8090,
      /* HESAP DOSYASININ YERI.
       *
       * Kod dizininin DISINDA, cunku her yayinlama kod dizininin uzerine
       * yaziyor. Oyuncu hesaplari o dizinde dursa bir dagitim hatasi tum
       * kariyerleri silerdi. */
      FOURHIT_DATA: '/var/lib/fourhit'
    },
    out_file: '/var/log/fourhit/out.log',
    error_file: '/var/log/fourhit/err.log',
    time: true
  }]
};
