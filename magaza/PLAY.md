# Google Play - ne otomatik, ne elle

Play Console uyeligi VAR. Bu dosya, uyelikten sonra kalan isleri sirayla
anlatir ve her maddede **kimin yapacagini** soyler: betik mi, insan mi.

---

## 0. Durum ozeti

| Parca | Durum |
|---|---|
| Imzali AAB hatti | **CALISIYOR** - anahtar uretildi, gizli degerler girildi |
| Surum numarasi | **OTOMATIK** - her derlemede `github.run_number` |
| Uygulama kimligi | `com.asmipos.fourhit` (sabit) |
| Magaza metinleri | **HAZIR**, dort dilde (`magaza/aciklamalar.json`) |
| Gizlilik politikasi | Metin hazir ama **URL yok** - HTTPS bekliyor |
| Ekran goruntuleri | **EKSIK** (bkz. `magaza/ekran-taslak/`) |
| Veri guvenligi formu | **HTTPS'e bagimli** (asagida) |
| Reklam beyani | AdMob baglanana kadar **VERILMEZ** (bkz. `mobil/ADMOB.md`) |
| Yukleme | **ELLE** - Play API otomasyonu yok, olculdu |

---

## 1. IMZALAMA ANAHTARI - YAPILDI

**Durum: anahtar uretildi, gizli degerler girildi, hat calisiyor.**

Anahtar klasoru (depoda DEGIL - depo herkese acik):

    C:/Users/s3rel/AsmiPOS-Anahtarlar/fourhit-upload.jks
                                      fourhit-upload.jks.base64.txt
                                      OKUBENI-FOURHIT.txt   <- parola burada

RSA 4096, SHA384withRSA, 10000 gun, alias `fourhit-upload`.
**Bu klasoru yedekle.**

### Neden Asmipos'un anahtari kullanilmadi

Play'de yukleme anahtari **uygulama basinadir**, hesap basina degil.
Makinede kurulu desen de bu: her uygulama kendi dosyasini aliyor
(`asmipos-upload.jks`, `asmipos-caller-id-upload.jks`, simdi
`fourhit-upload.jks`). Ortak anahtar kullanmak hicbir sey kazandirmaz,
yalnizca iki urunun kimligini birbirine baglar.

### "Geri donusu yok" ne kadar dogru

Kismen. Play'e **ilk yuklemeden sonra** o uygulamanin butun surumleri ayni
anahtari ister. Ama Play App Signing acikken (varsayilan) Google gercek
imza anahtarini kendi tutar; bu dosya yalnizca YUKLEME anahtaridir ve
kaybolursa Play Console'dan sifirlama talep edilebilir. Yani dikkat
gerektirir, felaket degildir.

FourHit **henuz Play'e yuklenmedi**, yani anahtar su an hala degistirilebilir.

### Gizli degerler (girildi, 28 Aralik 2026)

| Secret | Icerik |
|---|---|
| `ANDROID_KEYSTORE_BASE64` | keystore'un base64 hali |
| `ANDROID_KEYSTORE_SIFRE` | store parolasi |
| `ANDROID_ANAHTAR_ADI` | `fourhit-upload` |
| `ANDROID_ANAHTAR_SIFRE` | key parolasi (store ile ayni) |

Imzali AAB uretmek icin etiket atmak yeterli:

    git tag android-fourhit-7 && git push origin android-fourhit-7

Cikti: is akisinin `fourhit-release-aab` artifact'i.

Sifreler `build.gradle` dosyasina YAZILMAZ; betik `System.getenv()`
cagrilari yazar ve degerler yalnizca derleme suresince ortamda bulunur
(`test/mobil-imza.test.js` bunu olcer).

---

## 2. HTTPS - hala en kritik engel

Play, **calisan bir gizlilik politikasi URL'si** ister. Bugun oyun duz
`http://72.60.178.166:8090` adresinde; IP uzerinden http bir URL kabul
edilebilir gorunse de:

- Veri guvenligi formundaki "Veriler aktarimda sifrelenir mi?" sorusuna
  bugun **HAYIR** demek gerekir. Bu, magaza sayfasinda kullaniciya
  gosterilen bir uyaridir.
- Magaza metinleri dort dilde online modu one cikan ozellik olarak
  satiyor; sifresiz tasima ile satilmasi dogru degil.

Alan adi geldigi gun yapilacaklar DEVIR.md bolum 10'da.

---

## 3. Konsolda ELLE doldurulacaklar

Bunlarin hicbiri kodla yapilamaz.

1. **Uygulama olustur** - paket adi `com.asmipos.fourhit`, kategori Oyun.
2. **Magaza kaydi** - metinler `magaza/aciklamalar.json` icinde hazir.
   Hangi alanin hangi kutuya gittigi `magaza/README.md` dosyasinda yazili.
   Play dil kodu `tr-TR` (Apple `tr` kullanir, karistirma).
3. **Grafikler** - ekran goruntusu (2-8 adet) ve 1024x500 one cikan
   gorsel. Taslaklar ve eksikler: `magaza/ekran-taslak/README.md`.
4. **Icerik derecelendirme anketi** - oyunda siddet, kumar, kullanici
   iletisimi yok; sohbet YOK (yalnizca kapali tepki kiti).
5. **Veri guvenligi formu** - toplanan veri: kullanici adi, oyun
   ilerlemesi ve rastgele bir hesap anahtari. Reklam kimligi **su an
   toplanmiyor** (AdMob baglanirsa degisir).
6. **Reklam beyani** - AdMob baglanana kadar "reklam icermiyor".
   Bagladiktan sonra DEGISTIRILMELI (`mobil/ADMOB.md` bolum 4.2).
7. **Gizlilik politikasi URL'si** - HTTPS gelince.

---

## 4. Yukleme - ELLE

Olculdu (28 Aralik 2026): bu makinede Play Developer API otomasyonu
**YOK**. `gcloud` kurulu degil, `fastlane` kurulu degil, hicbir is akisinda
`androidpublisher` / `supply` gecmiyor, ve anahtar klasorundeki tek servis
hesabi JSON'u Play'e degil Firebase'e ait. Asmipos'un onceki yuklemeleri de
konsol arayuzunden elle yapilmis.

Yani: is akisi ciktisindan `.aab` indir, Play Console'a surukle.

Otomatik yukleme istenirse eklenebilir; gereken tek sey bir servis hesabi
JSON anahtarinin gizli degere konmasi ve is akisina bir yukleme adimi
eklenmesidir. Kurulmadi cunku ilk surum zaten elle incelemeden gecmeli ve
servis hesabi anahtari depoya baglanan yeni bir yetki yuzeyi acar.

---

## 5. ACIK SORU: hangi Google hesabi?

Play Console'un hangi hesaba bagli oldugu **dogrulanmadi**. Makinedeki tek
kesin kimlik Apple tarafindaki Account Holder: `asmisoftware@gmail.com`
(kaynak: anahtar klasorundeki OKUBENI-ONEMLI.txt). Play'in de ayni hesap
olmasi muhtemel ama bu bir TAHMIN, olcum degil.

Onemli, cunku **AdMob hesabi da buna baglanacak**. Olculdu: Asmipos
tarafinda kurulmus bir AdMob hesabi ya da entegrasyonu YOK - FourHit icin
sifirdan kurulacak (bkz. `mobil/ADMOB.md`).
