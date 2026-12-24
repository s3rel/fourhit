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

Dort dilin her biri ilgili konsolun dil sekmesine ayri ayri girilir:
`en-US`, `tr-TR`, `de-DE`, `es-ES` - her iki magazada da bu dort yerellestirme
koduyla sekme acilir.

`play.uzun` ve `apple.aciklama` metinleri duz metindir: satir arasi bosluklar
`\n\n`, madde isaretleri `-` ile yazilmistir. Oldugu gibi kopyala-yapistir
yeterlidir, HTML etiketi, Markdown bicimlendirmesi yoktur.

NOT: su an her dilde `play.uzun` ile `apple.aciklama` BIREBIR aynidir (bilerek
- ayni urun, ayni ozellikler). Bu teknik bir sorun degil, ama ikisinin arama
motorlarindaki rolu farkli: Google Play'in tam aciklamasi ASO (App Store
Optimization) icin indekslenir ve arama sonuclarini etkiler, Apple App Store'un
aciklamasi ise ARANMAZ (Apple yalnizca `apple.anahtarSozcukler` alanini
indeksler). Ileride biri Play metnini anahtar kelime icin optimize edip Apple
metnini degistirmeden birakmak isteyebilir - bu durumda iki alan ayrisir, bu
BEKLENEN bir gelisme olur, hata degildir.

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
   BAGLAMAZ (mustDecide=false) ve `winner: 0` dondurebilir; `client/js/
   main.js` (`onRoundDead`, satir ~395-412) bu durumda GERCEK BERABERLIK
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
   HTTPS/WSS YOKTUR. README.md bolum 14'te de yazdigi gibi HTTPS ancak
   alan adi alinip `deploy/nginx.conf` devreye sokulunca gelecek.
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

## Test

```
node test/magaza.test.js
```

Dogrulanan seyler: JSON'un surumu ve dort dili tam olarak icermesi, dosyanin
GERCEK UTF-8 karakterle yazilmis olmasi (JSON kacis dizisi, BOM, CRLF yok),
sekiz alanin dolu olmasi, karakter sinirlari, anahtar sozcuk bicimi (virgul,
bosluk, tekrar, bas/son bosluk), yasak iddia taramasi (hem ASCII hem dogru
harfli bicimde), tr-TR'de ASCII'ye duzlenmis sozcuk olmamasi, alti alanin
HER BIRININ (marka adi alanlari haric) kendi dilinin ozel karakterini
icermesi, dort dilin uzun aciklamalarinin birbirinden farkli olmasi ve
HTML etiketi gecmemesi.
