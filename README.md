# FourHit

Tasi yan yana dizme oyunu (yatay, dikey, capraz). Tek kisi (CPU), ayni cihazda
iki kisi ve sunucu hakemli online mod.

Build adimi yoktur: `client/` klasoru oldugu gibi calisir.

---

## 1. Oyun kurgusu

**Online ve iki kisilik** macta ilk **3 galibiyete** ulasan kazanir &mdash; en az 3,
en fazla 5 oyun. **Tek kisilik** modda mac yoktur: oyunlar pes pese gider, seri
devam eder (bkz. bolum 4).

Her oyunda hem **tabla** hem **arena** degisir; ikisi de sirayla doner, liste
bitince basa sarar.

| Oyun | Tabla (sutun x satir) |
|------|------------------------|
| 1 | 7 x 8 |
| 2 | 7 x 9 |
| 3 | 7 x 10 |
| 4 | 8 x 8 |
| 5 | 8 x 9 |
| 6 | 8 x 10 |

Zorluk **satir** ekleyerek artar, sutun ekleyerek degil. Telefon ekrani dar
oldugu icin sutun sayisi hucreleri dogrudan kucultur:

```
390 px genislikte hucre boyu
  11 sutun -> 34 px      (eski)
   9 sutun -> 41 px      (eski)
   8 sutun -> 46 px      (simdi en genis)
   7 sutun -> 52 px
```

> Not: 8 sutunlu tablalarda tek bir orta sutun yoktur (ortada iki sutun bulunur),
> bu yuzden acilis avantaji 7 sutunlu tablalardan farklidir.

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
| (iki kisilik) her oyuncu kendi rengini secer | mac oncesi renk ekrani |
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
| 2, 5 | **LAV** | bakir / koz, sicak |
| 3 | **ZIRVE** | mor / indigo, sahne |
| 2-2'de | **GOLD TUR** | siyah-altin, karar oyunu |

- `background.js` tam ekran canli bir zemin cizer ve arena yalnizca RENK degil
  **MANZARA** degistirir &mdash; adi neyse zemin onu anlatir:

  | Arena | Zeminde ne doner |
  |-------|------------------|
  | **DERIN** | su altindan bakis: iki frekansta dalgalanan yuzey, yana salinan isik sutunlari, yukselen baloncuklar, askida suruklenen toz |
  | **LAV** | lav golu: yatay akan kor damarlari, nabiz gibi atan ufuk, yukari ucusan ve **yukseldikce sonen** korlar, suruklenen duman |
  | **ZIRVE** | gece zirvesi: parallax gecen bulutlar, dusen kar, nefes alan yildizlar, yavasca kayan isik perdesi |
  | **GOLD TUR** | LAV sahnesi altin paletle: korlar altin kivilcima doner |
  | **Menu (LOBI)** | manzara yok, soyut isik lekeleri &mdash; menude okuma ve secim var, sakinlik gerekir |

  Arena degisince sahne aniden degismez: eski kare dondurulup uzerine yeni
  sahne acilir ve donmus kare 850 ms'de sonumlenir.

- **Ufuk nereye duser:** telefonda dikey ekranin ortasini tabla kaplar, geriye
  ustte ve altta birer bant kalir. Ufuk oyun sirasinda bu bantlara oturur
  (DERIN yuzeyi yukari, LAV ve ZIRVE asagi); menude tabla olmadigi icin manzara
  gibi yerlesir. Gokyuzu ogeleri (ay, yildiz, isik perdesi) oyun modunda ust
  banda sikistirilir, yoksa tam tablanin arkasinda kalirlardi.

- **Hareket kenarlardadir:** her hareketli oge merkeze dogru sonumlenir
  (`kenarAgirligi`) ve ustune merkezi sakinlestiren bir kat daha biner. Goz
  tablada olmali, zemin yalnizca "olu degil" demeli.

  Tempo uc kademede denendi ve **DENGELI** secildi. Olculen hareket siddeti
  (1.2 saniyede piksel basina ortalama renk degisimi): sakin 3.24, **dengeli
  6.41**, canli 10.77. Eski durgun zemin ayni yontemle 3.55 cikiyordu.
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

## 4. CPU (tek kisilik)

Tek kisilik mod bir **seridir**: "3'e gelen kazanir" yoktur, oyunlar pes pese
gider ve HUD'da yildiz yerine kazanilan oyun **sayaci** durur. Seri ancak
oyuncu ana menuye donunce biter; o anki skor gecmise yazilir.

**Reklam kapisi:** ust uste **2 yenilgi** alindiginda siradaki oyuna baslamak
icin reklam izlenir. Dugme bunu acikca yazar: `DEVAM (REKLAM IZLE)`. Reklamdan
sonra sayac sifirlanir; galibiyet de sayaci sifirlar.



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

### Cozulen hata: derinlik arttikca zayiflama

Bir donem arama derinligi arttikca CPU **daha kotu** oynuyordu; derinlik 60,
derinlik 10'a %18 ile kaybediyordu. Sebep kokteydi: her hamle
`(-sonsuz, -alfa)` penceresiyle araniyor, daraltilmis pencerenin dondurdugu
**sinir** degeri kesin skor saniliyordu. Bu sinirlar "esit skorlu hamleler"
listesine girince, listeden rastgele secim yapan kok, buldugu en iyi hamleyi
atip daha kotu bir kardesini oynayabiliyordu - testteki bir konumda zorunlu
kazanma bile birakildi.

Cozum kokte **temel varyasyon aramasi** (PVS): ilk hamle tam pencereyle
aranir, sonrakiler once tek genislikli pencereyle sinanir, yalnizca sinavi
gecenler tam pencereyle yeniden aranip kesin deger kazanir. Sinir degerli
hamleler karsilastirmaya hic girmez.

```
ayni derinlikte (12) yeni motor vs eski motor   19 - 1   (%95)
derinlik 14  vs  derinlik 10                    14 - 6   (%70)
ZOR (60 / 950 ms)  vs  ORTA (derinlik 8)        11 - 0   (%92, 1 beraberlik)
arama maliyeti                                  %11 azaldi
```

Onemli olan son satirdan once gelen: **derinlik artik gucu artiriyor.** Hata
duruyorken derinlik 12, derinlik 10'a %35 ile kaybediyordu.

Hatanin geri gelmemesi icin `test/ai.test.js`, aramayi hicbir hizlandirmasi
olmayan sade bir negamax ile karsilastirir: ayni derinlikte ayni degeri
vermek zorundadir.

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

Once **10 saniye** (`CONFIG.MATCH_WAIT_MS`) gercek rakip aranir. Bulunamazsa
**2 saniye** daha beklenir (`BOT_JOIN_DELAY_MS`) ve **12. saniyede** odaya bir
yapay rakip alinir. Aradaki 2 saniyede gercek biri gelirse yine o onceliklidir.

- Seviye **EN ZOR**: tam guc arama, hata payi yok (`CONFIG.BOT_LEVEL = 'hard'`).
- Rastgele bir ad alir: **ad + soyadi bas harfi** bicimi &mdash; `Berkan O.`,
  `Nehir A.`, `Zeynep K.` Havuz `server/names.js` icinde **500 ad**:
  **400 Turkce + 100 yabanci** (agirlik liste oraniyla ayni).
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

### Mac sonu: rovans ve yeni rakip

| Dugme | Ne yapar |
|-------|----------|
| `ROVANS (REKLAM IZLE)` | reklam izlenir, sonra rakibe rovans istegi gider |
| `YENI RAKIP ARA` | odadan cikar, yeniden kuyruga girer |
| `ANA MENU` | cikar |

Reklami **yalnizca dugmeye basan** taraf izler; kabul eden taraf izlemez.

**Rovans istegi odaya degil OYUNCUYA baglidir**, boylece taraflardan biri baska
bir mactayken de gonderilebilir:

1. Istegi gonderen taraf "hazir" sayilir.
2. Karsi taraf **baska bir mactaysa** istek beklemeye alinir ve gonderene
   *"X su an oyunda. Oyunu bitince istegin iletilecek."* bildirimi gider.
3. Karsi taraf macini bitirince teklif ona iletilir.
4. Kabul eden taraf hazir olur. Bu sirada **gonderen** baska bir maca girdiyse
   onun hazirligi duser; maci bitince ona sorulur ve bu kez *kabul edene*
   ayni bildirim gider.
5. Iki taraf da ayni anda hazir ve bos oldugunda yeni oda acilir.
6. Istek **5 dakika** (`CONFIG.REMATCH_TTL_MS`) icinde sonuclanmazsa duser;
   yeniden gondermek gerekir.

Yapay rakip rovansi her zaman ve aninda kabul eder.

### Reklamlar

Reklam yalnizca **iki yerde** cikar:

1. tek kisilikte ust uste 2 yenilgiden sonra siradaki oyuna baslarken
2. online mac sonunda rovans isteyen tarafta

Oyunun ortasinda, tur aralarinda ya da online mac devam ederken **reklam yoktur**.

`client/js/ads.js` su an bir **yer tutucu** oynatir (tam ekran sayac + DEVAM).
Gercek saglayiciya gecmek icin `window.FourHitAds = { play(onDone, onFail) }`
tanimlamak yeterli; ads.js varsa otomatik onu kullanir. Reklam yuklenemezse
kapi yine acilir &mdash; oyuncu reklam yuzunden kilitlenmez.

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

## 7. Gunun turnuvasi

Ana menu &rarr; **GUNUN TURNUVASI**. Gunde **tek hak**, sekiz kisilik tek eleme:

```
  1  CEYREK FINAL   ilk 2 galibiyet
  2  YARI FINAL     ilk 2 galibiyet
  3  FINAL          ilk 3 galibiyet
```

Kazanan **o gunun kupasini** alir ve seviyesi **tam iki basamak** atlar.

### Tablo nasil dolar

O sirada turnuva arayan gercek oyuncular once ve **rastgele** yerlestirilir;
bos kalan koltuklara 500 kisilik kadrodan (`server/roster.js`) oyuncu oturur.
Oyuncu hicbir zaman "rakip bekleniyor" ekraninda kalmaz.

Kadro **sabittir**: 500 oyuncunun her biri adindan turetilen bir tohumla
kurulur, yani sunucu yeniden baslasa da "Berkan O." ayni guce ve seviyeye
sahiptir. Her acilista zar atilsaydi kadro kalabalik degil gurultu olurdu.

### Hangi mac gercekten oynanir

| Mac turu | Nasil sonuclanir |
| --- | --- |
| Icinde insan olan mac | Gercekten oynanir (sunucu hakem) |
| Oyuncunun siradaki rakibini belirleyecek kadro maci | **Gercekten oynanir** (izlenebilsin diye) |
| Tablodaki diger kadro maclari | Benzetilir (guc farki + zar) |

Ucuncu satir onemli: dort ceyrek macin hepsini yapay zekaya oynatmanin
anlami yok, kimse izlemiyor. Ama oyuncunun **rakibini belirleyecek** mac
gercekten oynanmazsa izlenecek bir sey de kalmaz. Bu yuzden tur basina en
fazla **bir** fazladan yapay zeka maci calistirilir.

### Bekleme ve canli izleme

Oyuncu kendi macini kazaninca oyun ekraninda kalmaz, **tabloya doner** ve
siradaki rakibini belirleyecek macin sonucunu orada bekler. Beklerken o maci
**canli izleyebilir**: tahta salt okunur acilir, tepki dugmesi kapanir,
yerine TABLOYA DON gelir.

Kendi maci surerken izlemeye gecilemez - gecilseydi oyuncu kendi sayacini
kaybederdi. Hem dugme gizlenir hem sunucu reddeder. Ayni sekilde oyuncunun
siradaki maci baslarken izledigi yayin kendiliginden birakilir, yoksa iki
odanin hamleleri ayni tahtaya islenirdi.

### Zorluk

Rakip gucu tur tur artar (`CONFIG.TOURNEY.FOE`):

| Tur | Arama derinligi | Hata payi |
| --- | --- | --- |
| Ceyrek | 10 | %8 |
| Yari | 14 | %3 |
| Final | tam guc | yok |

---

## 8. Kupa koleksiyonu

Ayin **her gunu ayri bir kupa** kazandirir: 30 gun, 30 kupa. Siradaki ay ayni
gunler ayni kupayi verir.

Bunun sonucu su: **12'sinde kaciran ya da kaybeden oyuncu, o kupayi ancak
gelecek ayin 12'sinde deneyebilir.** Koleksiyon bir aya sigmaz; oyuncunun her
gun geri gelme sebebi budur. Ayin 31. gunu 30. kupayi yeniden sahaya surer,
boylece hicbir gun turnuvasiz kalmaz.

- Kazanilmamis kupa **kursuni siluet** olarak durur: oyuncu neyi kacirdigini
  gormezse geri gelmek icin sebebi de olmaz.
- Ayni kupadan birden fazlasi **ustuste binmis** cizilir ve altinda
  `x2 SAFAK KUPASI` yazar.

### Kupalar nasil cizilir

Kupalar tek tek resim dosyasi **degildir**. Her biri bir **siluet** ve bir
**metal paleti** birlesiminden calisma aninda cizilir:

- 12 kupa silueti + 8 madalya silueti (game-icons.net, **CC BY 3.0**)
- 20 metal/tas paleti (altin, obsidyen, safir, yakut, buz, alev...)

Otuz kupanin her biri **benzersiz bir (siluet, palet) ciftidir** ve ayni
siluet iki gun ust uste gelmez. Yol verileri `client/js/icons.js` icine
gomuludur; calisma aninda internete cikilmaz.

Atif zorunludur ve iki yerde yapilir: `client/assets/IKON-LISANS.md` ve oyun
icindeki KOLEKSIYON ekraninin alt satiri.

**Vitrin:** `/vitrin.html` adresinde 30 kupanin tamami (kazanilmis, kilitli
ve coklu halleriyle), 8 derece madalyasi, ceyrek/yari/final icin uc tablo
ornegi ve tepki kiti bir arada gorulebilir.

---

## 9. Kariyer: seviye ve derece

Ana menu &rarr; **KARIYER**. Iki ayri ilerleme yerine tek profil var, cunku
ucu farkli sorulara cevap verir:

| Katman | Cevapladigi soru |
| --- | --- |
| **SEVIYE** | "neden bir mac daha?" |
| **DERECE** | "neyim ben?" |
| **KUPALAR** | "neden yarin yine gelsem?" |

### Seviye esikleri

```
seviye 1 -> 2 : 1.000 puan
seviye 2 -> 3 : 1.500
seviye 3 -> 4 : 2.000     (her basamakta +500)
```

| Kazanim | Puan |
| --- | --- |
| Online mac galibiyeti | 500 |
| Online mac (kaybedilse de) | 140 |
| CPU galibiyeti (kolay / orta / zor) | 50 / 140 / 280 |
| Mac icindeki tek oyun | 60 |
| Turnuvaya katilim | 250 |
| Ceyrek final galibiyeti | 420 |
| Yari final galibiyeti | 700 |
| **Sampiyonluk** | **tam 2 seviye** |

Sampiyonluk odulu sabit degildir, oyuncunun o anki ilerlemesinden hesaplanir
(`Career.championXp`). Sabit bir sayi vermek yanlis olurdu: 1. seviyede
buyuk gorunen rakam 30. seviyede hicbir sey ifade etmez.

**Puani sunucu verir.** Istemci "su kadar puan ekle" diyemez, yalnizca olayin
ADINI soyleyebilir; miktari `client/js/career.js` belirler. Online ve turnuva
puanlarini zaten sunucu kendiliginden isler. Cevrimdisi oynanan tek kisilik
oyunlarin puani cihazda kuyruga girer ve baglanti kurulunca gonderilir.

### Derece

Her **5 seviyede** bir basamak atlanir; her basamagin kendi madalyasi vardir.

```
CIRAK  ACEMI  OYUNCU  USTA ADAYI  USTA  KIDEMLI USTA  SAMPIYON  EFSANE
 1-5   6-10   11-15     16-20    21-25    26-30        31-35     36+
```

---

## 10. Oyuncu hesabi

Kariyer, koleksiyon ve "gunde tek turnuva hakki" **sunucuda** durur
(`server/accounts.js`). Daha once yalnizca `localStorage`'daydi: tarayici
verisi silinince oyuncu her seyini kaybediyor, gunluk hak da yenileniyordu.

Kayit **iki asamali** ve ilk asamada oyuncuya hicbir sey sorulmaz:

| Asama | Ne olur |
| --- | --- |
| **Konuk hesap** (otomatik) | Ilk baglantida sunucu hesap acar ve bir anahtar verir. Anahtar cihazda durur. Ilerleme ilk andan itibaren sunucuda birikir. |
| **Hesabi koruma** (istege bagli) | Oyuncu kullanici adi + sifre belirler. Ayni hesaba baska cihazdan da girilebilir. |

Ekran: **KARIYER &rarr; HESABIM** (ayrica AYARLAR icinde).

```
anahtar  : 32 bayt rastgele, sunucuda yalnizca SHA-256 ozeti durur
sifre    : scrypt ile tuzlanip yavaslatilir, duz metin hic tutulmaz
cikis    : yalnizca O CIHAZIN anahtarini dusurur, hesap yerinde kalir
```

Hesap dosyasi **kod dizininin disindadir** (`/var/lib/fourhit/accounts.json`):
yayinlama kod dizinini ezer, oyuncu hesaplarini degil. Yazma once `.tmp`
dosyasina yapilir, sonra `rename` edilir; surec ortasinda olse bile dosya
yarim kalmaz. Her yayinlamadan once otomatik yedek alinir.

### Siralama

**KARIYER &rarr; SIRALAMA**: en yuksek puanli 50 oyuncu. Ayni liste
`GET /api/board` ucundan da okunabilir (kimlik istemez, salt okunur).

### Gunluk turnuva hakki

Hak artik hesaba baglidir: uygulamayi silmek, tarayici verisini temizlemek ya
da ikinci bir sekme acmak yeni hak kazandirmaz.

---

## 11. Tepki kiti

Oyunda **sohbet yoktur**. Serbest metin moderasyon ister ve iki yabancinin
arasinda cogu zaman hakarete doner. Yerine kapali bir kit var:

```
  emoji :  😮  😅  😤  😎  🤯  👏
           saskinlik  zor-atlattim  sinir  rahatim  inanilmaz  bravo
  yazili:  IYI HAMLE   OH!   HAYIR!   SIRA SENDE   BIR DAHA   HELAL
```

Tepki, gonderen oyuncunun **adinin altinda** balon olarak belirir ve kisa
surede soner. Iki fren vardir ve **ikisi de sunucuda da uygulanir**:

- tepkiler arasi bekleme (2,5 sn)
- oyun basina ust sinir (12 tepki)

Yapay rakipler de ayni kiti durum bazli kullanir (kaybedince "HAYIR!",
iyi bir hamleden sonra "IYI HAMLE") - masanin karsisinda biri varmis
hissinin buyuk kismi bundan gelir.

---

## 12. Dosya duzeni

```
fourhit/
  client/
    index.html
    vitrin.html       kupa / madalya / tablo vitrini
    gizlilik.html     gizlilik politikasi (magazalarin istedigi metin)
    manifest.webmanifest   kurulabilir uygulama tanimi
    sw.js             servis iscisi: cevrimdisi acilis ve hizli yukleme
    assets/
      IKON-LISANS.md  ikon kaynagi ve CC BY 3.0 atfi
      ikon-*.png      uygulama ikonlari (tools/ikon.js uretir)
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
      icons.js        kupa/madalya siluetleri (uretilmis, CC BY 3.0)
      cups.js         30 turnuva kupasi + 8 derece madalyasi     (sunucu ile ortak)
      career.js       seviye esikleri, derece ve puan tablosu     (sunucu ile ortak)
      profile.js      kariyerin cihazdaki kopyasi (cevrimdisi oynamak icin)
      account.js      hesap anahtari ve sunucuyla eslestirme
      reactions.js    tepki kiti (6 emoji + 6 yazili)            (sunucu ile ortak)
      screens.js      kariyer / koleksiyon / tablo / tepki cizimi
      vitrin.js       vitrin sayfasinin icerigi
      ads.js          reklam kapisi (yer tutucu + saglayici baglantisi)
      audio.js        ses (dosyasiz, WebAudio ile uretilir)
      net.js          WebSocket istemcisi
      ui.js           ekran / HUD yardimcilari
      main.js         oyun akisi
  server/
    server.js         WebSocket hakem + statik servis
    bot.js            yapay rakip: isim secimi + arama istegi
    names.js          500 adlik havuz (400 Turkce + 100 yabanci)
    roster.js         500 kisilik SABIT kadro (addan turetilen tohum)
    tournament.js     eleme tablosu: kurulum, ilerleme, benzetim
    accounts.js       oyuncu hesaplari (dosya destekli kalici kayit)
    ai-worker.js      aramayi ayri is parcaciginda calistirir
    package.json
  test/
    accounts.test.js  hesap deposu
    online.test.js    gercek WebSocket ile uctan uca online akis
    ai.test.js        aramanin dogrulugu (sade negamax ile karsilastirma)
  tools/
    ikon.js           uygulama ikonlarini ve acilis gorselini uretir
  deploy/
    kurulum.sh        sunucuda BIR KEZ calisan kurulum
    deploy.sh         yayinlama (once hesap yedegi alir)
    nginx.conf        eski dosya; sunucuda KULLANILMIYOR (bkz. bolum 14)
    ecosystem.config.js
```

`config.js`, `boards.js`, `engine.js`, `cups.js`, `icons.js`, `career.js` ve `reactions.js`
hem tarayicida hem Node'da calisir; kurallar tek yerde tanimlidir, istemci ile
sunucu ayrisamaz. Gunun kupasini ve tepkinin gecerliligini **sunucu** belirler.

---

## 13. Kapasite (olculen)

`GET /health` sunucu durumunu verir:
`{rooms, liveRooms, botRooms, players, sockets, queue, rematches, rssMB, heapMB, uptime}`

**400 gercek oyuncu / 200 es zamanli oda** ile yapilan yuk testi
(ayni makinede hem sunucu hem 400 istemci):

| Olcu | Deger |
|------|-------|
| Sunucu RSS | 130 MB (bos: 71 MB) |
| Baglanti basina | ~150 KB RSS |
| Hamle hizi | 272 hamle/sn |
| Onay gecikmesi | p50 0 ms, p95 1 ms |
| Oyuncu basina trafik | ~118 B/sn |
| Mesaj boyutu | istemci 22 B, sunucu 76 B |
| Istemci indirme | 163 KB (sikistirilmamis, tek seferlik) |

**Darbogaz WebSocket degil, yapay rakibin aramasidir.** Her bot hamlesi
`BOT_THINK_MS` kadar (varsayilan 800 ms) CPU harcar ve tek bir worker
thread'de sirayla islenir:

```
isci basina        1000 / 800  = 1.25 bot hamlesi/sn
oyun basina        ~20 bot hamlesi (olculdu)
bir bot oyunu      ~60 sn surer -> ~0.33 hamle/sn ister
es zamanli bot oyunu  1.25 / 0.33  = yaklasik 4 oyun / isci
```

Yani **bot oyunlari** ucuz degildir; insan-insan oyunlari ise neredeyse
bedavadir. Bot ancak rakip bulunamadiginda devreye girdigi icin yuk profili
kendini sinirlar: oyuncu sayisi artinca birbirleriyle eslesirler.

Bot kapasitesini artirmak icin, etki sirasiyla:

1. `CONFIG.BOT_THINK_MS` dusur (400 ms -> iki kati bot oyunu, arama sigligi
   birkac ply azalir)
2. ikinci bir worker thread ekle (2 vCPU'da en fazla 2 onerilir)
3. `CONFIG.BOT_ENABLED = false` ile tamamen kapat

---

## 14. Calistirma

**Yerel**

```bash
cd server
npm install
node server.js          # http://localhost:8090
npm test                # hesap, online akis ve arama testleri
```

Sunucu hem `client/` klasorunu servis eder hem WebSocket'i karsilar, yani
gelistirirken ayri bir web sunucusuna (nginx/Caddy) gerek yoktur.

**VPS - ilk kurulum (bir kez)**

```bash
ssh kullanici@sunucu 'bash -s' < deploy/kurulum.sh
```

Betik sunucuda yalnizca FourHit'e ait dizinleri acar; node ve pm2 zaten
kuruluysa dokunmaz, **nginx'e/Caddy'ye hic dokunmaz** (FourHit kendi
portundan yayinda, bkz. `deploy/kurulum.sh` basindaki aciklama). Ayni
sunucuda baska projeler varsa guvenlidir.

**VPS - yayinlama (her seferinde)**

```bash
./deploy/deploy.sh kullanici@sunucu
```

Once oyuncu hesaplarini yedekler, sonra dosyalari gonderir, bagimliliklari
kurar, pm2 surecini yeniler ve saglik ucunu dogrular. Istemci dosyalarini
degistirdiyseniz `client/sw.js` icindeki `SURUM` degerini artirin; yoksa
oyuncularin tarayicisi eski dosyalari onbellekten vermeye devam eder.

Oyun adresi: `http://SUNUCU_IP:8090`

**HTTPS (magaza surumu icin ZORUNLU)**

Android ve iOS WebView'i `ws://` kabul etmez. Istemci tarafi buna HAZIR:
`client/js/net.js` ayni kokenden adresi turetirken `location.protocol`
`https:` ise `wss://`, degilse `ws://` secer - yani HTTPS acildiginda
istemci tarafinda **kod degisikligi gerekmez**.

Sunucu tarafinda olculen durum: su an **Caddy** calisiyor, yapilandirmasi
bu DEPODA DEGIL (paylasilan VPS kaynagi, degistirmeden once izin gerekir).
`deploy/nginx.conf` depoda duran ama sunucuda KULLANILMAYAN eski bir
dosyadir.

HTTPS'e gecis bir **ALAN ADI KARARINA** baglidir ve bu karar su an
kullanicida bekliyor. Denenmis ve elenmis yollar (aynilarini bastan
denemeyin):

- **Paylasilan Caddy'ye eklemek**: reddedildi. Sunucudaki paylasilan
  Caddy yapilandirmasi baska bir uretimi de tasiyor; oraya dokunmak
  butun kiracilari riske atar.
- **sslip.io**: calisirdi ama Let's Encrypt kotasi TUM sslip.io
  kullanicilariyla paylasilir - baskasinin kullanimi yuzunden sertifika
  alinamayabilir.
- **Cloudflare quick tunnel**: olculdu, calismiyor - adres DNS'e
  dusmedi.

Alan adi alindiktan sonra kalan yol: adli (named) bir Cloudflare tunnel
(ucretsiz, kalici, paylasilan Caddy'ye dokunmaz) ya da kendi Caddy
yapilandirmasi. Ayrintili olcum icin bkz. `magaza/README.md`.

HTTPS olmadan servis iscisi de calismaz: oyun cevrimdisi acilmaz ve telefona
kurulamaz.

> **Onemli:** oda durumu sunucunun belleginde tutulur, bu yuzden PM2
> `instances: 1` / `fork` modunda calismalidir. Birden fazla surece dagitmak
> gerekirse odalarin paylasilan bir depoya (Redis) tasinmasi gerekir.

Saglik kontrolu: `GET /health` &rarr;
`{"ok":true,"rooms":N,"players":N,"accounts":{...},"uptime":N}`

> **Hesap dosyasi** `/var/lib/fourhit/accounts.json` yolundadir, yani kod
> dizininin disinda. Yayinlama kodu ezer, hesaplari ezmez. Yedekler
> `/var/lib/fourhit/yedek/` altinda birikir (son 20 tanesi tutulur).

---

## 15. Kontroller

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
