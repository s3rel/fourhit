# FourHit

Tasi yan yana dizme oyunu (yatay, dikey, capraz). Tek kisi (CPU), ayni cihazda
iki kisi ve sunucu hakemli online mod.

Build adimi yoktur: `client/` klasoru oldugu gibi calisir.

---

## 1. Oyun kurgusu

Maci **ilk 3 galibiyete** ulasan kazanir &mdash; yani en az 3, en fazla 5 oyun.
Sabit sayida tur yoktur. Her oyunda hem **tabla** hem **arena** degisir; olculer
ve arenalar sirayla doner, liste bitince basa sarar.

**Sutun sayisi daima tektir** (4'lu modda 5 / 7 / 9, 6'li modda 7 / 9 / 11)
&mdash; yani her tablanin gercek bir merkez sutunu vardir.

```
oyun 1   DERIN  8x5    -> P1   1-0
oyun 2   OCAK   7x7    -> P2   1-1
oyun 3   ZIRVE  7x9    -> P1   2-1
oyun 4   DERIN  8x5    -> P2   2-2   <- berabere
oyun 5   GOLD TUR      -> P1   3-2   MACI P1 ALDI
```

### GOLD TUR

Skor **2-2** olursa siradaki oyun GOLD TUR'dur: kazanani belirleyen son oyun.
Kendi arenasi vardir &mdash; siyah-altin. Plaka neredeyse siyah oldugu icin alti
tas renginin hicbiriyle karismaz; altin yalnizca isik, kenar ve arayuz vurgusu
olarak girer. Tabla ve HUD da bu sirada altin cerceveye gecer.

Ayni kurgu uc modda da gecerlidir (CPU, iki kisi, online); online'da GOLD
durumunu sunucu belirler ve `start` / `sync` mesajlariyla bildirir.

Varsayilan olarak **4 tas** yan yana gelince tur kazanilir. Ayarlardan **6'li**
secilebilir; 6'li modda tabla olculeri ve kazanma kaliplari degisir (bkz. bolum 2).

6'li modun turlari: **7x7 &rarr; 7x9 &rarr; 11x11** (en kucuk 7x7, en buyuk 11x11;
hepsi tam ekrana oturacak sekilde olceklenir).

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
   - `BERABERLIK` (4'lu varsayilani): ekranda **BERABERLIK** yazar, **skor
     degismez** ve siradaki tabla/arena ile **bir oyun daha** oynanir. Yani
     mac bir oyun uzar, kazanma kosulu degismez: yine 3 galibiyete ulasan alir.

     ```
     2-1 iken tabla kilitlendi
       -> BERABERLIK            skor 2-1 kaldi
       -> OYUN 4 basliyor       yeni tabla, yeni arena, skor hala 2-1
     ```

     Ayni kural **online'da** da gecerlidir; orada yeni oyunu sunucu baslatir.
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

### Oyuncu adi

Oyun ilk acildiginda ad sorulur ve cihazda saklanir; bir daha sorulmaz.
Rakipler seni bu adla gorur, HUD'da ve mac gecmisinde bu ad kullanilir.
Ayarlardan degistirilebilir. Ad girilmemisse sunucu rastgele bir tane atar.

Ana menu &rarr; **AYARLAR**. Secimler tarayicida saklanir.

| Ayar | Secenekler |
|------|-----------|
| Adin | ilk aciliste bir kez sorulur, sonra buradan degistirilebilir |
| Kac tas yan yana gelsin | **4'LU** (varsayilan) / 6'LI |
| Tas rengin | ALTIN / OKYANUS / MERCAN / YOSUN / MOR / GUMUS |
| (iki kisilik) her oyuncu kendi rengini secer | maç oncesi renk ekrani |
| Tabla kilitlenirse | **BERABERLIK** / EN UZUN DIZI |
| Ses | ACIK / KAPALI |

### Tas rengi

Secilen renk oyuncunun kimligidir, mac boyunca degismez. Rakibin rengi
secime gore **kendiliginden** belirlenir:

| Sen | Rakip |
|-----|-------|
| ALTIN `#ffc93c` | MOR `#c15cff` |
| OKYANUS `#22d3ee` | MERCAN `#ff4d6d` |
| YOSUN `#4ade80` | GUMUS `#dfe7f5` |

Eslesmeler **karsiliklidir** (MOR secersen rakip ALTIN olur) ve elle secildi,
ton farkina birakilmadi. Ton cemberinde uzak duran iki renk ekranda yine de
birbirine benzeyebiliyor &mdash; onceki palette acik mor tonlari (ORKIDE ve
LAVANTA) 45 derece arayla duruyordu ama ayirt edilemiyordu. Yeni kurallar:

- her cift hem **ton** hem **parlaklik** olarak ayrisir
- **kirmizi-yesil** cifti kullanilmaz (en yaygin renk korlugu bunu karistirir;
  mavi-sari ekseni ise korunur)
- bir macta yalnizca bir cift ekranda olur, yani alti rengin tamaminin
  birbirinden ayrismasi gerekmez &mdash; yine de secici satirinda ayrisiyorlar

Tabla plakalari her zaman taslardan koyu tutulur, boylece tas hangi arenada
olursa olsun zeminden ayrilir.

Ayarlardaki secim oyuncunun **kendi** rengidir; rakibin rengi orada
gosterilmez, cunku mac baslarken belli olur.

**Iki kisilik modda** mac oncesi bir renk ekrani acilir ve her oyuncu kendi
rengini secer. Bir rengi secen oyuncu onu **alir**: obur oyuncunun izgarasinda
o renk pasiflesir ve secilemez. Yani ayni renge iki kisi sahip olamaz.

**Tek kisilik ve online** modlarda yalnizca oyuncu secer, rakip otomatik olarak
yukaridaki tabloya gore belirlenir. Online'da iki oyuncu ayni rengi secerse
sunucu cozer: 1. koltuk secimini korur, 2. koltuk karsita gecer. Renk esleme
`start` ve `sync` mesajlariyla gonderildigi icin iki istemci her zaman ayni
tabloyu gorur.

Secilen renk yalnizca taslari degil; menudeki vurgu rengini, butonlari, HUD
isaretlerini ve kalip demosunu da belirler.

### 6'li mod: kazanma kaliplari

6 tasi **duz** dizmek (yatay / dikey / iki capraz) tek basina bir kazanma yolu
olarak cok zordur; olculen degerlerde turlarin %55-98'i kilitleniyordu. Bu yuzden
6'li modda duz dizilime ek olarak **BLOK, L ve T** sekilleri de kazandirir.
Her kalip tam 6 hucredir:

```
 YATAY            DIKEY        CAPRAZ /        CAPRAZ ters
 o o o o o o        o          . . . . . o     o . . . . .
                    o          . . . . o .     . o . . . .
                    o          . . . o . .     . . o . . .
                    o          . . o . . .     . . . o . .
                    o          . o . . . .     . . . . o .
                    o          o . . . . .     . . . . . o

 BLOK 2x3     BLOK 3x2      L SEKLI        T SEKLI
  o o o         o o          o . .          . o .
  o o o         o o          o . .          . o .
                o o          o . .          . o .
                             o o o          o o o
```

L ve T sekilleri **tum donmus ve aynalanmis halleriyle** sayilir. Toplam
**18 kalip** olusur (4 duz + 2 blok + 8 L + 4 T).

> Not: klasik "arti" sekli 5 hucredir, 6'ya oturmadigi icin kullanilmaz.

Etkisi olculdu (rastgele oyun; TEKRAR = kilitlenip gercekten bastan oynanan tur):

| Tabla | Sadece duz dizilim | Kaliplar dahil | TEKRAR |
|-------|--------------------|----------------|--------|
| 7x7   | %55-75 kilit | **%17** | %3.8 |
| 7x9   | %37-48 kilit | **%7** | %2.0 |
| 11x11 | %4-16 kilit  | **%0** | %0.0 |

Yani kaliplar olmadan 6'li mod oynanabilir degildi; kaliplarla birlikte
7x7 tablada bile akici hale geldi.

### Kazanma kaliplari animasyonu

Oyuncu bunlari yazidan okumak zorunda kalmaz:

- **Ayarlar &rarr; BIRLESTIRME** altinda canli bir demo doner; taslar sirayla
  yerine duser, kalip tamamlaninca parlar ve siradaki kalibin animasyonu baslar.
  `SONRAKI KALIP` ile elle de gezilebilir.
- 6'li modda **ilk mac baslarken** "6'LI NASIL KAZANILIR" katmani bir kez
  kendiliginden acilir (oturum basina bir defa).
- Oyun ekranindaki **`?`** dugmesi kaliplari her an tekrar acar.

Demo 4'lu modda 4 duz yonu, 6'li modda 10 temsilci kalibi gosterir.

---

## 3. Gorsel: uc arena

Her oyun **kendi mekaninda** gecer. Tabla sekli zaten her oyunda degisiyordu;
artik zemin, tabla malzemesi ve ortam isigi da degisir, boylece hicbir oyun
oncekine benzemez. Arenalar sirayla doner; 2-2'de ise GOLD TUR acilir.

| Oyun | Arena | Karakter |
|------|-------|----------|
| 1, 4 | **DERIN** | soguk turkuaz, kuyu dibi |
| 2, 5 | **OCAK** | bakir / koz, sicak |
| 3 | **ZIRVE** | mor / indigo, sahne |
| 2-2'de | **GOLD TUR** | siyah-altin, karar oyunu |

- `background.js` tam ekran canli bir zemin cizer: arenanin dikey gecisi,
  agir agir suruklenen iki isik lekesi, yukari suzulen sonuk tas siluetleri ve
  bir vinyet. Arena degisince renkler aniden degismez, uzerine yumusakca gecilir.
- Tabla plakasi arenanin malzemesini alir; delikler alttan koyu golge, ustten
  ince isik alarak oyulmus durur.
- Tas yere oturdugunda kivilcim, kazanildiginda dizilimin her hucresinden
  patlama cikar.
- Oyun basinda bir kez **arena karti** gecer: oyun numarasi, arena adi, tabla ve olcu.
  GOLD TUR'da kart "KAZANANI BELIRLER" yazar ve altin renge doner.
- `prefers-reduced-motion` aciksa zemin hareketi ve dongulu animasyonlar durur;
  oyun tamamen oynanabilir kalir.

Menude zemin modu degisir: taslar iri ve biraz daha belirgin suzulur, oyunda
dikkat dagitmamak icin sonuklesir.

---

## 4. CPU

`client/js/ai.js` &mdash; negamax + alfa-beta budama, iteratif derinlesme,
Zobrist transpozisyon tablosu, killer/history hamle siralamasi. Tum siluet
tablalarini ve hem 4'lu hem 6'li modu (blok/L/T kaliplari dahil) destekler.
Arama bir **Web Worker**'da calisir, arayuz donmaz.

Konum degerlendirmesi **artimli** tutulur: her hamlede yalnizca o hucreden gecen
pencereler guncellenir. 6'li modda 11x11 tablada ~1250 pencere olustugu icin
yaprakta tum pencereleri taramak aramayi oldururdu.

| Seviye | Davranis |
|--------|----------|
| KOLAY | derinlik 2, hamlelerin %25'inde savunmayi kacirir |
| ORTA | derinlik 8, %5 hata |
| ZOR | sure butceli (950 ms) tam guc arama, hatasiz |

Her seviyede kendi kazanma hamlesi her zaman oynanir. KOLAY ve ORTA'nin
yenilebilir olmasini saglayan tek mekanizma yukaridaki hata oranidir.

Olculen degerler (950 ms butce, bos tablada ilk hamle):

| Tabla | Mod | Pencere | Derinlik | Dugum |
|-------|-----|---------|----------|-------|
| 8x5   | 4'lu | 61   | 16 | 2.8 M |
| 7x9   | 4'lu | 126  | 12 | 2.4 M |
| 7x7   | 6'li | 336  | 13 | 0.77 M |
| 7x9   | 6'li | 492  | 11 | 0.70 M |
| 11x11 | 6'li | 1248 | 10 | 0.69 M |

Guc karsilastirmasi (baslayan sirayla degisiyor):

```
derinlik 12  vs  derinlik 8        25 -  5   (30 mac)
ZOR (950ms)  vs  ORTA (derinlik 8) 43 - 27   (80 mac, 10 beraberlik)
ORTA         vs  KOLAY             27 -  2   (30 mac)
KOLAY        vs  rastgele oynayan  39 -  1   (40 mac)
```

Taktik dogrulamasi:

- 4'lu: kazanma hamlesini alma ve rakibinkini kapatma &mdash; gecti.
- 6'li: **BLOK, L ve T** kaliplarinin her biri icin hem tamamlama hem
  engelleme testi &mdash; 6/6 gecti. Rakip ayni anda iki kalip tehdit ettiginde
  CPU bunu "cift tehdit" olarak raporlayip birini kapatiyor.
- Artimli degerlendirme, bagimsiz bir referans hesapla 351 konumda
  karsilastirildi: 0 sapma.

---

## 5. Online

Sunucu **hakemdir**: tabla, sira ve sure sunucuda tutulur. Istemci yalnizca
"su sutuna oynamak istiyorum" der; onay gelmeden tahtaya tas konmaz. Sirasi
olmayan ya da gecersiz hamleler sessizce yok sayilir (test edildi).

**Eslesme akisi**

- **HIZLI ESLESME** &mdash; kuyruga girilir. O an arayanlar **rastgele**
  eslestirilir (siraya gore degil). Kuyruk **kural bazlidir**: 4'lu oynayan
  yalnizca 4'lu oynayanla, 6'li oynayan yalnizca 6'li oynayanla eslesir.
  Bekleme suresi ekranda saniye saniye gosterilir.
- **ODA KUR** &mdash; 6 haneli bir kod uretilir, arkadasiniz bu kodla katilir.
  Odanin kurallari odayi kuranin ayarlarindan gelir.
- **ODA KODU ILE KATIL** &mdash; kod girilir. Oda yoksa/doluysa anlasilir bir hata doner.

### Rakip bulunamazsa: yapay rakip

Hizli eslesmede **30 saniye** (`CONFIG.MATCH_WAIT_MS`) icinde gercek bir rakip
cikmazsa odaya bir yapay rakip alinir.

- Seviye **EN ZOR**: tam guc arama, hata payi yok (`CONFIG.BOT_LEVEL = 'hard'`).
- Rastgele bir ad alir: **ad + soyadi bas harfi** bicimi, havuz agirlikli
  olarak Turkce isimlerden olusur &mdash; `Berkan O.`, `Nehir A.`, `Zeynep K.`
- Hamlesini hemen degil, **1.2 - 3.4 sn** arasinda rastgele bir gecikmeyle
  gonderir; arama suresi bu gecikmenin icinde sayilir.
- Protokol acisindan normal bir oyuncudur: ayni `move` / `roundEnd` mesajlari,
  ayni sure sinirlari, ayni GOLD TUR kurgusu. Rovansi her zaman kabul eder.

Gercek oyuncular her zaman onceliklidir: 30 sn dolmadan baska biri kuyruga
girerse onunla eslesilir, yapay rakip devreye girmez. Adsiz baglanan **gercek**
oyunculara da ayni havuzdan rastgele bir ad verilir, boylece oyuncu listesi
tek tip gorunur.

> **Sunucuyu isleten icin:** bu oyuncular sunucu gunlugunde `[bot]` olarak
> isaretlenir (`eslesme Burak vs Sinan.owl [bot] 5HKRLL 4lu`). Ozellik
> `CONFIG.BOT_ENABLED = false` ile tamamen kapatilabilir; o zaman oyuncu
> gercek bir rakip cikana kadar kuyrukta bekler.

**Arama nerede calisir:** arama senkron ve agirdir (~1-3 M dugum). Ana is
parcaciginda calistirilsa o sure boyunca tum odalarin hamleleri ve
zamanlayicilari beklerdi; bu yuzden `server/ai-worker.js` ayri bir **worker
thread**'de calisir ve istekler sirayla islenir. Isci cokerse ya da yanit
vermezse oyun asili kalmaz: sure dolumu zaten gecerli bir hamle oynatir.

**Baglanti kopmasi**

- Rakibin baglantisi koparsa **sure durur**, karsi tarafa
  "Rakibin baglantisi koptu &mdash; 15 sn bekleniyor" bildirimi gider.
- Oyuncu 15 saniye icinde donerse &mdash; sekmeyi yenilese bile &mdash; oturum
  anahtariyla taninir, tahtanin tam durumu (`sync`) gonderilir ve **sure kaldigi
  yerden** devam eder. Sayfa acilirken anahtar varsa istemci kendiliginden
  baglanir.
- Donmezse mac **hukmen** rakibe verilir ve skor **3-0** yazilir: ayrilan taraf
  0, kalan taraf `WINS_TO_WIN`. (Onceden skor oldugu gibi birakiliyordu, bu
  yuzden "maci kazandin / 0-0" gibi anlamsiz bir sonuc cikabiliyordu.)
- Istemci tarafinda WebSocket ustel geri cekilmeli olarak yeniden baglanmayi dener.

Mac bitince **ROVANS** teklif edilebilir; iki taraf da kabul ederse mac sifirlanir.

**Protokol ozeti**

| Istemci -> Sunucu | Sunucu -> Istemci |
|---|---|
| `hello{name,token}` | `welcome{id,token}` |
| `quickmatch{connect,lock,color}` | `queued{size,waitMs}` / `room{code}` / `matched{names}` |
| `createRoom{connect,lock}` / `joinRoom{code}` | `start{board,you,starter,turnMs,score,connect,lock}` |
| `move{col}` | `move{col,row,by,timeout}` |
| `rematch` | `roundEnd{result,winner,line,runs,counts,score}` |
| `leave` | `matchEnd{winner,score,forfeit}` |
| `ping` | `sync{...}` / `opponentGone` / `opponentBack` / `opponentLeft` |

`roundEnd.result` degerleri: `win` (normal galibiyet), `longest` (kilitlendi,
en uzun dizi karari), `dead` (kilitlendi, tur bastan).

---

## 6. Mac gecmisi

Ana menu &rarr; **GECMIS**. Biten her mac cihazda saklanir (localStorage, son 60
mac). Hukmen biten maclar da normal skorla yazilir.

```
 G   Berkan O.              3 - 0      <- yesil rozet
     Online . 4'lu . bugun 00:11 . hukmen

 M   Nehir A.               1 - 3      <- kirmizi rozet
     Online . 6'lu . bugun 00:11

 G   CPU ZOR                3 - 2
     Tek kisi . 4'lu . bugun 00:11

 2   Oyuncu 2 kazandi       1 - 3      <- iki kisilik: kazanan koltuk
     Iki kisi . 4'lu . bugun 00:12
```

- Soldaki rozet: galibiyette **yesil G**, maglubiyette **kirmizi M**.
- Skor **oyuncunun acisindan** gosterilir (kendi skoru solda); kayitta ise
  koltuk sirasiyla tutulur.
- Ustteki ozet galibiyet / maglubiyet / kazanma oranini verir. **Iki kisilik**
  maclar bu orana katilmaz (orada "sen" yoktur); listede kazanan koltuk rozet
  olarak gosterilir.
- **GECMISI SIL** ile temizlenir.

---

## 7. Dosya duzeni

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
      background.js   canli arena zemini
      demo.js         kazanma kaliplari animasyonu
      history.js      mac gecmisi (localStorage)
      audio.js        ses (dosyasiz, WebAudio ile uretilir)
      net.js          WebSocket istemcisi
      ui.js           ekran / HUD yardimcilari
      main.js         oyun akisi
  server/
    server.js         WebSocket hakem + statik servis
    bot.js            yapay rakip: isim uretimi + arama istegi
    ai-worker.js      aramayi ayri is parcaciginda calistirir
    package.json
  deploy/
    nginx.conf
    ecosystem.config.js
```

`config.js`, `boards.js` ve `engine.js` hem tarayicida hem Node'da calisir;
kurallar tek yerde tanimlidir, istemci ile sunucu ayrisamaz.

---

## 8. Calistirma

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

## 9. Kontroller

| | |
|---|---|
| Fare / dokunma | Sutuna tikla ya da dokun |
| `1` &ndash; `9` | Sutun secerek oyna |
| &#8962; | Ana menu |
| &#8635; | Maci bastan baslat (online disinda) |
| ? | Kazanma kaliplari animasyonunu ac |
| &#128266; | Ses ac/kapa |

Ana menu: **TEK KISI**, **IKI KISI**, **ONLINE**, **GECMIS**, **AYARLAR**.

Alt ekranlarda **GERI** sol ust kosede sabittir; icerik uzun olup kaydirilsa
bile yerinde kalir.
