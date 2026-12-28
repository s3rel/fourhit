# FourHit - Devir Belgesi

**Tarih:** 28 Aralik 2026
**Son commit:** `efafcb6` (bkz. bolum 5b)
**Testler:** 235 (17 dosya), hepsi geciyor
**Durum:** para/karar gerektirmeyen is havuzu TUKENDI

Bu belge, projeyi devralan kisinin (ya da sonraki oturumun) bilmesi gereken HER SEYI
tasir. Oturum gunlugunun tamami `.superpowers/sdd/progress.md` icinde (gitignore'da,
surumlemeye girmez).

---

## 1. Bir bakista

| Ne | Durum |
|---|---|
| Sunucu | `http://72.60.178.166:8090` - AYAKTA (HTTP 200), duz http, **HTTPS YOK** |
| Web sunucusu | **Caddy** (nginx DEGIL - `deploy/nginx.conf` OLU dosya) |
| Yayindaki kod | 28 Aralik'ta guncellendi, `main` ile ESIT |
| Android hatti | KANITLANMIS - son paket `android-fourhit-4` (28 Aralik) |
| iOS hatti | KANITLANMIS - son yukleme `ios-fourhit-8` (26 Aralik) |
| CI testleri | Her push ve her PR'da kosuyor |
| Magaza metinleri | HAZIR, dort dilde |
| Gizlilik sayfasi | HAZIR, dort dilde |
| Google Play | BASLAMADI (uyelik gerekiyor) |

**Oyunu yayina sokmak icin eksik olan tek sey kod degil, UC KARAR.** Bkz. bolum 6.

---

## 2. Degismez kurallar (bunlari bozma)

1. **Her adimda commit + push.**
2. **KOD ve YORUMLAR saf ASCII Turkce.** Ama **EKRANA CIKAN metin DOGRU TURKCE
   harflerle** yazilir (ş ğ ı İ ö ü ç). Kullanicinin sozu: *"sansin degil sansin
   olacak"*.
   Buyuk harf sorununun cozumu metni ASCII'ye duzlemek DEGIL, `<html lang>` degerini
   dogru vermektir - tarayici uppercase'i dile gore yapar ve `i` -> `İ` olur.
   Bunu `client/js/i18n.js` icindeki `uygula()` kuruyor.
3. **Beraberlik istenmiyor** - AMA garanti yalnizca GOLD TUR icin var. Normal turda
   beraberlik MUMKUN (`engine.js` 0 donebiliyor, `main.js` skor degismeden bir oyun
   daha oynatiyor). Bu yuzden magaza metnine **"beraberlik yok" YAZILMAZ** - bu vaat
   bir kez verilip geri alindi.
4. **Mac ici reklam yok.** Reklam yalnizca iki yerde: tek kisilikte ust uste 2
   yenilgiden sonra, ve online mac sonunda rovans isteyen tarafta.
5. **Paylasilan VPS'e dokunan islerde once `asmipos-b8` oturumuna sorulur.** O oturum
   teknik olcum yapar ama ONAY VEREMEZ; son soz kullanicida.

---

## 3. Calistirma, test, yayin

```bash
# Testler (depo kokunden)
cd server && npm test          # hizli katman, 14 dosya, ~35 sn
cd server && npm run test:tam  # + turnuva.test.js, ~17 dk

# Yayinlama (sunucuya)
FOURHIT_SSH_KEY=~/.ssh/asmipos_vps ./deploy/deploy.sh root@72.60.178.166

# Magaza surumu cikarmak (etiket atmak yeterli, CI geri kalanini yapar)
git tag -a android-fourhit-N -m "..." && git push origin android-fourhit-N
git tag -a ios-fourhit-N     -m "..." && git push origin ios-fourhit-N
```

**Yayinlama ATOMIK**: once `$DIR.yeni` icine acilir, sonra yer degistirir - boylece
depodan silinen dosya sunucuda kalmaz. Her yayinlamadan once oyuncu hesaplarinin
yedegi alinir. Hesap dosyasi kod dizininin DISINDA (`/var/lib/fourhit/accounts.json`),
yayinlama onu ezmez.

**CI hatlari:**
- `.github/workflows/test.yml` - her `push` ve `pull_request`'ta `npm test`.
  Yalnizca HIZLI katmani kosar; `test:tam` bilerek disarida (turnuva testi ~17 dk ve
  kararsizlik gecmisi var). Sure 5 dk'dan 17 dk'ya cikti: tablodaki kadro maclari
  artik benzetilmiyor, insan temposunda GERCEKTEN oynaniyor (bkz.
  CONFIG.WATCH_DELAY_MS).
- `.github/workflows/android.yml` - YALNIZCA `android-fourhit-*` etiketinde.
- `.github/workflows/ios.yml` - YALNIZCA `ios-fourhit-*` etiketinde.
- `codemagic.yaml` - YEDEK hat, su an test kosmuyor, gercek yayin GH Actions'tan gidiyor.

**Test bekcisi:** `test/paket-kapsami.test.js`, `test/` dizinindeki her `*.test.js`
dosyasinin `server/package.json` script'lerinden birinde gectigini dogrular. Yeni test
dosyasi ekleyip baglamazsan bu test DUSER. (Bu bekci, iki gerileme korumasinin aylarca
hic kosmadigi ortaya ciktigi icin eklendi.)

---

## 4. Mimari notlar (surpriz olmasin)

- **Derleme adimi YOK.** `client/` klasoru oldugu gibi calisir. Bundler yok,
  `index.html` duz `<script>` etiketleriyle yukluyor.
- **Ortak moduller** hem tarayicida hem Node'da calisir: `config.js`, `boards.js`,
  `engine.js`, `cups.js`, `icons.js`, `career.js`, `reactions.js`.
- **Online'da tek otorite SUNUCU.** Istemci ayri karar vermez.
- **Oda durumu sunucunun BELLEGINDE.** Bu yuzden PM2 `instances: 1` / `fork` modunda
  calismali. Coklu surece dagitmak gerekirse odalarin Redis'e tasinmasi gerekir.
- **i18n**: `client/js/i18n.js` ~410 anahtar x dort dil (en ANA DIL, + tr/de/es).
  `T()` eksik anahtari Ingilizceyle doldurur (`satir[dil] || satir[VARSAYILAN]`).
  `uygula()` `data-i18n`, `data-i18n-ph`, `data-i18n-title` isler ve
  `document.documentElement.lang` kurar.
  Acilis dili sirasi: **oyuncunun secimi > ULKE > cihaz dili > Ingilizce**.
  (Cihaz dilini one almak YANLISTI: Turkiye'de "en-US" telefon siradan.)
- **Sunucu kesfi** (`sunucu.json` + `client/js/net.js`): gomulu adres calismazsa
  uygulama depodaki `sunucu.json`'u okuyup yeni adrese gecer. Uc pazarlik disi kural:
  kesif ACILISTA calismaz (once gomulu adres, 3 basarisiz denemeden sonra ve oturumda
  BIR KEZ), **TLS DUSURULEMEZ** (ws -> wss yukseltilebilir, tersi asla), ve onbellek
  zehirlenemez.

---

## 5. 24-25 Aralik 2026 oturumunda yapilanlar

Sekiz adim, 25 commit (`4ded467..d0faad8`), testler 153 -> 199.

1. **Magaza vitrin metinleri** - `magaza/aciklamalar.json` (4 dil x 8 alan),
   `magaza/README.md` (hangi alan hangi konsol kutusuna gider, yasak iddialar),
   `test/magaza.test.js`.
2. **Gizlilik sayfasinin Turkcesi** - 143 satirin tamami ASCII'ye duzlenmisti, dogru
   harflerle yeniden yazildi. Anlam korunumu BAYT DUZEYINDE kanitlandi.
3. **CI'a test baglandi** - deponun ILK otomatik test kosusu.
4. **Kok README'nin HTTPS anlatisi** - dort yanlis iddia kalkti (nginx, certbot,
   sslip.io onerisi, depoda hicbir yerde gecmeyen YANLIS bir IP).
5. **Gizlilik sayfasi i18n'e baglandi** (en+tr), HTML yedegi INGILIZCE.
6. **Gizlilik sayfasi Almanca + Ispanyolca** - 42 anahtar, muafiyet kapandi.
7. **Almanca hitap bicimi** - 56 samimi kullanima karsi 4 resmi anahtar vardi, duzeldi.
8. **Magaza metninde sayi bicimi** - dort dille tutarli.

---

## 5b. 25-28 Aralik 2026 oturumlarinda yapilanlar

On dort commit (`d0faad8..efafcb6`), testler 199 -> 235. Hepsi oyun hissi ve
hatalar; yayin blokajlarina (bolum 6) DOKUNULMADI, onlar hala duruyor.

**Oynanis**
- **ULTRA zorluk** ZOR'un ustune eklendi (tek kisilik). Ilk hali depth'i de
  artiriyordu; geri alindi - tek kaldirac `timeMs` (2700). Sebep: derinlik artisi
  bu motorda tek basina guc getirmiyor (bkz. `config.js` icindeki not).
- **Tas artik sec-sonra-birak ile dusuyor**: sutun secici eklendi, yanlis sutuna
  dokunup geri alma mumkun.
- CPU'nun adi **FourHit AI** oldu; hizli eslesme beklemesi 12-18 sn'ye cikti
  (sabit 18 sn rakibin bot oldugunu ele veriyordu).
- Online eslesmede **sessiz yutma** duzeltildi: oda uzerindeyken gelen
  `quickmatch` artik cevapsiz kalmiyor.

**Turnuva canli izleme** (`fcced1c`) - iki ayri hata, kullanici sikayetiyle bulundu:
- `tourBracket` mesaji `Screens.bracket()`'i **opts vermeden** cagiriyordu;
  `opts.onWatch` olmayinca "CANLI IZLE" dugmesi hic basilmiyor. Tablo her
  guncellendiginde dugme kayboluyordu. Artik `renderTourney()` cagriliyor.
- `WATCH_DELAY_MS` 320-760 ms idi ("izleyen biri bekliyor, hizli oynasinlar").
  Izleyici maci beklemiyor, SEYREDIYOR. Artik uc kipli insan ritmi
  (snap / normal / uzun dusunme, ortalama ~2 sn) + bot basina kisisel tempo
  carpani. Ayrica kadro maclari artik benzetilmiyor, hepsi sahada oynaniyor.
  **Bedeli:** tablonun tamami ~5 dk'dan ~17 dk'ya cikti (olculdu).

**Gorunum**
- Ust bandaki buyuk "FourHit AI dusunuyor" afisi kaldirildi.
- Menudeki ozet metinden tabla olculeri listesi cikti.
- Uygulama ikonu artik prosedurel uretilmiyor, gercek kaynaktan uretiliyor
  (`tools/ikon-magaza.mjs` ve kardesleri henuz COMMIT EDILMEDI - `git status`
  temiz degil, bkz. asagisi).
- `client/sw.js` onbellek surumu **v15**. 3 Aralik'tan beri artmamisti; dort
  yayin boyunca donen oyuncu bir acilis eski dosyalarla calisiyordu.

**iOS**
- Ses oturumu `playback` yapildi: cihazin sessiz dugmesi acikken ses susmuyor.

**Depoda commit edilmemis duran dosyalar** (`git status`): `tasarim/`,
`tools/logo-*.mjs`, `tools/ikon-magaza.mjs`, `tools/6g-govde.mjs`,
`fourhit-7x9-*.png`. Bunlar logo/ikon arastirmasinin cikti ve betikleri.
Saklanacaklarsa commit edilmeli, degilse silinmeli - su an ikisi de degil.

---

## 6. KULLANICI KARARINI BEKLEYENLER

Bunlar olmadan anlamli ilerleme YOK. Siraya dikkat - birincisi digerlerini aciyor.

### 1. ALAN ADI (en kritik)

Tek basina **bes engeli** birden acar:
- HTTPS / `wss://`
- Android mixed-content yamasinin kalkmasi
- iOS ATS istisnasinin kalkmasi
- PWA kurulumu (servis iscisi yalnizca https'te calisir)
- **Google Play'in SART kostugu gizlilik URL'sinin gecerli olmasi**

Denenmis ve ELENMIS dort yol (tekrar denemeyin):

| Yol | Neden elendi |
|---|---|
| Ortak Caddy'ye eklemek | Kullanici REDDETTI - paylasilan yapilandirma baska bir uretimi tasiyor, butun kiracilari riske atar |
| sslip.io | Let's Encrypt kotasi TUM sslip.io kullanicilariyla PAYLASILIR; baskasi yuzunden sertifika alinamayabilir |
| Yedek VPS | DOKUNULMUYOR - felaket kurtarma rolu var, 4 GB RAM'de OOM gecmisi var |
| Cloudflare quick tunnel | OLCULDU, CALISMIYOR - iki denemede de 1 baglanti (normali 4), adres HIC DNS'e dusmedi, 20+ istekte HTTP 000 |

**Kalan yol:** alan adi alinir, sonra ya **named Cloudflare tunnel** (ucretsiz, kalici,
ortak Caddy'ye hic dokunmaz) ya da **kendi Caddy yapilandirmasi**.

**IYI HABER:** istemci tarafi HAZIR. `client/js/net.js` ayni kokenden adresi turetirken
`location.protocol === 'https:' ? 'wss:' : 'ws:'` seciyor - HTTPS acildiginda istemci
tarafinda **kod degisikligi GEREKMIYOR**. `mobil/ats-uygula.mjs` ve
`mobil/android-ats-uygula.mjs` de adres `wss://` olunca istisnayi KENDILIGINDEN devre
disi birakiyor; kimsenin bir sey silmesi gerekmiyor.

### 2. Google Play Console uyeligi (para)

### 3. AdMob (zorunlu olarak 2'den sonra)

`client/js/ads.js` su an YER TUTUCU oynatiyor. Gercek saglayiciya gecmek icin
`window.FourHitAds = { play(onDone, onFail) }` tanimlamak yeterli.
**Gercek reklam agi baglanmadan magazaya "reklam iceriyor" beyani VERILMEMELI.**

### 4. Tasarim kararlari (acik birakildi)

- Kupa adlari (30), renk adlari (6), `CREDIT` metni cevrilsin mi? Ozel ad sayilirlarsa
  cevrilmez.
- Turkce `Adınız` (nazik) ile Almanca `Dein Name` (samimi) arasinda ton farki var.
  **Turkce ton kullanicinin kendi dili - tek tarafli degistirilmedi.**

---

## 7. Magaza paketi: ne hazir, ne eksik

**HAZIR:**
- Dort dilde aciklama metinleri (`magaza/aciklamalar.json`): Play baslik/kisa/uzun,
  Apple ad/altBaslik/promosyon/aciklama/anahtarSozcukler. Karakter sinirlari testle
  korunuyor.
- Dort dilde gizlilik politikasi (`client/gizlilik.html` + sozluk).
- `magaza/README.md`: hangi alan hangi konsol kutusuna gider, App Store Connect'te
  Turkce sekmesinin `tr` kodlu oldugu (Play `tr-TR` kullanir), yasak iddialar ve
  gerekceleri.

**EKSIK:**
- Ekran goruntuleri (Play 2-8 adet, Apple 6.7"). Depoda Playwright var, otomatiklenebilir
  ama "iyi vitrin goruntusu" secimi tasarim karari.
- One cikan gorsel 1024x500.
- Icerik derecelendirme + veri guvenligi formu taslaklari. **HTTPS'e bagimli** -
  "aktarimda sifreleme" sorusuna bugun verilecek cevap alan adi gelince degisir.
- **WSS/HTTPS**: dort dilde de online mod one cikan ozellik olarak satiliyor ama
  `sunucu.json` duz `ws://`. Metinler konsola girilmeden once bu cozulmeli.

**Metinlerin BILEREK SOYLEMEDIKLERI** (hepsi testle korunuyor):
reklam (ne olumlu ne olumsuz), beraberlik yoklugu, guvenlik/sifreleme iddiasi,
uygulama ici satin alma.

---

## 8. Bilinen acik riskler

1. **Paketlenmis surumde kurtarma kanali ciplak-IP `ws://` adresine GECEMEZ.**
   `mobil/ats-uygula.mjs` ve `mobil/android-ats-uygula.mjs` istisnayi DERLEME ANINDAKI
   tek ana makineden turetiyor. `sunucu.json` yeni bir ciplak IP gosterirse `net.js`
   adresi KABUL eder ama isletim sistemi soketi KESER. Hata SESSIZ.
   Kanal yalnizca yeni adres `wss://` ise calisir.
2. **Kesif fetch'inin CORS'u WebView icinde HIC kanitlanmadi** (testler fetch'i taklit
   ediyor).
3. **`test/turnuva.test.js` kararsiz.** Bir tam kosuda dustu, tek basina ve ikinci
   kosuda gecti, yeniden uretilemedi. CI'da KOSMUYOR (bilerek). 27 Aralik'ta tam
   kosu gecti (990 sn); artik ~17 dk suruyor cunku kadro maclari gercekten
   oynaniyor.
4. **Dort dilli metinlerin anadil dogrulamasi YOK.** Almanca ve Ispanyolca ceviriler
   titiz incelemeden gecti ama anadili konusan biri bakmadi. Gizlilik sayfasi HUKUKI
   bir metin ve Play'de yayinlanacak - yayindan once goz gezdirilmesi iyi olur.


### Apple'dan gelen ITMS-90725 maili PANIK SEBEBI DEGIL

Her TestFlight yuklemesinden sonra App Store Connect su konulu bir mail gonderiyor:
*"The uploaded build for FourHit has one or more issues."*

Icerigi **ITMS-90725: SDK version issue** - "bu uygulama iOS 26.5 SDK ile derlendi,
**Nisan 2027**'den itibaren iOS 27 SDK gerekecek".

Bu bir HATA DEGIL, SON TARIH BILDIRIMI. Mailin kendisi de bunu soyluyor:
*"Although delivery was successful..."* - yani yukleme BASARILI oldu, surum
TestFlight'ta kullanilabilir durumda.

**Yapilacak bir sey YOK.** `.github/workflows/ios.yml` Xcode surumunu SABITLEMIYOR
(`runs-on: macos-latest`, varsayilan Xcode kullaniliyor). GitHub bu imaji Nisan
2027'den cok once Xcode 27'ye guncelleyecek ve uyari kendiliginden kalkacak.

---

## 9. Dusuk degerli, yapilmadi (bilerek)

- `codemagic.yaml` test kosmuyor (yedek hat, `ios.yml` kendi yorumunda "kullanilmiyor"
  diyor).
- `test/magaza.test.js:248,253,288-289` duz `.toLowerCase()` kullaniyor. Hata kipi
  "tekrari AZ TESPIT etmek", "yasak iddiayi gecirmek" DEGIL.
- `trKucult()` / `kod()` yardimcilari birden fazla test dosyasinda tekrarlaniyor.
  Ucuncu dosya ayni kaliba ihtiyac duyarsa `test/yardimci.js` dogru hamle.
- `client/index.html`'in `data-i18n` YEDEK metinleri hala ASCII'ye duzlenmis Turkce.
  JS calisirken gorunmuyorlar (sozluk uzerine yaziyor); JS'siz oyun zaten calismiyor.

---

## 10. Sonraki oturum icin tavsiye

Alan adi gelene kadar **kendi basina baslatilabilecek anlamli is yok**. Havuz
olculerek tuketildi; 25-28 Aralik'ta yapilan isler (bolum 5b) KULLANICININ
oynarken fark ettigi seylerden geldi, havuzdan degil. Yani bundan sonraki kod isi
de buyuk olasilikla oyun oynanirken cikacak - kendiliginden aranacak bir sey yok.

Alan adi alindigi gun sirayla sunlar acilir:

1. `sunucu.json`'u `wss://alanadi/ws` yap ve main'e it. **Magaza surumu GEREKMEZ** -
   kurulu uygulamalar baglanti kurulamayinca burayi okuyup yeni adrese gecer.
2. ATS/cleartext istisnalari KENDILIGINDEN devre disi kalir (betikler `wss://` gorunce
   hicbir sey yapmiyor). Yeni APK/IPA uretildiginde istisna Info.plist'e hic girmez.
3. Gizlilik URL'si gecerli olur -> Play'in gizlilik politikasi sarti karsilanir.
4. PWA kurulabilir hale gelir, servis iscisi calisir.
5. Magaza formlarindaki "aktarimda sifreleme" sorusu DOGRU cevaplanabilir.
6. Magaza vitrin paketinin kalan parcalari (ekran goruntuleri, one cikan gorsel)
   uretilebilir.
