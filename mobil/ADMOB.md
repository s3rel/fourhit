# AdMob - hangi deger NEREYE giriyor

Bu dosya tek bir soruya cevap verir: **AdMob hesabindan aldigin kimlikleri
nereye yazacaksin.** Kod tarafi hazir; eksik olan yalnizca kimlikler ve
gizlilik metni.

Bugunku durum: **kimlik yok, reklam agi BAGLI DEGIL.** Oyun yer tutucu
reklam oynatiyor (`client/js/ads.js`). Bu bir eksiklik degil, varsayilan
durum - asagidaki adimlar yapilana kadar boyle kalir ve her sey calisir.

---

## 1. IKI AYRI KIMLIK VAR (en sik yapilan hata)

AdMob konsolu sana iki farkli sey verir ve ikisi birbirine benzer:

| | Bicim | Ornek | Nereye girer |
|---|---|---|---|
| **UYGULAMA kimligi** | `~` TILDE | `ca-app-pub-0000000000000000~0000000000` | Yerli proje: AndroidManifest.xml / Info.plist |
| **REKLAM BIRIMI kimligi** | `/` EGIK CIZGI | `ca-app-pub-0000000000000000/0000000000` | JS tarafi: `www/js/sunucu.js` |

Biri digerinin yerine konursa **SDK sessizce reklam getirmez** - hata
mesaji yoktur, ekranda hicbir sey olmaz. Bu yuzden iki tarafta da bicim
dogrulanir ve yanlissa derleme DUSER (`test/mobil-admob.test.js`).

**Nereden alinir:**
- Uygulama kimligi: AdMob konsolu -> Uygulamalar -> (uygulaman) -> Uygulama
  ayarlari -> "Uygulama kimligi"
- Birim kimligi: ayni uygulama -> Reklam birimleri -> **Gecis reklami**
  (interstitial) olustur -> "Reklam birimi kimligi"

Android ve iOS **AYRI** uygulamalardir: dort kimlik alirsin (2 uygulama x
2 tur).

---

## 2. Kimlikler GitHub'a nasil girilir

Depo -> Settings -> Secrets and variables -> Actions.

**Secrets** (gizli; degeri bir daha goruntulenemez):

| Secret adi | Deger |
|---|---|
| `ADMOB_ANDROID_UYGULAMA` | Android uygulama kimligi (`~`) |
| `ADMOB_ANDROID_GECIS` | Android gecis reklami birimi (`/`) |
| `ADMOB_IOS_UYGULAMA` | iOS uygulama kimligi (`~`) |
| `ADMOB_IOS_GECIS` | iOS gecis reklami birimi (`/`) |

**Variables** (gizli degil):

| Variable adi | Deger | Ne yapar |
|---|---|---|
| `ADMOB_SINAMA` | `1` ya da bos | `1` ise Google'in sinama reklamlari gelir |

> `ADMOB_SINAMA=1` ILE BASLA. Gercek kimliklerle kendi reklamina tiklamak
> **gecersiz trafik** sayilir ve AdMob hesabi kapatilabilir. Yayina
> cikmadan hemen once bos birak.

Gizli deger tanimlanmazsa is akisi **duser degil, reklamsiz derler.** Yani
bugun de calisiyor.

---

## 3. Derleme ne yapiyor (elle yapilacak bir sey yok)

```
mobil/hazirla.mjs        BIRIM kimligini www/js/sunucu.js icine yazar
                         -> window.FOURHIT_ADMOB = { android: { gecis: ... } }
mobil/admob-uygula.mjs   UYGULAMA kimligini yerli projeye yazar
                         -> AndroidManifest.xml  <meta-data ...APPLICATION_ID>
                         -> Info.plist           <key>GADApplicationIdentifier</key>
client/js/ads-admob.js   kimlik varsa window.FourHitAds saglayicisini kurar
client/js/ads.js         saglayici varsa onu, yoksa yer tutucuyu oynatir
```

Yerel denemek icin (Google'in yayinladigi **sinama** kimlikleriyle -
degerleri AdMob belgelerinden teyit et, Google ara sira gunceller):

```bash
cd mobil
FOURHIT_ADMOB_ANDROID_GECIS=ca-app-pub-3940256099942544/1033173712 \
FOURHIT_ADMOB_SINAMA=1 \
node hazirla.mjs

npx cap add android && npx cap sync android

FOURHIT_ADMOB_ANDROID_UYGULAMA=ca-app-pub-3940256099942544~3347511713 \
node admob-uygula.mjs
```

---

## 4. KOD ILE COZULEMEYEN KISIM

Bu dort madde insan karari ve insan metni ister. Birincisi derlemeyi
fiilen kilitliyor.

### 4.1 Gizlilik politikasi (DERLEME BUNU BEKLIYOR)

`client/js/ads.js` gercek bir ag baglandigi anda gizlilik metni YANLIS
olur. Bugun dort dilde su uc sey yaziyor:

| Anahtar | Bugunku iddia | Neden yanlis olur |
|---|---|---|
| `gizlilik.girisYok` | "Reklam agi, analitik izleyici ve ucuncu taraf veri paylasimi yoktur" | AdMob bir reklam agidir |
| `gizlilik.girisIstenmez` | "cihaz tanimlayicilari (reklam kimligi, IMEI vb.) istenmez" | AdMob reklam kimligini okur |
| `gizlilik.depoMetin` | "reklamcilara, veri simsarlarina paylasilmaz" | Veri Google'a gider |

`mobil/admob-uygula.mjs` bu iddialari **kontrol eder ve hala yerindeyse
DERLEMEYI DUSURUR.** Uyari degil, hata - cunku uyari atlanir. Yanlis
beyanla magazaya paket gitmesi, teknik bir hatadan cok daha pahaliya
mal olur.

Metinler `client/js/i18n.js` icinde, **dort dilde** (en/tr/de/es) yeniden
yazilmali. Bu hukuki bir belge; tek tarafli degistirilmedi.

### 4.2 Magaza beyanlari

- **Play Console** -> Uygulama icerigi -> **Reklamlar**: "Uygulamam reklam
  iceriyor" isaretlenir.
- **Play Console** -> **Veri guvenligi**: reklam kimliginin toplandigi ve
  reklamcilikla paylasildigi isaretlenir.
- **App Store Connect** -> Uygulama Gizliligi: ayni bildirim, Apple'in
  "Uygulamaniz Kullanicilari Izliyor mu?" sorusu dahil.

Depodaki magaza metinleri (`magaza/aciklamalar.json`) reklam konusunda
BILEREK sessiz - ne olumlu ne olumsuz bir sey soylemiyor, testle de
korunuyor. Yani metinleri degistirmek gerekmez; yalnizca konsoldaki
kutular isaretlenir.

### 4.3 Izin (consent) - AB kullanicilari

`client/js/ads-admob.js` **kisisellestirilmemis** reklam ister (`npa`).
En guvenli varsayilan budur ve izin akisi olmadan AB'de calisabilen tek
secimdir.

Kisisellestirilmis reklam istenirse Google'in **UMP** (User Messaging
Platform) izin akisi kurulmali ve `FOURHIT_ADMOB_KISISELLESTIRILMIS=1`
verilmeli. Izin akisi olmadan bu bayragi acmak ihlaldir.

### 4.4 iOS'a ozel iki madde

- **SKAdNetworkItems**: Google'in reklamci ag listesi Info.plist'e girmeli
  (yuzlerce girdi). `admob-uygula.mjs` bunu BILEREK eklemez - guncel liste
  Google'dan alinip bilincli eklenmeli, kor kor kopyalanmamali.
- **App Tracking Transparency**: yalnizca izleme yapilacaksa gerekir.
  Kisisellestirilmemis reklamda (bugunku varsayilan) **gerekmez**.

---

## 5. Sira

1. AdMob hesabi ac, iki uygulama (Android + iOS) olustur, dort kimligi al
2. GitHub Secrets'a gir, `ADMOB_SINAMA=1` yap
3. Etiket at, sinama reklamiyla cihazda dogrula
4. **Gizlilik metnini dort dilde yeniden yaz** (derleme bunsuz gecmez)
5. Magaza formlarindaki reklam kutularini isaretle
6. `ADMOB_SINAMA` degiskenini bosalt, yayin surumunu uret

Adim 4 atlanamaz: `admob-uygula.mjs` derlemeyi durdurur.
