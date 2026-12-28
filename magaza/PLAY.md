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
| Play'de uygulama | **YOK** - olculdu, API 404 doner (asagida) |
| Magaza metinleri | **HAZIR**, dort dilde (`magaza/aciklamalar.json`) |
| Gizlilik politikasi | Metin hazir ama **URL yok** - HTTPS bekliyor |
| Ekran goruntuleri | **EKSIK** (bkz. `magaza/ekran-taslak/`) |
| Veri guvenligi formu | **HTTPS'e bagimli** (asagida) |
| Reklam beyani | AdMob baglanana kadar **VERILMEZ** (bkz. `mobil/ADMOB.md`) |
| Yukleme | **ELLE** (bugun) - otomasyon VAR ama FourHit'e erisim yok |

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

> **ILK ADIM KULLANICIDA.** Olculdu (28 Aralik 2026): Play API
> `com.asmipos.fourhit` icin **404 "Package not found"** donuyor. 403 degil
> 404 - yani yetki eksikligi bile degil, uygulama Play Console'da HIC
> ACILMAMIS. Play Developer API ile uygulama **OLUSTURULAMAZ**; yalnizca
> var olan bir uygulamaya surum yuklenir. Yani asagidaki 1. madde
> yapilmadan geri kalan hicbir sey - otomatik yukleme dahil - baslayamaz.

1. **Uygulama olustur** - paket adi `com.asmipos.fourhit`, kategori Oyun.
   **Bu adim her seyin onunde.**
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

## 4. Yukleme

Bugun **elle**: is akisi ciktisindan `.aab` indir, Play Console'a surukle.

Ama "otomasyon yok" DEGIL - bu ilk olcum yanlisti ve duzeltildi. Asmipos
deposunda calisan bir Play Developer API hatti VAR:

    scripts/play-durum-olc.mjs      durum olcer
    scripts/play-surum-yayinla.mjs  surum yayinlar
    scripts/play-kapali-test-kur.mjs
    scripts/play-formu-yaz.mjs

Kimlik: `AsmiPOS-Anahtarlar/firebase/service-account.json`, `androidpublisher`
kapsamiyla JWT imzalayip `androidpublisher.googleapis.com`a gidiyor.
Servis hesabi: `firebase-adminsdk-fbsvc@asmipos.iam.gserviceaccount.com`.

### FourHit icin neden henuz kurulmadi

Dort sebep, hepsi bugun gecerli:

0. **Uygulama Play'de yok** (yukarida, olculdu). API uygulama olusturamaz,
   yani otomasyonun tutunacagi bir sey henuz yok.
1. **Servis hesabinin erisimi UYGULAMA BASINA veriliyor.** Olculdu: ayni
   hesap `com.asmisoft.asmipos.loyal` icin calisiyor ama
   `com.asmisoft.asmipos.patron` icin 403 PERMISSION_DENIED donuyor.
   FourHit icin de Play Console > Kullanicilar ve izinler bolumunden ayrica
   erisim verilmeli; verilmeden API 403 doner.
2. **Yayinlanacak bir surum yok.** HTTPS engeli duruyor (bolum 2), yani
   bugun Play'e gidecek bir paket zaten yok.
3. **Servis hesabi anahtarini bu deponun gizli degerlerine koymak bilincli
   bir karar olmali.** Depo HERKESE ACIK ve o anahtar yalnizca FourHit'e
   degil, erisim verilmis BUTUN uygulamalara yetkili. Tek tarafli
   yapilmadi.

Sira: once konsoldan uygulama acilir, sonra servis hesabina o uygulama
icin erisim verilir, sonra anahtar gizli degere konur ve is akisina bir
yukleme adimi eklenir. Son iki adim kucuk is.

---

## 5. ACIK SORU: hangi Google hesabi?

Play Console'un hangi hesaba bagli oldugu **dogrulanmadi**. Makinedeki tek
kesin kimlik Apple tarafindaki Account Holder: `asmisoftware@gmail.com`
(kaynak: anahtar klasorundeki OKUBENI-ONEMLI.txt). Play'in de ayni hesap
olmasi muhtemel ama bu bir TAHMIN, olcum degil.

Bilinen tek ipucu: Play API'ye giden servis hesabi
`firebase-adminsdk-fbsvc@asmipos.iam.gserviceaccount.com`, yani baglantili
GCP projesi `asmipos`. Bu, konsolu HANGI Google hesabinin yonettigini
soylemez - yalnizca bir servis hesabinin yetkilendirilmis oldugunu soyler.

Onemli, cunku **AdMob hesabi da buna baglanacak**. Olculdu: Asmipos
tarafinda kurulmus bir AdMob hesabi ya da entegrasyonu YOK - FourHit icin
sifirdan kurulacak (bkz. `mobil/ADMOB.md`).
