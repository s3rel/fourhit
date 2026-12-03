#!/usr/bin/env bash
#
# FourHit - sunucuya yayinlama
#
#   ./deploy/deploy.sh root@72.60.178.166
#   ./deploy/deploy.sh root@sunucu.ornek.com /var/www/fourhit
#
# Ozel bir ssh anahtari gerekiyorsa:
#   FOURHIT_SSH_KEY=~/.ssh/asmipos_vps ./deploy/deploy.sh root@72.60.178.166
#
# Ne yapar:
#   1. oyuncu hesaplarini yedekler  (yayinlama bir seyi bozarsa geri donulur)
#   2. client/ server/ deploy/ test/ dizinlerini gonderir (node_modules haric)
#   3. uretim bagimliliklarini kurar
#   4. systemd servisini yeniden baslatir
#   5. saglik ucunu VE dilim uyelugunu dogrular
#
# ILK KEZ KURUYORSANIZ once sunucuda kurulum betigini calistirin:
#   ssh kullanici@sunucu 'bash -s' < deploy/kurulum.sh
#
# BU SUNUCUDA BASKA PROJELER VAR (canli POS dahil). Betik yalnizca $DIR
# dizinine yazar, yalnizca 'fourhit' servisine dokunur, nginx/Caddy
# yapilandirmasina hic dokunmaz.
#
set -euo pipefail

HOST="${1:-}"
DIR="${2:-/var/www/fourhit}"
VERI="/var/lib/fourhit"
PORT=8090
SERVIS=fourhit

if [ -z "$HOST" ]; then
  echo "kullanim: $0 kullanici@sunucu [hedef-dizin]" >&2
  echo "ornek   : $0 root@72.60.178.166" >&2
  exit 1
fi

KOK="$(cd "$(dirname "$0")/.." && pwd)"
cd "$KOK"

# Anahtar verildiyse her ssh cagrisinda kullanilir. Degisken bos ise
# normal ssh yapilandirmasi (ssh config, ajan) gecerlidir.
SSH=(ssh)
if [ -n "${FOURHIT_SSH_KEY:-}" ]; then
  SSH=(ssh -i "${FOURHIT_SSH_KEY/#\~/$HOME}")
fi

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
"${SSH[@]}" "$HOST" "
  set -e
  if [ -f '$VERI/accounts.json' ]; then
    mkdir -p '$VERI/yedek'
    cp '$VERI/accounts.json' '$VERI/yedek/accounts-\$(date +%Y%m%d-%H%M%S).json'
    ls -1t '$VERI/yedek'/accounts-*.json 2>/dev/null | tail -n +21 | xargs -r rm -f
    chown -R fourhit:fourhit '$VERI'
    echo \"    yedek alindi (\$(ls -1 '$VERI/yedek' | wc -l) yedek var)\"
  else
    echo '    henuz hesap dosyasi yok (ilk yayinlama)'
  fi
"

# --- 2. dosyalari gonder --------------------------------------------------
#
# tar ile tek akis halinde gonderilir: Windows'ta rsync cogu zaman yok.
#
# ONCE YAN DIZINE ACILIR, SONRA YER DEGISTIRILIR. Eskiden akis dogrudan
# $DIR uzerine aciliyordu; tar yalnizca UZERINE YAZAR, SILMEZ. Depodan
# kaldirilan bir dosya bu yuzden sunucuda sonsuza kadar erisilebilir
# kaliyordu - gecici turnuva tasarim sayfasi, isi bittikten sonra da
# canli sunucuda durmaya devam etti.
#
# Yan dizin yontemi hem bunu cozer hem de yayini ATOMIK yapar: aktarim
# yarida kalirsa $DIR'e hic dokunulmamis olur. Bagimliliklar tasinir,
# yeniden indirilmez. Oyuncu verisi zaten $DIR disinda ($VERI) durur.
echo "==> dosyalar kopyalaniyor"
tar czf - \
  --exclude='node_modules' \
  --exclude='.git' \
  --exclude='data' \
  --exclude='*.log' \
  --exclude='.playwright-mcp' \
  client server deploy test README.md \
| "${SSH[@]}" "$HOST" "set -e; rm -rf '$DIR.yeni'; mkdir -p '$DIR.yeni'; tar xzf - -C '$DIR.yeni'"

"${SSH[@]}" "$HOST" "
  set -e
  if [ -d '$DIR/server/node_modules' ]; then
    mv '$DIR/server/node_modules' '$DIR.yeni/server/node_modules'
  fi
  rm -rf '$DIR.eski'
  if [ -d '$DIR' ]; then mv '$DIR' '$DIR.eski'; fi
  mv '$DIR.yeni' '$DIR'
  rm -rf '$DIR.eski'
"

# --- 3. bagimliliklar -----------------------------------------------------
echo "==> uretim bagimliliklari kuruluyor"
"${SSH[@]}" "$HOST" "cd '$DIR/server' && npm install --omit=dev --no-audit --no-fund >/dev/null && chmod -R a+rX '$DIR'"

# --- 4. servis ------------------------------------------------------------
echo "==> servis yeniden baslatiliyor"
"${SSH[@]}" "$HOST" "
  set -e
  # birim dosyasi degistiyse tazele
  if ! cmp -s '$DIR/deploy/fourhit.service' /etc/systemd/system/fourhit.service; then
    cp '$DIR/deploy/fourhit.service' /etc/systemd/system/fourhit.service
    systemctl daemon-reload
    echo '    birim dosyasi guncellendi'
  fi
  systemctl restart $SERVIS
"

# --- 5. kontrol -----------------------------------------------------------
echo "==> saglik kontrolu"
sleep 3
if "${SSH[@]}" "$HOST" "curl -fsS --max-time 5 http://127.0.0.1:$PORT/health"; then
  echo
  # Dilim uyelugu KRITIK: bu makinede canli POS var, sinirsiz calismak
  # bellek tukendiginde POS'u dusurebilir.
  DILIM="$("${SSH[@]}" "$HOST" "systemctl show $SERVIS -p Slice --value")"
  echo "==> dilim: $DILIM"
  if [ "$DILIM" != "yan-urunler.slice" ]; then
    echo "!!! SERVIS DILIM DISINDA CALISIYOR - durduruluyor" >&2
    "${SSH[@]}" "$HOST" "systemctl stop $SERVIS" || true
    exit 1
  fi
  echo
  echo "==> BITTI. Oyun ayakta."
  echo "    adres  :  http://${HOST#*@}:$PORT"
  echo "    gunluk :  ssh $HOST 'journalctl -u $SERVIS -n 50 --no-pager'"
  echo "    durum  :  ssh $HOST 'systemctl status $SERVIS'"
else
  echo
  echo "!!! SAGLIK KONTROLU BASARISIZ" >&2
  echo "    gunluge bakin :  ssh $HOST 'journalctl -u $SERVIS -n 80 --no-pager'" >&2
  echo "    hesap yedegi  :  $VERI/yedek/ altinda duruyor" >&2
  exit 1
fi
