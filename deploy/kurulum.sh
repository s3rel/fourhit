#!/usr/bin/env bash
#
# FourHit - SUNUCUDA BIR KEZ calistirilan kurulum
#
#   ssh kullanici@sunucu 'bash -s' < deploy/kurulum.sh
#   ya da sunucuya kopyalayip:  bash kurulum.sh
#
# SUNUCUDA BASKA PROJELER VARSA GUVENLIDIR. Bu betik:
#   - yalnizca FourHit'e ait dizinleri olusturur
#   - node YOKSA kurar, varsa dokunmaz (surum degistirmez)
#   - nginx/Caddy yapilandirmasina DOKUNMAZ (FourHit kendi portundan yayinda)
#   - baska hicbir servise dokunmaz
#
# ONEMLI: bu sunucuda canli bir POS calisiyorsa FourHit MUTLAKA bir systemd
# diliminde kosmali (bkz. deploy/fourhit.service). Dilim yoksa betik uyarir.
#
# Kurulumdan sonra oyun su adreste olur:  http://SUNUCU_IP:8090
#
set -euo pipefail

PORT=8090
KOK=/var/www/fourhit
VERI=/var/lib/fourhit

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

# --- 2. servis kullanicisi -----------------------------------------------
# Uygulama root ile calismaz: kendi veri dizini disinda hicbir yere
# yazamayan, giris yapamayan bir sistem kullanicisi acilir.
if id -u fourhit >/dev/null 2>&1; then
  echo "    fourhit kullanicisi zaten var"
else
  echo "    fourhit kullanicisi aciliyor"
  useradd --system --home-dir "$VERI" --shell /usr/sbin/nologin fourhit
fi

# --- 3. dizinler ---------------------------------------------------------
# VERI dizini kod dizininden AYRIDIR: yayinlama kodu ezer, hesaplar kalir.
echo "==> dizinler"
mkdir -p "$KOK" "$VERI"
chmod 700 "$VERI"
chown fourhit:fourhit "$VERI"   # servis kullanicisi kendi verisine yazabilsin
echo "    kod    : $KOK"
echo "    veri   : $VERI   (hesaplar burada, yayinlama silmez)"

# --- 4. guvenlik duvari --------------------------------------------------
# Yalnizca FourHit'in portunu acar; mevcut kurallara dokunmaz.
if command -v ufw >/dev/null 2>&1 && ufw status 2>/dev/null | grep -q "Status: active"; then
  echo "==> guvenlik duvari: $PORT/tcp aciliyor"
  ufw allow "$PORT/tcp" || true
else
  echo "==> ufw etkin degil, port kurali eklenmedi"
fi

# --- 5. gunluk ------------------------------------------------------------
# systemd kullanildigi icin gunlukler journald'a gider; ayri bir donusum
# aracina gerek yok.
#   journalctl -u fourhit -n 50 --no-pager

# --- 6. systemd birimi ---------------------------------------------------
# Dilim yoksa uyar: sinirsiz calismak, ayni makinedeki canli uygulamayi
# bellek tukendiginde dusurebilir.
if [ ! -f /etc/systemd/system/yan-urunler.slice ]; then
  echo "!!! UYARI: yan-urunler.slice bulunamadi."
  echo "    Bu makinede baska bir canli uygulama varsa once dilimi kurun,"
  echo "    yoksa FourHit sinirsiz bellek kullanabilir."
fi

if [ -f "$KOK/deploy/fourhit.service" ]; then
  cp "$KOK/deploy/fourhit.service" /etc/systemd/system/fourhit.service
  systemctl daemon-reload
  systemctl enable fourhit >/dev/null 2>&1 || true
  echo "==> systemd birimi kuruldu (henuz baslatilmadi)"
fi

echo
echo "==> kurulum bitti."
echo "    Simdi kendi bilgisayarinizdan yayinlayin:"
echo "        ./deploy/deploy.sh $(whoami)@SUNUCU_IP"
echo
echo "    Oyun adresi kurulumdan sonra:  http://SUNUCU_IP:$PORT"
echo
echo "    ALAN ADI ALDIGINIZDA: README.md bolum 14'teki HTTPS anlatisini okuyun."
echo "    HTTPS (wss://) olmadan magaza sarmalayicisi calismaz."
