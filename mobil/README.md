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

### Ilk calistirmadan once yapilacaklar

| # | Is | Kim |
|---|---|---|
| 1 | App Store Connect'te uygulama kaydi (`com.asmipos.fourhit`) | **Kullanici** — API bunu yapamiyor: `resource 'apps' does not allow CREATE` |
| 2 | TestFlight'ta "Ic Test" grubu acilmasi | Kullanici |
| 3 | Codemagic'te depo baglantisi | Kullanici |
| 4 | Codemagic > Integrations > App Store Connect: `CodeMagic_ASC` | Kullanici (Issuer `5ccc1d35-…`, Key `SQZQ8LH3YP`) |
| 5 | Dagitim sertifikasi yuklenmesi: `apple-dagitim.p12` | Kullanici |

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

## Bilinen acik

Codemagic API jetonumuz yok, panel **kor**. Derlemenin basladigini ve
ASC'ye ulastigini disaridan izleyemiyoruz. Jeton geldiginde durum
sorgulanabilir hale gelir.
