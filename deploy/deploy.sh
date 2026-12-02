#!/usr/bin/env bash
#
# FourHit - sunucuya yayinlama
#
#   ./deploy/deploy.sh root@91.98.122.95
#   ./deploy/deploy.sh root@sunucu.ornek.com /var/www/fourhit
#
# Ne yapar:
#   1. oyuncu hesaplarini yedekler  (yayinlama bir seyi bozarsa geri donulur)
#   2. client/ server/ deploy/ dizinlerini gonderir (node_modules haric)
#   3. uretim bagimliliklarini kurar
#   4. pm2 surecini yeniden baslatir (yoksa baslatir)
#   5. saglik ucunu kontrol eder; BASARISIZSA yedegi hatirlatir
#
# ILK KEZ KURUYORSANIZ once sunucuda kurulum betigini calistirin:
#   ssh kullanici@sunucu 'bash -s' < deploy/kurulum.sh
#
# BASKA PROJELERLE AYNI SUNUCUDA: bu betik yalnizca $DIR dizinine yazar ve
# yalnizca 'fourhit' adli pm2 surecine dokunur. nginx'e hic dokunmaz.
#
set -euo pipefail

HOST="${1:-}"
DIR="${2:-/var/www/fourhit}"
VERI="/var/lib/fourhit"
PORT=8090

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

# --- 0. servis iscisi surumu hatirlatmasi --------------------------------
# client/sw.js icindeki SURUM degismezse oyuncularin tarayicisi eski
# dosyalari onbellekten vermeye devam eder.
SW_SURUM="$(grep -o "const SURUM = '[^']*'" client/sw.js | head -1 | cut -d"'" -f2)"
echo "==> servis iscisi surumu: $SW_SURUM"
echo "    (istemci dosyalarini degistirdiyseniz client/sw.js icindeki"
echo "     SURUM degerini artirmayi unutmayin)"
echo

# --- 1. hesap yedegi -----------------------------------------------------
echo "==> oyuncu hesaplari yedekleniyor"
ssh "$HOST" "
  set -e
  if [ -f '$VERI/accounts.json' ]; then
    mkdir -p '$VERI/yedek'
    cp '$VERI/accounts.json' '$VERI/yedek/accounts-\$(date +%Y%m%d-%H%M%S).json'
    # son 20 yedek tutulur
    ls -1t '$VERI/yedek'/accounts-*.json 2>/dev/null | tail -n +21 | xargs -r rm -f
    echo \"    yedek alindi (\$(ls -1 '$VERI/yedek' | wc -l) yedek var)\"
  else
    echo '    henuz hesap dosyasi yok (ilk yayinlama)'
  fi
"

# --- 2. dosyalari gonder --------------------------------------------------
# tar ile tek akis halinde gonderilir: Windows'ta rsync cogu zaman yok.
echo "==> dosyalar kopyalaniyor"
tar czf - \
  --exclude='node_modules' \
  --exclude='.git' \
  --exclude='data' \
  --exclude='*.log' \
  client server deploy test README.md \
| ssh "$HOST" "mkdir -p '$DIR' && tar xzf - -C '$DIR'"

# --- 3. bagimliliklar -----------------------------------------------------
echo "==> uretim bagimliliklari kuruluyor"
ssh "$HOST" "cd '$DIR/server' && npm install --omit=dev --no-audit --no-fund"

# --- 4. surec -------------------------------------------------------------
# ecosystem.config.js icindeki cwd mutlak yoldur; farkli bir dizine
# kurduysaniz orayi da guncelleyin.
echo "==> sunucu yeniden baslatiliyor"
ssh "$HOST" "
  mkdir -p '$VERI' /var/log/fourhit
  cd '$DIR'
  pm2 reload deploy/ecosystem.config.js --update-env 2>/dev/null \
    || pm2 start deploy/ecosystem.config.js
  pm2 save
"

# --- 5. kontrol -----------------------------------------------------------
echo "==> saglik kontrolu"
sleep 3
if ssh "$HOST" "curl -fsS http://127.0.0.1:$PORT/health"; then
  echo
  echo
  echo "==> BITTI. Oyun ayakta."
  echo "    adres  :  http://${HOST#*@}:$PORT"
  echo "    gunluk :  ssh $HOST 'pm2 logs fourhit --lines 50'"
  echo "    durum  :  ssh $HOST 'pm2 status'"
else
  echo
  echo "!!! SAGLIK KONTROLU BASARISIZ" >&2
  echo "    gunluge bakin :  ssh $HOST 'pm2 logs fourhit --lines 80 --err'" >&2
  echo "    hesap yedegi  :  $VERI/yedek/ altinda duruyor" >&2
  exit 1
fi
