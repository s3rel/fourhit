# FourHit

Tasi yan yana dizme oyunu (yatay, dikey, capraz). Tek kisi (CPU), ayni cihazda
iki kisi ve sunucu hakemli online mod.

Build adimi yoktur: `client/` klasoru oldugu gibi calisir.

---

## 1. Oyun kurgusu

Bir **mac 3 turdur**, **2 turu alan maci kazanir**. Her turda tabla degisir ve
**sutun sayisi daima tektir** (5 / 7 / 9) &mdash; yani her tablanin gercek bir merkez
sutunu vardir.

Varsayilan olarak **4 tas** yan yana gelince tur kazanilir. Ayarlardan **6'li**
secilebilir (bkz. bolum 2).

| Tur | Olcu (4'lu) | Karakter |
|-----|-------------|----------|
| 1 | 8 satir x 5 sutun | dar ve derin, dikey oyun |
| 2 | 7 satir x 7 sutun | klasik denge |
| 3 | 7 satir x 9 sutun | genis, capraz oyun |

### Tabla sekilleri

Tablalar duz dikdortgen degildir. Her tur, o olcu icin dogrulanmis **10 sekil**
havuzundan rastgele biri secilir (ust uste ayni sekil gelmez):

```
KLASIK   PIRAMIT   VADI    MERDIVEN   KULELER
ELMAS    KADEH     YELKEN  KALKAN     DALGA
```

Hepsi **siluet** seklidir: tablanin **ortasinda doldurulamayan delik yoktur**.
Her sutunda oynanabilir hucreler kesintisiz tek bir blok olusturur; sekil
yalnizca tablanin disa vuran bicimini degistirir. Cizici de tablanin olmadigi
yeri hic cizmez, dolayisiyla ekranda "kapali delik" gorunmez.

Ornek &mdash; PIRAMIT (7x9) ve MERDIVEN (7x9); `o` oynanabilir delik, bosluk ise
tablanin olmadigi yer:

```
          o                            o o
      o o o                        o o o o o
    o o o o o                    o o o o o o o
  o o o o o o o o o          o o o o o o o o o
  o o o o o o o o o          o o o o o o o o o
  o o o o o o o o o          o o o o o o o o o
  o o o o o o o o o          o o o o o o o o o
```

Tas, sutunda asagiya duser ve zemine ya da baska bir tasa carpinca durur.
Her hamle icin **10 saniye** sure vardir; sure dolarsa merkeze yakin agirlikli
otomatik bir hamle oynanir.

### Beraberlik politikasi

Beraberlik istenmiyor, bu yuzden uc katmanli bir onlem var:

1. **Sekil dogrulamasi.** Uretilen her sekil oyuna girmeden once elenir: siluet
   kurali bozulmamali, her sutunda en az bir delik olmali, en az 20 adet N'li
   pencere bulunmali, **dort kazanma yonu de** (yatay / dikey / iki capraz)
   mumkun olmali ve pencere yogunlugu (`pencere / hucre`) en az **1.05** olmali.
   Esikler rastgele oyun simulasyonlariyla secildi; su an kullanilan tum
   olculerde **10 seklin hepsi** gecerli.

   4'lu modda rastgele oyunda beraberlik orani:

   | Olcu | En kotu sekil | Beraberlik |
   |------|---------------|------------|
   | 8x5  | MERDIVEN | %4.5 |
   | 7x7  | PIRAMIT | %1.1 |
   | 7x9  | VADI | %0.3 |

2. **Canli kilitlenme tespiti.** Motor her hamlede "hangi pencereler hala
   kazanilabilir" sayacini gunceller. Iki oyuncu icin de kazanilabilir pencere
   kalmadigi anda &mdash; tabla dolmayi beklemeden &mdash; tur kilitlenmis sayilir.

3. **Kilitlenme karari** (ayardan secilir):
   - `TUR BASTAN` (4'lu varsayilani): skor degismez, tur yeni bir tabla ile
     sifirdan oynanir.
   - `EN UZUN DIZI`: turu, tabladaki **en uzun kesintisiz diziyi** kuran alir;
     esitse ayni uzunluktan kac tane oldugune bakilir. Olculen 4000 rastgele
     macta kilitlenen 20 turun **18'i** boylece karara baglandi, yalnizca 2'si
     gercek esitlikti (bu durumda tur yine bastan oynanir).
     Karar gerekcesi oyuncuya yazili gosterilir, orn:
     *"Kilitlendi &mdash; ikisinde de en uzun dizi 3; 3'lu sayisi: OYUNCU 1 5 / OYUNCU 2 2"*.

Yani oyun hicbir zaman kazanilamayacak bir konumda asili kalmaz.

### Kim baslar

Ilk tur rastgele, sonraki turlarda **onceki turu kaybeden** baslar.

---

## 2. Ayarlar

Ana menu &rarr; **AYARLAR**. Secimler tarayicida saklanir.

| Ayar | Secenekler |
|------|-----------|
| BIRLESTIRME | **4'LU** (varsayilan) / 6'LI |
| KILITLENINCE | **TUR BASTAN** / EN UZUN DIZI |
| SES | ACIK / KAPALI |

### 6'li mod hakkinda onemli not

6 tasi yan yana dizmek 4'e gore kiyaslanamaz olcude zordur: iki taraf da iyi
oynadiginda birbirini surekli bloke eder. Olculen degerler (derinlik 6 CPU,
her sekil icin 40 mac):

| Olcu | Beraberlik orani |
|------|------------------|
| 10x9 | %50 &ndash; %98 |
| 12x9 | %55 &ndash; %95 |

Bu yuzden 6'li mod iki sekilde desteklenir:

- Tablalar buyur: **11x9, 12x9, 13x9** (sutun yine 9, satir artar).
- 6'li secildiginde kilitlenme kurali otomatik olarak **EN UZUN DIZI** yapilir,
  boylece turlar sonsuz tekrara girmez ve her tur bir kazananla biter.
  Istenirse `TUR BASTAN` secilebilir, ama o zaman cok sik tekrar yasanir.

Ayarlar ekraninda bu uyari oyuncuya da gosterilir.

---

## 3. CPU

`client/js/ai.js` &mdash; negamax + alfa-beta budama, iteratif derinlesme,
Zobrist transpozisyon tablosu, killer/history hamle siralamasi. Tum siluet
tablalarini ve hem 4'lu hem 6'li modu destekler. Arama bir **Web Worker**'da
calisir, arayuz donmaz.

| Seviye | Davranis |
|--------|----------|
| KOLAY | derinlik 2, hamlelerin %25'inde savunmayi kacirir |
| ORTA | derinlik 8, %5 hata |
| ZOR | sure butceli (950 ms) tam guc arama, hatasiz |

Her seviyede kendi kazanma hamlesi her zaman oynanir. KOLAY ve ORTA'nin
yenilebilir olmasini saglayan tek mekanizma yukaridaki hata oranidir.

Olculen degerler (950 ms butce, bos tablada ilk hamle):

| Tabla | Ulasilan derinlik | Dugum |
|-------|-------------------|-------|
| 8x5 | 14 | ~1.7 M |
| 7x7 | 14 | ~1.7 M |
| 7x9 | 12 | ~1.7 M |

Guc karsilastirmasi (baslayan sirayla degisiyor):

```
derinlik 12  vs  derinlik 8        25 -  5   (30 mac)
ZOR (950ms)  vs  ORTA (derinlik 8) 43 - 27   (80 mac, 10 beraberlik)
ORTA         vs  KOLAY             27 -  2   (30 mac)
KOLAY        vs  rastgele oynayan  39 -  1   (40 mac)
```

Taktik dogrulamasi: hem 4'lu hem 6'li modda, hem kazanma hamlesini alma hem
rakibin kazanma hamlesini kapatma testleri geciyor.

---

## 4. Online

Sunucu **hakemdir**: tabla, sira ve sure sunucuda tutulur. Istemci yalnizca
"su sutuna oynamak istiyorum" der; onay gelmeden tahtaya tas konmaz. Sirasi
olmayan ya da gecersiz hamleler sessizce yok sayilir (test edildi).

**Eslesme akisi**

- **HIZLI ESLESME** &mdash; kuyruga girilir, iki kisi olunca oda acilir ve mac baslar.
  Kuyruk **kural bazlidir**: 4'lu oynayan yalnizca 4'lu oynayanla, 6'li oynayan
  yalnizca 6'li oynayanla eslesir.
- **ODA KUR** &mdash; 6 haneli bir kod uretilir, arkadasiniz bu kodla katilir.
  Odanin kurallari odayi kuranin ayarlarindan gelir.
- **ODA KODU ILE KATIL** &mdash; kod girilir. Oda yoksa/doluysa anlasilir bir hata doner.

**Baglanti kopmasi**

- Rakibin baglantisi koparsa **sure durur**, karsi tarafa
  "Rakibin baglantisi koptu &mdash; 15 sn bekleniyor" bildirimi gider.
- Oyuncu 15 saniye icinde donerse &mdash; sekmeyi yenilese bile &mdash; oturum
  anahtariyla taninir, tahtanin tam durumu (`sync`) gonderilir ve **sure kaldigi
  yerden** devam eder. Sayfa acilirken anahtar varsa istemci kendiliginden
  baglanir.
- Donmezse mac **hukmen** rakibe verilir.
- Istemci tarafinda WebSocket ustel geri cekilmeli olarak yeniden baglanmayi dener.

Mac bitince **ROVANS** teklif edilebilir; iki taraf da kabul ederse mac sifirlanir.

**Protokol ozeti**

| Istemci -> Sunucu | Sunucu -> Istemci |
|---|---|
| `hello{name,token}` | `welcome{id,token}` |
| `quickmatch{connect,lock}` | `queued{size}` / `room{code}` / `matched{names}` |
| `createRoom{connect,lock}` / `joinRoom{code}` | `start{board,you,starter,turnMs,score,connect,lock}` |
| `move{col}` | `move{col,row,by,timeout}` |
| `rematch` | `roundEnd{result,winner,line,runs,counts,score}` |
| `leave` | `matchEnd{winner,score,forfeit}` |
| `ping` | `sync{...}` / `opponentGone` / `opponentBack` / `opponentLeft` |

`roundEnd.result` degerleri: `win` (normal galibiyet), `longest` (kilitlendi,
en uzun dizi karari), `dead` (kilitlendi, tur bastan).

---

## 5. Dosya duzeni

```
fourhit/
  client/
    index.html
    css/style.css
    js/
      config.js       tur/tabla/seviye/ayar tanimlari
      boards.js       siluet sekil havuzu + dogrulama    (sunucu ile ortak)
      engine.js       oyun kurallari, kilitlenme tespiti (sunucu ile ortak)
      ai.js           CPU arama motoru
      ai.worker.js    CPU'yu arka planda calistirir
      render.js       canvas cizimi ve animasyon
      audio.js        ses (dosyasiz, WebAudio ile uretilir)
      net.js          WebSocket istemcisi
      ui.js           ekran / HUD yardimcilari
      main.js         oyun akisi
  server/
    server.js         WebSocket hakem + statik servis
    package.json
  deploy/
    nginx.conf
    ecosystem.config.js
```

`config.js`, `boards.js` ve `engine.js` hem tarayicida hem Node'da calisir;
kurallar tek yerde tanimlidir, istemci ile sunucu ayrisamaz.

---

## 6. Calistirma

**Yerel**

```bash
cd server
npm install
node server.js          # http://localhost:8080
```

Sunucu hem `client/` klasorunu servis eder hem WebSocket'i karsilar, yani
gelistirirken nginx gerekmez.

**VPS**

```bash
sudo mkdir -p /var/www/fourhit /var/log/fourhit
# projeyi /var/www/fourhit altina kopyalayin (client/ ve server/)

cd /var/www/fourhit/server
npm install --omit=dev

sudo npm install -g pm2
pm2 start /var/www/fourhit/deploy/ecosystem.config.js
pm2 save && pm2 startup

sudo cp /var/www/fourhit/deploy/nginx.conf /etc/nginx/sites-available/fourhit
sudo ln -s /etc/nginx/sites-available/fourhit /etc/nginx/sites-enabled/
# nginx.conf icindeki server_name ve root yollarini kendi alan adiniza gore duzenleyin
sudo nginx -t && sudo systemctl reload nginx

sudo certbot --nginx -d oyun.ornek.com    # HTTPS; istemci otomatik wss:// kullanir
```

> **Onemli:** oda durumu sunucunun belleginde tutulur, bu yuzden PM2
> `instances: 1` / `fork` modunda calismalidir. Birden fazla surece dagitmak
> gerekirse odalarin paylasilan bir depoya (Redis) tasinmasi gerekir.

Saglik kontrolu: `GET /health` &rarr; `{"ok":true,"rooms":N,"players":N,"uptime":N}`

---

## 7. Kontroller

| | |
|---|---|
| Fare / dokunma | Sutuna tikla ya da dokun |
| `1` &ndash; `9` | Sutun secerek oyna |
| &#8962; | Ana menu |
| &#8635; | Maci bastan baslat (online disinda) |
| &#128266; | Ses ac/kapa |
