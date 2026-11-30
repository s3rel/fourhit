#!/usr/bin/env bash
#
# FourHit - sunucuya yayinlama
#
#   ./deploy/deploy.sh root@91.98.122.95
#   ./deploy/deploy.sh root@sunucu.ornek.com /var/www/fourhit
#
# Ne yapar:
#   1. client/ server/ deploy/ dizinlerini sunucuya kopyalar (node_modules haric)
#   2. sunucuda uretim bagimliliklarini kurar
#   3. pm2 surecini yeniden baslatir (yoksa baslatir)
#   4. saglik ucunu kontrol eder
#
# Ilk kurulumda sunucuda bir kez yapilmasi gerekenler asagida "ILK KURULUM"
# basligi altinda yazili.

set -euo pipefail

HOST="${1:-}"
DIR="${2:-/var/www/fourhit}"

if [ -z "$HOST" ]; then
  echo "kullanim: $0 kullanici@sunucu [hedef-dizin]" >&2
  echo "ornek   : $0 root@91.98.122.95" >&2
  exit 1
fi

KOK="$(cd "$(dirname "$0")/.." && pwd)"
cd "$KOK"

echo "==> FourHit yayinlaniyor"
echo "    kaynak : $KOK"
echo "    hedef  : $HOST:$DIR"
echo

# --- 1. dosyalari gonder --------------------------------------------------
# tar ile tek akis halinde gonderilir: Windows'ta rsync cogu zaman yok.
echo "==> dosyalar kopyalaniyor"
tar czf - \
  --exclude='node_modules' \
  --exclude='.git' \
  --exclude='*.log' \
  client server deploy README.md \
| ssh "$HOST" "mkdir -p '$DIR' && tar xzf - -C '$DIR'"

# --- 2. bagimliliklar -----------------------------------------------------
echo "==> uretim bagimliliklari kuruluyor"
ssh "$HOST" "cd '$DIR/server' && npm install --omit=dev --no-audit --no-fund"

# --- 3. surec -------------------------------------------------------------
# ecosystem.config.js icindeki cwd mutlak yoldur; farkli bir dizine
# kurduysaniz orayi da guncelleyin.
echo "==> sunucu yeniden baslatiliyor"
ssh "$HOST" "cd '$DIR' && (pm2 reload deploy/ecosystem.config.js --update-env || pm2 start deploy/ecosystem.config.js) && pm2 save"

# --- 4. kontrol -----------------------------------------------------------
echo "==> saglik kontrolu"
sleep 2
ssh "$HOST" "curl -fsS http://127.0.0.1:8080/health" && echo
echo
echo "==> bitti"
echo "    gunluk:  ssh $HOST 'pm2 logs fourhit --lines 50'"
echo "    durum :  ssh $HOST 'pm2 status'"

# ---------------------------------------------------------------- ILK KURULUM
#
# Sunucuda yalnizca BIR KEZ yapilacaklar:
#
#   # node ve pm2
#   curl -fsSL https://deb.nodesource.com/setup_20.x | bash -
#   apt-get install -y nodejs nginx
#   npm install -g pm2
#   mkdir -p /var/log/fourhit
#
#   # nginx
#   cp /var/www/fourhit/deploy/nginx.conf /etc/nginx/sites-available/fourhit
#   # server_name satirini kendi alan adinizla degistirin
#   ln -sf /etc/nginx/sites-available/fourhit /etc/nginx/sites-enabled/fourhit
#   nginx -t && systemctl reload nginx
#
#   # HTTPS (magaza surumu icin ZORUNLU: WebView yalnizca wss:// kabul eder)
#   apt-get install -y certbot python3-certbot-nginx
#   certbot --nginx -d oyun.ornek.com
#
#   # pm2'yi acilista baslat
#   pm2 startup && pm2 save
