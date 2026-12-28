# Google Play - ne otomatik, ne elle

Play Console uyeligi VAR. Bu dosya, uyelikten sonra kalan isleri sirayla
anlatir ve her maddede **kimin yapacagini** soyler: betik mi, insan mi.

---

## 0. Durum ozeti

| Parca | Durum |
|---|---|
| Imzali AAB hatti | **HAZIR** - gizli degerler girilince calisir |
| Surum numarasi | **OTOMATIK** - her derlemede `github.run_number` |
| Uygulama kimligi | `com.asmipos.fourhit` (sabit) |
| Magaza metinleri | **HAZIR**, dort dilde (`magaza/aciklamalar.json`) |
| Gizlilik politikasi | Metin hazir ama **URL yok** - HTTPS bekliyor |
| Ekran goruntuleri | **EKSIK** (bkz. `magaza/ekran-taslak/`) |
| Veri guvenligi formu | **HTTPS'e bagimli** (asagida) |
| Reklam beyani | AdMob baglanana kadar **VERILMEZ** (bkz. `mobil/ADMOB.md`) |

---

## 1. IMZALAMA ANAHTARI - once bu, geri donusu yok

Play'e ilk yuklenen anahtar o uygulamanin **upload anahtaridir**.
Sonradan degistirmek Google destek talebi gerektirir. Bu yuzden anahtar
bir derleme betigi tarafindan **uretilmez**; insan bilincli olarak uretir.

**Once kontrol et:** asmipos tarafinda zaten bir upload keystore var mi?
Varsa YENISINI URETME, onu kullan.

Yoksa uret (yerel makinede, bir kez):

```bash
keytool -genkeypair -v \
  -keystore upload.jks -alias fourhit-upload \
  -keyalg RSA -keysize 4096 -validity 10000
```

> **Bu dosyayi kaybetme.** Kaybedilirse uygulamaya bir daha guncelleme
> yuklenemez. Depoya KOYMA - depo herkese acik.

GitHub'a gir (Settings -> Secrets and variables -> Actions -> Secrets):

| Secret | Deger |
|---|---|
| `ANDROID_KEYSTORE_BASE64` | `base64 -w0 upload.jks` ciktisi |
| `ANDROID_KEYSTORE_SIFRE` | keystore sifresi |
| `ANDROID_ANAHTAR_ADI` | `fourhit-upload` |
| `ANDROID_ANAHTAR_SIFRE` | anahtar sifresi |

Bunlar girildikten sonra `android-fourhit-*` etiketi atmak **imzali AAB**
uretir (`fourhit-release-aab` adiyla is akisi ciktilarina eklenir).
Girilmezse is akisi bugunku gibi debug APK uretip yesil biter.

Sifreler `build.gradle` dosyasina YAZILMAZ; betik `System.getenv()`
cagrilari yazar, degerler yalnizca derleme suresince ortamda bulunur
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

## 4. Yukleme

Su an yukleme **elle** yapilir: is akisi ciktisindan `.aab` indirilir ve
konsola surulur.

Otomatik yukleme (Play Developer API) icin bir **servis hesabi JSON
anahtari** gerekir. Kurulmadi, cunku:
- Ilk surum zaten elle incelemeden gecmeli,
- Servis hesabi anahtari depoya baglanan yeni bir yetki yuzeyi acar ve
  bunun bilincli bir karar olmasi gerekir.

Istenirse eklenebilir; gereken tek sey anahtarin bir gizli degere
konmasi ve is akisina bir yukleme adimi eklenmesidir.
