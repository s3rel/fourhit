# FourHit — iOS / Android sarmalayici

Oyun saf JS + canvas; derleme adimi yok. Bu klasor oyunu **uygulama** haline
getirir: `client/` klasoru olduğu gibi uygulamanin ICINE gomulur.

## Neden kabuk degil

Uzaktaki siteyi acan bir WebView kabugu iki sebeple reddedildi:

1. **App Store Rehber 4.2.** Yalnizca bir siteyi acan uygulamalar, ozellikle
   oyun kategorisinde "minimum functionality" gerekcesiyle reddediliyor.
2. **Ag yoksa bos ekran.** Kabukta oyun internetsiz hic acilmaz.

Burada varliklar ipa'nin icinde: uygulama `capacitor://localhost` adresinden
acilir. Ucak modunda bile **tek kisilik oyun, kariyer, koleksiyon ve 30 kupa**
calisir. Yalnizca online mac ve gunun turnuvasi ag ister.

Ustune uygulamayi siteden ayiran yerli yuzey eklendi (`client/js/native.js`):

| Ozellik | Nerede |
|---|---|
| Haptik geri bildirim | tas yere otururken, mac sonunda, kupa kazaninca |
| Paylasim | kupa kutlama ekranindaki PAYLAS dugmesi |
| Gunluk hatirlatma | AYARLAR > gunluk turnuva hatirlatmasi (yerel bildirim) |
| Ekran uyanik kalir | oyun sirasinda (10 saniyelik hamle suresi var) |
| Durum cubugu / guvenli alan | acilista ayarlanir |

Hepsi **tarayicida sessizce bos doner**, yani ayni kod iki yerde de calisir.

## Dosyalar

```
mobil/
  package.json          Capacitor ve eklentiler
  capacitor.config.json uygulama kimligi, ios/android ayarlari
  hazirla.mjs           client/ -> www/  (sunucu adresini yazar, sw'yi cikarir)
  ikon-uret.mjs         tools/ikon.js ile ikon + acilis gorseli uretir
  ats-uygula.mjs        GECICI ATS istisnasi (bkz. asagi)
  ios-uyumluluk-uygula.mjs  KALICI magaza ayarlari (bkz. asagi)
  www/   ios/           URETILMIS - surumlemeye girmez
```

## Yerel kullanim (macOS gerekir)

```bash
cd mobil
npm install
npm run ios:ekle      # hazirla + npx cap add ios
npm run ios:ac        # Xcode'da acar
```

Windows'ta yalnizca `node hazirla.mjs` ve `node ikon-uret.mjs` calisir;
derleme ve imzalama macOS ister, o yuzden CI kullaniliyor.

## TestFlight yolu

Derleme `codemagic.yaml` ile yapilir ve **git etiketiyle** tetiklenir:

```bash
git tag ios-fourhit-1
git push origin ios-fourhit-1
```

Dal itmesi derleme baslatmaz — her commit Apple'a yuklenmesin diye.

### Durum

| # | Is | Durum |
|---|---|---|
| 1 | Bundle ID `com.asmipos.fourhit` | **ACILDI** (ASC id `PN3GCPMABS`) — `tools/asc.mjs bundle-ac` ile |
| 2 | GitHub Actions is akisi | **HAZIR** — `.github/workflows/ios.yml` |
| 3 | Gizli degerler (API anahtari, sertifika) | **YAZILDI** — `gh secret set` ile, 5 adet |
| 4 | Dagitim sertifikasi | **VAR** — Apple Distribution: SEREL TATLI, 20 Agustos 2027 |
| 5 | ASC uygulama kaydi | **ACILDI** - id `6842150142`, FourHit, SKU `FOURHIT2026`, birincil dil `tr` |
| 6 | Ihracat uyumlulugu beyani | **HAZIR** - `mobil/ios-uyumluluk-uygula.mjs` her kosuda yazar |
| 7 | **Test bilgileri + test grubu** | **BEKLIYOR - panelden elle doldurulmali** |

**5 nasil olculdu:** CI yukleme gunlugu uygulamayi buldu -
`Found 1 App matching specified filters: bundleId=com.asmipos.fourhit`.
Kayit API ile acilamiyordu (`POST /v1/apps -> 403`, "The resource 'apps'
does not allow 'CREATE'"), bu yuzden panelden elle acildi; artik duruyor.

**7 neden elle:** IC test icin Apple incelemesi gerekmez, yukleme yeter.
DIS test icin App Store Connect su alanlari sart kosar ve bunlar kisisel
bilgiler oldugu icin KOD DOLDURAMAZ - kullanici panelde girer:

```
TestFlight > Test Information > Feedback Email
TestFlight > Test Information > Beta App Review Information
              First Name, Last Name, Phone Number, Email
```

Bu alanlar bos oldugu icin is akisindaki `--testflight` bayragi
kaldirildi: yukleme basariliyken is akisi "Complete test information is
required" deyip `exit 1` veriyordu (YANLIS ALARM). Simdi komut IPA'yi
yukler ve durur; derleme ic test icin TestFlight'ta gorunur.

### Derleme nasil baslar

```bash
git tag ios-fourhit-1
git push origin ios-fourhit-1
```

Durumu izlemek icin: `gh run list --workflow=ios.yml`

> Codemagic alternatifi `codemagic.yaml` icinde duruyor, ama MALIYET
> GEREKCESI KALMADI: depo artik HERKESE ACIK ve GitHub'in barindirdigi
> runner'lar acik depolarda ucretsiz. macOS'un gizli depolardaki 10x
> dakika carpani burada gecerli degil - iOS hattini yeniden kosmak bedava.

> **Sertifika uretmeyin.** Apple'in uc sertifika siniri var ve daha once
> 409 yenmis. Mevcut sertifika 20 Agustos 2027'ye kadar gecerli.

> **`AuthKey_3TS5SA78J4.p8` IPTAL EDILMIS**, 401 verir. Gecerli olan
> `AuthKey_SQZQ8LH3YP.p8`.

## ATS: bugun gecici, yarin gereksiz

iOS duz `ws://` ve IP'ye baglanmayi engeller. Oyun sunucusu su an TLS'siz
bir IP'de (`ws://72.60.178.166:8090/ws`), bu yuzden `ats-uygula.mjs`
**yalnizca o adrese ozel** dar bir istisna ekler.

Alan adi + TLS hazir olunca `codemagic.yaml` icindeki `FOURHIT_SUNUCU`
degiskeni `wss://…` yapilir; betik bunu gorur ve **istisnayi hic eklemez**.
Yani gecisi yaparken kimsenin bir sey silmesi gerekmez.

`NSAllowsArbitraryLoads` kullanilmadi: tum baglantilari acar ve Apple
inceleme sirasinda gerekce ister.

## Magaza uyumlulugu: her kosuda gerekli

`ios-uyumluluk-uygula.mjs` uretilmis iOS projesinde iki ayari yapar.
ATS'den **AYRI** bir betik olmasinin sebebi: `ats-uygula.mjs` sunucu
`wss://` olunca bilerek hicbir sey yapmaz; asagidaki iki ayar ise sunucu
adresinden bagimsiz olarak **her zaman** gerekir. Ayni kapinin arkasina
konsaydi TLS'e gecilen gun sessizce kaybolurlardi.

| Ayar | Nerede | Neden |
|---|---|---|
| `ITSAppUsesNonExemptEncryption = false` | `Info.plist` | Yoksa derleme TestFlight'ta `MISSING_EXPORT_COMPLIANCE` durumunda takilir ve dagitilamaz. FourHit kendi sifreleme algoritmasi icermez, yalnizca isletim sisteminin TLS'ini kullanir - muaf kategori. |
| `IPHONEOS_DEPLOYMENT_TARGET = 15.0` | `App.xcodeproj` | Apple uyarisi **90068**: 13.0 hedefleniyordu, Nisan 2027'den sonra 15.0 sart. Capacitor 6 zaten iOS 13+ destekliyor, yukseltmek guvenli. |

Betik **idempotent**tir (ikinci kosuda tekrar etmez) ve beyan baska bir
degerle (`true`) duruyorsa uzerine yazmaz, `exit 1` ile durur - yanlis
bir ihracat beyani vermektense insan karar versin diye.

> Apple'in ikinci uyarisi (**90725**, iOS 26.5 SDK ile derlendi; Nisan
> 2027'den sonra iOS 27 SDK gerekecek) BILEREK dokunulmadan birakildi:
> SDK surumu runner'in Xcode surumune baglidir, kodla degistirilemez.

## Sunucu adresi degisirse ne yapmali

Paketin ICINE sunucunun adresi sabit yazilir (`FOURHIT_SUNUCU` ->
`www/js/sunucu.js`). Eskiden bu adres olunce kurulu her surum de olurdu ve
tek care yeni bir magaza surumu yayinlamakti.

Artik bir **kurtarma kanali** var. Yapilacak tek sey:

1. Depo kokundeki **`sunucu.json`** dosyasindaki `ws` alanini yeni adresle
   degistir (`guncellendi` tarihini de yaz).
2. `main` dalina it.

Kurulu uygulamalar baglantiyi kuramadiklarinda bu dosyayi
`raw.githubusercontent.com` uzerinden okur ve yeni adrese gecer.
**Magaza surumu GEREKMEZ.**

Bilinmesi gerekenler:

- Dosya **acilista okunmaz**. Uygulama once gomulu adresi dener; kesif
  yalnizca baglanti ust uste `CONFIG.KESIF_ESIK` kez kurulamayinca ve
  oturumda bir kez devreye girer. Boylece calisan bir uygulama GitHub'a
  bagimli hale gelmez ve acilisa gecikme eklenmez.
- Kesiften gelen adres de calismazsa onbellek temizlenir ve gomulu adrese
  donulur - yanlis bir deger uygulamayi kalici olarak kilitleyemez.
- Kesif adresi **yukseltebilir, dusuremez**: kullanilan adres `wss://`
  iken dosyadan gelen `ws://` bir adres REDDEDILIR. Aksi halde calisan bir
  TLS baglantisi sessizce duz metne duser ve oyuncu bunu fark etmez.
  Yani alan adi hazir olmadan `sunucu.json`'a `wss://` yazmak da,
  TLS'e gectikten sonra `ws://`'ye geri donmek de iste yaramaz.
- Depo HERKESE ACIK; `sunucu.json` icine gizli hicbir deger konmaz.
- Dosya pakete kopyalanmaz (`hazirla.mjs` eler): gomulu bir kopyasi, tam
  da ise yarayacagi anda yanlis bilgi verirdi.

Ilgili yerler: `client/js/net.js`, `client/js/config.js` (`KESIF_*`),
`test/sunucu-kesif.test.js`.

## Bilinen acik

Codemagic API jetonumuz yok, panel **kor**. Derlemenin basladigini ve
ASC'ye ulastigini disaridan izleyemiyoruz. Jeton geldiginde durum
sorgulanabilir hale gelir.

## Android yolu

Derleme `.github/workflows/android.yml` ile yapilir ve **git etiketiyle**
tetiklenir:

```bash
git tag android-fourhit-1
git push origin android-fourhit-1
```

Dal itmesi derleme baslatmaz - iOS ile ayni gerekce. is akisi `ubuntu-latest`
uzerinde kosar (Xcode gibi bir macOS bagimliligi yok) ve **imzasiz debug
APK** uretir: Play Console uyeligi ENGELLI (hesap acmak para ve zaman
ister), bu yuzden magazaya yuklenebilir imzali bir AAB hedeflenmiyor.
Debug APK Android'in kendi hata ayiklama anahtariyla imzalanir; cihaza elle
kurulabilir ama Play Store'a yuklenemez.

### Durum

| # | Is | Durum |
|---|---|---|
| 1 | `@capacitor/android` bagimliligi + `android:ekle` betigi | **HAZIR** - `mobil/package.json` |
| 2 | Android ikon/acilis gorseli ureteci | **HAZIR** - `mobil/android-ikon-uret.mjs` |
| 3 | Ag guvenlik istisnasi (cleartext ws://) | **HAZIR** - `mobil/android-ats-uygula.mjs` |
| 4 | GitHub Actions is akisi (imzasiz debug APK) | **HAZIR** - `.github/workflows/android.yml` |
| 5 | Play Console gelistirici uyeligi | **BEKLIYOR** - para (tek seferlik kayit ucreti) ve hesap gerektirir, ENGELLI |
| 6 | Yayinlama anahtari + imzali AAB | **BEKLIYOR** - 5 bitmeden anlamsiz |
| 7 | Play Store kapali/acik test listesi | **BEKLIYOR** - 5 ve 6 bitince |

**5 neden engelli:** Play Console tek seferlik kayit ucreti ve bir Google
hesabi ister; bu proje henuz o adimi atmadi. 1-4 arasi Play Console
GEREKMEDEN calisir: is akisi her etikette imzasiz bir debug APK uretir ve
GitHub Actions artifact olarak saklar (`gh run list --workflow=android.yml`
ile izlenir, 14 gun saklanir). Bu APK cihaza `adb install` ile veya
indirilip elle kurulabilir; sadece Play Store vitrinine giremez.

Durumu izlemek icin: `gh run list --workflow=android.yml`

> Android'de IKI kapiyi birden acmak gerekir, biri tek basina yetmez:
>
> 1. **Cleartext istisnasi** - `res/xml/network_security_config.xml` +
>    manifestte `android:networkSecurityConfig`. Android hedef SDK 28+ icin
>    duz `ws://`/`http://` trafigini varsayilan olarak engeller.
> 2. **Karisik icerik izni** - uretilmis
>    `android/app/src/main/assets/capacitor.config.json` icindeki
>    `android.allowMixedContent`. Sayfa WebView'e `https://localhost`
>    kokeninden yuklendigi icin (`server.androidScheme: "https"`) oradan
>    acilan `ws://` baglantisi KARISIK ICERIK sayilir ve WebView onu daha
>    ag katmanina inmeden keser - yani 1. maddeye sira bile gelmez.
>
> `android-ats-uygula.mjs` ikisini birlikte yapar. 2. madde yalnizca
> uretilmis kopyada degistirilir; surumlenen `mobil/capacitor.config.json`
> icindeki `false` oldugu gibi kalir (TLS'e gecilince dogru olan odur).
>
> Ikisi de iOS'un ATS istisnasi gibi GECICI: alan adi + TLS hazir olunca
> `FOURHIT_SUNUCU` `wss://` olur, betik hicbir sey yapmaz ve her iki
> istisna da kendiliginden devre disi kalir - kimsenin elle geri almasi
> gerekmez (bkz. yukaridaki "ATS" bolumu).
