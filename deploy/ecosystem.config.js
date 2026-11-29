/* FourHit - PM2 yapilandirmasi
 *
 *   cd /var/www/fourhit/server && npm install --omit=dev
 *   pm2 start ../deploy/ecosystem.config.js
 *   pm2 save && pm2 startup
 */
module.exports = {
  apps: [{
    name: 'fourhit',
    script: 'server.js',
    cwd: '/var/www/fourhit/server',
    instances: 1,                 // oda durumu bellekte tutulur: TEK surec olmali
    exec_mode: 'fork',
    autorestart: true,
    max_memory_restart: '300M',
    env: {
      NODE_ENV: 'production',
      PORT: 8080
    },
    out_file: '/var/log/fourhit/out.log',
    error_file: '/var/log/fourhit/err.log',
    time: true
  }]
};
