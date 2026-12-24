# Magaza vitrin metinleri

Bu klasor, Google Play Console ve Apple App Store Connect'e YAPISTIRILACAK
aciklama metinlerinin tek dogruluk kaynagidir: `aciklamalar.json`. Metinler
`test/magaza.test.js` ile korunur; dosyayi elle degistirirken once testi
calistirin: `node test/magaza.test.js`.

NOT: bu dosya (README.md) ve test kodu ASCII Turkcedir (depo kurali: kod ve
yorumlar ASCII, ekrana/magazaya cikan metin dogru harfli). `aciklamalar.json`
icindeki metinler ise dogru harflidir (s, g, i, o, u, c; a, o, u, ss;
a, e, i, o, u, n, unlem/soru isaretleri ters) - bu kuralin DISINDA degil,
TAM TERSINE gerektirdigi sey budur.

## Hangi alan hangi kutuya gider

### Google Play Console -> "Magaza ayarlari" / "Ana magaza listesi"

| JSON anahtari | Play Console alani | Sinir |
|---|---|---|
| `play.baslik` | Uygulama adi (App name) | 30 |
| `play.kisa` | Kisa aciklama (Short description) | 80 |
| `play.uzun` | Tam aciklama (Full description) | 4000 |

### Apple App Store Connect -> "App Information" / "Version Information"

| JSON anahtari | App Store Connect alani | Sinir |
|---|---|---|
| `apple.ad` | Name | 30 |
| `apple.altBaslik` | Subtitle | 30 |
| `apple.promosyon` | Promotional Text | 170 |
| `apple.aciklama` | Description | 4000 |
| `apple.anahtarSozcukler` | Keywords | 100 (virgulle ayrilmis, bosluksuz) |

Dort dilin her biri ilgili konsolun dil sekmesine ayri ayri girilir. JSON
anahtari dort dilde de `en-US`, `tr-TR`, `de-DE`, `es-ES` bicimindedir, ama
IKI MAGAZA AYNI SEKME KODUNU KULLANMAZ: Google Play Console `tr-TR`,
`en-US`, `de-DE`, `es-ES` sekmeleriyle acilir; App Store Connect'te
Turkce sekmesi yalnizca **`tr`** kodludur (en-US/de-DE/es-ES App Store'da
da JSON ile ayni). Yapistiran kisi App Store Connect'te "tr-TR" diye bir
sekme ARAMAMALI - orada sekmenin adi yalnizca "Turkish (tr)" / `tr`'dir.

`play.uzun` ve `apple.aciklama` metinleri duz metindir: satir arasi bosluklar
`\n\n`, madde isaretleri `-` ile yazilmistir. Oldugu gibi kopyala-yapistir
yeterlidir, HTML etiketi, Markdown bicimlendirmesi yoktur.

NOT: su an her dilde `play.uzun` ile `apple.aciklama` BIREBIR aynidir (bilerek
- ayni urun, ayni ozellikler). Bu teknik bir sorun degil, ama ikisinin arama
motorlarindaki rolu farkli: Google Play'in tam aciklamasi ASO (App Store
Optimization) icin indekslenir ve arama sonuclarini etkiler, Apple ise
**ad + alt baslik + anahtar sozcukleri** indeksler; **aciklama ARANMAZ**.
(Bu yuzden `apple.altBaslik` ile `apple.anahtarSozcukler` arasindaki
ortusme `test/magaza.test.js`'te ayrica kontrol edilir - bkz. asagidaki
Test bolumu - alt baslikta GECEN bir jetonu anahtar sozcuklerde tekrar
yazmak butceyi bosa harcar, Apple onu zaten alt basliktan indeksler.)
Ileride biri Play metnini anahtar kelime icin optimize edip Apple metnini
degistirmeden birakmak isteyebilir - bu durumda `play.uzun` ile
`apple.aciklama` ayrisir, bu BEKLENEN bir gelisme olur, hata degildir.

## Karakter sinirlari (pazarlik disi - magaza dayatiyor)

| Alan | Anahtar | Sinir |
|---|---|---|
| Play baslik | `play.baslik` | 30 |
| Play kisa aciklama | `play.kisa` | 80 |
| Play uzun aciklama | `play.uzun` | 4000 |
| Apple ad | `apple.ad` | 30 |
| Apple alt baslik | `apple.altBaslik` | 30 |
| Apple promosyon metni | `apple.promosyon` | 170 |
| Apple aciklama | `apple.aciklama` | 4000 |
| Apple anahtar sozcukler | `apple.anahtarSozcukler` | 100 (virgulle ayrilmis, bosluksuz) |

Olcum kod noktasi (`[...metin].length`) iledir, `.length` degil - emoji ya
da birlesik karakter kullanilsaydi `.length` UTF-16 surrogate ciftini 2
sayardi. Vitrin metninde emoji zaten kullanilmadi (bkz. asagidaki karar).

## YASAK IDDIALAR ve gerekceleri

Asagidaki iddialar hicbir dilde, hicbir alanda GECMEZ. Her biri depodaki
gercek davranisla CELISTIGI icin yasaktir - magaza bunu "yaniltici aciklama"
sayip uygulamayi reddedebilir ya da yayindan kaldirabilir:

1. **"Beraberlik yok / no draws / kein Remis / sin empates."**
   GERCEK: normal turda beraberlik MUMKUNDUR. `client/js/engine.js`
   (`decideLocked`, satir ~211-218) kilitlenen turu normal modda KARARA
   BAGLAMAZ (mustDecide=false) ve `winner: 0` dondurebilir;
   `client/js/main.js` (`onRoundDead`, satir ~395-412) bu durumda GERCEK BERABERLIK
   dalina girer: skor degismez, tabla bir daha atanmaz ve siradaki tabla
   ile bir oyun daha oynanir. Garanti YALNIZCA GOLD TUR icin gecerlidir
   (`mustDecide=true` oldugunda tam esitlik bile ikinci oynayan tarafa
   karara baglanir; bkz. `oyun.goldKural` anahtari, i18n.js) - normal tur
   icin degil. Bu vaat projede bir kez verilip geri alinmisti (`git log`
   -> commit `3d0b603`: "Beraberlik kalkti, GOLD TUR berabere bitemez").
   (Duzeltme turu 1: bu maddenin kaniti onceden yanlislikla `config.js`
   gosteriyordu - orada artik boyle bir ayar YOK, `config.js` DEFAULTS
   yorumu bunun BILEREK KALDIRILDIGINI yazar. Dogru kanit yukaridaki iki
   dosyadir: `engine.js` ve `main.js`.)
2. **Reklamla ilgili HER TURLU iddia** (ne "reklamsiz/no ads" ne de
   "reklam iceriyor"). GERCEK: `client/js/ads.js` su an bir YER TUTUCUDUR
   (tam ekran sayac + DEVAM dugmesi); gercek bir reklam saglayicisi
   bagli degildir. Reklam beyani magaza formunda (Play Data Safety /
   App Privacy) verilir, aciklama metninde degil - cunku saglayici
   degisebilir ve metin o zaman yalan olur.
3. **Guvenlik/sifreleme iddiasi** ("secure connection", "encrypted",
   "guvenli baglanti", "sifreli" gibi). GERCEK: `sunucu.json` su an
   `ws://72.60.178.166:8090/ws` adresini kullanir - duz WebSocket,
   HTTPS/WSS YOKTUR. HTTPS'e gecis su an bir ALAN ADI KARARINA bagli
   (bkz. asagidaki "Paketin HENUZ EKSIK olan parcalari" - bu bir kod
   isi degil, bekleyen bir kullanici karari).
4. **Para/odul ya da satin alma iddiasi.** Uygulama ici satin alma yoktur,
   ama bunu olumlu bir pazarlama cumlesi olarak da yazmiyoruz (cunku
   gelecekte eklenirse metin yalan olur). Yalnizca "ucretsiz" (free /
   kostenlos / gratis) vurgusu var - bu dogru ve degismesi olasi degil.

## Bilerek disarida birakilanlar

- **Emoji kullanilmadi** uzun aciklamalarda. Tepki kitinin kendisi emoji
  icerir (bkz. README.md bolum 11) ama vitrin metninin tonu buna uymuyor;
  dort dilde emoji render'i ve algisi tutarsiz oluyor.
- **"Reklam" kelimesi hic gecmiyor**, ne olumlu ne olumsuz baglamda -
  yukaridaki madde 2.

## Paketin HENUZ EKSIK olan parcalari

Bu gorev (Gorev 1) yalnizca ACIKLAMA METNINI kapsar. Asagidakiler bilerek
disarida birakildi, ayri bir gorev gerektiriyor:

- **Ekran goruntuleri** (Play: en az 2, telefon + tablet boy kurallari;
  Apple: cihaz basina birden fazla boy). Gercek cihaz/simulator cikisi
  gerektirir, bu depoda otomatik uretilen bir arac yok.
- **One cikan gorsel / feature graphic** (Play: 1024x500) ve **App Store
  on izleme videosu** (istege bagli). Gorsel tasarim isi, metin isi degil.
- **Magaza konsolu formlari**: Play Data Safety formu, Apple App Privacy
  formu, yas siniflandirmasi, reklam/veri toplama beyanlari. Bunlar
  konsolun kendi arayuzunde doldurulur, depoda dosya olarak tutulmaz.
  Reklam yer tutucusu (`client/js/ads.js`) gercek bir saglayiciya
  baglandiginda bu formlar YENIDEN gozden gecirilmeli.
- **Gizlilik politikasi URL'si**: metin zaten `client/gizlilik.html` olarak
  depoda var (bkz. README.md bolum 12), ama magazaya girilecek NIHAI URL
  (yayindaki adres) bu gorevin kapsaminda degil.
- **WSS/HTTPS - EN BUYUK yayin on kosulu.** Dort dilin dordu de online
  modu one cikan ozellik olarak anlatiyor, ama sunucu su an
  `ws://72.60.178.166:8090/ws` adresinde duz WebSocket uzerinden calisiyor
  (bkz. `sunucu.json`). Kok README.md bolum 14: "HTTPS (magaza surumu icin
  ZORUNLU)" - Android ve iOS WebView `ws://` kabul etmez. Depoda su an
  yalnizca TEK bir adrese ozel, dar bir cleartext istisnasi var
  (`mobil/android-ats-uygula.mjs`, ayni mantik iOS icin `ats-uygula.mjs`);
  o dosyanin kendi yorumu bunun Play Console incelemesinde GEREKCE
  isteyebilecegini zaten yaziyor (satir ~33: "tum cleartext trafigini acan
  bir ayar Play Console incelemesinde gerekce ister"). Bu depoda **kod
  isi olarak COZULEMEZ**: HTTPS'e gecis bir ALAN ADI KARARINA bagli.
  Olculen durum: sunucuda su an **Caddy** calisiyor (`deploy/nginx.conf`
  depoda duran ama SUNUCUDA KULLANILMAYAN eski bir dosyadir - nginx
  devrede degil); paylasilan Caddy yapilandirmasina dokunmak reddedildi,
  `sslip.io` kotasi paylasimli, Cloudflare quick tunnel denendi ve
  calismadigi olculdu. Yani bu madde bir ALAN ADI KARARI BEKLIYOR - kim
  karar verecek, hangi adres kullanilacak belli degil. Online modu
  reklam eden bir vitrin metni yayinlanirken, magaza incelemecisinin
  online modu GERCEKTEN deneyecegini unutma.

## Test

```
node test/magaza.test.js
```

14 testlik tek bir `node:test` dosyasi (`node --test test/` ile depodaki
diger test dosyalariyla birlikte de kosulabilir).
Dogrulanan seyler: JSON'un surumu ve dort dili tam olarak icermesi, dosyanin
GERCEK UTF-8 karakterle yazilmis olmasi (JSON kacis dizisi, BOM, CRLF yok),
sekiz alanin dolu olmasi, karakter sinirlari, anahtar sozcuk bicimi (virgul,
bosluk, bas/son bosluk, hem ifade hem JETON duzeyinde tekrarsizlik - harf
buyuklugunden bagimsiz), yasak iddia taramasi (hem ASCII hem dogru harfli
bicimde, esanlamli aileleriyle birlikte), tr-TR'de ASCII'ye duzlenmis
sozcuk olmamasi (Turkce 'I' sorununa karsi `toLocaleLowerCase('tr')` ile -
hem bu taramada hem yasak iddia taramasinda -, ayrica buyuk harfli DOGRU
Turkce metnin yanlislikla reddedilmedigini dogrulayan bir gerileme
testiyle), ALTI alanin (marka adi - `play.baslik`/`apple.ad` - haric) HER
BIRININ kendi dilinin ozel karakterini icermesi (es-ES'te `apple.altBaslik`
de AYRICA muaf - gerekcesi asagidaki notta, YALNIZCA es-ES icin gecerli,
tr-TR ve de-DE'nin alt basliklari hala bu korumaya tabi), `apple.altBaslik`
ile `apple.anahtarSozcukler` arasinda jeton duzeyinde asiri ortusme
olmamasi (Apple alt basligi zaten indeksledigi icin), dort dilin uzun
aciklamalarinin birbirinden farkli olmasi ve HTML etiketi gecmemesi.

NOT (`apple.altBaslik` ozel karakter istisnasi - YALNIZCA es-ES): es-ES
icin 30 karakterlik bu alanda HEM dogal bir Ispanyolca ifade HEM de bir
aksan birlikte bulunmayabiliyor - "Cuatro en raya reinventado" (26
karakter) tamamen dogal ama aksansiz. Once aksan tasiyan ama zorlanmis,
ceviri gibi okunan bir ifade denendi; bu metni testi gecirmek icin
bukmek oldugu goruldu ve geri alindi. Kural yerine ESNETILDI - ama
yalnizca ES-ES ICIN: `test/magaza.test.js` icindeki
`OZEL_KARAKTER_ISTISNASI_DIL_OZEL` nesnesi `{ 'es-ES': ['apple.altBaslik']
}` seklindedir, yani tr-TR.apple.altBaslik ve de-DE.apple.altBaslik HALA
kendi dilinin ozel karakterini tasimak zorunda (onlarda boyle bir celiski
olculmedi, istisnayi tum dillere yaymak gereginden genis olurdu). Tum
dillerde gecerli tek istisna `play.baslik` ve `apple.ad` (marka adi,
`OZEL_KARAKTER_ISTISNASI_TUM_DILLER`), onlarin gerekcesi ayri: dort dilde
de ayni, cevrilmeyen marka adi "FourHit".
