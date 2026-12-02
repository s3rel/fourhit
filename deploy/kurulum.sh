#!/usr/bin/env bash
#
# FourHit - SUNUCUDA BIR KEZ calistirilan kurulum
#
#   ssh kullanici@sunucu 'bash -s' < deploy/kurulum.sh
#   ya da sunucuya kopyalayip:  bash kurulum.sh
#
# SUNUCUDA BASKA PROJELER VARSA GUVENLIDIR. Bu betik:
#   - yalnizca FourHit'e ait dizinleri olusturur
#   - node ve pm2 YOKSA kurar, varsa dokunmaz (surum degistirmez)
#   - nginx yapilandirmasina DOKUNMAZ (FourHit kendi portundan yayin yapar)
#   - baska hicbir pm2 surecini durdurmaz
#
# Kurulumdan sonra oyun su adreste olur:  http://SUNUCU_IP:8090
#
set -euo pipefail

PORT=8090
KOK=/var/www/fourhit
VERI=/var/lib/fourhit
GUNLUK=/var/log/fourhit

echo "==> FourHit kurulumu basliyor"

# --- 1. node -------------------------------------------------------------
if command -v node >/dev/null 2>&1; then
  SURUM="$(node -v)"
  echo "    node zaten kurulu: $SURUM (dokunulmuyor)"
  BUYUK="$(echo "$SURUM" | sed 's/^v//' | cut -d. -f1)"
  if [ "$BUYUK" -lt 18 ]; then
    echo "!!! node $SURUM cok eski, en az 18 gerekiyor." >&2
    echo "    Baska projeler de bu node'u kullaniyor olabilir; surumu" >&2
    echo "    yukseltmeden once onlari kontrol edin." >&2
    exit 1
  fi
else
  echo "    node kuruluyor (24.x)"
  curl -fsSL https://deb.nodesource.com/setup_24.x | bash -
  apt-get install -y nodejs
fi

# --- 2. pm2 --------------------------------------------------------------
if command -v pm2 >/dev/null 2>&1; then
  echo "    pm2 zaten kurulu (dokunulmuyor)"
else
  echo "    pm2 kuruluyor"
  npm install -g pm2
fi

# --- 3. dizinler ---------------------------------------------------------
# VERI dizini kod dizininden AYRIDIR: yayinlama kodu ezer, hesaplar kalir.
echo "==> dizinler"
mkdir -p "$KOK" "$VERI" "$GUNLUK"
chmod 700 "$VERI"            # hesap dosyasi yalnizca sahibine okunur
echo "    kod    : $KOK"
echo "    veri   : $VERI   (hesaplar burada, yayinlama silmez)"
echo "    gunluk : $GUNLUK"

# --- 4. guvenlik duvari --------------------------------------------------
# Yalnizca FourHit'in portunu acar; mevcut kurallara dokunmaz.
if command -v ufw >/dev/null 2>&1 && ufw status 2>/dev/null | grep -q "Status: active"; then
  echo "==> guvenlik duvari: $PORT/tcp aciliyor"
  ufw allow "$PORT/tcp" || true
else
  echo "==> ufw etkin degil, port kurali eklenmedi"
fi

# --- 5. gunluk donusumu --------------------------------------------------
# pm2-logrotate yoksa gunlukler diski doldurur. Varsa yeniden kurulmaz.
if pm2 list 2>/dev/null | grep -q "pm2-logrotate"; then
  echo "==> pm2-logrotate zaten var"
else
  echo "==> pm2-logrotate kuruluyor"
  pm2 install pm2-logrotate || true
  pm2 set pm2-logrotate:max_size 10M || true
  pm2 set pm2-logrotate:retain 7 || true
fi

# --- 6. acilista baslat --------------------------------------------------
echo "==> pm2 acilista baslatilacak sekilde ayarlaniyor"
pm2 startup systemd -u "$(whoami)" --hp "$HOME" >/dev/null 2>&1 || true

echo
echo "==> kurulum bitti."
echo "    Simdi kendi bilgisayarinizdan yayinlayin:"
echo "        ./deploy/deploy.sh $(whoami)@SUNUCU_IP"
echo
echo "    Oyun adresi kurulumdan sonra:  http://SUNUCU_IP:$PORT"
echo
echo "    ALAN ADI ALDIGINIZDA: deploy/nginx.conf dosyasini okuyun."
echo "    HTTPS (wss://) olmadan magaza sarmalayicisi calismaz."
